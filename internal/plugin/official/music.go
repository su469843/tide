//go:build official

package official

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"math"
	"net/http"
	"net/url"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/hk0/tide/internal/plugin"
)

const (
	musicID      = "music-search"
	musicVersion = "0.1.0"
	musicAPIBase = "https://api.hk0.cc/api/music"
	musicMaxBody = 2 << 20
)

var musicIDPattern = regexp.MustCompile(`^[A-Za-z0-9_-]{1,80}$`)

var musicPlatforms = map[string]string{
	"qq":      "QQ音乐",
	"netease": "网易云音乐",
	"kuwo":    "酷我音乐",
	"kugou":   "酷狗音乐",
	"migu":    "咪咕音乐",
	"qishui":  "汽水音乐",
}

type musicService struct {
	client  *http.Client
	base    string
	limiter *musicLimiter

	mu    sync.Mutex
	cache map[string]*musicCacheEntry
}

type musicCacheEntry struct {
	data    json.RawMessage
	err     error
	expires time.Time
	ready   chan struct{}
}

type musicLimiter struct {
	mu     sync.Mutex
	tokens float64
	last   time.Time
	rate   float64
	burst  float64
}

func newMusicLimiter() *musicLimiter {
	return &musicLimiter{tokens: 8, last: time.Now(), rate: 8, burst: 8}
}

func (l *musicLimiter) wait(ctx context.Context) error {
	for {
		l.mu.Lock()
		now := time.Now()
		l.tokens = math.Min(l.burst, l.tokens+now.Sub(l.last).Seconds()*l.rate)
		l.last = now
		if l.tokens >= 1 {
			l.tokens--
			l.mu.Unlock()
			return nil
		}
		delay := time.Duration((1-l.tokens)/l.rate*float64(time.Second)) + time.Millisecond
		l.mu.Unlock()
		timer := time.NewTimer(delay)
		select {
		case <-ctx.Done():
			timer.Stop()
			return ctx.Err()
		case <-timer.C:
		}
	}
}

func newMusic() plugin.Plugin {
	svc := newMusicService()
	return plugin.Plugin{
		Definition: plugin.Definition{
			ID:          musicID,
			Name:        "音乐搜索",
			Version:     musicVersion,
			Description: "聚合 QQ、网易云、酷我、酷狗、咪咕、汽水音乐，支持搜索、播放直链与同步歌词。",
			Official:    true,
			Defaults:    plugin.Config{},
		},
		Routes: func(*plugin.Context) http.Handler {
			return svc.routes()
		},
	}
}

func newMusicService() *musicService {
	return &musicService{
		client:  &http.Client{Timeout: 15 * time.Second},
		base:    musicAPIBase,
		limiter: newMusicLimiter(),
		cache:   make(map[string]*musicCacheEntry),
	}
}

func (s *musicService) routes() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("/search", s.handleSearch)
	mux.HandleFunc("/song", s.handleSong)
	mux.HandleFunc("/url", s.handleURL)
	mux.HandleFunc("/lyric", s.handleLyric)
	mux.HandleFunc("/platforms", s.handlePlatforms)
	return mux
}

func (s *musicService) handleSearch(w http.ResponseWriter, r *http.Request) {
	if !musicGet(w, r) {
		return
	}
	q := r.URL.Query()
	keyword := strings.TrimSpace(q.Get("keyword"))
	if keyword == "" {
		plugin.Fail(w, http.StatusBadRequest, "请输入搜索关键词")
		return
	}
	if len([]rune(keyword)) > 100 {
		plugin.Fail(w, http.StatusBadRequest, "搜索关键词过长")
		return
	}
	values := url.Values{}
	values.Set("type", "search")
	values.Set("keyword", keyword)
	values.Set("platform", musicPlatform(q.Get("platform")))
	values.Set("page", strconv.Itoa(musicInt(q.Get("page"), 1, 1, 100)))
	values.Set("limit", strconv.Itoa(musicInt(q.Get("limit"), 10, 1, 30)))
	s.respond(w, r, values, 5*time.Minute)
}

func (s *musicService) handleSong(w http.ResponseWriter, r *http.Request) {
	s.handleByID(w, r, "song", 12*time.Hour)
}

func (s *musicService) handleURL(w http.ResponseWriter, r *http.Request) {
	if !musicGet(w, r) {
		return
	}
	q := r.URL.Query()
	platform, id, ok := musicTarget(w, q)
	if !ok {
		return
	}
	values := url.Values{}
	values.Set("type", "url")
	values.Set("platform", platform)
	values.Set("id", id)
	values.Set("quality", musicQuality(q.Get("quality")))
	s.respond(w, r, values, 20*time.Minute)
}

func (s *musicService) handleLyric(w http.ResponseWriter, r *http.Request) {
	s.handleByID(w, r, "lyric", 12*time.Hour)
}

func (s *musicService) handleByID(w http.ResponseWriter, r *http.Request, kind string, ttl time.Duration) {
	if !musicGet(w, r) {
		return
	}
	platform, id, ok := musicTarget(w, r.URL.Query())
	if !ok {
		return
	}
	values := url.Values{}
	values.Set("type", kind)
	values.Set("platform", platform)
	values.Set("id", id)
	s.respond(w, r, values, ttl)
}

