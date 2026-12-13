// slider.go 固盾云自研滑块验证（平移 + 旋转双因子）。
//
// 与开源滑块库的定位差异：
//   - 图形由本地渲染器生成，可叠加账号上传的滑块素材，缺省回退程序化底图；
//   - 除水平落点外，还要求把带随机初始角度的拼图块转正，自动化脚本需要同时伪造
//     平移与旋转两条人类轨迹；
//   - 校验不是简单布尔阈值，而是「硬性约束 + 轨迹风险分」两段式，硬性约束拦瞬移/
//     空轨迹，风险分拦匀速直线等机器特征。
//
// 校验采用两段式，避免客户端在前端「假成功」：
//  1. Verify：前端拖完即时调用，服务端校验落点/角度/轨迹，通过则标记为已验证；
//  2. Consume：注册/登录提交时凭 slider_id 消费已验证的挑战，一次性使用。
package captcha

import (
	"image"
	"math"
	"math/rand"
	"sync"
	"time"
)

const (
	sliderTol       = 10                     // 落点容差（像素）
	sliderRotTol    = 10.0                   // 旋转角容差（度），触摸旋转更容易过冲
	sliderMinElapse = 250 * time.Millisecond // 最小耗时：人看图到拖动至少几百毫秒，脚本往往几十毫秒就提交
)

// SliderStore 是并发安全的滑块验证码存储。每个挑战一次性，校验成功或超限即销毁。
type SliderStore struct {
	mu     sync.Mutex
	m      map[string]*sliderEntry
	ttl    time.Duration
	maxTry int
	lastGC time.Time
}

type sliderEntry struct {
	tx        int     // 缺口左上角 X（答案）
	ty        int     // 缺口左上角 Y（答案）
	rotate    float64 // 拼图块初始旋转角（度），需转到 0
	rotateReq bool    // 是否要求旋转对齐；场景关闭旋转时为 false
	issued    time.Time
	expires   time.Time
	tries     int
	verified  bool
	ref       string  // 业务侧绑定的引用串（应用/场景），校验时回读，验证码包本身不解释含义
	bind      string  // 下发时的客户端指纹（IP+UA 摘要），校验时必须一致，防止换机重放
	tw        float64 // 该题的可移动轨道宽度，由服务端决定，忽略前端上报值
}

// SliderChallenge 是一次下发给前端的滑块挑战。答案（缺口坐标）不下发。
type SliderChallenge struct {
	ID         string  `json:"slider_id"`
	Image      string  `json:"image"` // data:image/png;base64,... 含缺口底图
	Thumb      string  `json:"thumb"` // data:image/png;base64,... 异形拼图块
	ThumbX     int     `json:"thumb_x"`
	ThumbY     int     `json:"thumb_y"`
	ThumbW     int     `json:"thumb_w"`
	ThumbH     int     `json:"thumb_h"`
	RotateInit float64 `json:"rotate_init"` // 拼图块初始旋转角（度）
	Rotate     bool    `json:"rotate"`      // 是否要求旋转对齐
	ExpiresIn  int     `json:"expires_in"`
}

// NewSliderStore 创建滑块存储。ttl 默认 5 分钟，maxTry 默认 5。
func NewSliderStore(ttl time.Duration, maxTry int) *SliderStore {
	if ttl <= 0 {
		ttl = 5 * time.Minute
	}
	if maxTry <= 0 {
		maxTry = 5
	}
	return &SliderStore{m: make(map[string]*sliderEntry), ttl: ttl, maxTry: maxTry}
}

// New 生成一个新的滑块挑战（随机异形块 + 随机缺口 + 随机初始旋转角）。
func (s *SliderStore) New() (*SliderChallenge, error) {
	return s.NewWithRef("")
}

// NewWithRef 生成挑战并绑定一个业务引用串，供公开接口记录归属（应用、场景、形态）。
func (s *SliderStore) NewWithRef(ref string) (*SliderChallenge, error) {
	return s.NewBound(ref, "")
}

// NewBound 在引用串之外再绑定客户端指纹，校验时要求指纹一致。
func (s *SliderStore) NewBound(ref, bind string) (*SliderChallenge, error) {
	return s.NewBoundRotate(ref, bind, true)
}

