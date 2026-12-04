//go:build official

package official

import (
	"bytes"
	"context"
	"encoding/binary"
	"errors"
	"fmt"
	"image"
	"image/jpeg"
	"image/png"
	"strings"

	xdraw "golang.org/x/image/draw"

	"github.com/hk0/tide/internal/plugin"
)

const (
	imageOptimizerID      = "image-optimizer"
	imageOptimizerVersion = "0.1.0"
	imageMaxPixels        = 24_000_000
	imageMaxSide          = 4096
	imageMinSide          = 320
	imageDefaultSide      = 1920
	imageDefaultQuality   = 82
)

var imageSlots = make(chan struct{}, 2)

type imageSettings struct {
	Enabled   bool
	MaxWidth  int
	MaxHeight int
	Quality   int
}

func newImageOptimizer() plugin.Plugin {
	cfg := imageDefaults()
	return plugin.Plugin{
		Definition: plugin.Definition{
			ID:          imageOptimizerID,
			Name:        "图片压缩",
			Version:     imageOptimizerVersion,
			Description: "上传前按最大边长与 JPEG 质量压缩图片，保留原格式并限制解码像素与并发。",
			Official:    true,
			Defaults:    imageConfig(cfg),
		},
		Hooks: map[string]plugin.HookFunc{
			plugin.HookImageBeforePublish: optimizeImage,
		},
		NormalizeConfig: normalizeImageConfig,
	}
}

func imageDefaults() imageSettings {
	return imageSettings{MaxWidth: imageDefaultSide, MaxHeight: imageDefaultSide, Quality: imageDefaultQuality}
}

func imageConfig(cfg imageSettings) plugin.Config {
	return plugin.Config{
		"enabled":   cfg.Enabled,
		"maxWidth":  cfg.MaxWidth,
		"maxHeight": cfg.MaxHeight,
		"quality":   cfg.Quality,
	}
}

func normalizeImageConfig(raw plugin.Config) (plugin.Config, error) {
	cfg := imageDefaults()
	if value, ok := raw["enabled"]; ok {
		parsed, err := imageBool(value)
		if err != nil {
			return nil, errors.New("enabled must be a boolean")
		}
		cfg.Enabled = parsed
	}
	for key, target := range map[string]*int{"maxWidth": &cfg.MaxWidth, "maxHeight": &cfg.MaxHeight} {
		if value, ok := raw[key]; ok {
			parsed, err := imageInt(value)
			if err != nil || parsed < imageMinSide || parsed > imageMaxSide {
				return nil, fmt.Errorf("%s must be an integer from %d to %d", key, imageMinSide, imageMaxSide)
			}
			*target = parsed
		}
	}
	if value, ok := raw["quality"]; ok {
		parsed, err := imageInt(value)
		if err != nil || parsed < 40 || parsed > 95 {
			return nil, errors.New("quality must be an integer from 40 to 95")
		}
		cfg.Quality = parsed
	}
	return imageConfig(cfg), nil
}

