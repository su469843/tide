//go:build official

package official

import (
	"context"
	"encoding/json"
	"net"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
)

func TestMusicSearchProxies(t *testing.T) {
	var hits int32
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		atomic.AddInt32(&hits, 1)
		if r.URL.Query().Get("type") != "search" || r.URL.Query().Get("keyword") != "晴天" || r.URL.Query().Get("platform") != "qq" {
			t.Errorf("unexpected upstream query: %s", r.URL.RawQuery)
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"code":200,"msg":"success","data":{"list":[{"id":"abc","name":"晴天"}]}}`))
	}))
	defer upstream.Close()

	svc := newMusicService()
	svc.base = upstream.URL
	handler := svc.routes()

	for i := 0; i < 2; i++ {
		rec := httptest.NewRecorder()
		handler.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/search?keyword=晴天&platform=qq", nil))
		if rec.Code != http.StatusOK {
			t.Fatalf("search status = %d body=%s", rec.Code, rec.Body.String())
		}
		var payload struct {
			OK   bool `json:"ok"`
			Data struct {
				List []struct {
					Name string `json:"name"`
				} `json:"list"`
			} `json:"data"`
		}
		if err := json.Unmarshal(rec.Body.Bytes(), &payload); err != nil {
			t.Fatalf("decode body: %v", err)
		}
		if !payload.OK || len(payload.Data.List) != 1 || payload.Data.List[0].Name != "晴天" {
			t.Fatalf("unexpected payload: %s", rec.Body.String())
		}
	}
	if got := atomic.LoadInt32(&hits); got != 1 {
		t.Fatalf("cache should serve the second request, upstream hits = %d", got)
	}
}

func TestMusicSearchValidation(t *testing.T) {
	svc := newMusicService()
	handler := svc.routes()

	cases := []struct {
		method string
		target string
		status int
	}{
		{http.MethodPost, "/search?keyword=x", http.StatusMethodNotAllowed},
		{http.MethodGet, "/search", http.StatusBadRequest},
		{http.MethodGet, "/url?platform=qq&id=../etc/passwd", http.StatusBadRequest},
		{http.MethodGet, "/url?platform=spotify&id=abc", http.StatusBadRequest},
		{http.MethodGet, "/lyric?platform=qq", http.StatusBadRequest},
	}
	for _, tc := range cases {
		rec := httptest.NewRecorder()
		handler.ServeHTTP(rec, httptest.NewRequest(tc.method, tc.target, nil))
		if rec.Code != tc.status {
			t.Fatalf("%s %s status = %d, want %d", tc.method, tc.target, rec.Code, tc.status)
		}
	}
}

func TestMusicUpstreamErrorSurfaces(t *testing.T) {
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, _ = w.Write([]byte(`{"code":400,"msg":"未获取到播放地址","data":null}`))
	}))
	defer upstream.Close()

	svc := newMusicService()
	svc.base = upstream.URL
	rec := httptest.NewRecorder()
	svc.routes().ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/url?platform=qq&id=abc", nil))
	if rec.Code != http.StatusBadGateway || !strings.Contains(rec.Body.String(), "未获取到播放地址") {
		t.Fatalf("unexpected upstream error response: %d %s", rec.Code, rec.Body.String())
	}
}

func TestMusicIntBounds(t *testing.T) {
	if got := musicInt("999", 10, 1, 30); got != 30 {
		t.Fatalf("upper bound = %d", got)
	}
	if got := musicInt("-2", 10, 1, 30); got != 1 {
		t.Fatalf("lower bound = %d", got)
	}
	if got := musicInt("oops", 10, 1, 30); got != 10 {
		t.Fatalf("fallback = %d", got)
	}
}

func TestMusicStreamProxiesWithoutReferer(t *testing.T) {
	var gotRange, gotReferer string
	cdn := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		gotRange = r.Header.Get("Range")
		gotReferer = r.Header.Get("Referer")
		w.Header().Set("Content-Type", "audio/mp4")
		w.Header().Set("Content-Range", "bytes 0-3/100")
		w.Header().Set("Accept-Ranges", "bytes")
		w.WriteHeader(http.StatusPartialContent)
		_, _ = w.Write([]byte("abcd"))
	}))
	defer cdn.Close()

	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Query().Get("type") != "url" {
			t.Errorf("unexpected upstream type: %s", r.URL.RawQuery)
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"code":200,"data":{"url":"http://cdn.example.com/a.mp4","playable":true}}`))
	}))
	defer upstream.Close()

	svc := newMusicService()
	svc.base = upstream.URL
	cdnAddr := strings.TrimPrefix(cdn.URL, "http://")
	svc.streamClient = &http.Client{Transport: &http.Transport{
		DialContext: func(ctx context.Context, network, addr string) (net.Conn, error) {
			return (&net.Dialer{}).DialContext(ctx, network, cdnAddr)
		},
	}}

	req := httptest.NewRequest(http.MethodGet, "/stream?platform=qq&id=7678205047546087466", nil)
	req.Header.Set("Range", "bytes=0-3")
	rec := httptest.NewRecorder()
	svc.routes().ServeHTTP(rec, req)

	if rec.Code != http.StatusPartialContent {
		t.Fatalf("stream status = %d body=%s", rec.Code, rec.Body.String())
	}
	if rec.Body.String() != "abcd" || rec.Header().Get("Content-Type") != "audio/mp4" {
		t.Fatalf("stream body=%q type=%q", rec.Body.String(), rec.Header().Get("Content-Type"))
	}
	if rec.Header().Get("Accept-Ranges") != "bytes" {
		t.Fatalf("accept-ranges = %q", rec.Header().Get("Accept-Ranges"))
	}
	if gotRange != "bytes=0-3" {
		t.Fatalf("upstream range = %q", gotRange)
	}
	if gotReferer != "" {
		t.Fatalf("upstream referer should be empty, got %q", gotReferer)
	}
}

