//go:build official

package official

import (
	"encoding/json"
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
