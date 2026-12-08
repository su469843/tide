//go:build official

package official

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"math"
	"net"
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
	musicVersion = "0.1.2"
	musicAPIBase = "https://api.hk0.cc/api/music"
	qsyyAPIBase  = "https://api.hk0.cc/api/qsyy"
	musicMaxBody = 2 << 20
)

var (
	musicKaraokeLine = regexp.MustCompile(`^\[(\d+),\d+\](.*)$`)
	musicTagPattern  = regexp.MustCompile(`<[^>]*>`)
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
	client       *http.Client
	streamClient *http.Client
	base         string
	qsyy         string
	limiter      *musicLimiter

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
		client:       &http.Client{Timeout: 15 * time.Second},
		streamClient: &http.Client{Timeout: 0},
		base:         musicAPIBase,
		qsyy:         qsyyAPIBase,
		limiter:      newMusicLimiter(),
		cache:        make(map[string]*musicCacheEntry),
	}
}

func (s *musicService) routes() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("/search", s.handleSearch)
	mux.HandleFunc("/song", s.handleSong)
	mux.HandleFunc("/url", s.handleURL)
	mux.HandleFunc("/stream", s.handleStream)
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
	if platform == "qishui" {
		data, err := s.cached(r.Context(), "qsyy:"+id, 20*time.Minute, func(ctx context.Context) (json.RawMessage, error) {
			return s.fetchQsyy(ctx, id)
		})
		if err != nil {
			plugin.Fail(w, http.StatusBadGateway, err.Error())
			return
		}
		plugin.OK(w, data)
		return
	}
	values := url.Values{}
	values.Set("type", "url")
	values.Set("platform", platform)
	values.Set("id", id)
	values.Set("quality", musicQuality(q.Get("quality")))
	s.respond(w, r, values, 20*time.Minute)
}

