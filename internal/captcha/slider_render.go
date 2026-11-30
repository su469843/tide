// slider_render.go 固盾云自研滑块渲染器。
//
// 不使用任何第三方图片素材：每道题的底图、异形拼图块、缺口全部由程序随机生成，
// 因此不存在「素材指纹」可被离线比对，也不依赖 go-captcha 的 tiles/images 资源包。
//
// 与开源实现的关键差异：
//  1. 拼图块是随机异形（圆角方形 + 单侧圆形凸台，凸台位置/半径每题随机），而非固定方块；
//  2. 每道题给拼图块一个随机的初始旋转角，前端需在平移的同时把它转正（双因子）；
//  3. 缺口由同一形状蒙版在底图上压暗得到，保证形状严格一致，不靠预先切好的图。
package captcha

import (
	"bytes"
	"encoding/base64"
	"image"
	"image/color"
	"image/jpeg"
	"image/png"
	"math"
	"math/rand"
)

const (
	sliderImgW = 300
	sliderImgH = 220

	pieceMinSize = 42
	pieceMaxSize = 52

	// 初始旋转角的绝对值范围：太小看不出要转，太大转不完。
	rotateMinAbs = 24.0
	rotateMaxAbs = 68.0
)

// slideRender 是一次自研渲染的产物，坐标为底图像素坐标。
type slideRender struct {
	master string // data:image/png;base64,... 含缺口的底图
	thumb  string // data:image/png;base64,... 异形拼图块（透明背景）
	x      int    // 缺口左上角 X（答案）
	y      int    // 缺口左上角 Y
	w      int    // 拼图块包围盒宽
	h      int    // 拼图块包围盒高
	startX int    // 拼图块初始 X（起点，与答案不同）
	rotate float64
}

// shapeGeom 描述异形拼图块的几何：圆角方形主体 + 可选圆形凸台。
type shapeGeom struct {
	w, h   int
	bx, by int // 主体左上角
	bs     int // 主体边长
	rc     int // 圆角半径
	tx, ty int // 凸台圆心
	tr     int // 凸台半径（0 表示无凸台）
}

func (g shapeGeom) inside(px, py float64) bool {
	half := float64(g.bs) / 2
	cx := float64(g.bx) + half
	cy := float64(g.by) + half
	dx := math.Abs(px - cx)
	dy := math.Abs(py - cy)
	if dx > half || dy > half {
		// 落点在主体外，只可能是凸台区域。
		if g.tr <= 0 {
			return false
		}
		return math.Hypot(px-float64(g.tx), py-float64(g.ty)) <= float64(g.tr)
	}
	if g.rc > 0 && dx > half-float64(g.rc) && dy > half-float64(g.rc) {
		ex := dx - (half - float64(g.rc))
		ey := dy - (half - float64(g.rc))
		return math.Hypot(ex, ey) <= float64(g.rc)
	}
	return true
}

// renderSlide 生成一道滑块题：底图 + 异形块 + 缺口位置 + 初始旋转角。
func renderSlide(rng *rand.Rand) (*slideRender, error) {
	return renderSlideWithBackdrops(rng, nil)
}