// NewBoundRotate 允许场景级关闭旋转要求：rotate=false 时初始角固定为 0，校验跳过旋转。
func (s *SliderStore) NewBoundRotate(ref, bind string, rotate bool) (*SliderChallenge, error) {
	return s.NewBoundRotateBackdrops(ref, bind, rotate, nil)
}

// NewBoundRotateBackdrops 在滑块题中使用账号上传的底图，素材为空时回退程序化底图。
func (s *SliderStore) NewBoundRotateBackdrops(ref, bind string, rotate bool, backdrops []*image.RGBA) (*SliderChallenge, error) {
	r, err := renderSlideWithBackdrops(rand.New(rand.NewSource(time.Now().UnixNano())), backdrops)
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
	s.m[id] = &sliderEntry{
		tx:        r.x,
		ty:        r.y,
		rotate:    r.rotate,
		rotateReq: rotate,
		issued:    now,
		expires:   now.Add(s.ttl),
		ref:       ref,
		bind:      bind,
		tw:        float64(sliderImgW - r.w),
	}
	s.mu.Unlock()

	rotInit := r.rotate
	if !rotate {
		rotInit = 0
	}
	return &SliderChallenge{
		ID:         id,
		Image:      r.master,
		Thumb:      r.thumb,
		ThumbX:     r.startX,
		ThumbY:     r.y,
		ThumbW:     r.w,
		ThumbH:     r.h,
		RotateInit: rotInit,
		Rotate:     rotate,
		ExpiresIn:  int(s.ttl.Seconds()),
	}, nil
}

// TrailPoint 是前端拖动过程中的一个采样点（t 为毫秒时间戳，x/y 为底图内坐标）。
// 轨迹只用于判定「是否人类操作」，不参与答案计算，落点答案始终只在服务端。
type TrailPoint struct {
	T int64   `json:"t"`
	X float64 `json:"x"`
	Y float64 `json:"y"`
}

// 轨迹合法性阈值：只拦明显脚本，正常人手滑一律放行。
const (
	trailMinPoints = 3    // 采样点过少才视为脚本一次性提交
	trailMaxPoints = 2000 // 防御恶意灌入超长轨迹
	trailMaxJump   = 0.35 // 单步横移超过轨道宽度的比例即视为瞬移
	trailEndGuard  = 6.0  // 末点与提交落点的最大偏差（像素）
	trailBackMax   = 0.7  // 累计回退距离占轨道宽度的上限；允许越过缺口后拖回
	trailMinSpanMS = 80   // 轨迹总时长下限，配合 sliderMinElapse 拦截秒过
	trailMaxSpanMS = 30000
	trailRiskLimit = 70 // 风险分达到该值即判定为机器
)

// checkTrail 校验轨迹的硬性合法性，返回空串表示通过，否则返回失败原因。
// trail 为空时直接放行，兼容尚未上报轨迹的旧客户端。
func checkTrail(trail []TrailPoint, finalX int, trackWidth float64) string {
	if len(trail) == 0 {
		return ""
	}
	if len(trail) < trailMinPoints {
		return "trail_short"
	}
	if len(trail) > trailMaxPoints {
		return "trail_long"
	}
	span := trail[len(trail)-1].T - trail[0].T
	if span < trailMinSpanMS {
		return "trail_fast"
	}
	if span > trailMaxSpanMS {
		return "trail_slow"
	}
	prev := trail[0]
	back := 0.0
	for i := 1; i < len(trail); i++ {
		p := trail[i]
		if p.T < prev.T {
			return "trail_time"
		}
		dx := p.X - prev.X
		// 允许越过缺口后拖回：只累计回退距离，超过轨道大半才判异常。
		if dx < 0 {
			back += -dx
		}
		if trackWidth > 0 && dx > trackWidth*trailMaxJump {
			return "trail_jump"
		}
		prev = p
	}
	if trackWidth > 0 && back > trackWidth*trailBackMax {
		return "trail_back"
	}
	// 末点必须贴合提交落点，防止「轨迹是一段、提交是另一段」的拼接绕过。
	if diff := trail[len(trail)-1].X - float64(finalX); diff > trailEndGuard || diff < -trailEndGuard {
		return "trail_end"
	}
	return ""
}

