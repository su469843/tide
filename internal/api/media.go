package api

import (
	"fmt"
	"io/fs"
	"net/http"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"time"

	"github.com/hk0/tide/internal/store"
)

const mediaProtectWindow = 10 * time.Minute

var mediaExtensions = map[string]bool{
	".jpg":  true,
	".jpeg": true,
	".png":  true,
	".gif":  true,
	".webp": true,
}

type mediaItem struct {
	Path      string    `json:"path"`
	Name      string    `json:"name"`
	Ext       string    `json:"ext"`
	Size      int64     `json:"size"`
	Modified  time.Time `json:"modified"`
	Used      bool      `json:"used"`
	Usage     []string  `json:"usage"`
	Cleanable bool      `json:"cleanable"`
}

type mediaRef struct {
	Label string
	Text  string
}

type mediaScan struct {
	Items      []mediaItem
	UsedCount  int
	UnusedSize int64
	Types      map[string]int
}

func (s *Server) mediaReferences() []mediaRef {
	db := s.DB()
	refs := make([]mediaRef, 0, 32)
	if db == nil {
		return refs
	}
	var topics []store.Topic
	db.Select("raw_body", "body_html").Find(&topics)
	for _, t := range topics {
		refs = append(refs, mediaRef{Label: "主题内容", Text: t.RawBody + "\n" + t.BodyHTML})
	}
	var posts []store.Post
	db.Select("raw_body", "body_html").Find(&posts)
	for _, p := range posts {
		refs = append(refs, mediaRef{Label: "回复内容", Text: p.RawBody + "\n" + p.BodyHTML})
	}
	var users []store.User
	db.Select("avatar").Find(&users)
	for _, u := range users {
		if u.Avatar != "" {
			refs = append(refs, mediaRef{Label: "用户头像", Text: u.Avatar})
		}
	}
	var settings []store.Setting
	db.Select("key", "value").Find(&settings)
	for _, v := range settings {
		if v.Value != "" {
			refs = append(refs, mediaRef{Label: "系统设置", Text: v.Value})
		}
	}
	var emojis []store.EmojiItem
	db.Select("src").Find(&emojis)
	for _, e := range emojis {
		if e.Src != "" {
			refs = append(refs, mediaRef{Label: "表情资源", Text: e.Src})
		}
	}
	return refs
}

func scanMedia(refs []mediaRef) mediaScan {
	base := filepath.Join("data", "uploads")
	out := mediaScan{Types: map[string]int{}}
	_ = filepath.WalkDir(base, func(p string, d fs.DirEntry, err error) error {
		if err != nil || d == nil {
			return nil
		}
		if d.IsDir() {
			// .thumbs 是缩略图缓存，不参与媒体统计与清理。
			if p != base && strings.HasPrefix(d.Name(), ".") {
				return fs.SkipDir
			}
			return nil
		}
		ext := strings.ToLower(filepath.Ext(d.Name()))
		if !mediaExtensions[ext] {
			return nil
		}
		info, err := d.Info()
		if err != nil {
			return nil
		}
		rel, err := filepath.Rel(base, p)
		if err != nil || strings.HasPrefix(rel, "..") {
			return nil
		}
		kind := strings.TrimPrefix(ext, ".")
		out.Types[kind]++
		urlPath := "/uploads/" + filepath.ToSlash(rel)
		usage := make([]string, 0, 2)
		for _, ref := range refs {
			if ref.Text == "" || !strings.Contains(ref.Text, urlPath) {
				continue
			}
			seen := false
			for _, label := range usage {
				if label == ref.Label {
					seen = true
					break
				}
			}
			if !seen {
				usage = append(usage, ref.Label)
			}
		}
		used := len(usage) > 0
		cleanable := !used && time.Since(info.ModTime()) >= mediaProtectWindow
		if used {
			out.UsedCount++
		} else if cleanable {
			out.UnusedSize += info.Size()
		}
		out.Items = append(out.Items, mediaItem{
			Path:      urlPath,
			Name:      d.Name(),
			Ext:       kind,
			Size:      info.Size(),
			Modified:  info.ModTime(),
			Used:      used,
			Usage:     usage,
			Cleanable: cleanable,
		})
		return nil
	})
	sort.Slice(out.Items, func(i, j int) bool {
		return out.Items[i].Modified.After(out.Items[j].Modified)
	})
	return out
}

func (s *Server) adminMedia(w http.ResponseWriter, r *http.Request) {
	scan := scanMedia(s.mediaReferences())
	q := strings.ToLower(strings.TrimSpace(r.URL.Query().Get("q")))
	status := strings.TrimSpace(r.URL.Query().Get("status"))
	kind := strings.ToLower(strings.TrimSpace(r.URL.Query().Get("type")))
	sortBy := strings.TrimSpace(r.URL.Query().Get("sort"))

	items := make([]mediaItem, 0, len(scan.Items))
	for _, item := range scan.Items {
		if q != "" && !strings.Contains(strings.ToLower(item.Name), q) && !strings.Contains(strings.ToLower(item.Path), q) {
			continue
		}
		if status == "used" && !item.Used {
			continue
		}
		if status == "unused" && item.Used {
			continue
		}
		if kind != "" && kind != "all" && item.Ext != kind {
			continue
		}
		items = append(items, item)
	}
	switch sortBy {
	case "oldest":
		sort.Slice(items, func(i, j int) bool { return items[i].Modified.Before(items[j].Modified) })
	case "largest":
		sort.Slice(items, func(i, j int) bool { return items[i].Size > items[j].Size })
	}
	unusedCount := len(scan.Items) - scan.UsedCount
	total := len(items)
	page, size := pageParams(r)
	start := (page - 1) * size
	if start > total {
		start = total
	}
	end := start + size
	if end > total {
		end = total
	}
	ok(w, map[string]any{
		"items": items[start:end],
		"total": total,
		"page":  page,
		"size":  size,
		"summary": map[string]any{
			"total":      len(scan.Items),
			"used":       scan.UsedCount,
			"unused":     unusedCount,
			"unusedSize": scan.UnusedSize,
			"types":      scan.Types,
		},
	})
}

func (s *Server) cleanupUnusedMedia(w http.ResponseWriter, r *http.Request) {
	scan := scanMedia(s.mediaReferences())
	base := filepath.Join("data", "uploads")
	removed := 0
	var freed int64
	for _, item := range scan.Items {
		if item.Used || !item.Cleanable {
			continue
		}
		rel := strings.TrimPrefix(item.Path, "/uploads/")
		full := filepath.Join(base, filepath.FromSlash(rel))
		cleanBase := filepath.Clean(base) + string(os.PathSeparator)
		if !strings.HasPrefix(filepath.Clean(full), cleanBase) {
			continue
		}
		if err := os.Remove(full); err != nil {
			continue
		}
		removeThumbCache(rel)
		removed++
		freed += item.Size
	}
	s.audit(currentUser(r).ID, "media.cleanup", "media", 0, fmt.Sprintf("清理 %d 个文件，释放 %d 字节", removed, freed))
	ok(w, map[string]any{"removed": removed, "freed": freed})
}
