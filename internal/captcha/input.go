// input.go 字符输入类验证：字符识别与算术题，答案由用户填写后提交。
//
// 与点选/滑块的区别在于验证因子是「读出并输入」：字符题要求整行 OCR，
// 算术题要求理解算式，两者都配合旋转、错位与干扰线，脚本需要额外识别成本。
package captcha

import (
	"image"
	"strconv"
	"strings"
	"sync"
	"time"
)

// 输入类模式（与 model.CaptchaMode* 对齐）。
const (
	InputKindChars = "chars"
	InputKindMath  = "math"
)

// InputStore 是并发安全的输入类验证存储。
type InputStore struct {
	mu     sync.Mutex
	m      map[string]*inputEntry
	ttl    time.Duration
	maxTry int
	lastGC time.Time
}

type inputEntry struct {
	answer  string
	fold    bool
	issued  time.Time
	expires time.Time
	tries   int
	ref     string
	bind    string
}

// InputChallenge 是一次下发的输入类挑战。
type InputChallenge struct {
	ID        string `json:"input_id"`
	Image     string `json:"image"`
	Prompt    string `json:"prompt"`
	Length    int    `json:"length"`
	Width     int    `json:"width"`
	Height    int    `json:"height"`
	ExpiresIn int    `json:"expires_in"`
}

// NewInputStore 创建输入类存储。
func NewInputStore(ttl time.Duration, maxTry int) *InputStore {
	if ttl <= 0 {
		ttl = 5 * time.Minute
	}
	if maxTry <= 0 {
		maxTry = 5
	}
	return &InputStore{m: make(map[string]*inputEntry), ttl: ttl, maxTry: maxTry}
}

// NewCharsBound 生成字符识别题：4-5 位，大小写按不敏感校验。
func (s *InputStore) NewCharsBound(ref, bind string, bg ...*image.RGBA) (*InputChallenge, error) {
	rng := randSource()
	n := 4 + rng.Intn(2)
	var b strings.Builder
	for i := 0; i < n; i++ {
		b.WriteRune(inputChars[rng.Intn(len(inputChars))])
	}
	text := b.String()
	r, err := renderInput(rng, text, bg...)
	if err != nil {
		return nil, err
	}
	id, err := s.store(ref, bind, strings.ToLower(text), true)
	if err != nil {
		return nil, err
	}
	return &InputChallenge{
		ID:        id,
		Image:     r.image,
		Prompt:    "请输入图中的字符，不区分大小写",
		Length:    len([]rune(text)),
		Width:     r.width,
		Height:    r.height,
		ExpiresIn: int(s.ttl.Seconds()),
	}, nil
}

// NewMathBound 生成算术题：两位数以内加减乘，结果保证非负且为整数。
func (s *InputStore) NewMathBound(ref, bind string, bg ...*image.RGBA) (*InputChallenge, error) {
	rng := randSource()
	a := 2 + rng.Intn(18)
	b := 2 + rng.Intn(18)
	var expr string
	var answer int
	switch rng.Intn(3) {
	case 0:
		expr = strconv.Itoa(a) + "+" + strconv.Itoa(b)
		answer = a + b
	case 1:
		if a < b {
			a, b = b, a
		}
		expr = strconv.Itoa(a) + "-" + strconv.Itoa(b)
		answer = a - b
	default:
		a = 2 + rng.Intn(8)
		b = 2 + rng.Intn(8)
		expr = strconv.Itoa(a) + "×" + strconv.Itoa(b)
		answer = a * b
	}
	r, err := renderInput(rng, expr+"=?", bg...)
	if err != nil {
		return nil, err
	}
	id, err := s.store(ref, bind, strconv.Itoa(answer), false)
	if err != nil {
		return nil, err
	}
	return &InputChallenge{
		ID:        id,
		Image:     r.image,
		Prompt:    "请计算图中的算式并填写结果",
		Length:    len(strconv.Itoa(answer)),
		Width:     r.width,
		Height:    r.height,
		ExpiresIn: int(s.ttl.Seconds()),
	}, nil
}

func (s *InputStore) store(ref, bind, answer string, fold bool) (string, error) {
	id, err := randomHex(16)
	if err != nil {
		return "", err
	}
	now := time.Now()
	s.mu.Lock()
	s.gcLocked(now)
	s.m[id] = &inputEntry{answer: answer, fold: fold, issued: now, expires: now.Add(s.ttl), ref: ref, bind: bind}
	s.mu.Unlock()
	return id, nil
}

// Ref 返回挑战绑定的业务引用串。
func (s *InputStore) Ref(id string) string {
	s.mu.Lock()
	defer s.mu.Unlock()
	if e := s.m[id]; e != nil {
		return e.ref
	}
	return ""
}

// VerifyInputBound 校验用户填写的答案。
func (s *InputStore) VerifyInputBound(id, value, bind string) (bool, string, int) {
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
	bindOK := e.bind == "" || bind == "" || e.bind == bind
	if !bindOK {
		return false, "context", 0
	}
	// 读题需要时间，1.2 秒内提交基本可以判定是脚本。
	if now.Sub(e.issued) < 1200*time.Millisecond {
		return false, "too_fast", 0
	}

	got := strings.TrimSpace(value)
	got = strings.ReplaceAll(got, " ", "")
	if e.fold {
		got = strings.ToLower(got)
	}
	if got != e.answer {
		e.tries++
		if e.tries >= s.maxTry {
			delete(s.m, id)
		}
		return false, "mismatch", 0
	}
	return true, "ok", 0
}

// Consume 原子消费挑战：只有真正删除成功的调用方返回 true，
// 并发提交同一挑战时仅第一个请求能换取凭证。
func (s *InputStore) Consume(id string) bool {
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
func (s *InputStore) Len() int {
	s.mu.Lock()
	defer s.mu.Unlock()
	return len(s.m)
}

func (s *InputStore) gcLocked(now time.Time) {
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