// renderSlideWithBackdrops 优先使用账号上传的滑块素材，没有素材时回退程序化底图。
func renderSlideWithBackdrops(rng *rand.Rand, backdrops []*image.RGBA) (*slideRender, error) {
	bs := pieceMinSize + rng.Intn(pieceMaxSize-pieceMinSize+1)
	rc := 6 + rng.Intn(6)

	tr := bs/5 + rng.Intn(3)
	pad := tr + 2
	w := bs + pad*2
	h := bs + pad*2
	if w > sliderImgW-40 || h > sliderImgH-40 {
		pad = 6
		w, h = bs+pad*2, bs+pad*2
		tr = 0
	}

	g := shapeGeom{w: w, h: h, bx: pad, by: pad, bs: bs, rc: rc, tr: tr}
	if tr > 0 {
		// 凸台贴在随机一边，并沿该边随机偏移，保证每题形状都不同。
		offset := rng.Intn(bs/3) - bs/6
		switch rng.Intn(4) {
		case 0: // 上
			g.tx, g.ty = pad+bs/2+offset, pad
		case 1: // 下
			g.tx, g.ty = pad+bs/2+offset, pad+bs
		case 2: // 左
			g.tx, g.ty = pad, pad+bs/2+offset
		default: // 右
			g.tx, g.ty = pad+bs, pad+bs/2+offset
		}
	}

	bg := sliderCanvas(rng, backdrops)
	mask := buildMask(g)

	// 缺口位置：靠右半区随机，纵向随机，避开边界。
	maxX := sliderImgW - w - 10
	minX := sliderImgW/2 - 20
	if minX < 10 {
		minX = 10
	}
	x := minX + rng.Intn(max(1, maxX-minX+1))
	y := 10 + rng.Intn(max(1, sliderImgH-h-20))

	// 拼图块初始位置设在左侧，避免与缺口重叠导致「直接就是答案」。
	startMax := x - w - 12
	if startMax < 8 {
		startMax = 8
	}
	startX := 8 + rng.Intn(max(1, startMax-8+1))

	master := carveGap(bg, mask, x, y)
	thumb := cutPiece(bg, mask, x, y)

	masterURL, err := jpegDataURL(master)
	if err != nil {
		return nil, err
	}
	thumbURL, err := pngDataURL(thumb)
	if err != nil {
		return nil, err
	}

	angle := rotateMinAbs + rng.Float64()*(rotateMaxAbs-rotateMinAbs)
	if rng.Intn(2) == 0 {
		angle = -angle
	}

	return &slideRender{
		master: masterURL, thumb: thumbURL,
		x: x, y: y, w: w, h: h, startX: startX, rotate: angle,
	}, nil
}

// sliderCanvas 选择滑块底图：有滑块素材就压缩对比度后使用，否则程序化绘制。
func sliderCanvas(rng *rand.Rand, backdrops []*image.RGBA) *image.RGBA {
	if src := pickBackdrop(rng, backdrops); src != nil {
		if img := fitBackdropCover(src, sliderImgW, sliderImgH); img != nil {
			softLighten(img, rng)
			return img
		}
	}
	return renderBackground(rng)
}

// buildMask 用 3x3 超采样生成抗锯齿蒙版，蒙版尺寸与拼图块包围盒一致。
func buildMask(g shapeGeom) *image.Alpha {
	m := image.NewAlpha(image.Rect(0, 0, g.w, g.h))
	const ss = 3
	const step = 1.0 / ss
	for py := 0; py < g.h; py++ {
		row := py * m.Stride
		for px := 0; px < g.w; px++ {
			hits := 0
			for sy := 0; sy < ss; sy++ {
				for sx := 0; sx < ss; sx++ {
					if g.inside(float64(px)+step*float64(sx)+step/2, float64(py)+step*float64(sy)+step/2) {
						hits++
					}
				}
			}
			m.Pix[row+px] = uint8(hits * 255 / (ss * ss))
		}
	}
	return m
}

// cutPiece 按蒙版从底图裁出拼图块，并给边缘加一圈暗描边，避免块与底图混在一起。
func cutPiece(bg *image.RGBA, mask *image.Alpha, ox, oy int) *image.RGBA {
	w, h := mask.Rect.Dx(), mask.Rect.Dy()
	out := image.NewRGBA(image.Rect(0, 0, w, h))
	for y := 0; y < h; y++ {
		maskRow := y * mask.Stride
		outRow := y * out.Stride
		for x := 0; x < w; x++ {
			a := mask.Pix[maskRow+x]
			if a == 0 {
				continue
			}
			src := bg.PixOffset(ox+x, oy+y)
			c := color.RGBA{R: bg.Pix[src], G: bg.Pix[src+1], B: bg.Pix[src+2], A: bg.Pix[src+3]}
			if a < 255 {
				// 边缘按覆盖率做一次简单的背景混色，保证缩小显示时不出锯齿黑边。
				c = color.RGBA{
					R: uint8((uint32(c.R)*uint32(a) + 255*uint32(255-a)) / 255),
					G: uint8((uint32(c.G)*uint32(a) + 255*uint32(255-a)) / 255),
					B: uint8((uint32(c.B)*uint32(a) + 255*uint32(255-a)) / 255),
					A: a,
				}
			}
			if isRim(mask, x, y) {
				c = shade(c, 0.72)
			}
			c.A = a
			dst := outRow + x*4
			out.Pix[dst] = c.R
			out.Pix[dst+1] = c.G
			out.Pix[dst+2] = c.B
			out.Pix[dst+3] = c.A
		}
	}
	return out
}

