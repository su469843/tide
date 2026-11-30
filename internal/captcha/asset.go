package captcha

import (
	"bytes"
	"errors"
	"image"
	"image/color"
	"image/jpeg"
	_ "image/png"

	"golang.org/x/image/draw"
	_ "golang.org/x/image/webp"
)

// ErrAssetTooLarge 表示图片在压缩到目标尺寸后仍超过存储上限。
var ErrAssetTooLarge = errors.New("图片压缩后仍超过大小限制")

// NormalizedAsset 是压缩后的素材图片。
type NormalizedAsset struct {
	Data   []byte
	Width  int
	Height int
	Mime   string
}

// NormalizeAssetImage 把上传图片缩放到长边不超过 maxDim，并尽量压到 targetBytes 以内。
// 运行时画布只有 300x220，保留过高分辨率没有意义；统一转成白底 JPEG 便于缓存与渲染。
// 噪点特别多的照片在 1280px 下仍可能超限，此时继续按 0.8 倍缩小直到满足 maxBytes。
func NormalizeAssetImage(src image.Image, maxDim, targetBytes, maxBytes int) (*NormalizedAsset, error) {
	b := src.Bounds()
	sw, sh := b.Dx(), b.Dy()
	if sw <= 0 || sh <= 0 {
		return nil, errors.New("图片尺寸无效")
	}
	if maxDim <= 0 {
		maxDim = 1280
	}
	scale := 1.0
	if sw > maxDim || sh > maxDim {
		if sw >= sh {
			scale = float64(maxDim) / float64(sw)
		} else {
			scale = float64(maxDim) / float64(sh)
		}
	}
	for {
		dw := max(1, int(float64(sw)*scale+0.5))
		dh := max(1, int(float64(sh)*scale+0.5))
		flat := image.NewRGBA(image.Rect(0, 0, dw, dh))
		draw.Draw(flat, flat.Bounds(), &image.Uniform{C: color.White}, image.Point{}, draw.Src)
		draw.CatmullRom.Scale(flat, flat.Bounds(), src, b, draw.Over, nil)

		var smallest []byte
		for q := 88; q >= 46; q -= 6 {
			var buf bytes.Buffer
			if err := jpeg.Encode(&buf, flat, &jpeg.Options{Quality: q}); err != nil {
				return nil, err
			}
			data := buf.Bytes()
			if smallest == nil || len(data) < len(smallest) {
				smallest = data
			}
			if len(data) <= targetBytes {
				return &NormalizedAsset{Data: data, Width: dw, Height: dh, Mime: "image/jpeg"}, nil
			}
		}
		if len(smallest) <= maxBytes {
			return &NormalizedAsset{Data: smallest, Width: dw, Height: dh, Mime: "image/jpeg"}, nil
		}
		if max(dw, dh) <= 640 {
			return nil, ErrAssetTooLarge
		}
		scale *= 0.8
	}
}
