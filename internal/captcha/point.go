// point.go 固盾云自研点选验证（图内顺序点选）。
//
// 与滑块共用同一套安全约束：
//   - 一次性挑战，带 TTL 与最大尝试次数；
//   - 绑定客户端指纹，换 IP/UA 提交直接判 context；
//   - 最小耗时任限制，脚本在数十毫秒内点完会被拦下；
//   - 点击间隔需存在自然抖动，固定间隔连点判为机器。
//
// 答案（目标图形坐标与顺序）只留在服务端，前端仅拿到图与题面文案。
package captcha

import (
	"errors"
	"math"
	"math/rand"
	"sync"
	"time"
)

var errRenderLayout = errors.New("captcha: 图形排布失败")

const (
	pointMinElapse  = 400 * time.Millisecond // 从下发到提交的最小耗时
	pointMinSpan    = 220 * time.Millisecond // 多次点击之间的最小总间隔
	pointMinGapMS   = 40                     // 相邻两次点击的最小自然间隔
	pointJitterMS   = 2                      // 判定「固定间隔」的容差（毫秒）
	pointTolDefault = 20.0
	// 同一位置在 280ms 内的重复点击视为误触（双击、手抖），合并成一次。
	tapDedupeWindowMS = 280.0
	tapDedupeRadius   = 14.0
)

// PointStore 是并发安全的点选验证码存储。
type PointStore struct {
	mu     sync.Mutex
	m      map[string]*pointEntry
	ttl    time.Duration
	maxTry int
	lastGC time.Time
}

type pointEntry struct {
	target  []pointGlyph
	issued  time.Time
	expires time.Time
	tries   int
	ref     string
	bind    string
}

// PointChallenge 是一次下发的点选挑战，不含答案坐标。
type PointChallenge struct {
	ID        string `json:"point_id"`
	Image     string `json:"image"`
	Prompt    string `json:"prompt"`
	Count     int    `json:"count"`
	ExpiresIn int    `json:"expires_in"`
}

// Click 是一次点击事件，t 为客户端毫秒时间戳（相对任意基准即可，服务端只看差值）。
type Click struct {
	X float64 `json:"x"`
	Y float64 `json:"y"`
	// T 使用浮点毫秒：浏览器 performance.now() 天然带小数，接收方不应因小数位拒收。
	T float64 `json:"t"`
}

// NewPointStore 创建点选存储。ttl 默认 5 分钟，maxTry 默认 5。
func NewPointStore(ttl time.Duration, maxTry int) *PointStore {
	if ttl <= 0 {
		ttl = 5 * time.Minute
	}
	if maxTry <= 0 {
		maxTry = 5
	}
	return &PointStore{m: make(map[string]*pointEntry), ttl: ttl, maxTry: maxTry}
}

// NewBound 生成一道点选题，ref 为业务引用串，bind 为客户端指纹。
func (s *PointStore) NewBound(ref, bind string) (*PointChallenge, error) {
	r, err := renderPoint(rand.New(rand.NewSource(time.Now().UnixNano())))
	if err != nil {
		return nil, err
	}
	id, err := randomHex(16)
	if err != nil {
		return nil, err
	}

	now := time.Now()
	s.mu.Lock()
	s.gcLocked(now)
	s.m[id] = &pointEntry{
		target:  r.target,
		issued:  now,
		expires: now.Add(s.ttl),
		ref:     ref,
		bind:    bind,
	}
	s.mu.Unlock()

	return &PointChallenge{
		ID:        id,
		Image:     r.image,
		Prompt:    r.prompt,
		Count:     len(r.target),
		ExpiresIn: int(s.ttl.Seconds()),
	}, nil
}

// Ref 返回挑战绑定的业务引用串，不存在时返回空串。
func (s *PointStore) Ref(id string) string {
	s.mu.Lock()
	defer s.mu.Unlock()
	if e := s.m[id]; e != nil {
		return e.ref
	}
	return ""
}