// carveGap 在底图上把蒙版区域压暗，并在内缘加一圈高光，形成「缺口」。
func carveGap(bg *image.RGBA, mask *image.Alpha, ox, oy int) *image.RGBA {
	w, h := mask.Rect.Dx(), mask.Rect.Dy()
	out := image.NewRGBA(bg.Bounds())
	copy(out.Pix, bg.Pix)
	for y := 0; y < h; y++ {
		maskRow := y * mask.Stride
		for x := 0; x < w; x++ {
			if mask.Pix[maskRow+x] == 0 {
				continue
			}
			px, py := ox+x, oy+y
			if px < 0 || py < 0 || px >= out.Rect.Dx() || py >= out.Rect.Dy() {
				continue
			}
			i := out.PixOffset(px, py)
			c := color.RGBA{R: out.Pix[i], G: out.Pix[i+1], B: out.Pix[i+2], A: out.Pix[i+3]}
			if isRim(mask, x, y) {
				c = tint(c, 0.35)
			} else {
				c = shade(c, 0.34)
			}
			out.Pix[i] = c.R
			out.Pix[i+1] = c.G
			out.Pix[i+2] = c.B
			out.Pix[i+3] = c.A
		}
	}
	return out
}

// isRim 判断蒙版内某点是否贴着边界（用于描边）。
func isRim(mask *image.Alpha, x, y int) bool {
	if mask.Pix[y*mask.Stride+x] < 200 {
		return false
	}
	w, h := mask.Rect.Dx(), mask.Rect.Dy()
	for _, d := range [4][2]int{{1, 0}, {-1, 0}, {0, 1}, {0, -1}} {
		nx, ny := x+d[0], y+d[1]
		if nx < 0 || ny < 0 || nx >= w || ny >= h {
			return true
		}
		if mask.Pix[ny*mask.Stride+nx] < 90 {
			return true
		}
	}
	return false
}

func shade(c color.RGBA, k float64) color.RGBA {
	return color.RGBA{R: uint8(float64(c.R) * k), G: uint8(float64(c.G) * k), B: uint8(float64(c.B) * k), A: c.A}
}

// tint 向白色提亮，k 越大越亮。
func tint(c color.RGBA, k float64) color.RGBA {
	lerp := func(v uint8) uint8 { return uint8(float64(v) + (255-float64(v))*k) }
	return color.RGBA{R: lerp(c.R), G: lerp(c.G), B: lerp(c.B), A: c.A}
}

var sliderPalettes = [][3]color.RGBA{
	{{R: 32, G: 62, B: 122, A: 255}, {R: 96, G: 176, B: 220, A: 255}, {R: 255, G: 214, B: 122, A: 255}},
	{{R: 46, G: 30, B: 78, A: 255}, {R: 196, G: 108, B: 168, A: 255}, {R: 126, G: 226, B: 208, A: 255}},
	{{R: 18, G: 64, B: 52, A: 255}, {R: 118, G: 190, B: 132, A: 255}, {R: 246, G: 232, B: 160, A: 255}},
	{{R: 70, G: 44, B: 30, A: 255}, {R: 214, G: 146, B: 96, A: 255}, {R: 150, G: 206, B: 230, A: 255}},
	{{R: 24, G: 34, B: 56, A: 255}, {R: 74, G: 122, B: 200, A: 255}, {R: 236, G: 168, B: 190, A: 255}},
	{{R: 28, G: 22, B: 44, A: 255}, {R: 94, G: 74, B: 168, A: 255}, {R: 244, G: 196, B: 120, A: 255}},
	{{R: 12, G: 44, B: 44, A: 255}, {R: 62, G: 158, B: 148, A: 255}, {R: 210, G: 236, B: 196, A: 255}},
	{{R: 58, G: 26, B: 34, A: 255}, {R: 178, G: 74, B: 84, A: 255}, {R: 246, G: 202, B: 150, A: 255}},
	{{R: 20, G: 28, B: 40, A: 255}, {R: 66, G: 96, B: 128, A: 255}, {R: 168, G: 214, B: 226, A: 255}},
	{{R: 42, G: 40, B: 20, A: 255}, {R: 164, G: 158, B: 68, A: 255}, {R: 236, G: 226, B: 190, A: 255}},
	{{R: 30, G: 18, B: 52, A: 255}, {R: 140, G: 92, B: 196, A: 255}, {R: 240, G: 176, B: 214, A: 255}},
	{{R: 16, G: 34, B: 30, A: 255}, {R: 88, G: 148, B: 116, A: 255}, {R: 232, G: 220, B: 148, A: 255}},
	{{R: 34, G: 30, B: 34, A: 255}, {R: 120, G: 108, B: 116, A: 255}, {R: 226, G: 214, B: 200, A: 255}},
}