// trailRisk 用自研多特征模型给轨迹打 0-100 风险分，返回 (分数, 命中原因)。
//
// 特征：速度变异系数、直线度、方向反转次数、停顿次数、峰值速度。
// 真人拖动的共性是有加速/减速与轻微抖动；脚本通常是匀速直线或注入规律噪声。
func trailRisk(trail []TrailPoint, trackWidth float64) (int, string) {
	if len(trail) < trailMinPoints {
		return 100, "trail_short"
	}
	span := float64(trail[len(trail)-1].T - trail[0].T)
	if span <= 0 {
		return 100, "trail_time"
	}

	speeds := make([]float64, 0, len(trail)-1)
	pathLen := 0.0
	reversals := 0
	pauses := 0
	prevSign := 0
	for i := 1; i < len(trail); i++ {
		dt := float64(trail[i].T - trail[i-1].T)
		if dt <= 0 {
			dt = 1
		}
		d := math.Hypot(trail[i].X-trail[i-1].X, trail[i].Y-trail[i-1].Y)
		pathLen += d
		speeds = append(speeds, d/dt)
		if dt > 180 {
			pauses++
		}
		sign := 0
		if trail[i].X-trail[i-1].X > 0.2 {
			sign = 1
		} else if trail[i].X-trail[i-1].X < -0.2 {
			sign = -1
		}
		if sign != 0 && prevSign != 0 && sign != prevSign {
			reversals++
		}
		if sign != 0 {
			prevSign = sign
		}
	}

	mean, std := 0.0, 0.0
	for _, v := range speeds {
		mean += v
	}
	mean /= float64(len(speeds))
	for _, v := range speeds {
		std += (v - mean) * (v - mean)
	}
	std = math.Sqrt(std / float64(len(speeds)))
	cv := 0.0
	if mean > 0 {
		cv = std / mean
	}

	net := math.Hypot(trail[len(trail)-1].X-trail[0].X, trail[len(trail)-1].Y-trail[0].Y)
	straightness := 0.0
	if pathLen > 0 {
		straightness = net / pathLen
	}

	// 采样密度高（>30 点）说明是真实输入设备在持续上报，匀速不再作为机器特征，
	// 否则键盘方向键这类等步长操作会被误伤。
	dense := len(trail) > 30

	score := 0
	reason := "ok"
	// 匀速：速度几乎不波动，是脚本最典型的特征（仅对稀疏采样生效）。
	if !dense && cv < 0.05 && span > 200 {
		score += 45
		reason = "trail_uniform"
	} else if !dense && cv < 0.12 && span > 250 {
		score += 25
	}
	// 绝对直线：真实鼠标/手指在像素级几乎不可能完全共线。
	if straightness > 0.998 && reversals == 0 {
		score += 35
		reason = "trail_linear"
	} else if straightness > 0.99 && reversals == 0 && pauses == 0 {
		score += 15
	}
	// 反转过多：机械地注入随机抖动。
	if reversals > 30 {
		score += 30
		reason = "trail_noisy"
	}
	// 峰值速度异常：单帧内跨越过大比例轨道。
	if trackWidth > 0 && mean > 0 {
		peak := 0.0
		for _, v := range speeds {
			if v > peak {
				peak = v
			}
		}
		if peak > trackWidth*0.12 {
			score += 20
			reason = "trail_peak"
		}
	}
	//采样间隔高度雷同：脚本按固定帧注入轨迹，真实输入设备的间隔一定有抖动。
	if len(trail) > 8 {
		freq := make(map[int64]int, len(trail))
		n := 0
		for i := 1; i < len(trail); i++ {
			dt := trail[i].T - trail[i-1].T
			if dt <= 0 {
				continue
			}
			freq[dt]++
			n++
		}
		maxCount := 0
		for _, c := range freq {
			if c > maxCount {
				maxCount = c
			}
		}
		if n > 0 && float64(maxCount)/float64(n) > 0.85 {
			score += 25
			reason = "trail_quantized"
		}
	}
	if score > 100 {
		score = 100
	}
	return score, reason
}

// Verify 保留旧签名（无轨迹、无角度），等价于只校验落点。
func (s *SliderStore) Verify(id string, x, y int) (bool, string) {
	return s.VerifyTrail(id, x, y, 0, nil, 0)
}

