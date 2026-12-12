package api

import (
	"crypto/sha1"
	"encoding/hex"
	"image"
	"image/color"
	"image/draw"
	"image/jpeg"
	"io"
	"net/http"
	"os"
	"path"
	"path/filepath"
	"strconv"
	"strings"
	"sync"

	xdraw "golang.org/x/image/draw"
	_ "golang.org/x/image/webp"
)

const (
	thumbDir      = "data/uploads/.thumbs"
	thumbQuality  = 80
	maxThumbBytes = 24 << 20
)

// thumbWidths 只接受常用宽度，避免任意参数把服务器当成图片处理服务。
var thumbWidths = map[int]bool{160: true, 240: true, 320: true, 480: true, 640: true, 960: true, 1280: true}

var thumbLocks sync.Map

func uploadThumbLock(key string) *sync.Mutex {
	v, _ := thumbLocks.LoadOrStore(key, &sync.Mutex{})
	return v.(*sync.Mutex)
}

// uploadsStatic 在静态文件服务前加一层按需缩略图：/uploads/x.jpg?w=640。
// 首次访问生成并缓存到 data/uploads/.thumbs，之后直接命中缓存；
// 原图不存在、格式不支持或本来就比目标窄时回退到原图。
func (s *Server) uploadsStatic() http.Handler {
	files := http.StripPrefix("/uploads/", http.FileServer(http.Dir("data/uploads")))
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if raw := r.URL.Query().Get("w"); raw != "" {
			if width, err := strconv.Atoi(raw); err == nil && thumbWidths[width] {
				if s.serveUploadThumb(w, r, width) {
					return
				}
			}
		}
		files.ServeHTTP(w, r)
	})
}

// uploadRelPath 把 /uploads/202612/a.jpg 转成相对 data/uploads 的路径，并挡掉穿越与隐藏目录。
func uploadRelPath(urlPath string) (string, bool) {
	if !strings.HasPrefix(urlPath, "/uploads/") {
		return "", false
	}
	rel := path.Clean(strings.TrimPrefix(urlPath, "/uploads/"))
	if rel == "" || rel == "." || strings.HasPrefix(rel, ".") || strings.HasPrefix(rel, "..") {
		return "", false
	}
	return rel, true
}

func (s *Server) serveUploadThumb(w http.ResponseWriter, r *http.Request, width int) bool {
	rel, ok := uploadRelPath(r.URL.Path)
	if !ok {
		return false
	}
	switch strings.ToLower(filepath.Ext(rel)) {
	case ".jpg", ".jpeg", ".png", ".webp":
	default:
		return false
	}
	src := filepath.Join("data/uploads", filepath.FromSlash(rel))
	info, err := os.Stat(src)
	if err != nil || info.IsDir() {
		return false
	}
	sum := sha1.Sum([]byte(rel + "|" + strconv.Itoa(width)))
	key := hex.EncodeToString(sum[:])
	dst := filepath.Join(thumbDir, key+".jpg")

	if _, err := os.Stat(dst); err != nil {
		lock := uploadThumbLock(key)
		lock.Lock()
		if _, err := os.Stat(dst); err != nil {
			if !buildThumb(src, dst, width) {
				lock.Unlock()
				return false
			}
		}
		lock.Unlock()
	}
	// 缩略图统一是 JPEG；原图可能是 png/webp，必须覆盖外层按扩展名推断的 Content-Type。
	w.Header().Set("Content-Type", "image/jpeg")
	w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
	http.ServeFile(w, r, dst)
	return true
}

// removeThumbCache 在原图删除后清掉对应缓存，避免 .thumbs 里积累孤儿文件。
func removeThumbCache(rel string) {
	for width := range thumbWidths {
		sum := sha1.Sum([]byte(rel + "|" + strconv.Itoa(width)))
		os.Remove(filepath.Join(thumbDir, hex.EncodeToString(sum[:])+".jpg"))
	}
}

// buildThumb 把 src 缩放到指定宽度并写成 JPEG。原图比目标窄时返回 false，让调用方用原图。
func buildThumb(src, dst string, width int) bool {
	f, err := os.Open(src)
	if err != nil {
		return false
	}
	defer f.Close()
	img, _, err := image.Decode(io.LimitReader(f, maxThumbBytes))
	if err != nil {
		return false
	}
	b := img.Bounds()
	if b.Dx() <= width || b.Dy() <= 0 {
		return false
	}
	height := b.Dy() * width / b.Dx()
	if height < 1 {
		height = 1
	}
	out := image.NewRGBA(image.Rect(0, 0, width, height))
	// PNG 透明区域在 JPEG 里会变黑，先铺白底。
	draw.Draw(out, out.Bounds(), &image.Uniform{C: color.White}, image.Point{}, draw.Src)
	xdraw.CatmullRom.Scale(out, out.Bounds(), img, b, xdraw.Over, nil)

	if err := os.MkdirAll(filepath.Dir(dst), 0o755); err != nil {
		return false
	}
	tmp, err := os.CreateTemp(filepath.Dir(dst), "thumb-*.tmp")
	if err != nil {
		return false
	}
	if err := jpeg.Encode(tmp, out, &jpeg.Options{Quality: thumbQuality}); err != nil {
		tmp.Close()
		os.Remove(tmp.Name())
		return false
	}
	if err := tmp.Close(); err != nil {
		os.Remove(tmp.Name())
		return false
	}
	if err := os.Rename(tmp.Name(), dst); err != nil {
		os.Remove(tmp.Name())
		return false
	}
	return true
}
