// text_render.go 文字类验证渲染器：文字点选与字符输入。
//
// 与图形点选互补：这里用真实字形，服务端内置一份裁剪后的中文字体，
// 只包含题库字符，二进制增量约 45KB。字形仍做旋转、错位、噪点与干扰线处理，
// 避免被 OCR 直接整行识别。
package captcha

import (
	"embed"
	"image"
	"image/color"
	"math"
	"math/rand"
	"sync"
	"sync/atomic"

	"github.com/golang/freetype"
	"github.com/golang/freetype/truetype"
	"golang.org/x/image/draw"
	"golang.org/x/image/font"
	"golang.org/x/image/math/f64"
)

//go:embed assets/captcha.ttf
var captchaFontFS embed.FS

var (
	fontOnce sync.Once
	fontData *truetype.Font
	fontErr  error
)

// textFont 返回内置字体，与题目字符集配套。
func textFont() (*truetype.Font, error) {
	fontOnce.Do(func() {
		raw, err := captchaFontFS.ReadFile("assets/captcha.ttf")
		if err != nil {
			fontErr = err
			return
		}
		fontData, fontErr = truetype.Parse(raw)
	})
	return fontData, fontErr
}

// textGlyph 是图上的一个字，含位置、字号与旋转角。
type textGlyph struct {
	ch    rune
	x, y  float64
	size  float64
	angle float64
}

// textRender 是一次文字类渲染产物。
type textRender struct {
	image  string
	prompt string
	target []textGlyph // 文字点选的目标按点击顺序排列；输入类为空
	answer string
	width  int
	height int
}

// textPointChars 是文字点选的题库，取常用字，避免生僻字带来的字体缺失。
var textPointChars = []rune("固盾云安全验证文字识别天地人和山水风雨雷电日月光华金木火土东西南北春夏秋冬江河湖海花鸟龙凤虎马牛羊黑白红黄蓝绿紫大小多少高低长短上下左右前后中正开启关闭成功失败继续取消确认提交重试刷新网络密码账号登录注册欢迎服务客户系统数据信息管理配置权限访问限制处理完成等待响应请求校验通过拒绝错误提示警藏籍鞭鹰藤瀑露霜霞魔魂魅攀覆疆壤繁徽骤蹲蹦蹬蹈蹋蹊蹑霸耀臂臀鬓鬃鬣鳞鹰鸢鸳鹭鹳鹰")

// textPointTargets 是点选题的目标字候选：笔画多、结构复杂的常用字。
// 字形越复杂，OCR 的整字分类越容易出错，而人眼对常用字仍有稳定识别。
var textPointTargets = []rune("警藏籍鞭鹰藤瀑露霜霞魔魂魅攀覆疆壤繁徽骤蹲蹦蹬蹈蹋蹊蹑霸耀验密码管理配置权限访问限制校验请求响应错误提示数据系统客户服务网络登录注册")

// inputChars 是字符识别题库：去掉 I/O/0/1 等易混淆字符。
// uniqueRunes 去掉重复字符，避免同一道题里出现两个相同目标字。
func uniqueRunes(in []rune) []rune {
	out := make([]rune, 0, len(in))
	seen := make(map[rune]struct{}, len(in))
	for _, ch := range in {
		if _, ok := seen[ch]; ok {
			continue
		}
		seen[ch] = struct{}{}
		out = append(out, ch)
	}
	return out
}

var inputChars = []rune("ABCDEFGHJKLMNPQRSTUVWXYZ23456789")

