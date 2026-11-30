package api

import (
	"regexp"
	"strings"

	"gorm.io/gorm"

	"github.com/hk0/tide/internal/store"
)

const (
	defaultUploadMaxMB = 10
	avatarUploadMaxMB  = 6
)

type uploadKindMeta struct {
	Label  string
	Mime   string
	Image  bool
	Audio  bool
	Video  bool
	Inline bool
}

var uploadKindMetaMap = map[string]uploadKindMeta{
	"jpg":  {Label: "JPG", Mime: "image/jpeg", Image: true},
	"jpeg": {Label: "JPEG", Mime: "image/jpeg", Image: true},
	"png":  {Label: "PNG", Mime: "image/png", Image: true},
	"gif":  {Label: "GIF", Mime: "image/gif", Image: true},
	"webp": {Label: "WebP", Mime: "image/webp", Image: true},
	"mp3":  {Label: "MP3", Mime: "audio/mpeg", Audio: true, Inline: true},
	"m4a":  {Label: "M4A", Mime: "audio/mp4", Audio: true, Inline: true},
	"wav":  {Label: "WAV", Mime: "audio/wav", Audio: true, Inline: true},
	"ogg":  {Label: "OGG", Mime: "audio/ogg", Audio: true, Inline: true},
	"flac": {Label: "FLAC", Mime: "audio/flac", Audio: true, Inline: true},
	"mp4":  {Label: "MP4", Mime: "video/mp4", Video: true, Inline: true},
	"webm": {Label: "WebM", Mime: "video/webm", Video: true, Inline: true},
	"mov":  {Label: "MOV", Mime: "video/quicktime", Video: true, Inline: true},
	"pdf":  {Label: "PDF", Mime: "application/pdf"},
	"txt":  {Label: "TXT", Mime: "text/plain"},
	"md":   {Label: "Markdown", Mime: "text/markdown"},
	"zip":  {Label: "ZIP", Mime: "application/zip"},
	"doc":  {Label: "Word", Mime: "application/msword"},
	"docx": {Label: "Word", Mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document"},
	"xls":  {Label: "Excel", Mime: "application/vnd.ms-excel"},
	"xlsx": {Label: "Excel", Mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"},
	"ppt":  {Label: "PPT", Mime: "application/vnd.ms-powerpoint"},
	"pptx": {Label: "PPT", Mime: "application/vnd.openxmlformats-officedocument.presentationml.presentation"},
}

var defaultUploadTypes = []string{"jpg", "jpeg", "png", "gif", "webp", "mp3", "m4a", "mp4", "webm", "pdf", "zip", "txt", "md", "doc", "docx", "xls", "xlsx", "ppt", "pptx"}

var customUploadExtPattern = regexp.MustCompile(`^[a-z0-9]{1,10}$`)

// Active content types stay blocked even when entered as a custom extension,
// because uploads are served from the site origin.
var blockedUploadExts = map[string]bool{
	"html": true, "htm": true, "xhtml": true, "shtml": true, "svg": true, "xml": true,
	"js": true, "mjs": true, "cjs": true, "css": true, "wasm": true, "swf": true,
	"php": true, "phtml": true, "jsp": true, "asp": true, "aspx": true, "cgi": true,
	"pl": true, "py": true, "rb": true, "sh": true, "bash": true, "bat": true, "cmd": true,
	"exe": true, "dll": true, "so": true, "dylib": true, "com": true, "msi": true,
	"jar": true, "apk": true, "ipa": true, "scr": true, "ps1": true, "vbs": true,
}

func validCustomUploadExt(ext string) bool {
	return customUploadExtPattern.MatchString(ext) && !blockedUploadExts[ext]
}

// uploadTypeMeta resolves built-in and administrator-defined custom extensions.
func uploadTypeMeta(ext string) (uploadKindMeta, bool) {
	if meta, ok := uploadKindMetaMap[ext]; ok {
		return meta, true
	}
	if !validCustomUploadExt(ext) {
		return uploadKindMeta{}, false
	}
	return uploadKindMeta{Label: strings.ToUpper(ext), Mime: "application/octet-stream"}, true
}

type uploadLimits struct {
	MaxMB int      `json:"maxMb"`
	Types []string `json:"types"`
}

type uploadSettings struct {
	Global       uploadLimits `json:"global"`
	Post         uploadLimits `json:"post"`
	Reply        uploadLimits `json:"reply"`
	PostInherit  bool         `json:"postInherit"`
	ReplyInherit bool         `json:"replyInherit"`
}

func cloneStrings(in []string) []string {
	return append([]string{}, in...)
}

func normalizeUploadTypes(in []string) []string {
	seen := map[string]bool{}
	out := make([]string, 0, len(in))
	for _, raw := range in {
		key := strings.ToLower(strings.TrimSpace(strings.TrimPrefix(raw, ".")))
		if key == "jpeg" {
			key = "jpg"
		}
		if _, valid := uploadTypeMeta(key); !valid || seen[key] {
			continue
		}
		seen[key] = true
		out = append(out, key)
	}
	if len(out) == 0 {
		return cloneStrings(defaultUploadTypes)
	}
	return out
}

func parseUploadTypes(raw string) []string {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return cloneStrings(defaultUploadTypes)
	}
	return normalizeUploadTypes(strings.Split(raw, ","))
}

func uploadTypesText(types []string) string {
	return strings.Join(normalizeUploadTypes(types), ",")
}

func uploadMax(raw string) int {
	n := 0
	for _, c := range raw {
		if c < '0' || c > '9' {
			return defaultUploadMaxMB
		}
		n = n*10 + int(c-'0')
		if n > 50 {
			return 50
		}
	}
	if n < 1 {
		return defaultUploadMaxMB
	}
	return n
}

func intersectUploadTypes(global, override []string) []string {
	allowed := map[string]bool{}
	for _, t := range global {
		allowed[t] = true
	}
	out := make([]string, 0, len(override))
	for _, t := range override {
		if allowed[t] {
			out = append(out, t)
		}
	}
	if len(out) == 0 {
		return cloneStrings(global)
	}
	return out
}

func effectiveUploadLimits(global, override uploadLimits, inherit bool) uploadLimits {
	if inherit {
		return uploadLimits{MaxMB: global.MaxMB, Types: cloneStrings(global.Types)}
	}
	maxMB := override.MaxMB
	if maxMB < 1 || maxMB > global.MaxMB {
		maxMB = global.MaxMB
	}
	return uploadLimits{MaxMB: maxMB, Types: intersectUploadTypes(global.Types, normalizeUploadTypes(override.Types))}
}

func defaultUploadSettings() uploadSettings {
	global := uploadLimits{MaxMB: defaultUploadMaxMB, Types: cloneStrings(defaultUploadTypes)}
	return uploadSettings{Global: global, Post: uploadLimits{MaxMB: global.MaxMB, Types: cloneStrings(global.Types)}, Reply: uploadLimits{MaxMB: global.MaxMB, Types: cloneStrings(global.Types)}, PostInherit: true, ReplyInherit: true}
}

func readUploadSettings(db *gorm.DB) uploadSettings {
	global := uploadLimits{
		MaxMB: uploadMax(store.GetSetting(db, "upload.max_mb", "10")),
		Types: parseUploadTypes(store.GetSetting(db, "upload.types", "")),
	}
	postInherit := store.GetSetting(db, "upload.post_inherit", "true") == "true"
	replyInherit := store.GetSetting(db, "upload.reply_inherit", "true") == "true"
	post := effectiveUploadLimits(global, uploadLimits{
		MaxMB: uploadMax(store.GetSetting(db, "upload.post_max_mb", "")),
		Types: parseUploadTypes(store.GetSetting(db, "upload.post_types", "")),
	}, postInherit)
	reply := effectiveUploadLimits(global, uploadLimits{
		MaxMB: uploadMax(store.GetSetting(db, "upload.reply_max_mb", "")),
		Types: parseUploadTypes(store.GetSetting(db, "upload.reply_types", "")),
	}, replyInherit)
	return uploadSettings{Global: global, Post: post, Reply: reply, PostInherit: postInherit, ReplyInherit: replyInherit}
}

func (u uploadSettings) forKind(kind string) uploadLimits {
	switch kind {
	case "post":
		return u.Post
	case "reply":
		return u.Reply
	default:
		return u.Global
	}
}

func uploadTypeLabels(types []string) string {
	labels := make([]string, 0, len(types))
	for _, t := range types {
		if meta, ok := uploadTypeMeta(t); ok {
			labels = append(labels, meta.Label)
		}
	}
	return strings.Join(labels, "、")
}

func isImageUploadType(ext string) bool {
	meta, ok := uploadKindMetaMap[ext]
	return ok && meta.Image
}

func isInlineUploadType(ext string) bool {
	meta, ok := uploadKindMetaMap[ext]
	return ok && (meta.Image || meta.Audio || meta.Video || meta.Inline)
}

func uploadContentType(ext string) string {
	if meta, ok := uploadKindMetaMap[ext]; ok {
		return meta.Mime
	}
	return ""
}

func minInt(a, b int) int {
	if a < b {
		return a
	}
	return b
}
