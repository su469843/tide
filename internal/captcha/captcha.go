// Package captcha 提供自托管图形验证码：进程内一次性挑战 + 依赖极少的 PNG 渲染。
//
// 设计目标：不引入外部验证码服务，登录/注册等公开接口可在无第三方 Key 的情况下
// 获得基础的人机校验能力。验证码为一次性、带 TTL 与最大尝试次数，避免被暴力枚举。
package captcha

import (
	"bytes"
	"crypto/rand"
	"crypto/subtle"
	"encoding/base64"
	"encoding/hex"
	"image"
	"image/color"
	"image/png"
	"math"
	"math/big"
	"strings"
	"sync"
	"time"

	"golang.org/x/image/font"
	"golang.org/x/image/font/basicfont"
	"golang.org/x/image/math/fixed"
)

// charset 去除了易混淆字符（0/O、1/I），降低用户输入歧义。
const charset = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"

type entry struct {
	code    string
	expires time.Time
	tries   int
}

// Store 是并发安全的验证码存储。每个挑战为一次性，校验成功或被消费后即失效。
type Store struct {
	mu     sync.Mutex
	m      map[string]*entry
	length int
	ttl    time.Duration
	maxTry int
	lastGC time.Time
}

// Challenge 是一次下发给前端的验证码。
type Challenge struct {
	ID        string `json:"captcha_id"`
	Image     string `json:"image"` // data:image/png;base64,...
	ExpiresIn int    `json:"expires_in"`
}

// NewStore 创建验证码存储。length 为字符数（默认 4），ttl 为有效期（默认 5 分钟），
// maxTry 为单个挑战允许的错误次数（默认 5）。
func NewStore(length int, ttl time.Duration, maxTry int) *Store {
	if length < 3 || length > 8 {
		length = 4
	}
	if ttl <= 0 {
		ttl = 5 * time.Minute
	}
	if maxTry <= 0 {
		maxTry = 5
	}
	return &Store{m: make(map[string]*entry), length: length, ttl: ttl, maxTry: maxTry}
}

// New 生成一个新的验证码挑战（随机码 + 渲染 PNG）。
func (s *Store) New() (*Challenge, error) {
	id, err := randomHex(16)
	if err != nil {
		return nil, err
	}
	code, err := s.randomCode()
	if err != nil {
		return nil, err
	}
	pngBytes, err := render(code)
	if err != nil {
		return nil, err
	}

	now := time.Now()
	s.mu.Lock()
	s.gcLocked(now)
	s.m[id] = &entry{code: code, expires: now.Add(s.ttl)}
	s.mu.Unlock()

	return &Challenge{
		ID:        id,
		Image:     "data:image/png;base64," + base64.StdEncoding.EncodeToString(pngBytes),
		ExpiresIn: int(s.ttl.Seconds()),
	}, nil
}

// Verify 校验并消费一个挑战。无论成功与否都会累积错误次数，超限或成功后立即销毁。
func (s *Store) Verify(id, answer string) bool {
	answer = normalize(answer)
	if id == "" || answer == "" {
		return false
	}
	now := time.Now()
	s.mu.Lock()
	defer s.mu.Unlock()
	s.gcLocked(now)
	e := s.m[id]
	if e == nil {
		return false
	}
	if now.After(e.expires) {
		delete(s.m, id)
		return false
	}
	if subtle.ConstantTimeCompare([]byte(e.code), []byte(answer)) == 1 {
		delete(s.m, id)
		return true
	}
	e.tries++
	if e.tries >= s.maxTry {
		delete(s.m, id)
	}
	return false
}

// Len 返回当前未消费的挑战数量（用于测试与内存观测）。
func (s *Store) Len() int {
	s.mu.Lock()
	defer s.mu.Unlock()
	return len(s.m)
}

func (s *Store) randomCode() (string, error) {
	b := make([]byte, s.length)
	for i := range b {
		n, err := rand.Int(rand.Reader, bigInt(len(charset)))
		if err != nil {
			return "", err
		}
		b[i] = charset[n.Int64()]
	}
	return string(b), nil
}