// confusableChars 是形近字表：出题时在目标字旁边放形近的干扰字，
// 识别模型容易把干扰字认成题干里的字，从而点错位置。
var confusableChars = map[rune][]rune{
	'未': {'末'}, '末': {'未'}, '己': {'已', '巳'}, '已': {'己', '巳'}, '日': {'曰', '目'},
	'曰': {'日'}, '天': {'夫'}, '夫': {'天'}, '土': {'士'}, '士': {'土'}, '人': {'入', '八'},
	'入': {'人', '八'}, '大': {'太'}, '太': {'大'}, '千': {'干'}, '干': {'千'}, '木': {'术', '本'},
	'术': {'木'}, '本': {'木'}, '白': {'自'}, '自': {'白'}, '王': {'玉'}, '玉': {'王'},
	'田': {'由', '甲'}, '由': {'田', '甲'}, '甲': {'田', '由'}, '力': {'刀', '九'}, '刀': {'力'},
	'八': {'入', '人'}, '目': {'日'}, '用': {'月'}, '口': {'古'}, '古': {'口'}, '右': {'石'},
	'石': {'右'}, '早': {'旱'}, '旱': {'早'}, '乌': {'鸟'}, '鸟': {'乌'}, '写': {'与'},
	'与': {'写'}, '风': {'凤'}, '凤': {'风'}, '龟': {'免'}, '免': {'兔', '龟'}, '兔': {'免'},
	'儿': {'几'}, '几': {'儿'}, '九': {'丸'}, '丸': {'九'}, '折': {'拆'}, '拆': {'折'},
	'待': {'侍'}, '侍': {'待'}, '幼': {'幻'}, '幻': {'幼'}, '微': {'徽'}, '徽': {'微'},
	'博': {'搏'}, '搏': {'博'}, '场': {'扬'}, '扬': {'场'}, '刺': {'剌'}, '剌': {'刺'},
	'晴': {'睛'}, '睛': {'晴'}, '抡': {'抢'}, '抢': {'抡'}, '拔': {'拨'}, '拨': {'拔'},
	'仲': {'肿'}, '肿': {'仲'}, '决': {'诀'}, '诀': {'决'}, '克': {'兑'}, '兑': {'克'},
	'毫': {'亳'}, '亳': {'毫'}, '壶': {'壸'}, '壸': {'壶'}, '撇': {'撗'}, '撗': {'撇'},
}

// textPalette 是字色，深色保证在浅底上可读。
var textPalette = []color.RGBA{
	{R: 34, G: 48, B: 74, A: 255},
	{R: 24, G: 72, B: 132, A: 255},
	{R: 96, G: 40, B: 120, A: 255},
	{R: 130, G: 52, B: 36, A: 255},
	{R: 26, G: 96, B: 78, A: 255},
}

// renderFlatBackground 画一张浅色底图，输入类挑战用它承载一行字符。
func renderFlatBackground(rng *rand.Rand, w, h int) *image.RGBA {
	img := image.NewRGBA(image.Rect(0, 0, w, h))
	base := color.RGBA{
		R: uint8(240 + rng.Intn(12)),
		G: uint8(242 + rng.Intn(10)),
		B: uint8(246 + rng.Intn(8)),
		A: 255,
	}
	for y := 0; y < h; y++ {
		row := y * img.Stride
		for x := 0; x < w; x++ {
			n := uint8(rng.Intn(6))
			i := row + x*4
			img.Pix[i] = base.R - n/2
			img.Pix[i+1] = base.G - n/2
			img.Pix[i+2] = base.B - n/2
			img.Pix[i+3] = 255
		}
	}
	// 淡色斜线，破坏整行水平投影。
	for i := 0; i < 3; i++ {
		c := color.RGBA{
			R: uint8(150 + rng.Intn(60)),
			G: uint8(160 + rng.Intn(60)),
			B: uint8(180 + rng.Intn(50)),
			A: 90,
		}
		drawLine(img, rng.Float64()*float64(w), 0, rng.Float64()*float64(w), float64(h), c)
	}
	return img
}

// drawLine 用 Bresenham 画一条低透明度直线。
func drawLine(img *image.RGBA, x0, y0, x1, y1 float64, c color.RGBA) {
	dx := math.Abs(x1 - x0)
	dy := math.Abs(y1 - y0)
	steps := int(math.Max(dx, dy))
	if steps <= 0 {
		return
	}
	for i := 0; i <= steps; i++ {
		t := float64(i) / float64(steps)
		x := int(x0 + (x1-x0)*t)
		y := int(y0 + (y1-y0)*t)
		blendSafe(img, x, y, c, float64(c.A)/255)
	}
}

// blendSafe 在边界内做一次带 alpha 的像素叠加。
func blendSafe(img *image.RGBA, x, y int, c color.RGBA, alpha float64) {
	b := img.Bounds()
	if x < b.Min.X || y < b.Min.Y || x >= b.Max.X || y >= b.Max.Y {
		return
	}
	blendPixel(img, x, y, c, alpha)
}

