package api

import (
	"net"
	"net/http"
	"strconv"
	"strings"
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
	if ip := forwardedClientIP(r); ip != "" {
		return ip
	}
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		return r.RemoteAddr
	}
	return host
}

// forwardedClientIP reads the original client address from the reverse proxy
// headers. Tide is normally served behind nginx, where RemoteAddr is always
// the loopback address; without this every visitor would share one bucket.
func forwardedClientIP(r *http.Request) string {
	// 只信任来自本机/内网反向代理的连接；公网直连 3910 时任何
	// CF-Connecting-IP、X-Real-IP、X-Forwarded-For 都可以伪造，不能采信。
	if !trustedProxyPeer(r.RemoteAddr) {
		return ""
	}
	if ip := validClientIP(r.Header.Get("CF-Connecting-IP")); ip != "" {
		return ip
	}
	// nginx 的 X-Real-IP 来自 $remote_addr，会覆盖客户端自带值，优先于 XFF。
	if ip := validClientIP(r.Header.Get("X-Real-IP")); ip != "" {
		return ip
	}
	if forwarded := r.Header.Get("X-Forwarded-For"); forwarded != "" {
		first, _, _ := strings.Cut(forwarded, ",")
		if ip := validClientIP(first); ip != "" {
			return ip
		}
	}
	return ""
}

func validClientIP(raw string) string {
	ip := net.ParseIP(strings.TrimSpace(raw))
	if ip == nil {
		return ""
	}
	return ip.String()
}

func trustedProxyPeer(remoteAddr string) bool {
	host, _, err := net.SplitHostPort(remoteAddr)
	if err != nil {
		return false
	}
	ip := net.ParseIP(host)
	if ip == nil {
		return false
	}
	return ip.IsLoopback() || ip.IsPrivate()
}

// rateLimit returns middleware rejecting requests above limit per window,
// keyed by client IP + scene.
func (s *Server) rateLimit(scene string, window time.Duration, limit int) func(http.Handler) http.Handler {
	limiter := newRateLimiter(window, limit)
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if !limiter.allow(scene + "|" + clientKey(r)) {
				w.Header().Set("Retry-After", strconv.Itoa(int(window.Seconds())))
				fail(w, http.StatusTooManyRequests, "操作过于频繁，请稍后再试")
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}

// rateLimitUser keys authenticated writes by user ID so visitors behind the
// same proxy or NAT do not exhaust a shared bucket.
func (s *Server) rateLimitUser(scene string, window time.Duration, limit int) func(http.Handler) http.Handler {
	limiter := newRateLimiter(window, limit)
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			key := clientKey(r)
			if u := currentUser(r); u != nil {
				key = "u:" + strconv.FormatUint(uint64(u.ID), 10)
			}
			if !limiter.allow(scene + "|" + key) {
				w.Header().Set("Retry-After", strconv.Itoa(int(window.Seconds())))
				fail(w, http.StatusTooManyRequests, "操作过于频繁，请稍后再试")
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}
