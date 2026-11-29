package api

import (
	"crypto/rand"
	"encoding/hex"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"
)

const maxUploadBytes = 6 << 20

var imageExports = map[string]string{
	"image/jpeg": ".jpg",
	"image/png":  ".png",
	"image/gif":  ".gif",
	"image/webp": ".webp",
}

func (s *Server) uploadImage(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, maxUploadBytes+(1<<20))
	if err := r.ParseMultipartForm(maxUploadBytes); err != nil {
		fail(w, http.StatusBadRequest, "图片上传失败，文件不能超过 6MB")
		return
	}
	file, _, err := r.FormFile("file")
	if err != nil {
		fail(w, http.StatusBadRequest, "请选择要上传的图片")
		return
	}
	defer file.Close()

	head := make([]byte, 512)
	n, _ := io.ReadFull(file, head)
	head = head[:n]
	ctype := strings.Split(http.DetectContentType(head), ";")[0]
	ext, allowed := imageExports[ctype]
	if !allowed {
		fail(w, http.StatusBadRequest, "仅支持 JPG、PNG、GIF 或 WebP 图片")
		return
	}
	if _, err := file.Seek(0, io.SeekStart); err != nil {
		fail(w, http.StatusBadRequest, "图片读取失败")
		return
	}
	body, err := io.ReadAll(io.LimitReader(file, maxUploadBytes+1))
	if err != nil || len(body) > maxUploadBytes {
		fail(w, http.StatusBadRequest, "图片不能超过 6MB")
		return
	}
	dir := filepath.Join("data", "uploads", time.Now().Format("200601"))
	if err := os.MkdirAll(dir, 0o755); err != nil {
		fail(w, http.StatusInternalServerError, "图片保存失败")
		return
	}
	buf := make([]byte, 12)
	if _, err := rand.Read(buf); err != nil {
		fail(w, http.StatusInternalServerError, "图片保存失败")
		return
	}
	name := hex.EncodeToString(buf) + ext
	path := filepath.Join(dir, name)
	if err := os.WriteFile(path, body, 0o644); err != nil {
		fail(w, http.StatusInternalServerError, "图片保存失败")
		return
	}
	ok(w, map[string]any{"url": "/uploads/" + time.Now().Format("200601") + "/" + name})
}
