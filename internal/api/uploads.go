package api

import (
	"crypto/rand"
	"encoding/hex"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"
)

func (s *Server) uploadImage(w http.ResponseWriter, r *http.Request) {
	kind := strings.ToLower(strings.TrimSpace(r.URL.Query().Get("kind")))
	if kind == "" {
		kind = "post"
	}
	policy := readUploadSettings(s.DB()).forKind(kind)
	maxMB := policy.MaxMB
	allowedTypes := policy.Types
	if kind == "avatar" {
		maxMB = avatarUploadMaxMB
		allowedTypes = []string{"jpg", "jpeg", "png", "gif", "webp"}
	}
	maxBytes := int64(maxMB) << 20
	r.Body = http.MaxBytesReader(w, r.Body, maxBytes+(1<<20))
	if err := r.ParseMultipartForm(maxBytes); err != nil {
		fail(w, http.StatusBadRequest, "文件不能超过 "+strconv.Itoa(maxMB)+"MB")
		return
	}
	file, header, err := r.FormFile("file")
	if err != nil {
		fail(w, http.StatusBadRequest, "请选择要上传的文件")
		return
	}
	defer file.Close()

	ext := strings.ToLower(strings.TrimPrefix(filepath.Ext(header.Filename), "."))
	if ext == "jpeg" {
		ext = "jpg"
	}
	meta, known := uploadTypeMeta(ext)
	if !known || !containsString(allowedTypes, ext) {
		if kind == "avatar" {
			fail(w, http.StatusBadRequest, "仅支持 JPG、PNG、GIF 或 WebP 图片")
			return
		}
		fail(w, http.StatusBadRequest, "不支持该文件类型，可上传 "+uploadTypeLabels(allowedTypes))
		return
	}

	head := make([]byte, 512)
	n, _ := io.ReadFull(file, head)
	head = head[:n]
	detected := strings.Split(http.DetectContentType(head), ";")[0]
	if meta.Image && detected != meta.Mime {
		fail(w, http.StatusBadRequest, "图片内容与扩展名不一致，请重新选择")
		return
	}
	if ext == "pdf" && detected != "application/pdf" {
		fail(w, http.StatusBadRequest, "PDF 文件内容无效")
		return
	}
	if (ext == "txt" || ext == "md") && !strings.HasPrefix(detected, "text/") && detected != "application/octet-stream" {
		fail(w, http.StatusBadRequest, "文本文件内容无效")
		return
	}
	if meta.Audio && !strings.HasPrefix(detected, "audio/") && detected != "application/octet-stream" {
		fail(w, http.StatusBadRequest, "音频内容与扩展名不一致")
		return
	}
	if meta.Video && !strings.HasPrefix(detected, "video/") && detected != "application/octet-stream" {
		fail(w, http.StatusBadRequest, "视频内容与扩展名不一致")
		return
	}
	if _, err := file.Seek(0, io.SeekStart); err != nil {
		fail(w, http.StatusBadRequest, "文件读取失败")
		return
	}
	body, err := io.ReadAll(io.LimitReader(file, maxBytes+1))
	if err != nil || int64(len(body)) > maxBytes {
		fail(w, http.StatusBadRequest, "文件不能超过 "+strconv.Itoa(maxMB)+"MB")
		return
	}
	if meta.Image {
		var ok bool
		body, ext, ok = s.moderateImage(w, r, body, header.Filename, ext, maxBytes)
		if !ok {
			return
		}
		if !containsString(allowedTypes, ext) {
			fail(w, http.StatusBadRequest, "图片处理结果格式不在允许列表")
			return
		}
	}
	dir := filepath.Join("data", "uploads", time.Now().Format("200601"))
	if err := os.MkdirAll(dir, 0o755); err != nil {
		fail(w, http.StatusInternalServerError, "文件保存失败")
		return
	}
	buf := make([]byte, 12)
	if _, err := rand.Read(buf); err != nil {
		fail(w, http.StatusInternalServerError, "文件保存失败")
		return
	}
	name := hex.EncodeToString(buf) + "." + ext
	path := filepath.Join(dir, name)
	if err := os.WriteFile(path, body, 0o644); err != nil {
		fail(w, http.StatusInternalServerError, "文件保存失败")
		return
	}
	display := strings.TrimSpace(header.Filename)
	if display == "" {
		display = name
	}
	kindName := "file"
	if meta.Image {
		kindName = "image"
	} else if meta.Audio {
		kindName = "audio"
	} else if meta.Video {
		kindName = "video"
	}
	ok(w, map[string]any{
		"url":     "/uploads/" + time.Now().Format("200601") + "/" + name,
		"name":    display,
		"size":    len(body),
		"type":    ext,
		"isImage": meta.Image,
		"kind":    kindName,
	})
}

func containsString(list []string, want string) bool {
	for _, item := range list {
		if item == want {
			return true
		}
	}
	return false
}
