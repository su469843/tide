package api

import (
	"net"
	"net/http"
	"sync"
	"time"
)

// rateLimiter implements a fixed-window per-key limiter in memory.
// Instances are cheap; buckets are lazily created and swept periodically.
type rateLimiter struct {
	mu      sync.Mutex
	buckets map[string]*rateBucket
	window  time.Duration
	limit   int
	lastGC  time.Time
}

type rateBucket struct {
	start time.Time
	count int
}

func newRateLimiter(window time.Duration, limit int) *rateLimiter {
	return &rateLimiter{
		buckets: map[string]*rateBucket{},
		window:  window,
		limit:   limit,
		lastGC:  time.Now(),
	}
}

func (l *rateLimiter) allow(key string) bool {
	now := time.Now()
	l.mu.Lock()
	defer l.mu.Unlock()
	if now.Sub(l.lastGC) >= l.window {
		for k, b := range l.buckets {
			if now.Sub(b.start) >= l.window {
				delete(l.buckets, k)
			}
		}
		l.lastGC = now
	}
	b, ok := l.buckets[key]
	if !ok || now.Sub(b.start) >= l.window {
		l.buckets[key] = &rateBucket{start: now, count: 1}
		return true
	}
	if b.count >= l.limit {
		return false
	}
	b.count++
	return true
}

func clientKey(r *http.Request) string {
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		return r.RemoteAddr
	}
	return host
}

// rateLimit returns middleware rejecting requests above limit per window,
// keyed by client IP + scene.
func (s *Server) rateLimit(scene string, window time.Duration, limit int) func(http.Handler) http.Handler {
	limiter := newRateLimiter(window, limit)
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if !limiter.allow(scene + "|" + clientKey(r)) {
				fail(w, http.StatusTooManyRequests, "操作过于频繁，请稍后再试")
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}