func optimizeImage(ctx context.Context, runtime *plugin.Context, raw any) (any, error) {
	payload, ok := raw.(plugin.ImageBeforePublishPayload)
	if !ok {
		return nil, errors.New("image.before_publish requires plugin.ImageBeforePublishPayload")
	}
	cfg := imageSettingsFromConfig(runtime.Settings)
	if !cfg.Enabled || len(payload.Data) == 0 {
		return plugin.ImageDecision{}, nil
	}
	head, format, err := image.DecodeConfig(bytes.NewReader(payload.Data))
	if err != nil {
		return plugin.ImageDecision{}, nil
	}
	if format != "jpeg" && format != "png" {
		return plugin.ImageDecision{}, nil
	}
	if head.Width <= 0 || head.Height <= 0 || int64(head.Width)*int64(head.Height) > imageMaxPixels {
		return plugin.ImageDecision{Blocked: true, Provider: imageOptimizerID, Reason: "图片像素过大"}, nil
	}
	if head.Width <= cfg.MaxWidth && head.Height <= cfg.MaxHeight {
		return plugin.ImageDecision{}, nil
	}

	select {
	case imageSlots <- struct{}{}:
		defer func() { <-imageSlots }()
	case <-ctx.Done():
		return plugin.ImageDecision{}, nil
	}

	src, _, err := image.Decode(bytes.NewReader(payload.Data))
	if err != nil {
		return plugin.ImageDecision{Blocked: true, Provider: imageOptimizerID, Reason: "图片无法解析"}, nil
	}
	src = applyOrientation(src, jpegOrientation(payload.Data))
	bounds := src.Bounds()
	if bounds.Dx() <= 0 || bounds.Dy() <= 0 {
		return plugin.ImageDecision{}, nil
	}
	width := bounds.Dx()
	height := bounds.Dy()
	scale := 1.0
	if width > cfg.MaxWidth {
		scale = float64(cfg.MaxWidth) / float64(width)
	}
	if height > cfg.MaxHeight {
		next := float64(cfg.MaxHeight) / float64(height)
		if next < scale {
			scale = next
		}
	}
	targetW := width
	targetH := height
	if scale < 1 {
		targetW = max(1, int(float64(width)*scale))
		targetH = max(1, int(float64(height)*scale))
	}
	dst := image.NewRGBA(image.Rect(0, 0, targetW, targetH))
	xdraw.CatmullRom.Scale(dst, dst.Bounds(), src, bounds, xdraw.Over, nil)

	ext := "jpg"
	if format == "png" {
		ext = "png"
	}
	var out bytes.Buffer
	if format == "jpeg" {
		if err := jpeg.Encode(&out, dst, &jpeg.Options{Quality: cfg.Quality}); err != nil {
			return plugin.ImageDecision{}, err
		}
	} else {
		if err := png.Encode(&out, dst); err != nil {
			return plugin.ImageDecision{}, err
		}
	}
	if out.Len() == 0 || out.Len() >= len(payload.Data) {
		return plugin.ImageDecision{}, nil
	}
	return plugin.ImageDecision{
		Provider:  imageOptimizerID,
		Data:      out.Bytes(),
		Extension: ext,
	}, nil
}

func imageSettingsFromConfig(raw plugin.Config) imageSettings {
	cfg := imageDefaults()
	if value, ok := raw["enabled"]; ok {
		if parsed, err := imageBool(value); err == nil {
			cfg.Enabled = parsed
		}
	}
	if parsed, err := imageInt(raw["maxWidth"]); err == nil && parsed >= imageMinSide && parsed <= imageMaxSide {
		cfg.MaxWidth = parsed
	}
	if parsed, err := imageInt(raw["maxHeight"]); err == nil && parsed >= imageMinSide && parsed <= imageMaxSide {
		cfg.MaxHeight = parsed
	}
	if parsed, err := imageInt(raw["quality"]); err == nil && parsed >= 40 && parsed <= 95 {
		cfg.Quality = parsed
	}
	return cfg
}

func imageBool(value any) (bool, error) {
	switch typed := value.(type) {
	case bool:
		return typed, nil
	case string:
		switch strings.ToLower(strings.TrimSpace(typed)) {
		case "true", "1", "on", "yes":
			return true, nil
		case "false", "0", "off", "no":
			return false, nil
		}
	}
	return false, errors.New("not a boolean")
}

func imageInt(value any) (int, error) {
	switch typed := value.(type) {
	case int:
		return typed, nil
	case int32:
		return int(typed), nil
	case int64:
		return int(typed), nil
	case uint:
		return int(typed), nil
	case float64:
		return int(typed), nil
	case string:
		var parsed int
		_, err := fmt.Sscanf(strings.TrimSpace(typed), "%d", &parsed)
		return parsed, err
	default:
		return 0, errors.New("not an integer")
	}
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
		if offset+4 > len(data) {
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
		tag := order.Uint16(tiff[entry : entry+2])
		if tag == 0x0112 {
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
