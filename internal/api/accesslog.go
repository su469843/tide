package api

import (
	"log/slog"
	"net/http"
	"os"
	"strconv"
	"strings"
	"time"
)

// slowRequestThreshold 返回慢请求阈值，默认 500ms，可用 TIDE_SLOW_REQUEST_MS 覆盖。
func slowRequestThreshold() time.Duration {
	if v := strings.TrimSpace(os.Getenv("TIDE_SLOW_REQUEST_MS")); v != "" {
		if n, err := strconv.Atoi(v); err == nil && n > 0 {
			return time.Duration(n) * time.Millisecond
		}
	}
	return 500 * time.Millisecond
}

// skipAccessLog 过滤探针与静态资源，避免生产日志被刷屏。
func skipAccessLog(path string) bool {
	switch path {
	case "/api/health", "/api/readyz", "/health", "/readyz":
		return true
	}
	return strings.HasPrefix(path, "/assets/")
}

// accessLog 记录每次请求的方法、路径、状态码、耗时与响应字节。
// 5xx 记 error，慢请求记 warn，其余记 debug，便于生产环境定位问题而不产生噪音。
func accessLog(next http.Handler) http.Handler {
	threshold := slowRequestThreshold()
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		sw := &statusWriter{ResponseWriter: w, code: http.StatusOK}
		next.ServeHTTP(sw, r)
		if skipAccessLog(r.URL.Path) {
			return
		}
		dur := time.Since(start)
		attrs := []any{
			"method", r.Method,
			"path", r.URL.Path,
			"status", sw.code,
			"bytes", sw.bytes,
			"ms", dur.Milliseconds(),
			"ip", clientKey(r),
		}
		switch {
		case sw.code >= 500:
			slog.Error("request", attrs...)
		case dur >= threshold:
			slog.Warn("slow request", attrs...)
		default:
			slog.Debug("request", attrs...)
		}
	})
}
