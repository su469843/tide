// point_render.go 固盾云自研点选验证渲染器。
//
// 与滑块共用程序化底图，但验证因子换成「按提示顺序点击图内图形」：
//   - 图形由几何公式绘制，不依赖任何字体与图片素材，服务器无需安装 CJK 字体；
//   - 题目要求「颜色 + 形状」双属性匹配，图上同时存在同色异形与同形异色的干扰项，
//     只凭视觉相似度无法确定点击目标；
//   - 目标顺序随机，答案坐标不下发，前端只拿到题面文案。
package captcha

import (
	"image"
	"image/color"
	"math"
	"math/rand"
)

// pointShape 是点选图形的种类。名称用于题面文案。
type pointShape struct {
	key  string
	name string
}

var pointShapes = []pointShape{
	{"star", "星"},
	{"ring", "环"},
	{"triangle", "三角"},
	{"square", "方块"},
	{"diamond", "菱形"},
	{"cross", "十字"},
	{"moon", "月牙"},
	{"drop", "水滴"},
}

// pointColor 是图形的颜色。名称用于题面文案。
type pointColor struct {
	name string
	rgb  color.RGBA
}

var pointColors = []pointColor{
	{"红", color.RGBA{R: 226, G: 62, B: 62, A: 255}},
	{"橙", color.RGBA{R: 234, G: 132, B: 44, A: 255}},
	{"黄", color.RGBA{R: 236, G: 200, B: 62, A: 255}},
	{"绿", color.RGBA{R: 62, G: 178, B: 98, A: 255}},
	{"青", color.RGBA{R: 52, G: 186, B: 190, A: 255}},
	{"蓝", color.RGBA{R: 62, G: 124, B: 226, A: 255}},
	{"紫", color.RGBA{R: 148, G: 96, B: 214, A: 255}},
	{"粉", color.RGBA{R: 230, G: 110, B: 168, A: 255}},
}

// pointGlyph 是图上的一枚图形，坐标为底图像素。
type pointGlyph struct {
	shape int
	color int
	x, y  float64
	r     float64
	rot   float64
}

// pointRender 是一次点选渲染的产物。
type pointRender struct {
	image  string
	prompt string
	target []pointGlyph
	all    []pointGlyph
}

const (
	pointTargets = 3
	pointDecoys  = 6
	pointTol     = 20.0
)

// renderPoint 生成一道点选题。
func renderPoint(rng *rand.Rand) (*pointRender, error) {
	bg := renderBackground(rng)

	// 目标：形状与颜色都不同的三组。
	shapeOrder := rng.Perm(len(pointShapes))
	colorOrder := rng.Perm(len(pointColors))
	target := make([]pointGlyph, 0, pointTargets)
	used := map[[2]int]bool{}
	for i := 0; i < pointTargets; i++ {
		combo := [2]int{shapeOrder[i], colorOrder[i]}
		used[combo] = true
		target = append(target, pointGlyph{shape: combo[0], color: combo[1]})
	}

	all := make([]pointGlyph, 0, pointTargets+pointDecoys)
	spots := make([][2]float64, 0, pointTargets+pointDecoys)

	// 目标位置随机，彼此以及与干扰项都必须拉开距离，避免连点误触。
	place := func(g pointGlyph) bool {
		for attempt := 0; attempt < 80; attempt++ {
			r := 21 + rng.Float64()*6
			x := 34 + rng.Float64()*(sliderImgW-68)
			y := 34 + rng.Float64()*(sliderImgH-68)
			ok := true
			for _, s := range spots {
				if math.Hypot(s[0]-x, s[1]-y) < 52 {
					ok = false
					break
				}
			}
			if !ok {
				continue
			}
			g.x, g.y, g.r = x, y, r
			g.rot = (rng.Float64()*2 - 1) * 0.6
			spots = append(spots, [2]float64{x, y})
			all = append(all, g)
			return true
		}
		return false
	}

	placed := make([]pointGlyph, 0, pointTargets)
	for _, g := range target {
		if !place(g) {
			return nil, errRenderLayout
		}
		placed = append(placed, all[len(all)-1])
	}

	// 干扰项：与任一目标共享形状或颜色，但不会同时相同，保证题面唯一可解。
	for i := 0; i < pointDecoys; i++ {
		g := pointGlyph{shape: rng.Intn(len(pointShapes)), color: rng.Intn(len(pointColors))}
		if used[[2]int{g.shape, g.color}] {
			g.color = (g.color + 1) % len(pointColors)
		}
		if !place(g) {
			break
		}
		used[[2]int{g.shape, g.color}] = true
	}

	for _, g := range all {
		drawGlyph(bg, g)
	}

	url, err := jpegDataURL(bg)
	if err != nil {
		return nil, err
	}

	prompt := "请依次点击："
	for i, g := range placed {
		if i > 0 {
			prompt += " → "
		}
		prompt += pointColors[g.color].name + pointShapes[g.shape].name
	}

	return &pointRender{image: url, prompt: prompt, target: placed, all: all}, nil
}