// VerifyTrail 在落点校验之外追加旋转角与轨迹校验。
// rot 为前端上报的拼图块当前角度（度），应接近 0；
// trackWidth 为前端轨道宽度（像素），未知时传 0 跳过瞬移判定。
func (s *SliderStore) VerifyTrail(id string, x, y int, rot float64, trail []TrailPoint, trackWidth float64) (bool, string) {
	ok, reason, _ := s.VerifyTrailScored(id, x, y, rot, trail, trackWidth)
	return ok, reason
}

// VerifyTrailScored 与 VerifyTrail 判定一致，额外返回轨迹风险分（0-100，越高越可疑）。
// 风险分用于业务侧事件记录与策略回溯，不参与本函数的通过判定以外的计算。
func (s *SliderStore) VerifyTrailScored(id string, x, y int, rot float64, trail []TrailPoint, trackWidth float64) (bool, string, int) {
	return s.VerifyTrailBound(id, x, y, rot, trail, trackWidth, "")
}

// VerifyTrailBound 在 VerifyTrailScored 之外校验客户端指纹，bind 为空表示不校验。
func (s *SliderStore) VerifyTrailBound(id string, x, y int, rot float64, trail []TrailPoint, trackWidth float64, bind string) (bool, string, int) {
	if id == "" {
		return false, "no_id", 0
	}
	now := time.Now()
	s.mu.Lock()
	defer s.mu.Unlock()
	s.gcLocked(now)
	e := s.m[id]
	if e == nil {
		return false, "unknown", 0
	}
	if now.After(e.expires) {
		delete(s.m, id)
		return false, "expired", 0
	}
	if e.verified {
		return true, "ok", 0
	}
	// 挑战只对签发时的客户端有效：换 IP 或换 UA 一律按伪造处理。
	if e.bind != "" && bind != e.bind {
		e.tries++
		if e.tries >= s.maxTry {
			delete(s.m, id)
		}
		return false, "context", 0
	}
	// 轨道宽度由服务端记录，忽略前端上报值，避免用 track_width=0 绕过瞬移判定。
	if e.tw > 0 {
		trackWidth = e.tw
	}

	score := 0
	if len(trail) > 0 {
		score, _ = trailRisk(trail, trackWidth)
	}

	fail := func(reason string) (bool, string, int) {
		e.tries++
		if e.tries >= s.maxTry {
			delete(s.m, id)
		}
		return false, reason, score
	}

	if now.Sub(e.issued) < sliderMinElapse {
		return fail("too_fast")
	}
	if reason := checkTrail(trail, x, trackWidth); reason != "" {
		return fail(reason)
	}
	// 旋转角必须转回正位：初始角越大，越不可能靠碰运气通过。
	if e.rotateReq && math.Abs(rot) > sliderRotTol {
		return fail("rotate")
	}
	if score >= trailRiskLimit {
		return fail("trail_risk")
	}
	if abs(x-e.tx) > sliderTol || abs(y-e.ty) > sliderTol {
		return fail("miss")
	}
	e.verified = true
	return true, "ok", score
}

// Ref 返回挑战绑定的业务引用串；挑战不存在或已过期时返回空串。
func (s *SliderStore) Ref(id string) string {
	if id == "" {
		return ""
	}
	now := time.Now()
	s.mu.Lock()
	defer s.mu.Unlock()
	e := s.m[id]
	if e == nil || now.After(e.expires) {
		return ""
	}
	return e.ref
}

// Consume 消费一个已验证的挑战：注册/登录提交时调用，成功即一次性销毁。
func (s *SliderStore) Consume(id string) bool {
	if id == "" {
		return false
	}
	now := time.Now()
	s.mu.Lock()
	defer s.mu.Unlock()
	s.gcLocked(now)
	e := s.m[id]
	if e == nil || !e.verified {
		return false
	}
	if now.After(e.expires) {
		delete(s.m, id)
		return false
	}
	delete(s.m, id)
	return true
}

// Len 返回当前未消费的挑战数量（用于测试与内存观测）。
func (s *SliderStore) Len() int {
	s.mu.Lock()
	defer s.mu.Unlock()
	return len(s.m)
}

func (s *SliderStore) gcLocked(now time.Time) {
	if now.Sub(s.lastGC) < time.Minute {
		return
	}
	s.lastGC = now
	for k, e := range s.m {
		if now.After(e.expires) {
			delete(s.m, k)
		}
	}
}

func abs(v int) int {
	if v < 0 {
		return -v
	}
	return v
}