func (s *musicService) handlePlatforms(w http.ResponseWriter, r *http.Request) {
	if !musicGet(w, r) {
		return
	}
	values := url.Values{}
	values.Set("type", "platforms")
	s.respond(w, r, values, 24*time.Hour)
}

func (s *musicService) respond(w http.ResponseWriter, r *http.Request, values url.Values, ttl time.Duration) {
	key := values.Encode()
	data, err := s.cached(r.Context(), key, ttl, func(ctx context.Context) (json.RawMessage, error) {
		return s.fetch(ctx, values)
	})
	if err != nil {
		plugin.Fail(w, http.StatusBadGateway, err.Error())
		return
	}
	plugin.OK(w, data)
}

func (s *musicService) fetch(ctx context.Context, values url.Values) (json.RawMessage, error) {
	if err := s.limiter.wait(ctx); err != nil {
		return nil, errors.New("音乐服务请求超时")
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, s.base+"?"+values.Encode(), nil)
	if err != nil {
		return nil, errors.New("音乐服务请求失败")
	}
	req.Header.Set("Accept", "application/json")
	req.Header.Set("User-Agent", "Tide/"+musicVersion)
	resp, err := s.client.Do(req)
	if err != nil {
		return nil, errors.New("音乐服务暂时不可用")
	}
	defer resp.Body.Close()
	body, err := io.ReadAll(io.LimitReader(resp.Body, musicMaxBody))
	if err != nil {
		return nil, errors.New("音乐服务响应异常")
	}
	if resp.StatusCode != http.StatusOK {
		return nil, errors.New("音乐服务响应异常")
	}
	var payload struct {
		Code int             `json:"code"`
		Msg  string          `json:"msg"`
		Data json.RawMessage `json:"data"`
	}
	if err := json.Unmarshal(body, &payload); err != nil {
		return nil, errors.New("音乐服务响应异常")
	}
	if payload.Code != http.StatusOK {
		msg := strings.TrimSpace(payload.Msg)
		if msg == "" {
			msg = "音乐服务返回错误"
		}
		return nil, errors.New(msg)
	}
	if len(payload.Data) == 0 {
		return json.RawMessage("null"), nil
	}
	return payload.Data, nil
}

func (s *musicService) cached(ctx context.Context, key string, ttl time.Duration, fetch func(context.Context) (json.RawMessage, error)) (json.RawMessage, error) {
	s.mu.Lock()
	if entry, ok := s.cache[key]; ok {
		if entry.ready != nil {
			ready := entry.ready
			s.mu.Unlock()
			select {
			case <-ready:
				return entry.data, entry.err
			case <-ctx.Done():
				return nil, ctx.Err()
			}
		}
		if time.Now().Before(entry.expires) {
			data := entry.data
			s.mu.Unlock()
			return data, nil
		}
	}
	entry := &musicCacheEntry{ready: make(chan struct{})}
	s.cache[key] = entry
	s.mu.Unlock()

	data, err := fetch(ctx)

	s.mu.Lock()
	if err != nil {
		delete(s.cache, key)
	} else {
		entry.data = data
		entry.expires = time.Now().Add(ttl)
	}
	entry.err = err
	close(entry.ready)
	entry.ready = nil
	s.mu.Unlock()
	return data, err
}

func musicGet(w http.ResponseWriter, r *http.Request) bool {
	if r.Method != http.MethodGet {
		w.Header().Set("Allow", http.MethodGet)
		plugin.Fail(w, http.StatusMethodNotAllowed, "仅支持 GET 请求")
		return false
	}
	return true
}

func musicTarget(w http.ResponseWriter, q url.Values) (string, string, bool) {
	platform := strings.TrimSpace(q.Get("platform"))
	if _, ok := musicPlatforms[platform]; !ok {
		plugin.Fail(w, http.StatusBadRequest, "不支持的平台")
		return "", "", false
	}
	id := strings.TrimSpace(q.Get("id"))
	if !musicIDPattern.MatchString(id) {
		plugin.Fail(w, http.StatusBadRequest, "歌曲编号无效")
		return "", "", false
	}
	return platform, id, true
}

func musicPlatform(raw string) string {
	platform := strings.ToLower(strings.TrimSpace(raw))
	if platform == "" {
		return "all"
	}
	if _, ok := musicPlatforms[platform]; ok {
		return platform
	}
	return "all"
}

func musicQuality(raw string) string {
	switch strings.ToLower(strings.TrimSpace(raw)) {
	case "exhigh", "lossless", "hires":
		return strings.ToLower(strings.TrimSpace(raw))
	default:
		return "standard"
	}
}

func musicInt(raw string, fallback, min, max int) int {
	value, err := strconv.Atoi(strings.TrimSpace(raw))
	if err != nil {
		return fallback
	}
	if value < min {
		return min
	}
	if value > max {
		return max
	}
	return value
}