// renderBackground 程序化绘制底图：渐变 + 色块 + 斜纹 + 噪点。
// 完全不读磁盘素材，每道题的构图都不同。
func renderBackground(rng *rand.Rand) *image.RGBA {
	pal := sliderPalettes[rng.Intn(len(sliderPalettes))]
	img := image.NewRGBA(image.Rect(0, 0, sliderImgW, sliderImgH))

	for y := 0; y < sliderImgH; y++ {
		t := float64(y) / float64(sliderImgH-1)
		// 叠加一点横向偏移，做成斜向渐变。
		t = math.Min(1, math.Max(0, t*0.85+0.075))
		c := color.RGBA{
			R: uint8(float64(pal[0].R) + (float64(pal[1].R)-float64(pal[0].R))*t),
			G: uint8(float64(pal[0].G) + (float64(pal[1].G)-float64(pal[0].G))*t),
			B: uint8(float64(pal[0].B) + (float64(pal[1].B)-float64(pal[0].B))*t),
			A: 255,
		}
		row := y * img.Stride
		for x := 0; x < sliderImgW; x++ {
			i := row + x*4
			img.Pix[i] = c.R
			img.Pix[i+1] = c.G
			img.Pix[i+2] = c.B
			img.Pix[i+3] = c.A
		}
	}

	// 五种构图画法轮换，让滑块与点选都有足够的底图变化。
	switch rng.Intn(5) {
	case 0: // 色块 + 斜纹
		blobs := 5 + rng.Intn(4)
		for i := 0; i < blobs; i++ {
			cx := rng.Float64() * sliderImgW
			cy := rng.Float64() * sliderImgH
			r := 26 + rng.Float64()*70
			ac := pal[2]
			if rng.Intn(3) == 0 {
				ac = pal[0]
			}
			drawSoftCircle(img, cx, cy, r, ac, 0.06+rng.Float64()*0.12)
		}
		for i := 0; i < 3+rng.Intn(3); i++ {
			off := rng.Float64() * float64(sliderImgW)
			width := 0.6 + rng.Float64()*1.6
			alpha := 0.05 + rng.Float64()*0.06
			for y := 0; y < sliderImgH; y++ {
				x := off + float64(y)*0.55
				for d := 0.0; d < width; d += 0.5 {
					xi := int(x + d)
					if xi >= 0 && xi < sliderImgW {
						blendPixel(img, xi, y, pal[2], alpha)
					}
				}
			}
		}
	case 1: // 光斑：大小不一的亮点堆叠，接近浅景深照片
		for i := 0; i < 26+rng.Intn(18); i++ {
			cx := rng.Float64() * sliderImgW
			cy := rng.Float64() * sliderImgH
			r := 6 + rng.Float64()*34
			ac := pal[2]
			if rng.Intn(2) == 0 {
				ac = tint(pal[1], 0.35)
			}
			drawSoftCircle(img, cx, cy, r, ac, 0.04+rng.Float64()*0.1)
		}
	case 2: // 波浪：正弦色带，边界柔和
		amp := 8 + rng.Float64()*14
		freq := 0.03 + rng.Float64()*0.04
		phase := rng.Float64() * 6.28
		for y := 0; y < sliderImgH; y++ {
			for x := 0; x < sliderImgW; x++ {
				v := math.Sin(float64(x)*freq+phase) * amp
				d := math.Abs(float64(y) - (float64(sliderImgH)/2 + v))
				a := math.Max(0, 0.16-d/float64(sliderImgH))
				if a > 0 {
					blendPixel(img, x, y, pal[2], a)
				}
			}
		}
	case 3: // 斜网格：细线交叉，纹理感强
		step := 18 + rng.Intn(10)
		alpha := 0.05 + rng.Float64()*0.05
		for y := 0; y < sliderImgH; y++ {
			for x := 0; x < sliderImgW; x++ {
				if (x+y)%step == 0 || (x-y+sliderImgH)%step == 0 {
					blendPixel(img, x, y, pal[2], alpha)
				}
			}
		}
	default: // 极光：大范围斜向扫光
		for i := 0; i < 4+rng.Intn(3); i++ {
			cx := rng.Float64() * sliderImgW
			cy := rng.Float64() * sliderImgH
			r := 80 + rng.Float64()*90
			ac := pal[2]
			if rng.Intn(2) == 0 {
				ac = pal[1]
			}
			drawSoftCircle(img, cx, cy, r, ac, 0.05+rng.Float64()*0.07)
		}
		for y := 0; y < sliderImgH; y++ {
			base := float64(y)*0.8 + rng.Float64()*0.6
			for d := -3; d <= 3; d++ {
				xi := int(base) + d*9
				if xi >= 0 && xi < sliderImgW {
					blendPixel(img, xi, y, tint(pal[2], 0.2), 0.05)
				}
			}
		}
	}

	// 轻微噪点，避免大面积纯色便于压缩分析。
	for y := 0; y < sliderImgH; y++ {
		row := y * img.Stride
		for x := 0; x < sliderImgW; x++ {
			i := row + x*4
			n := rng.Intn(5) - 2
			img.Pix[i] = clamp8(int(img.Pix[i]) + n)
			img.Pix[i+1] = clamp8(int(img.Pix[i+1]) + n)
			img.Pix[i+2] = clamp8(int(img.Pix[i+2]) + n)
		}
	}
	return img
}

