package captcha

import (
	"sync"
	"time"
)

// NonceGuard 记录已经使用过的凭证随机数，阻止同一凭证被重复校验。
// 只保存在进程内：凭证有效期只有 5 分钟，重启后丢失也不会放大风险。
type NonceGuard struct {
	mu     sync.Mutex
	m      map[string]time.Time
	ttl    time.Duration
	lastGC time.Time
}

// NewNonceGuard 创建一次性随机数登记表。
func NewNonceGuard(ttl time.Duration) *NonceGuard {
	if ttl <= 0 {
		ttl = 5 * time.Minute
	}
	return &NonceGuard{m: make(map[string]time.Time), ttl: ttl}
}

// Use 登记一次使用。返回 false 表示该随机数已被用过（重放）。
// expires 为凭证自身的过期时间，早于登记表 TTL 时以凭证为准。
func (g *NonceGuard) Use(nonce string, expires time.Time) bool {
	if nonce == "" {
		return false
	}
	if expires.IsZero() {
		expires = time.Now().Add(g.ttl)
	}
	now := time.Now()
	g.mu.Lock()
	defer g.mu.Unlock()
	g.gcLocked(now)
	if _, ok := g.m[nonce]; ok {
		return false
	}
	g.m[nonce] = expires
	return true
}

func (g *NonceGuard) gcLocked(now time.Time) {
	if now.Sub(g.lastGC) < time.Minute {
		return
	}
	g.lastGC = now
	for k, exp := range g.m {
		if now.After(exp) {
			delete(g.m, k)
		}
	}
}
