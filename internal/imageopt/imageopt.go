package imageopt

import (
	"bytes"
	"encoding/binary"
	"errors"
	"image"
	"image/jpeg"
	"image/png"

	xdraw "golang.org/x/image/draw"
)

const (
	MaxPixels = 24_000_000
	MinSide   = 320
	MaxSide   = 4096
)

// Options controls resizing and JPEG encoding. PNG output keeps its format.
type Options struct {
	MaxWidth  int
	MaxHeight int
	Quality   int
}

// Result carries optimized bytes; empty Data means the original should be kept.
type Result struct {
	Data      []byte
	Extension string
	Blocked   bool
	Reason    string
}

// Optimize decodes a JPEG or PNG, applies EXIF orientation, scales it within
// the requested bounds, and re-encodes it when the result is smaller.
func Optimize(data []byte, opts Options) (Result, error) {
	if len(data) == 0 {
		return Result{}, nil
	}
	if opts.MaxWidth < MinSide || opts.MaxWidth > MaxSide || opts.MaxHeight < MinSide || opts.MaxHeight > MaxSide {
		return Result{}, errors.New("边长需为 320-4096")
	}
	if opts.Quality < 40 || opts.Quality > 95 {
		return Result{}, errors.New("质量需为 40-95")
	}
	head, format, err := image.DecodeConfig(bytes.NewReader(data))
	if err != nil {
		return Result{}, nil
	}
	if format != "jpeg" && format != "png" {
		return Result{}, nil
	}
	if head.Width <= 0 || head.Height <= 0 || int64(head.Width)*int64(head.Height) > MaxPixels {
		return Result{Blocked: true, Reason: "图片像素过大"}, nil
	}
	if head.Width <= opts.MaxWidth && head.Height <= opts.MaxHeight {
		return Result{Extension: extensionFor(format)}, nil
	}
	src, _, err := image.Decode(bytes.NewReader(data))
	if err != nil {
		return Result{Blocked: true, Reason: "图片无法解析"}, nil
	}
	src = applyOrientation(src, jpegOrientation(data))
	bounds := src.Bounds()
	width, height := bounds.Dx(), bounds.Dy()
	if width <= 0 || height <= 0 {
		return Result{}, nil
	}
	scale := 1.0
	if width > opts.MaxWidth {
		scale = float64(opts.MaxWidth) / float64(width)
	}
	if height > opts.MaxHeight {
		next := float64(opts.MaxHeight) / float64(height)
		if next < scale {
			scale = next
		}
	}
	targetW, targetH := width, height
	if scale < 1 {
		targetW = max(1, int(float64(width)*scale))
		targetH = max(1, int(float64(height)*scale))
	}
	dst := image.NewRGBA(image.Rect(0, 0, targetW, targetH))
	xdraw.CatmullRom.Scale(dst, dst.Bounds(), src, bounds, xdraw.Over, nil)
	var out bytes.Buffer
	if format == "jpeg" {
		if err := jpeg.Encode(&out, dst, &jpeg.Options{Quality: opts.Quality}); err != nil {
			return Result{}, err
		}
	} else if err := png.Encode(&out, dst); err != nil {
		return Result{}, err
	}
	if out.Len() == 0 || out.Len() >= len(data) {
		return Result{}, nil
	}
	return Result{Data: out.Bytes(), Extension: extensionFor(format)}, nil
}

func extensionFor(format string) string {
	if format == "png" {
		return "png"
	}
	return "jpg"
}

func jpegOrientation(data []byte) int {
	if len(data) < 4 || data[0] != 0xff || data[1] != 0xd8 {
		return 1
	}
	offset := 2
	for offset+4 <= len(data) {
		if data[offset] != 0xff {
			break
		}
		marker := data[offset+1]
		if marker == 0xd9 || marker == 0xda {
			break
		}
		length := int(binary.BigEndian.Uint16(data[offset+2 : offset+4]))
		if length < 2 || offset+2+length > len(data) {
			break
		}
		segment := data[offset+4 : offset+2+length]
		if marker == 0xe1 && len(segment) >= 14 && string(segment[:6]) == "Exif\x00\x00" {
			return exifOrientation(segment[6:])
		}
		offset += 2 + length
	}
	return 1
}

func exifOrientation(tiff []byte) int {
	if len(tiff) < 8 {
		return 1
	}
	var order binary.ByteOrder
	switch string(tiff[:2]) {
	case "II":
		order = binary.LittleEndian
	case "MM":
		order = binary.BigEndian
	default:
		return 1
	}
	if order.Uint16(tiff[2:4]) != 42 {
		return 1
	}
	first := int(order.Uint32(tiff[4:8]))
	if first < 8 || first+2 > len(tiff) {
		return 1
	}
	count := int(order.Uint16(tiff[first : first+2]))
	entry := first + 2
	for i := 0; i < count; i++ {
		if entry+12 > len(tiff) {
			break
		}
		if order.Uint16(tiff[entry:entry+2]) == 0x0112 {
			value := int(order.Uint16(tiff[entry+8 : entry+10]))
			if value >= 1 && value <= 8 {
				return value
			}
			return 1
		}
		entry += 12
	}
	return 1
}

func applyOrientation(src image.Image, orientation int) image.Image {
	if orientation < 2 || orientation > 8 {
		return src
	}
	b := src.Bounds()
	w, h := b.Dx(), b.Dy()
	dw, dh := w, h
	if orientation >= 5 {
		dw, dh = h, w
	}
	dst := image.NewRGBA(image.Rect(0, 0, dw, dh))
	for y := 0; y < h; y++ {
		for x := 0; x < w; x++ {
			var nx, ny int
			switch orientation {
			case 2:
				nx, ny = w-1-x, y
			case 3:
				nx, ny = w-1-x, h-1-y
			case 4:
				nx, ny = x, h-1-y
			case 5:
				nx, ny = y, x
			case 6:
				nx, ny = h-1-y, x
			case 7:
				nx, ny = h-1-y, w-1-x
			case 8:
				nx, ny = y, w-1-x
			}
			dst.Set(nx, ny, src.At(b.Min.X+x, b.Min.Y+y))
		}
	}
	return dst
}