func drawSoftCircle(img *image.RGBA, cx, cy, r float64, c color.RGBA, alpha float64) {
	x0, x1 := int(cx-r), int(cx+r)
	y0, y1 := int(cy-r), int(cy+r)
	for y := y0; y <= y1; y++ {
		if y < 0 || y >= sliderImgH {
			continue
		}
		for x := x0; x <= x1; x++ {
			if x < 0 || x >= sliderImgW {
				continue
			}
			d := math.Hypot(float64(x)-cx, float64(y)-cy)
			if d > r {
				continue
			}
			// 边缘羽化，中心最实。
			fall := 1 - d/r
			blendPixel(img, x, y, c, alpha*fall)
		}
	}
}

func blendPixel(img *image.RGBA, x, y int, c color.RGBA, alpha float64) {
	if alpha <= 0 {
		return
	}
	if alpha > 1 {
		alpha = 1
	}
	i := img.PixOffset(x, y)
	img.Pix[i] = uint8(float64(img.Pix[i])*(1-alpha) + float64(c.R)*alpha)
	img.Pix[i+1] = uint8(float64(img.Pix[i+1])*(1-alpha) + float64(c.G)*alpha)
	img.Pix[i+2] = uint8(float64(img.Pix[i+2])*(1-alpha) + float64(c.B)*alpha)
	img.Pix[i+3] = 255
}

func clamp8(v int) uint8 {
	if v < 0 {
		return 0
	}
	if v > 255 {
		return 255
	}
	return uint8(v)
}

// jpegDataURL 底图没有透明通道，用 JPEG 压缩把单题负载控制在 20KB 以内。
func jpegDataURL(img image.Image) (string, error) {
	var buf bytes.Buffer
	if err := jpeg.Encode(&buf, img, &jpeg.Options{Quality: 74}); err != nil {
		return "", err
	}
	return "data:image/jpeg;base64," + base64.StdEncoding.EncodeToString(buf.Bytes()), nil
}

func pngDataURL(img image.Image) (string, error) {
	var buf bytes.Buffer
	enc := png.Encoder{CompressionLevel: png.BestSpeed}
	if err := enc.Encode(&buf, img); err != nil {
		return "", err
	}
	return "data:image/png;base64," + base64.StdEncoding.EncodeToString(buf.Bytes()), nil
}

func max(a, b int) int {
	if a > b {
		return a
	}
	return b
}