func (s *musicService) handleStream(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet && r.Method != http.MethodHead {
		w.Header().Set("Allow", "GET, HEAD")
		plugin.Fail(w, http.StatusMethodNotAllowed, "仅支持 GET 请求")
		return
	}
	platform, id, ok := musicTarget(w, r.URL.Query())
	if !ok {
		return
	}
	values := url.Values{}
	values.Set("type", "url")
	values.Set("platform", platform)
	values.Set("id", id)
	values.Set("quality", musicQuality(r.URL.Query().Get("quality")))
	key := values.Encode()
	load := func(ctx context.Context) (json.RawMessage, error) {
		return s.fetch(ctx, values)
	}
	if platform == "qishui" {
		key = "qsyy:" + id
		load = func(ctx context.Context) (json.RawMessage, error) {
			return s.fetchQsyy(ctx, id)
		}
	}
	raw, err := s.cached(r.Context(), key, 20*time.Minute, load)
	if err != nil {
		plugin.Fail(w, http.StatusBadGateway, err.Error())
		return
	}
	var track struct {
		URL    string `json:"url"`
		Reason string `json:"reason"`
	}
	if err := json.Unmarshal(raw, &track); err != nil || strings.TrimSpace(track.URL) == "" {
		plugin.Fail(w, http.StatusBadGateway, "暂时无法获取播放地址")
		return
	}
	streamURL, err := musicStreamURL(track.URL)
	if err != nil {
		plugin.Fail(w, http.StatusBadGateway, "播放地址无效")
		return
	}
	req, err := http.NewRequestWithContext(r.Context(), http.MethodGet, streamURL.String(), nil)
	if err != nil {
		plugin.Fail(w, http.StatusBadGateway, "播放请求失败")
		return
	}
	req.Header.Set("User-Agent", "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36")
	req.Header.Set("Accept", "*/*")
	if rg := r.Header.Get("Range"); rg != "" {
		req.Header.Set("Range", rg)
	}
	resp, err := s.streamClient.Do(req)
	if err != nil {
		plugin.Fail(w, http.StatusBadGateway, "音频源暂时不可用")
		return
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 400 {
		plugin.Fail(w, http.StatusBadGateway, "音频源暂时不可用")
		return
	}
	for _, header := range []string{"Content-Type", "Content-Length", "Content-Range", "Accept-Ranges", "Cache-Control", "Last-Modified", "ETag"} {
		if value := resp.Header.Get(header); value != "" {
			w.Header().Set(header, value)
		}
	}
	if w.Header().Get("Accept-Ranges") == "" {
		w.Header().Set("Accept-Ranges", "bytes")
	}
	w.WriteHeader(resp.StatusCode)
	if r.Method == http.MethodHead {
		return
	}
	_, _ = io.Copy(w, resp.Body)
}

func musicStreamURL(raw string) (*url.URL, error) {
	u, err := url.Parse(strings.TrimSpace(raw))
	if err != nil || u.Host == "" {
		return nil, errors.New("invalid url")
	}
	if u.Scheme != "http" && u.Scheme != "https" {
		return nil, errors.New("invalid scheme")
	}
	host := u.Hostname()
	if strings.EqualFold(host, "localhost") {
		return nil, errors.New("blocked host")
	}
	if ip := net.ParseIP(host); ip != nil {
		if ip.IsLoopback() || ip.IsPrivate() || ip.IsLinkLocalUnicast() || ip.IsLinkLocalMulticast() || ip.IsUnspecified() {
			return nil, errors.New("blocked host")
		}
	}
	return u, nil
}

func (s *musicService) handleLyric(w http.ResponseWriter, r *http.Request) {
	if !musicGet(w, r) {
		return
	}
	platform, id, ok := musicTarget(w, r.URL.Query())
	if !ok {
		return
	}
	if platform != "qishui" {
		s.handleByID(w, r, "lyric", 12*time.Hour)
		return
	}
	data, err := s.cached(r.Context(), "qsyy:"+id, 12*time.Hour, func(ctx context.Context) (json.RawMessage, error) {
		return s.fetchQsyy(ctx, id)
	})
	if err != nil {
		plugin.Fail(w, http.StatusBadGateway, err.Error())
		return
	}
	var payload struct {
		Lyric string `json:"lyric"`
	}
	if err := json.Unmarshal(data, &payload); err != nil {
		plugin.OK(w, map[string]string{"lrc": ""})
		return
	}
	plugin.OK(w, map[string]string{"lrc": musicKaraokeToLRC(payload.Lyric)})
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

func musicQishuiShareURL(id string) string {
	return "https://music.douyin.com/qishui/share/track?track_id=" + url.QueryEscape(id)
}

func (s *musicService) fetchQsyy(ctx context.Context, id string) (json.RawMessage, error) {
	if err := s.limiter.wait(ctx); err != nil {
		return nil, errors.New("音乐服务请求超时")
	}
	values := url.Values{}
	values.Set("url", musicQishuiShareURL(id))
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, s.qsyy+"?"+values.Encode(), nil)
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

func musicKaraokeToLRC(raw string) string {
	if strings.TrimSpace(raw) == "" {
		return ""
	}
	lines := make([]string, 0, 64)
	for _, line := range strings.Split(strings.ReplaceAll(raw, "\r\n", "\n"), "\n") {
		line = strings.TrimSpace(line)
		if line == "" {
			continue
		}
		match := musicKaraokeLine.FindStringSubmatch(line)
		if match == nil {
			lines = append(lines, line)
			continue
		}
		start, err := strconv.ParseInt(match[1], 10, 64)
		if err != nil || start < 0 {
			continue
		}
		text := strings.TrimSpace(musicTagPattern.ReplaceAllString(match[2], ""))
		if text == "" {
			continue
		}
		minutes := start / 60000
		seconds := (start % 60000) / 1000
		centis := (start % 1000) / 10
		lines = append(lines, "["+strconv.FormatInt(minutes, 10)+":"+fmtSeconds(seconds)+"."+fmtCentis(centis)+"]"+text)
	}
	return strings.Join(lines, "\n")
}

func fmtSeconds(value int64) string {
	if value < 10 {
		return "0" + strconv.FormatInt(value, 10)
	}
	return strconv.FormatInt(value, 10)
}

func fmtCentis(value int64) string {
	if value < 10 {
		return "0" + strconv.FormatInt(value, 10)
	}
	return strconv.FormatInt(value, 10)
}

func (s *musicService) fetch(ctx context.Context, values url.Values) (json.RawMessage, error) {
	if err := s.limiter.wait(ctx); err != nil {
		return nil, errors.New("音乐服务请求超时")
	}
	upstream := url.Values{}
	for key, value := range values {
		upstream[key] = value
	}
	if upstream.Get("type") == "search" && upstream.Get("platform") == "qq" {
		upstream.Set("platform", "tencent")
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, s.base+"?"+upstream.Encode(), nil)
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