func (s *Store) gcLocked(now time.Time) {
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

// normalize 统一大小写并去除空白，兼容用户输入中的空格。
func normalize(v string) string {
	v = strings.ToUpper(strings.TrimSpace(v))
	return strings.ReplaceAll(v, " ", "")
}

func randomHex(n int) (string, error) {
	b := make([]byte, n)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	return hex.EncodeToString(b), nil
}

// render 将验证码渲染为带噪点、线条与波浪形变的 PNG。
func render(code string) ([]byte, error) {
	const (
		glyphStep = 15
		baseH     = 20
		scale     = 3
	)
	baseW := glyphStep*len(code) + 10
	base := image.NewRGBA(image.Rect(0, 0, baseW, baseH))

	bg := lightColor()
	fill(base, bg)

	phase := randFloat() * math.Pi * 2
	for i, ch := range code {
		col := darkColor()
		x := 6 + i*glyphStep + randRange(-2, 2)
		yTop := randRange(1, 4)
		d := &font.Drawer{
			Dst:  base,
			Src:  image.NewUniform(col),
			Face: basicfont.Face7x13,
			Dot:  fixed.P(x, yTop+basicfont.Face7x13.Ascent),
		}
		d.DrawString(string(ch))
	}

	// 放大并施加正弦横向形变，破坏简单的模板匹配。
	imgW, imgH := baseW*scale, baseH*scale
	out := image.NewRGBA(image.Rect(0, 0, imgW, imgH))
	for dy := 0; dy < imgH; dy++ {
		shiftX := 0.7 * math.Sin(2*math.Pi*float64(dy)/float64(imgH)+phase)
		shiftY := 0.35 * math.Sin(2*math.Pi*float64(dy)/float64(imgH)+phase*1.7)
		for dx := 0; dx < imgW; dx++ {
			sx := int(float64(dx)/float64(scale) - shiftX)
			sy := int(float64(dy)/float64(scale) - shiftY)
			if sx < 0 || sy < 0 || sx >= baseW || sy >= baseH {
				out.SetRGBA(dx, dy, bg)
				continue
			}
			out.SetRGBA(dx, dy, base.RGBAAt(sx, sy))
		}
	}

	// 前景噪点与干扰线（保持稀疏、低对比，避免遮挡字符）。
	for i := 0; i < imgW*imgH/130; i++ {
		setPx(out, randRange(0, imgW-1), randRange(0, imgH-1), noiseColor())
	}
	for i := 0; i < 4; i++ {
		c := noiseColor()
		x0 := randRange(0, imgW-1)
		y0 := randRange(0, imgH-1)
		line(out, x0, y0, x0+randRange(-40, 40), y0+randRange(-14, 14), c)
	}

	var buf bytes.Buffer
	if err := png.Encode(&buf, out); err != nil {
		return nil, err
	}
	return buf.Bytes(), nil
}

func fill(img *image.RGBA, c color.RGBA) {
	b := img.Bounds()
	for y := b.Min.Y; y < b.Max.Y; y++ {
		for x := b.Min.X; x < b.Max.X; x++ {
			img.SetRGBA(x, y, c)
		}
	}
}

func setPx(img *image.RGBA, x, y int, c color.RGBA) {
	if x < 0 || y < 0 || x >= img.Bounds().Dx() || y >= img.Bounds().Dy() {
		return
	}
	img.SetRGBA(x, y, c)
}

// line 使用 Bresenham 算法绘制线段。
func line(img *image.RGBA, x0, y0, x1, y1 int, c color.RGBA) {
	dx := absInt(x1 - x0)
	dy := -absInt(y1 - y0)
	sx := -1
	if x0 < x1 {
		sx = 1
	}
	sy := -1
	if y0 < y1 {
		sy = 1
	}
	err := dx + dy
	for {
		setPx(img, x0, y0, c)
		if x0 == x1 && y0 == y1 {
			break
		}
		e2 := 2 * err
		if e2 >= dy {
			err += dy
			x0 += sx
		}
		if e2 <= dx {
			err += dx
			y0 += sy
		}
	}
}

func absInt(v int) int {
	if v < 0 {
		return -v
	}
	return v
}

func lightColor() color.RGBA {
	return color.RGBA{
		R: uint8(randRange(235, 250)),
		G: uint8(randRange(235, 250)),
		B: uint8(randRange(235, 250)),
		A: 255,
	}
}

func darkColor() color.RGBA {
	palette := []color.RGBA{
		{0x1d, 0x4e, 0xd8, 0xff},
		{0x7a, 0x1f, 0xa2, 0xff},
		{0x0f, 0x76, 0x6e, 0xff},
		{0xb4, 0x2f, 0x1e, 0xff},
		{0x1a, 0x37, 0x5c, 0xff},
	}
	return palette[randRange(0, len(palette)-1)]
}

func noiseColor() color.RGBA {
	return color.RGBA{
		R: uint8(randRange(150, 205)),
		G: uint8(randRange(150, 205)),
		B: uint8(randRange(150, 205)),
		A: 255,
	}
}

func randRange(min, max int) int {
	if max <= min {
		return min
	}
	n, err := rand.Int(rand.Reader, bigInt(max-min+1))
	if err != nil {
		return min
	}
	return min + int(n.Int64())
}

func randFloat() float64 {
	n, err := rand.Int(rand.Reader, big.NewInt(1_000_000))
	if err != nil {
		return 0
	}
	return float64(n.Int64()) / 1_000_000
}

func bigInt(n int) *big.Int { return big.NewInt(int64(n)) }
