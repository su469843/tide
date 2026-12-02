package api

import (
	"context"
	"encoding/json"
	"log"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/hk0/tide/internal/cache"
	"github.com/hk0/tide/internal/store"
)

type cacheSettings struct {
	Driver      string `json:"driver"`
	Addr        string `json:"addr"`
	Password    string `json:"password,omitempty"`
	HasPassword bool   `json:"hasPassword"`
	DB          int    `json:"db"`
	TTL         int    `json:"ttl"`
}

func defaultCacheSettings() cacheSettings {
	return cacheSettings{Driver: "memory", Addr: "127.0.0.1:6379", DB: 0, TTL: 300}
}

func (s *Server) cacheSettings() cacheSettings {
	db := s.DB()
	out := defaultCacheSettings()
	if db == nil {
		return out
	}
	out.Driver = strings.ToLower(strings.TrimSpace(store.GetSetting(db, "cache.driver", "memory")))
	switch out.Driver {
	case "memory", "redis", "none":
	default:
		out.Driver = "memory"
	}
	out.Addr = store.GetSetting(db, "cache.addr", "127.0.0.1:6379")
	out.Password = store.GetSetting(db, "cache.password", "")
	out.HasPassword = out.Password != ""
	out.DB, _ = strconv.Atoi(store.GetSetting(db, "cache.db", "0"))
	out.TTL, _ = strconv.Atoi(store.GetSetting(db, "cache.ttl", "300"))
	if out.TTL < 1 {
		out.TTL = 300
	}
	return out
}

func (s *Server) initCache() {
	cfg := s.cacheSettings()
	c, err := cache.New(cache.Config{
		Driver: cfg.Driver, Addr: cfg.Addr, Password: cfg.Password,
		DB: cfg.DB, TTL: cfg.TTL, Prefix: "tide:",
	})
	if err != nil {
		log.Printf("缓存后端连接失败，已回退到进程内存缓存: %v", err)
	}
	s.cacheMu.Lock()
	if s.cache != nil {
		_ = s.cache.Close()
	}
	s.cache = c
	s.cacheMu.Unlock()
}

func (s *Server) Cache() *cache.Cache {
	s.cacheMu.RLock()
	defer s.cacheMu.RUnlock()
	return s.cache
}

func (s *Server) cacheGetJSON(ctx context.Context, key string, dest any) bool {
	c := s.Cache()
	if c == nil {
		return false
	}
	raw, found := c.Get(ctx, key)
	if !found || len(raw) == 0 {
		return false
	}
	return json.Unmarshal(raw, dest) == nil
}

func (s *Server) cacheSetJSON(ctx context.Context, key string, v any, ttl time.Duration) {
	c := s.Cache()
	if c == nil {
		return
	}
	raw, err := json.Marshal(v)
	if err != nil {
		return
	}
	c.Set(ctx, key, raw, ttl)
}

func (s *Server) bumpFeed() {
	if c := s.Cache(); c != nil {
		ctx, cancel := context.WithTimeout(context.Background(), time.Second)
		defer cancel()
		c.Incr(ctx, "feed:ver")
	}
}

func (s *Server) invalidateSite() {
	if c := s.Cache(); c != nil {
		ctx, cancel := context.WithTimeout(context.Background(), time.Second)
		defer cancel()
		c.Del(ctx, "site:info", "categories:list")
	}
}

func (s *Server) adminGetCache(w http.ResponseWriter, r *http.Request) {
	cfg := s.cacheSettings()
	c := s.Cache()
	driver := ""
	if c != nil {
		driver = c.Driver()
	}
	ok(w, map[string]any{
		"driver": cfg.Driver, "addr": cfg.Addr, "hasPassword": cfg.HasPassword,
		"db": cfg.DB, "ttl": cfg.TTL, "active": driver,
	})
}

func (s *Server) adminUpdateCache(w http.ResponseWriter, r *http.Request) {
	var req cacheSettings
	if err := decode(r, &req); err != nil {
		fail(w, http.StatusBadRequest, "请求格式错误")
		return
	}
	req.Driver = strings.ToLower(strings.TrimSpace(req.Driver))
	switch req.Driver {
	case "memory", "redis", "none":
	default:
		fail(w, http.StatusBadRequest, "缓存方式无效")
		return
	}
	req.Addr = strings.TrimSpace(req.Addr)
	if req.Addr == "" {
		req.Addr = "127.0.0.1:6379"
	}
	if req.TTL < 1 || req.TTL > 600 {
		fail(w, http.StatusBadRequest, "缓存时间需为 1-600 秒")
		return
	}
	if req.DB < 0 || req.DB > 15 {
		fail(w, http.StatusBadRequest, "Redis 数据库编号需为 0-15")
		return
	}
	password := req.Password
	if password == "" && req.HasPassword {
		password = store.GetSetting(s.DB(), "cache.password", "")
	}
	if req.Driver == "redis" {
		test, err := cache.New(cache.Config{Driver: "redis", Addr: req.Addr, Password: password, DB: req.DB, TTL: req.TTL, Prefix: "tide:"})
		if err != nil {
			fail(w, http.StatusBadRequest, "Redis 连接失败，请检查地址、密码与网络")
			return
		}
		_ = test.Close()
	}
	db := s.DB()
	store.SetSetting(db, "cache.driver", req.Driver)
	store.SetSetting(db, "cache.addr", req.Addr)
	if req.Password != "" {
		store.SetSetting(db, "cache.password", req.Password)
	}
	store.SetSetting(db, "cache.db", strconv.Itoa(req.DB))
	store.SetSetting(db, "cache.ttl", strconv.Itoa(req.TTL))
	s.initCache()
	s.audit(currentUser(r).ID, "cache.update", "settings", 0, "更新缓存配置："+req.Driver)
	ok(w, map[string]any{"saved": true})
}

func (s *Server) adminTestCache(w http.ResponseWriter, r *http.Request) {
	var req cacheSettings
	_ = decode(r, &req)
	driver := strings.ToLower(strings.TrimSpace(req.Driver))
	if driver == "" {
		driver = s.cacheSettings().Driver
	}
	cfg := s.cacheSettings()
	addr := req.Addr
	if strings.TrimSpace(addr) == "" {
		addr = cfg.Addr
	}
	password := req.Password
	if password == "" {
		password = cfg.Password
	}
	dbNum := req.DB
	if dbNum == 0 {
		dbNum = cfg.DB
	}
	c, err := cache.New(cache.Config{Driver: driver, Addr: addr, Password: password, DB: dbNum, TTL: 5, Prefix: "tide:test:"})
	if err != nil {
		ok(w, map[string]any{"ok": false, "error": "连接失败：" + err.Error()})
		return
	}
	defer c.Close()
	ctx, cancel := context.WithTimeout(r.Context(), 2*time.Second)
	defer cancel()
	if err := c.Ping(ctx); err != nil {
		ok(w, map[string]any{"ok": false, "error": err.Error()})
		return
	}
	c.Set(ctx, "probe", []byte("1"), 5*time.Second)
	if _, found := c.Get(ctx, "probe"); !found {
		ok(w, map[string]any{"ok": false, "error": "读写自检失败"})
		return
	}
	ok(w, map[string]any{"ok": true, "driver": c.Driver()})
}

func (s *Server) adminFlushCache(w http.ResponseWriter, r *http.Request) {
	c := s.Cache()
	if c == nil {
		ok(w, map[string]any{"cleared": 0})
		return
	}
	cleared := c.Flush(r.Context())
	ok(w, map[string]any{"cleared": cleared})
}