func TestMusicStreamRejectsUnsafeURL(t *testing.T) {
	for _, target := range []string{"http://127.0.0.1/a.mp4", "http://localhost/a.mp4", "file:///etc/passwd"} {
		upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			_, _ = w.Write([]byte(`{"code":200,"data":{"url":"` + target + `","playable":true}}`))
		}))
		svc := newMusicService()
		svc.base = upstream.URL
		rec := httptest.NewRecorder()
		svc.routes().ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/stream?platform=qq&id=abc", nil))
		upstream.Close()
		if rec.Code != http.StatusBadGateway {
			t.Fatalf("target %s status = %d, want 502 (%s)", target, rec.Code, rec.Body.String())
		}
	}
}

func TestMusicQishuiUsesQsyy(t *testing.T) {
	var gotURL string
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		gotURL = r.URL.Query().Get("url")
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"code":200,"msg":"success","data":{"url":"https://cdn.example.com/a.m4a","lyric":"[0,2810]<0,220,0>最<220,240,0>紧\n[3860,2990]<0,350,0>云"}}`))
	}))
	defer upstream.Close()

	svc := newMusicService()
	svc.qsyy = upstream.URL
	handler := svc.routes()

	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/url?platform=qishui&id=7678205047546087466", nil))
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), "https://cdn.example.com/a.m4a") {
		t.Fatalf("qishui url status=%d body=%s", rec.Code, rec.Body.String())
	}
	if gotURL != "https://music.douyin.com/qishui/share/track?track_id=7678205047546087466" {
		t.Fatalf("unexpected qsyy url param: %q", gotURL)
	}

	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/lyric?platform=qishui&id=7678205047546087466", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("qishui lyric status=%d body=%s", rec.Code, rec.Body.String())
	}
	if !strings.Contains(rec.Body.String(), "[0:00.00]最紧") || !strings.Contains(rec.Body.String(), "[0:03.86]云") {
		t.Fatalf("karaoke lyric not converted: %s", rec.Body.String())
	}
}

func TestMusicKaraokeToLRC(t *testing.T) {
	raw := "[0,2810]<0,220,0>最<220,240,0>紧\n\n[7620,3110]<0,350,0>春\n[already,skip]"
	got := musicKaraokeToLRC(raw)
	if got != "[0:00.00]最紧\n[0:07.62]春\n[already,skip]" {
		t.Fatalf("unexpected lrc: %q", got)
	}
}

func TestMusicQishuiStreamUsesQsyy(t *testing.T) {
	var gotURL string
	cdn := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "audio/mp4")
		_, _ = w.Write([]byte("abcd"))
	}))
	defer cdn.Close()
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		gotURL = r.URL.Query().Get("url")
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"code":200,"data":{"url":"http://cdn.example.com/a.m4a"}}`))
	}))
	defer upstream.Close()

	svc := newMusicService()
	svc.qsyy = upstream.URL
	cdnAddr := strings.TrimPrefix(cdn.URL, "http://")
	svc.streamClient = &http.Client{Transport: &http.Transport{
		DialContext: func(ctx context.Context, network, addr string) (net.Conn, error) {
			return (&net.Dialer{}).DialContext(ctx, network, cdnAddr)
		},
	}}
	rec := httptest.NewRecorder()
	svc.routes().ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/stream?platform=qishui&id=7678205047546087466", nil))
	if rec.Code != http.StatusOK || rec.Body.String() != "abcd" {
		t.Fatalf("qishui stream status=%d body=%q", rec.Code, rec.Body.String())
	}
	if !strings.Contains(gotURL, "track_id=7678205047546087466") {
		t.Fatalf("unexpected qsyy url param: %q", gotURL)
	}
}