// glyphBitmap 是缓存的字形覆盖率位图，与颜色和旋转角无关。
type glyphBitmap struct {
	alpha      *image.Alpha
	icx, icy   float64
	minX, minY int
	maxX, maxY int
}

var (
	glyphCache      sync.Map // map[glyphKey]*glyphBitmap
	glyphCacheCount atomic.Int64
)

type glyphKey struct {
	ch   rune
	size int
}

const glyphCacheMax = 2048

// cachedGlyphBitmap 渲染或复用一个字的覆盖率位图，避免每次出题都走字体光栅化。
func cachedGlyphBitmap(f *truetype.Font, ch rune, size float64) *glyphBitmap {
	key := glyphKey{ch: ch, size: int(size + 0.5)}
	if v, ok := glyphCache.Load(key); ok {
		return v.(*glyphBitmap)
	}
	side := int(size*2) + 12
	tmp := image.NewRGBA(image.Rect(0, 0, side, side))
	ctx := freetype.NewContext()
	ctx.SetDPI(72)
	ctx.SetFont(f)
	ctx.SetFontSize(size)
	ctx.SetSrc(image.NewUniform(color.RGBA{R: 255, G: 255, B: 255, A: 255}))
	ctx.SetDst(tmp)
	ctx.SetClip(tmp.Bounds())
	ctx.SetHinting(font.HintingNone)
	origin := freetype.Pt(side/4, side*3/4)
	if _, err := ctx.DrawString(string(ch), origin); err != nil {
		return nil
	}
	icx, icy := inkCenter(tmp)
	alpha := image.NewAlpha(tmp.Bounds())
	minX, minY, maxX, maxY := side, side, -1, -1
	for y := 0; y < side; y++ {
		row := y * tmp.Stride
		arow := y * alpha.Stride
		for x := 0; x < side; x++ {
			a := tmp.Pix[row+x*4+3]
			alpha.Pix[arow+x] = a
			if a == 0 {
				continue
			}
			if x < minX {
				minX = x
			}
			if y < minY {
				minY = y
			}
			if x > maxX {
				maxX = x
			}
			if y > maxY {
				maxY = y
			}
		}
	}
	if maxX < minX || maxY < minY {
		minX, minY, maxX, maxY = 0, 0, side-1, side-1
	}
	bmp := &glyphBitmap{alpha: alpha, icx: icx, icy: icy, minX: minX, minY: minY, maxX: maxX, maxY: maxY}
	if glyphCacheCount.Load() < glyphCacheMax {
		if _, loaded := glyphCache.LoadOrStore(key, bmp); !loaded {
			glyphCacheCount.Add(1)
		}
	}
	return bmp
}

// drawTextGlyph 把一个字画到目标图上：先取字形位图着色，再按角度旋转贴回。
func drawTextGlyph(dst *image.RGBA, f *truetype.Font, g textGlyph, c color.RGBA) {
	bmp := cachedGlyphBitmap(f, g.ch, g.size)
	if bmp == nil {
		return
	}
	// 只着色并旋转墨迹包围盒，透明区域不参与变换，减少大量无效像素计算。
	cw, ch := bmp.maxX-bmp.minX+1, bmp.maxY-bmp.minY+1
	tmp := image.NewRGBA(image.Rect(0, 0, cw, ch))
	for y := 0; y < ch; y++ {
		arow := (y + bmp.minY) * bmp.alpha.Stride
		row := y * tmp.Stride
		for x := 0; x < cw; x++ {
			a := uint32(bmp.alpha.Pix[arow+x+bmp.minX])
			if a == 0 {
				continue
			}
			i := row + x*4
			tmp.Pix[i] = uint8(uint32(c.R) * a / 255)
			tmp.Pix[i+1] = uint8(uint32(c.G) * a / 255)
			tmp.Pix[i+2] = uint8(uint32(c.B) * a / 255)
			tmp.Pix[i+3] = uint8(a)
		}
	}

	// 以墨迹包围盒中心作为旋转与落点基准：校验用的坐标就是用户看到的字形中心。
	rad := g.angle * math.Pi / 180
	cos, sin := math.Cos(rad), math.Sin(rad)
	tx := g.x - cos*bmp.icx + sin*bmp.icy
	ty := g.y - sin*bmp.icx - cos*bmp.icy
	m := f64.Aff3{
		cos, -sin, tx + cos*float64(bmp.minX) - sin*float64(bmp.minY),
		sin, cos, ty + sin*float64(bmp.minX) + cos*float64(bmp.minY),
	}
	draw.BiLinear.Transform(dst, m, tmp, tmp.Bounds(), draw.Over, nil)
}

