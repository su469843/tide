package cache

import (
	"context"
	"strings"
	"sync"
	"time"

	"github.com/redis/go-redis/v9"
)

type Config struct {
	Driver   string
	Addr     string
	Password string
	DB       int
	TTL      int
	Prefix   string
}

type entry struct {
	data    []byte
	expires time.Time
}

type Cache struct {
	mu         sync.Mutex
	driver     string
	mem        map[string]entry
	rdb        *redis.Client
	prefix     string
	defaultTTL time.Duration
}

func New(cfg Config) (*Cache, error) {
	driver := strings.ToLower(strings.TrimSpace(cfg.Driver))
	if driver == "" {
		driver = "memory"
	}
	prefix := strings.TrimSpace(cfg.Prefix)
	if prefix == "" {
		prefix = "tide:"
	}
	ttl := time.Duration(cfg.TTL) * time.Second
	if ttl <= 0 {
		ttl = 300 * time.Second
	}
	c := &Cache{driver: driver, mem: map[string]entry{}, prefix: prefix, defaultTTL: ttl}
	if driver == "redis" {
		addr := strings.TrimSpace(cfg.Addr)
		if addr == "" {
			addr = "127.0.0.1:6379"
		}
		c.rdb = redis.NewClient(&redis.Options{Addr: addr, Password: cfg.Password, DB: cfg.DB})
		ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
		defer cancel()
		if err := c.rdb.Ping(ctx).Err(); err != nil {
			_ = c.rdb.Close()
			c.rdb = nil
			c.driver = "memory"
			return c, err
		}
		return c, nil
	}
	if driver != "none" {
		c.driver = "memory"
	}
	return c, nil
}

func (c *Cache) Driver() string {
	if c == nil {
		return "none"
	}
	return c.driver
}

func (c *Cache) key(k string) string {
	return c.prefix + k
}

func (c *Cache) Get(ctx context.Context, key string) ([]byte, bool) {
	if c == nil || c.driver == "none" {
		return nil, false
	}
	k := c.key(key)
	if c.driver == "redis" && c.rdb != nil {
		val, err := c.rdb.Get(ctx, k).Bytes()
		if err != nil {
			return nil, false
		}
		return val, true
	}
	c.mu.Lock()
	defer c.mu.Unlock()
	e, ok := c.mem[k]
	if !ok {
		return nil, false
	}
	if !e.expires.IsZero() && time.Now().After(e.expires) {
		delete(c.mem, k)
		return nil, false
	}
	return append([]byte{}, e.data...), true
}

func (c *Cache) Set(ctx context.Context, key string, val []byte, ttl time.Duration) {
	if c == nil || c.driver == "none" {
		return
	}
	if ttl <= 0 {
		ttl = c.defaultTTL
	}
	k := c.key(key)
	if c.driver == "redis" && c.rdb != nil {
		_ = c.rdb.Set(ctx, k, val, ttl).Err()
		return
	}
	c.mu.Lock()
	defer c.mu.Unlock()
	if len(c.mem) > 4096 {
		now := time.Now()
		for mk, e := range c.mem {
			if !e.expires.IsZero() && now.After(e.expires) {
				delete(c.mem, mk)
			}
		}
		if len(c.mem) > 4096 {
			c.mem = map[string]entry{}
		}
	}
	c.mem[k] = entry{data: append([]byte{}, val...), expires: time.Now().Add(ttl)}
}

func (c *Cache) Del(ctx context.Context, keys ...string) {
	if c == nil || c.driver == "none" || len(keys) == 0 {
		return
	}
	if c.driver == "redis" && c.rdb != nil {
		full := make([]string, 0, len(keys))
		for _, k := range keys {
			full = append(full, c.key(k))
		}
		_ = c.rdb.Del(ctx, full...).Err()
		return
	}
	c.mu.Lock()
	defer c.mu.Unlock()
	for _, k := range keys {
		delete(c.mem, c.key(k))
	}
}

func (c *Cache) Incr(ctx context.Context, key string) int64 {
	if c == nil || c.driver == "none" {
		return 0
	}
	k := c.key(key)
	if c.driver == "redis" && c.rdb != nil {
		n, err := c.rdb.Incr(ctx, k).Result()
		if err != nil {
			return 0
		}
		return n
	}
	c.mu.Lock()
	defer c.mu.Unlock()
	e := c.mem[k]
	var n int64
	if len(e.data) > 0 {
		for _, b := range e.data {
			if b < '0' || b > '9' {
				n = 0
				break
			}
			n = n*10 + int64(b-'0')
		}
	}
	n++
	c.mem[k] = entry{data: []byte(itoa(n))}
	return n
}

func (c *Cache) Flush(ctx context.Context) int {
	if c == nil || c.driver == "none" {
		return 0
	}
	if c.driver == "redis" && c.rdb != nil {
		removed := 0
		iter := c.rdb.Scan(ctx, 0, c.prefix+"*", 200).Iterator()
		batch := make([]string, 0, 200)
		for iter.Next(ctx) {
			batch = append(batch, iter.Val())
			if len(batch) >= 200 {
				removed += int(c.rdb.Del(ctx, batch...).Val())
				batch = batch[:0]
			}
		}
		if len(batch) > 0 {
			removed += int(c.rdb.Del(ctx, batch...).Val())
		}
		return removed
	}
	c.mu.Lock()
	defer c.mu.Unlock()
	n := len(c.mem)
	c.mem = map[string]entry{}
	return n
}

func (c *Cache) Ping(ctx context.Context) error {
	if c == nil || c.driver == "none" {
		return nil
	}
	if c.driver == "redis" && c.rdb != nil {
		return c.rdb.Ping(ctx).Err()
	}
	return nil
}

func (c *Cache) Close() error {
	if c != nil && c.rdb != nil {
		return c.rdb.Close()
	}
	return nil
}

func itoa(n int64) string {
	if n == 0 {
		return "0"
	}
	var buf [20]byte
	i := len(buf)
	for n > 0 {
		i--
		buf[i] = byte('0' + n%10)
		n /= 10
	}
	return string(buf[i:])
}
