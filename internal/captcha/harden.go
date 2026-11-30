// harden.go 收集对抗自动识别与 OCR 的通用手段：重影、虚影水印、局部扭曲与
// 穿越字形的干扰曲线。这些处理只压低下机器的置信度，人眼仍然能读。
package captcha

import (
	"image"
	"image/color"
	"math"
	"math/rand"

	"github.com/golang/freetype"
	"github.com/golang/freetype/truetype"
	"golang.org/x/image/draw"
	"golang.org/x/image/font"
	"golang.org/x/image/math/f64"
)

// watermarkTexts 是底纹水印文案，取产品名与短词，避免与题目字符混淆。
var watermarkTexts = []string{"安全验证", "GUDUNYUN", "HUMAN CHECK", "固盾云", "行为验证"}

// drawGlyphHard 画一个字并叠加低透明度重影。
// 重影让笔画边缘出现断口与双线，OCR 的切分与模板匹配会明显退化，
// 偏移量控制在 3px 内，不影响人工辨认与点击命中。
func drawGlyphHard(dst *image.RGBA, f *truetype.Font, g textGlyph, c color.RGBA, rng *rand.Rand, ghosts int) {
	// 假阴影：字形右下方叠一层错位灰影，OCR 的轮廓与投影会多出一条边，
	// 人眼仍把灰影当作背景噪声。
	shadow := g
	shadow.x += 2.6 + rng.Float64()*2.2
	shadow.y += 2.4 + rng.Float64()*2.0
	shadow.size += 0.8 + rng.Float64()*1.2
	shadow.angle += (rng.Float64()*2 - 1) * 2.5
	drawTextGlyph(dst, f, shadow, color.RGBA{R: 72, G: 78, B: 92, A: uint8(38 + rng.Intn(28))})

	for i := 0; i < ghosts; i++ {
		gc := c
		gc.A = uint8(60 + rng.Intn(50))
		dx := (rng.Float64()*2 - 1) * 2.6
		dy := (rng.Float64()*2 - 1) * 2.6
		gg := g
		gg.x += dx
		gg.y += dy
		gg.angle += (rng.Float64()*2 - 1) * 3
		gg.size += (rng.Float64()*2 - 1) * 1.2
		drawTextGlyph(dst, f, gg, gc)
	}
	drawTextGlyph(dst, f, g, c)
}

// warpCanvas 对整幅画布做轻微正弦位移，模拟拍摄抖动。
// 位移按列变化，横向笔画会被拉成波纹，OCR 的二值化与投影切分会失准。
func warpCanvas(img *image.RGBA, rng *rand.Rand, amp float64) {
	if amp <= 0 {
		return
	}
	b := img.Bounds()
	src := image.NewRGBA(b)
	draw.Draw(src, b, img, b.Min, draw.Src)
	freq := 0.035 + rng.Float64()*0.05
	phase := rng.Float64() * math.Pi * 2
	phaseY := rng.Float64() * math.Pi * 2
	w, h := b.Dx(), b.Dy()
	// 横向偏移只与 x 有关，纵向偏移只与 y 有关，先算成表避免逐像素求三角函数。
	dxOfY := make([]int, h)
	for y := 0; y < h; y++ {
		dxOfY[y] = int(math.Round(amp * 0.6 * math.Sin(float64(b.Min.Y+y)*freq*1.3+phaseY)))
	}
	dyOfX := make([]int, w)
	for x := 0; x < w; x++ {
		dyOfX[x] = int(math.Round(amp * math.Sin(float64(b.Min.X+x)*freq+phase)))
	}
	for y := b.Min.Y; y < b.Max.Y; y++ {
		row := y * img.Stride
		dx := dxOfY[y-b.Min.Y]
		for x := b.Min.X; x < b.Max.X; x++ {
			sx := x - dx
			sy := y - dyOfX[x-b.Min.X]
			if sx < b.Min.X || sx >= b.Max.X || sy < b.Min.Y || sy >= b.Max.Y {
				continue
			}
			si := sy*src.Stride + sx*4
			di := row + x*4
			img.Pix[di] = src.Pix[si]
			img.Pix[di+1] = src.Pix[si+1]
			img.Pix[di+2] = src.Pix[si+2]
			img.Pix[di+3] = src.Pix[si+3]
		}
	}
}

