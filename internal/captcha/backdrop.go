// backdrop.go 把素材库里的照片处理成验证码底图。
//
// 直接贴原图会出现两类问题：深色区域吃掉字色对比度、细节过多反而给
// 分割算法提供纹理线索。这里做对比度压缩 + 轻微颗粒，既保留素材观感，
// 又保证叠加文字后仍然清晰可读。
package captcha

import (
	"image"
	"image/color"
	"math/rand"

	"golang.org/x/image/draw"
)

// fitBackdropCover 按 cover 方式缩放源图并裁成目标尺寸，返回新画布。
func fitBackdropCover(src image.Image, w, h int) *image.RGBA {
	sb := src.Bounds()
	sw, sh := sb.Dx(), sb.Dy()
	if sw <= 0 || sh <= 0 {
		return nil
	}
	scale := maxFloat(float64(w)/float64(sw), float64(h)/float64(sh))
	dw := int(float64(sw)*scale + 0.5)
	dh := int(float64(sh)*scale + 0.5)
	if dw < w {
		dw = w
	}
	if dh < h {
		dh = h
	}
	scaled := image.NewRGBA(image.Rect(0, 0, dw, dh))
	draw.CatmullRom.Scale(scaled, scaled.Bounds(), src, sb, draw.Src, nil)

	out := image.NewRGBA(image.Rect(0, 0, w, h))
	ox := (dw - w) / 2
	oy := (dh - h) / 2
	draw.Draw(out, out.Bounds(), scaled, image.Pt(ox, oy), draw.Src)
	return out
}

// softLighten 压缩对比度并叠加颗粒，保证深色照片上文字仍然可读。
func softLighten(img *image.RGBA, rng *rand.Rand) {
	b := img.Bounds()
	for y := b.Min.Y; y < b.Max.Y; y++ {
		for x := b.Min.X; x < b.Max.X; x++ {
			px := img.RGBAAt(x, y)
			n := int(rng.Intn(11)) - 5
			r := clampByte(int(255-(255-int(px.R))*34/100) + n)
			g := clampByte(int(255-(255-int(px.G))*34/100) + n)
			bl := clampByte(int(255-(255-int(px.B))*34/100) + n)
			img.SetRGBA(x, y, color.RGBA{R: r, G: g, B: bl, A: 255})
		}
	}
}

// buildCanvas 选择底图：有素材就用素材，否则回退程序化浅色底。
func buildCanvas(rng *rand.Rand, w, h int, bg []*image.RGBA) *image.RGBA {
	if src := pickBackdrop(rng, bg); src != nil {
		if img := fitBackdropCover(src, w, h); img != nil {
			softLighten(img, rng)
			return img
		}
	}
	return richBackground(rng, w, h)
}

// pickBackdrop 从可用素材里随机取一张，没有素材时返回 nil。
func pickBackdrop(rng *rand.Rand, bg []*image.RGBA) *image.RGBA {
	if len(bg) == 0 {
		return nil
	}
	if len(bg) == 1 {
		return bg[0]
	}
	return bg[rng.Intn(len(bg))]
}

func maxFloat(a, b float64) float64 {
	if a > b {
		return a
	}
	return b
}
