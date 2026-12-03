package api

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func TestRateLimiterFixedWindow(t *testing.T) {
	limiter := newRateLimiter(time.Minute, 3)
	for i := 0; i < 3; i++ {
		if !limiter.allow("test|1.2.3.4") {
			t.Fatalf("request %d should pass", i+1)
		}
	}
	if limiter.allow("test|1.2.3.4") {
		t.Fatal("4th request should be limited")
	}
	if !limiter.allow("test|5.6.7.8") {
		t.Fatal("different key should pass")
	}
}

func TestClientKeyStripsPort(t *testing.T) {
	req := httptest.NewRequest(http.MethodPost, "/x", nil)
	req.RemoteAddr = "8.8.8.8:54321"
	if key := clientKey(req); key != "8.8.8.8" {
		t.Fatalf("clientKey = %q", key)
	}
	req.RemoteAddr = "opaque-addr"
	if key := clientKey(req); key != "opaque-addr" {
		t.Fatalf("clientKey fallback = %q", key)
	}
}

func TestRateLimitMiddleware(t *testing.T) {
	handler := http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
	})
	mw := (&Server{}).rateLimit("scene", time.Minute, 2)
	wrapped := mw(handler)

	for i := 0; i < 2; i++ {
		rec := httptest.NewRecorder()
		req := httptest.NewRequest(http.MethodPost, "/x", nil)
		req.RemoteAddr = "9.9.9.9:1234"
		wrapped.ServeHTTP(rec, req)
		if rec.Code != http.StatusOK {
			t.Fatalf("request %d status = %d", i+1, rec.Code)
		}
	}
	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodPost, "/x", nil)
	req.RemoteAddr = "9.9.9.9:1234"
	wrapped.ServeHTTP(rec, req)
	if rec.Code != http.StatusTooManyRequests {
		t.Fatalf("limited status = %d", rec.Code)
	}
}