// drawGlyph 把一枚图形画到底图上：先画一圈暗色描边提升对比度，再填色。
func drawGlyph(img *image.RGBA, g pointGlyph) {
	fill := pointColors[g.color].rgb

	rr := g.r + 2.5
	for y := int(g.y - rr); y <= int(g.y+rr); y++ {
		for x := int(g.x - rr); x <= int(g.x+rr); x++ {
			if x < 0 || y < 0 || x >= sliderImgW || y >= sliderImgH {
				continue
			}
			if !glyphInside(g.shape, (float64(x)-g.x)/rr, (float64(y)-g.y)/rr, g.rot) {
				continue
			}
			blendPixel(img, x, y, color.RGBA{R: 24, G: 24, B: 30, A: 255}, 0.55)
		}
	}

	for y := int(g.y - g.r); y <= int(g.y+g.r); y++ {
		for x := int(g.x - g.r); x <= int(g.x+g.r); x++ {
			if x < 0 || y < 0 || x >= sliderImgW || y >= sliderImgH {
				continue
			}
			u := (float64(x) - g.x) / g.r
			v := (float64(y) - g.y) / g.r
			if !glyphInside(g.shape, u, v, g.rot) {
				continue
			}
			// 左上偏亮的线性光照，让纯色图形也有立体感（k 必须走 shade，
			// tint 会把颜色推向白色，图形就失去区分度）。
			k := 0.94 + 0.16*(-(u+v)/2)
			blendPixel(img, x, y, shade(fill, k), 0.96)
		}
	}
}

// glyphInside 判断归一化坐标是否落在图形内部，rot 为弧度旋转。
func glyphInside(shape int, u, v, rot float64) bool {
	cu := u*math.Cos(rot) + v*math.Sin(rot)
	cv := -u*math.Sin(rot) + v*math.Cos(rot)
	switch pointShapes[shape].key {
	case "star":
		r := math.Hypot(cu, cv)
		a := math.Atan2(cv, cu)
		edge := 0.62 + 0.38*math.Cos(5*(a-math.Pi/2))
		return r <= edge
	case "ring":
		r := math.Hypot(cu, cv)
		return r >= 0.5 && r <= 1
	case "triangle":
		// 等边三角形：上顶点 (0,-1)，下边 y=0.62。
		return cv >= -1 && cv <= 0.62 && math.Abs(cu) <= (cv+1)*0.58
	case "square":
		return math.Abs(cu) <= 0.8 && math.Abs(cv) <= 0.8
	case "diamond":
		return math.Abs(cu)+math.Abs(cv) <= 1
	case "cross":
		return (math.Abs(cu) <= 0.34 && math.Abs(cv) <= 1) || (math.Abs(cv) <= 0.34 && math.Abs(cu) <= 1)
	case "moon":
		outer := math.Hypot(cu, cv) <= 1
		inner := math.Hypot(cu-0.42, cv+0.12) <= 0.82
		return outer && !inner
	default: // drop
		if cv <= -1 || cv >= 1 {
			return false
		}
		w := 0.9 * math.Pow(1-(cv+1)/2, 0.75)
		w *= 1 - 0.35*math.Max(0, -cv)
		return math.Abs(cu) <= w
	}
}