// inkCenter 计算非透明像素的包围盒中心，用于把落点对准字形墨迹。
func inkCenter(img *image.RGBA) (float64, float64) {
	b := img.Bounds()
	minX, minY := b.Max.X, b.Max.Y
	maxX, maxY := b.Min.X-1, b.Min.Y-1
	for y := b.Min.Y; y < b.Max.Y; y++ {
		row := y * img.Stride
		for x := b.Min.X; x < b.Max.X; x++ {
			if img.Pix[row+x*4+3] == 0 {
				continue
			}
			if x < minX {
				minX = x
			}
			if y < minY {
				minY = y
			}
			if x > maxX {
				maxX = x
			}
			if y > maxY {
				maxY = y
			}
		}
	}
	if maxX < minX || maxY < minY {
		return float64(b.Dx()) / 2, float64(b.Dy()) / 2
	}
	return float64(minX+maxX+1) / 2, float64(minY+maxY+1) / 2
}

// scatterNoise 在图面上撒干扰点与干扰线，压低 OCR 置信度。
func scatterNoise(img *image.RGBA, rng *rand.Rand, lines, dots int) {
	b := img.Bounds()
	for i := 0; i < lines; i++ {
		c := color.RGBA{
			R: uint8(rng.Intn(120)),
			G: uint8(rng.Intn(120)),
			B: uint8(rng.Intn(120)),
			A: uint8(60 + rng.Intn(60)),
		}
		drawLine(img,
			rng.Float64()*float64(b.Dx()), rng.Float64()*float64(b.Dy()),
			rng.Float64()*float64(b.Dx()), rng.Float64()*float64(b.Dy()), c)
	}
	for i := 0; i < dots; i++ {
		c := color.RGBA{
			R: uint8(rng.Intn(160)),
			G: uint8(rng.Intn(160)),
			B: uint8(rng.Intn(160)),
			A: uint8(80 + rng.Intn(80)),
		}
		x, y := rng.Intn(b.Dx()), rng.Intn(b.Dy())
		for dx := 0; dx < 2; dx++ {
			for dy := 0; dy < 2; dy++ {
				blendSafe(img, x+dx, y+dy, c, float64(c.A)/255)
			}
		}
	}
}