// drawRotatedText 在画布上以指定角度绘制一段淡色文字。
func drawRotatedText(dst *image.RGBA, f *truetype.Font, text string, size, angle, cx, cy float64, c color.RGBA) {
	tw := int(size*float64(len([]rune(text)))) + 24
	th := int(size*2) + 12
	tmp := image.NewRGBA(image.Rect(0, 0, tw, th))
	ctx := freetype.NewContext()
	ctx.SetDPI(72)
	ctx.SetFont(f)
	ctx.SetFontSize(size)
	ctx.SetSrc(image.NewUniform(c))
	ctx.SetDst(tmp)
	ctx.SetClip(tmp.Bounds())
	ctx.SetHinting(font.HintingNone)
	if _, err := ctx.DrawString(text, freetype.Pt(6, th*3/4)); err != nil {
		return
	}
	rad := angle * math.Pi / 180
	cos, sin := math.Cos(rad), math.Sin(rad)
	scx, scy := float64(tw)/2, float64(th)/2
	m := f64.Aff3{
		cos, -sin, cx - cos*scx + sin*scy,
		sin, cos, cy - sin*scx - cos*scy,
	}
	draw.BiLinear.Transform(dst, m, tmp, tmp.Bounds(), draw.Over, nil)
}

// drawWatermark 铺一层淡色斜向水印，破坏整行的水平投影特征。
func drawWatermark(img *image.RGBA, f *truetype.Font, rng *rand.Rand) {
	b := img.Bounds()
	n := 2 + rng.Intn(2)
	for i := 0; i < n; i++ {
		text := watermarkTexts[rng.Intn(len(watermarkTexts))]
		c := color.RGBA{
			R: uint8(90 + rng.Intn(70)),
			G: uint8(100 + rng.Intn(70)),
			B: uint8(120 + rng.Intn(60)),
			A: uint8(22 + rng.Intn(18)),
		}
		size := 20 + rng.Float64()*14
		angle := (rng.Float64()*2 - 1) * 22
		cx := rng.Float64() * float64(b.Dx())
		cy := rng.Float64() * float64(b.Dy())
		drawRotatedText(img, f, text, size, angle, cx, cy, c)
	}
}

// drawDecoyGlyphs 散布极淡的干扰字，制作视觉噪声但避免与题面字符冲突。
func drawDecoyGlyphs(img *image.RGBA, f *truetype.Font, rng *rand.Rand, avoid []rune, n int) {
	if n <= 0 {
		return
	}
	b := img.Bounds()
	blocked := make(map[rune]bool, len(avoid))
	for _, ch := range avoid {
		blocked[ch] = true
	}
	pool := make([]rune, 0, len(textPointChars))
	for _, ch := range textPointChars {
		if !blocked[ch] {
			pool = append(pool, ch)
		}
	}
	if len(pool) == 0 {
		return
	}
	for i := 0; i < n; i++ {
		ch := pool[rng.Intn(len(pool))]
		g := textGlyph{
			ch:    ch,
			x:     rng.Float64() * float64(b.Dx()),
			y:     rng.Float64() * float64(b.Dy()),
			size:  22 + rng.Float64()*12,
			angle: (rng.Float64()*2 - 1) * 30,
		}
		drawTextGlyph(img, f, g, color.RGBA{R: 120, G: 126, B: 138, A: uint8(20 + rng.Intn(14))})
	}
}

// drawInterferenceCurves 画几条穿过字形的二次曲线。
// 曲线取与字色相近的深色，与笔画粘连后形成多余分支，切分算法容易断错位置。
func drawInterferenceCurves(img *image.RGBA, rng *rand.Rand, n int) {
	b := img.Bounds()
	for i := 0; i < n; i++ {
		c := textPalette[rng.Intn(len(textPalette))]
		c.A = uint8(70 + rng.Intn(60))
		x0 := rng.Float64() * float64(b.Dx())
		y0 := rng.Float64() * float64(b.Dy())
		x1 := rng.Float64() * float64(b.Dx())
		y1 := rng.Float64() * float64(b.Dy())
		cx := (x0 + x1) / 2
		cy := (y0 + y1) / 2
		nx := -(y1 - y0)
		ny := x1 - x0
		if l := math.Hypot(nx, ny); l > 0 {
			bend := (rng.Float64()*2 - 1) * float64(b.Dx()) * 0.18
			cx += nx / l * bend
			cy += ny / l * bend
		}
		steps := int(math.Hypot(x1-x0, y1-y0)) + 8
		for s := 0; s <= steps; s++ {
			t := float64(s) / float64(steps)
			mt := 1 - t
			x := mt*mt*x0 + 2*mt*t*cx + t*t*x1
			y := mt*mt*y0 + 2*mt*t*cy + t*t*y1
			blendSafe(img, int(x), int(y), c, float64(c.A)/255)
			blendSafe(img, int(x)+1, int(y), c, float64(c.A)/255*0.7)
		}
	}
}