// VerifyClicksBound 校验点击序列，返回 (是否通过, 原因, 风险分)。
func (s *PointStore) VerifyClicksBound(id string, clicks []Click, bind string) (bool, string, int) {
	s.mu.Lock()
	defer s.mu.Unlock()

	now := time.Now()
	s.gcLocked(now)
	e := s.m[id]
	if e == nil {
		return false, "expired", 0
	}
	if now.After(e.expires) {
		delete(s.m, id)
		return false, "expired", 0
	}

	clicks = collapseAccidentalTaps(clicks)
	bindOK := e.bind == "" || bind == "" || e.bind == bind
	if len(clicks) != len(e.target) {
		e.tries++
		if e.tries >= s.maxTry {
			delete(s.m, id)
		}
		if !bindOK {
			return false, "context", 0
		}
		return false, "count", 0
	}
	if !bindOK {
		return false, "context", 0
	}
	if now.Sub(e.issued) < pointMinElapse {
		return false, "too_fast", 0
	}

	if reason, ok := cadenceVerdict(clicks); !ok {
		return false, reason, 0
	}

	for i, c := range clicks {
		// 容差与图形半径挂钩：点在图形边缘也算命中，小图不会比大图更苛刻。
		tol := math.Max(pointTolDefault, e.target[i].r*0.95)
		if math.Hypot(c.X-e.target[i].x, c.Y-e.target[i].y) > tol {
			e.tries++
			if e.tries >= s.maxTry {
				delete(s.m, id)
			}
			return false, "miss", 0
		}
	}
	return true, "ok", 0
}

// collapseAccidentalTaps 合并同一位置的快速重复点击，避免双击把手势计数顶掉。
// 目标图形之间至少相隔 52px，因此同点连击不可能是有效作答。
func collapseAccidentalTaps(clicks []Click) []Click {
	if len(clicks) < 2 {
		return clicks
	}
	out := make([]Click, 0, len(clicks))
	for _, c := range clicks {
		if len(out) > 0 {
			last := out[len(out)-1]
			gap := c.T - last.T
			if gap >= 0 && gap <= tapDedupeWindowMS && math.Hypot(c.X-last.X, c.Y-last.Y) <= tapDedupeRadius {
				continue
			}
		}
		out = append(out, c)
	}
	return out
}

// cadenceVerdict 判断点击节奏是否像脚本。
// 三次点击只产生两个间隔，真人也会出现近似等间隔，因此固定节拍至少要有
// 三个间隔（四次点击）才判定，避免正常用户被 click_quantized 误杀。
func cadenceVerdict(clicks []Click) (string, bool) {
	if len(clicks) < 2 {
		return "", true
	}
	span := clicks[len(clicks)-1].T - clicks[0].T
	if span < float64(pointMinSpan/time.Millisecond) {
		return "click_instant", false
	}
	same, total := 0, 0
	for i := 1; i < len(clicks); i++ {
		gap := clicks[i].T - clicks[i-1].T
		if gap < float64(pointMinGapMS) {
			return "click_instant", false
		}
		if i >= 2 {
			prev := clicks[i-1].T - clicks[i-2].T
			if math.Abs(gap-prev) <= float64(pointJitterMS) {
				same++
			}
			total++
		}
	}
	if total >= 2 && same == total {
		return "click_quantized", false
	}
	return "", true
}

// Consume 原子消费挑战：只有真正删除成功的调用方返回 true，
// 并发提交同一挑战时仅第一个请求能换取凭证。
func (s *PointStore) Consume(id string) bool {
	if id == "" {
		return false
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if _, ok := s.m[id]; !ok {
		return false
	}
	delete(s.m, id)
	return true
}

// Len 返回当前存活挑战数，测试用。
func (s *PointStore) Len() int {
	s.mu.Lock()
	defer s.mu.Unlock()
	return len(s.m)
}

func (s *PointStore) gcLocked(now time.Time) {
	if now.Sub(s.lastGC) < time.Minute {
		return
	}
	s.lastGC = now
	for id, e := range s.m {
		if now.After(e.expires) {
			delete(s.m, id)
		}
	}
}