// renderWordPoint 生成文字点选题：随机挑字散布，题面给出点击顺序。
func renderWordPoint(rng *rand.Rand, bg ...*image.RGBA) (*textRender, error) {
	f, err := textFont()
	if err != nil {
		return nil, err
	}
	img := buildCanvas(rng, sliderImgW, sliderImgH, bg)

	pool := uniqueRunes(textPointTargets)
	if rng.Intn(3) == 0 {
		pool = uniqueRunes(textPointChars)
	}
	count := 4 + rng.Intn(2) // 4-5 个字
	if count > len(pool) {
		count = len(pool)
	}
	order := rng.Perm(len(pool))
	targetChars := make([]rune, 0, count)
	for i := 0; i < count; i++ {
		targetChars = append(targetChars, pool[order[i]])
	}

	target := make([]textGlyph, 0, count)
	spots := make([][2]float64, 0, count+4)
	place := func(g *textGlyph) bool {
		for attempt := 0; attempt < 240; attempt++ {
			x := 40 + rng.Float64()*(sliderImgW-80)
			y := 44 + rng.Float64()*(sliderImgH-88)
			ok := true
			for _, s := range spots {
				if math.Hypot(s[0]-x, s[1]-y) < 54 {
					ok = false
					break
				}
			}
			if !ok {
				continue
			}
			g.x, g.y = x, y
			spots = append(spots, [2]float64{x, y})
			return true
		}
		return false
	}

	for _, ch := range targetChars {
		g := textGlyph{
			ch:    ch,
			size:  28 + rng.Float64()*7,
			angle: (rng.Float64()*2 - 1) * 18,
		}
		if !place(&g) {
			return nil, errRenderLayout
		}
		target = append(target, g)
	}

	// 干扰字：必须排除目标字，否则同一道题里会出现两个相同字符，
	// 用户点到干扰字会被判错，这正是「文字点选一直不通过」的根因。
	targetSet := make(map[rune]struct{}, len(targetChars))
	for _, ch := range targetChars {
		targetSet[ch] = struct{}{}
	}
	decoyPool := make([]rune, 0, len(textPointChars))
	for _, ch := range uniqueRunes(textPointChars) {
		if _, ok := targetSet[ch]; ok {
			continue
		}
		decoyPool = append(decoyPool, ch)
	}
	decoyOrder := rng.Perm(len(decoyPool))
	decoys := make([]textGlyph, 0, 4)
	for i := 0; i < 4 && i < len(decoyPool); i++ {
		g := textGlyph{
			ch:    decoyPool[decoyOrder[i]],
			size:  26 + rng.Float64()*6,
			angle: (rng.Float64()*2 - 1) * 22,
		}
		if !place(&g) {
			continue
		}
		decoys = append(decoys, g)
	}
	for _, g := range decoys {
		drawTextGlyph(img, f, g, color.RGBA{R: 120, G: 128, B: 140, A: 210})
	}

	chars := make([]rune, 0, len(target))
	for _, g := range target {
		chars = append(chars, g.ch)
		drawGlyphHard(img, f, g, textPalette[rng.Intn(len(textPalette))], rng, 3)
		cutGlyph(img, rng, g, 3)
	}
	hardenFlat(img, f, rng, 4, 7, chars)
	warpCanvas(img, rng, 2.2+rng.Float64()*1.1)
	scatterNoise(img, rng, 3, 220)

	prompt := "依次点击："
	for i, g := range target {
		if i > 0 {
			prompt += " → "
		}
		prompt += string(g.ch)
	}
	dataURL, err := jpegDataURL(img)
	if err != nil {
		return nil, err
	}
	return &textRender{
		image:  dataURL,
		prompt: prompt,
		target: target,
		width:  sliderImgW,
		height: sliderImgH,
	}, nil
}

// renderInput 生成字符输入题：一行随机字符，带旋转与上下错位。
// 字号由槽位宽度反推，保证最右侧字符的旋转包围盒也不会超出画布。
func renderInput(rng *rand.Rand, text string, bg ...*image.RGBA) (*textRender, error) {
	f, err := textFont()
	if err != nil {
		return nil, err
	}
	runes := []rune(text)
	if len(runes) == 0 {
		return nil, errRenderLayout
	}
	const (
		w      = 320
		h      = 120
		margin = 24
	)
	img := buildCanvas(rng, w, h, bg)
	slot := float64(w-2*margin) / float64(len(runes))
	size := math.Min(42, slot*0.9)
	// 相邻字符允许轻微错位与旋转：整行不再是等距网格，
	// 行切分与字符切分都会出现粘连，人眼仍能按笔画顺序读。
	for i, ch := range runes {
		gs := size + (rng.Float64()*2-1)*1.5
		g := textGlyph{
			ch:    ch,
			size:  gs,
			angle: (rng.Float64()*2 - 1) * 14,
			x:     float64(margin) + slot*(float64(i)+0.5) + (rng.Float64()*2-1)*(slot*0.08),
			y:     float64(h)/2 + (rng.Float64()*2-1)*7,
		}
		drawGlyphHard(img, f, g, textPalette[rng.Intn(len(textPalette))], rng, 2)
		cutGlyph(img, rng, g, 1)
	}
	hardenFlat(img, f, rng, 2, 0, runes)
	warpCanvas(img, rng, 1.0+rng.Float64()*0.4)
	scatterNoise(img, rng, 2, 150)
	dataURL, err := jpegDataURL(img)
	if err != nil {
		return nil, err
	}
	return &textRender{image: dataURL, width: w, height: h}, nil
}