// hardenFlat 给浅底画布补上纹理、水印与噪声，供输入类与点选类共用。
func hardenFlat(img *image.RGBA, f *truetype.Font, rng *rand.Rand, curves int, decoys int, avoid []rune) {
	b := img.Bounds()
	for y := b.Min.Y; y < b.Max.Y; y++ {
		row := y * img.Stride
		for x := b.Min.X; x < b.Max.X; x++ {
			i := row + x*4
			n := int(rng.Intn(9)) - 4
			img.Pix[i] = clampByte(int(img.Pix[i]) + n)
			img.Pix[i+1] = clampByte(int(img.Pix[i+1]) + n)
			img.Pix[i+2] = clampByte(int(img.Pix[i+2]) + n)
			img.Pix[i+3] = 255
		}
	}
	drawWatermark(img, f, rng)
	drawDecoyGlyphs(img, f, rng, avoid, decoys)
	drawInterferenceCurves(img, rng, curves)
}

func clampByte(v int) uint8 {
	if v < 0 {
		return 0
	}
	if v > 255 {
		return 255
	}
	return uint8(v)
}

// richBackground 生成带纹理的浅色底图，替代近似纯色的底。
// 均匀底色让二值化后的字形边缘过于干净，纹理能把边缘与背景粘连。
func richBackground(rng *rand.Rand, w, h int) *image.RGBA {
	img := image.NewRGBA(image.Rect(0, 0, w, h))
	base := color.RGBA{
		R: uint8(232 + rng.Intn(14)),
		G: uint8(234 + rng.Intn(12)),
		B: uint8(238 + rng.Intn(10)),
		A: 255,
	}
	for y := 0; y < h; y++ {
		row := y * img.Stride
		for x := 0; x < w; x++ {
			i := row + x*4
			img.Pix[i] = base.R
			img.Pix[i+1] = base.G
			img.Pix[i+2] = base.B
			img.Pix[i+3] = base.A
		}
	}
	// 柔和色块：低频变化，保留文字对比度又不至于干扰辨认。
	for i := 0; i < 4; i++ {
		cx := rng.Float64() * float64(w)
		cy := rng.Float64() * float64(h)
		r := 30 + rng.Float64()*70
		c := color.RGBA{
			R: uint8(190 + rng.Intn(45)),
			G: uint8(195 + rng.Intn(42)),
			B: uint8(205 + rng.Intn(38)),
			A: uint8(40 + rng.Intn(40)),
		}
		rr := int(r)
		for dy := -rr; dy <= rr; dy++ {
			for dx := -rr; dx <= rr; dx++ {
				if dx*dx+dy*dy > rr*rr {
					continue
				}
				blendSafe(img, int(cx)+dx, int(cy)+dy, c, float64(c.A)/255*0.5)
			}
		}
	}
	// 细斜纹与颗粒，破坏平坦背景的投影直方图。
	step := 5 + rng.Intn(4)
	cstripe := color.RGBA{R: 200, G: 205, B: 214, A: uint8(25 + rng.Intn(20))}
	for x := -h; x < w; x += step {
		for y := 0; y < h; y++ {
			blendSafe(img, x+y, y, cstripe, float64(cstripe.A)/255)
		}
	}
	return img
}

// cutGlyph 用背景色短线切断字形笔画，并叠加一条深色斜线。
// 断笔会让 OCR 的形状特征缺失，人眼仍能凭轮廓补全。
func cutGlyph(img *image.RGBA, rng *rand.Rand, g textGlyph, strength int) {
	bg := color.RGBA{R: 243, G: 245, B: 248, A: uint8(170 + rng.Intn(60))}
	if strength < 1 {
		strength = 1
	}
	cuts := 1
	if strength > 1 {
		cuts = 1 + rng.Intn(strength)
	}
	for i := 0; i < cuts; i++ {
		ang := rng.Float64() * math.Pi
		cx := g.x + (rng.Float64()*2-1)*g.size*0.2
		cy := g.y + (rng.Float64()*2-1)*g.size*0.2
		l := g.size * (0.5 + rng.Float64()*0.45)
		dx := math.Cos(ang) * l
		dy := math.Sin(ang) * l
		steps := int(l*2) + 6
		for s := 0; s <= steps; s++ {
			t := float64(s) / float64(steps)
			x := int(cx - dx/2 + dx*t)
			y := int(cy - dy/2 + dy*t)
			blendSafe(img, x, y, bg, float64(bg.A)/255)
			blendSafe(img, x, y+1, bg, float64(bg.A)/255*0.8)
		}
	}
	if strength >= 2 && rng.Intn(2) == 0 {
		c := textPalette[rng.Intn(len(textPalette))]
		c.A = uint8(110 + rng.Intn(50))
		drawLine(img,
			g.x-g.size*0.7, g.y-g.size*0.6,
			g.x+g.size*0.7, g.y+g.size*0.6, c)
	}
}
