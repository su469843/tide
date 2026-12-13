// textpoint.go 文字点选：按题面顺序点击图内的字。
//
// 安全约束与图形点选一致：一次性挑战、TTL、最大尝试次数、客户端指纹绑定、
// 最小耗时与点击节奏校验。答案是字的位置与顺序，只存在服务端。
package captcha

import (
	"image"
	"math"
	"math/rand"
	"sync"
	"time"
)

// TextPointStore 是并发安全的文字点选存储。
type TextPointStore struct {
	mu     sync.Mutex
	m      map[string]*textPointEntry
	ttl    time.Duration
	maxTry int
	lastGC time.Time
}

type textPointEntry struct {
	target  []textGlyph
	issued  time.Time
	expires time.Time
	tries   int
	ref     string
	bind    string
}

// TextPointChallenge 是一次下发的文字点选挑战。
type TextPointChallenge struct {
	ID        string `json:"text_id"`
	Image     string `json:"image"`
	Prompt    string `json:"prompt"`
	Count     int    `json:"count"`
	Width     int    `json:"width"`
	Height    int    `json:"height"`
	ExpiresIn int    `json:"expires_in"`
}

// NewTextPointStore 创建文字点选存储。
func NewTextPointStore(ttl time.Duration, maxTry int) *TextPointStore {
	if ttl <= 0 {
		ttl = 5 * time.Minute
	}
	if maxTry <= 0 {
		maxTry = 5
	}
	return &TextPointStore{m: make(map[string]*textPointEntry), ttl: ttl, maxTry: maxTry}
}

// NewBound 生成一道文字点选题。
func (s *TextPointStore) NewBound(ref, bind string, bg ...*image.RGBA) (*TextPointChallenge, error) {
	r, err := renderWordPoint(randSource(), bg...)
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
	s.m[id] = &textPointEntry{target: r.target, issued: now, expires: now.Add(s.ttl), ref: ref, bind: bind}
	s.mu.Unlock()
	return &TextPointChallenge{
		ID:        id,
		Image:     r.image,
		Prompt:    r.prompt,
		Count:     len(r.target),
		Width:     r.width,
		Height:    r.height,
		ExpiresIn: int(s.ttl.Seconds()),
	}, nil
}

// Ref 返回挑战绑定的业务引用串。
func (s *TextPointStore) Ref(id string) string {
	s.mu.Lock()
	defer s.mu.Unlock()
	if e := s.m[id]; e != nil {
		return e.ref
	}
	return ""
}

// VerifyClicksBound 校验点击序列与节奏。
func (s *TextPointStore) VerifyClicksBound(id string, clicks []Click, bind string) (bool, string, int) {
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
	if ok, reason := checkClickRhythm(clicks, e.issued, now); !ok {
		return false, reason, 0
	}

	for i, c := range clicks {
		// 容差随字号放大：用户点的是字形中心，小字允许的绝对误差更小。
		tol := math.Max(30, e.target[i].size*0.95)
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

// Consume 原子消费挑战：只有真正删除成功的调用方返回 true，
// 并发提交同一挑战时仅第一个请求能换取凭证。
func (s *TextPointStore) Consume(id string) bool {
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
func (s *TextPointStore) Len() int {
	s.mu.Lock()
	defer s.mu.Unlock()
	return len(s.m)
}

func (s *TextPointStore) gcLocked(now time.Time) {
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

// randSource 返回带时间种子的随机源，渲染器与题库共用。
func randSource() *rand.Rand {
	return rand.New(rand.NewSource(time.Now().UnixNano()))
}

// checkClickRhythm 校验点击是否像真人操作：
// 总耗时过短、点击间隔过密、相邻间隔完全固定都会被判为脚本。
func checkClickRhythm(clicks []Click, issued, now time.Time) (bool, string) {
	if now.Sub(issued) < pointMinElapse {
		return false, "too_fast"
	}
	if len(clicks) < 2 {
		return true, "ok"
	}
	span := clicks[len(clicks)-1].T - clicks[0].T
	if span < float64(pointMinSpan/time.Millisecond) {
		return false, "click_instant"
	}
	same, total := 0, 0
	for i := 1; i < len(clicks); i++ {
		gap := clicks[i].T - clicks[i-1].T
		if gap < float64(pointMinGapMS) {
			return false, "click_instant"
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
		return false, "click_quantized"
	}
	return true, "ok"
}
