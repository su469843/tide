package api

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/pprof"
	"os"
	"path/filepath"
	"runtime"
	"sort"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"golang.org/x/crypto/bcrypt"

	"github.com/go-chi/chi/v5"

	"github.com/hk0/tide/internal/store"
)

// ---------- 健康检查 ----------

// readyz 检查数据库连通性与上传目录可写，供反代/监控做真实就绪探测。
func (s *Server) readyz(w http.ResponseWriter, r *http.Request) {
	checks := map[string]string{}
	status := http.StatusOK
	if db := s.DB(); db == nil {
		checks["db"] = "not installed"
		status = http.StatusServiceUnavailable
	} else if sqlDB, err := db.DB(); err != nil {
		checks["db"] = "error: " + err.Error()
		status = http.StatusServiceUnavailable
	} else if err := sqlDB.PingContext(r.Context()); err != nil {
		checks["db"] = "error: " + err.Error()
		status = http.StatusServiceUnavailable
	} else {
		checks["db"] = "ok"
	}
	if err := checkUploadsWritable(); err != nil {
		checks["uploads"] = "error: " + err.Error()
		status = http.StatusServiceUnavailable
	} else {
		checks["uploads"] = "ok"
	}
	if err := s.checkCache(r.Context()); err != nil {
		checks["cache"] = "error: " + err.Error()
		status = http.StatusServiceUnavailable
	} else {
		checks["cache"] = s.cacheState()
	}
	body := map[string]any{"ok": status == http.StatusOK, "status": "up", "checks": checks}
	if status != http.StatusOK {
		body["status"] = "degraded"
	}
	writeJSON(w, status, body)
}

// checkCache 探测缓存可用性：未配置或内存驱动直接视为就绪，Redis 驱动需 PING 成功。
func (s *Server) checkCache(ctx context.Context) error {
	c := s.Cache()
	if c == nil {
		return nil
	}
	cctx, cancel := context.WithTimeout(ctx, time.Second)
	defer cancel()
	return c.Ping(cctx)
}

// cacheState 返回当前缓存驱动，作为就绪探针的可读状态。
func (s *Server) cacheState() string {
	if c := s.Cache(); c != nil {
		return c.Driver()
	}
	return "none"
}

func checkUploadsWritable() error {
	dir := filepath.Join("data", "uploads")
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return err
	}
	probe := filepath.Join(dir, ".readyz-probe")
	if err := os.WriteFile(probe, []byte("ok"), 0o644); err != nil {
		return err
	}
	_ = os.Remove(probe)
	return nil
}

// ---------- 指标 ----------

var (
	metricsOnce   sync.Once
	metricsMu     sync.Mutex
	metricsStatus = map[int]*atomic.Int64{}
	metricsStart  = time.Now()
)

func metricsIncStatus(code int) {
	metricsOnce.Do(func() { metricsStart = time.Now() })
	metricsMu.Lock()
	defer metricsMu.Unlock()
	c := metricsStatus[code]
	if c == nil {
		c = &atomic.Int64{}
		metricsStatus[code] = c
	}
	c.Add(1)
}

// metricsMiddleware 统计响应码计数，供 /api/metrics 输出。
func metricsMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		sw := &statusWriter{ResponseWriter: w, code: http.StatusOK}
		next.ServeHTTP(sw, r)
		metricsIncStatus(sw.code)
	})
}

type statusWriter struct {
	http.ResponseWriter
	code    int
	bytes   int64
	wrote   bool
	flusher http.Flusher
}

func (w *statusWriter) WriteHeader(code int) {
	if !w.wrote {
		w.code = code
		w.wrote = true
	}
	w.ResponseWriter.WriteHeader(code)
}

func (w *statusWriter) Write(b []byte) (int, error) {
	w.wrote = true
	n, err := w.ResponseWriter.Write(b)
	w.bytes += int64(n)
	return n, err
}

func (w *statusWriter) Flush() {
	if f, ok := w.ResponseWriter.(http.Flusher); ok {
		f.Flush()
	}
}

// metrics 输出 Prometheus 文本格式：HTTP 状态计数 + 进程基础指标。
// 挂在管理员权限下，避免暴露站点内部信息。
func (s *Server) metrics(w http.ResponseWriter, _ *http.Request) {
	metricsMu.Lock()
	codes := make([]int, 0, len(metricsStatus))
	for c := range metricsStatus {
		codes = append(codes, c)
	}
	sort.Ints(codes)
	var b strings.Builder
	for _, c := range codes {
		fmt.Fprintf(&b, "tide_http_requests_total{code=\"%d\"} %d\n", c, metricsStatus[c].Load())
	}
	metricsMu.Unlock()
	var m runtime.MemStats
	runtime.ReadMemStats(&m)
	fmt.Fprintf(&b, "tide_process_uptime_seconds %d\n", int64(time.Since(metricsStart).Seconds()))
	fmt.Fprintf(&b, "tide_process_goroutines %d\n", runtime.NumGoroutine())
	fmt.Fprintf(&b, "tide_process_heap_bytes %d\n", m.HeapAlloc)
	w.Header().Set("Content-Type", "text/plain; version=0.0.4; charset=utf-8")
	_, _ = w.Write([]byte(b.String()))
}

// pprofGuard 仅允许具备管理权限的会话访问性能剖析端点。
func (s *Server) pprofGuard(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		u := currentUser(r)
		if u == nil || !u.HasPermission(store.PermAdminAccess) {
			fail(w, http.StatusUnauthorized, "请先登录管理员账号")
			return
		}
		next.ServeHTTP(w, r)
	})
}

// mountPprof 把 pprof 处理器挂到 /api/admin/debug/pprof 下（管理员会话鉴权）。
func (s *Server) mountPprof(rr chi.Router) {
	rr.Group(func(g chi.Router) {
		g.Use(s.pprofGuard)
		g.Get("/", pprof.Index)
		g.Get("/cmdline", pprof.Cmdline)
		g.Get("/profile", pprof.Profile)
		g.Post("/symbol", pprof.Symbol)
		g.Get("/symbol", pprof.Symbol)
		g.Get("/trace", pprof.Trace)
		g.Handle("/*", http.HandlerFunc(pprof.Index))
	})
}

// ---------- 维护模式 / IP 封禁 ----------

func (s *Server) maintenanceEnabled() bool {
	db := s.DB()
	return db != nil && store.GetSetting(db, "site.maintenance", "false") == "true"
}

// opsGate 组合 IP 封禁与维护模式检查，并放行站点基础信息/登录/验证码路径。
func (s *Server) opsGate(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		path := r.URL.Path // /api/...
		if opsGateExempt(path) {
			next.ServeHTTP(w, r)
			return
		}
		s.ipBanGate(s.maintenanceGate(next)).ServeHTTP(w, r)
	})
}

func opsGateExempt(path string) bool {
	for _, prefix := range []string{
		"/api/site", "/api/install", "/api/health", "/api/readyz",
		"/api/auth/login", "/api/auth/me", "/api/captcha",
	} {
		if path == prefix || strings.HasPrefix(path, prefix+"/") || strings.HasPrefix(path, prefix+"?") {
			return true
		}
	}
	return false
}

// maintenanceGate 在维护模式下拦截非管理员请求；/site 与健康检查不经过此中间件。
func (s *Server) maintenanceGate(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if s.maintenanceEnabled() {
			u := currentUser(r)
			if u == nil || !u.HasPermission(store.PermAdminAccess) {
				fail(w, http.StatusServiceUnavailable, "站点维护中，请稍后再试")
				return
			}
		}
		next.ServeHTTP(w, r)
	})
}

func (s *Server) bannedIPs() []string {
	db := s.DB()
	if db == nil {
		return nil
	}
	return splitList(store.GetSetting(db, "security.banned_ips", ""))
}

func splitList(v string) []string {
	out := []string{}
	for _, p := range strings.Split(v, ",") {
		p = strings.TrimSpace(p)
		if p != "" {
			out = append(out, p)
		}
	}
	return out
}

func joinList(in []string) string {
	return strings.Join(in, ",")
}

// ipBanGate 拦截封禁 IP 的所有 API 请求。
func (s *Server) ipBanGate(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		ip := clientKey(r)
		for _, banned := range s.bannedIPs() {
			if ip == banned || (strings.HasSuffix(banned, "*") && strings.HasPrefix(ip, strings.TrimSuffix(banned, "*"))) {
				fail(w, http.StatusForbidden, "您的网络已被限制访问")
				return
			}
		}
		next.ServeHTTP(w, r)
	})
}

// ---------- 站点时区 ----------

var tzCache struct {
	mu   sync.Mutex
	name string
	loc  *time.Location
	exp  time.Time
}

// siteLoc 返回站点配置时区；加载失败时回退本地时区。结果缓存 5 分钟。
func (s *Server) siteLoc() *time.Location {
	db := s.DB()
	name := "Local"
	if db != nil {
		name = store.GetSetting(db, "site.timezone", "Asia/Shanghai")
	}
	tzCache.mu.Lock()
	defer tzCache.mu.Unlock()
	if tzCache.loc != nil && tzCache.name == name && time.Now().Before(tzCache.exp) {
		return tzCache.loc
	}
	loc, err := time.LoadLocation(name)
	if err != nil {
		loc = time.Local
	}
	tzCache.name, tzCache.loc, tzCache.exp = name, loc, time.Now().Add(5*time.Minute)
	return loc
}

// now 返回站点时区下的当前时间，签到与统计日期以此为准。
func (s *Server) now() time.Time {
	return time.Now().In(s.siteLoc())
}

// ---------- 账号数据导出与注销 ----------

func (s *Server) exportAccount(w http.ResponseWriter, r *http.Request) {
	u := currentUser(r)
	db := s.DB()
	var topics, posts, bookmarks []map[string]any
	db.Model(&store.Topic{}).Select("id", "title", "raw_body", "created_at").
		Where("user_id = ?", u.ID).Order("id asc").Find(&topics)
	db.Model(&store.Post{}).Select("id", "topic_id", "raw_body", "created_at").
		Where("user_id = ?", u.ID).Order("id asc").Find(&posts)
	db.Model(&store.Bookmark{}).Select("topic_id", "created_at").
		Where("user_id = ?", u.ID).Find(&bookmarks)
	payload := map[string]any{
		"exportedAt": s.now(),
		"user": map[string]any{
			"id": u.ID, "username": u.Username, "nickname": u.Nickname,
			"email": u.Email, "bio": u.Bio, "createdAt": u.CreatedAt,
		},
		"topics": topics, "posts": posts, "bookmarks": bookmarks,
	}
	data, _ := json.MarshalIndent(payload, "", "  ")
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Content-Disposition", fmt.Sprintf("attachment; filename=\"tide-account-%d.json\"", u.ID))
	_, _ = w.Write(data)
}

// deletionSettings 返回注销入口是否开放。
func (s *Server) deletionOpen() bool {
	db := s.DB()
	return db != nil && store.GetSetting(db, "account.deletion_open", "false") == "true"
}

// deletionStatus 查询当前用户注销申请状态。
func (s *Server) deletionStatus(w http.ResponseWriter, r *http.Request) {
	u := currentUser(r)
	var req store.AccountDeletionRequest
	status := "none"
	if err := s.DB().Where("user_id = ?", u.ID).Order("id desc").First(&req).Error; err == nil {
		status = req.Status
	}
	ok(w, map[string]any{"open": s.deletionOpen(), "status": status})
}

// requestDeletion 提交注销申请，需要密码确认，待管理员审批。
func (s *Server) requestDeletion(w http.ResponseWriter, r *http.Request) {
	u := currentUser(r)
	db := s.DB()
	if !s.deletionOpen() {
		fail(w, http.StatusForbidden, "站点未开放自助注销申请")
		return
	}
	var req struct {
		Password string `json:"password"`
		Reason   string `json:"reason"`
	}
	if err := decode(r, &req); err != nil || req.Password == "" {
		fail(w, http.StatusBadRequest, "请输入密码确认申请")
		return
	}
	var fresh store.User
	if err := db.First(&fresh, u.ID).Error; err != nil {
		fail(w, http.StatusUnauthorized, "账号不存在")
		return
	}
	if bcrypt.CompareHashAndPassword([]byte(fresh.PasswordHash), []byte(req.Password)) != nil {
		fail(w, http.StatusForbidden, "密码不正确")
		return
	}
	var pending int64
	db.Model(&store.AccountDeletionRequest{}).Where("user_id = ? AND status = ?", u.ID, "open").Count(&pending)
	if pending > 0 {
		fail(w, http.StatusConflict, "已有待审批的注销申请，请耐心等待")
		return
	}
	reason := strings.TrimSpace(req.Reason)
	if len([]rune(reason)) > 500 {
		fail(w, http.StatusBadRequest, "申请理由不能超过 500 字")
		return
	}
	rec := store.AccountDeletionRequest{UserID: u.ID, Reason: reason, Status: "open"}
	if err := db.Create(&rec).Error; err != nil {
		fail(w, http.StatusInternalServerError, "申请失败，请稍后再试")
		return
	}
	s.audit(u.ID, "account.deletion_request", "user", u.ID, "提交注销申请")
	ok(w, map[string]any{"status": "open"})
}

// adminListDeletionRequests 返回全部注销申请。
func (s *Server) adminListDeletionRequests(w http.ResponseWriter, r *http.Request) {
	db := s.DB()
	page, size := pageParams(r)
	tx := db.Model(&store.AccountDeletionRequest{})
	switch r.URL.Query().Get("status") {
	case "open":
		tx = tx.Where("status = ?", "open")
	case "handled":
		tx = tx.Where("status <> ?", "open")
	}
	var total int64
	tx.Count(&total)
	var items []store.AccountDeletionRequest
	tx.Preload("User").Order("status asc, id desc").Offset((page - 1) * size).Limit(size).Find(&items)
	if items == nil {
		items = []store.AccountDeletionRequest{}
	}
	ok(w, map[string]any{"items": items, "total": total, "page": page, "size": size})
}

// adminHandleDeletionRequest 审批注销申请：approved 执行匿名化，rejected 关闭申请。
func (s *Server) adminHandleDeletionRequest(w http.ResponseWriter, r *http.Request) {
	admin := currentUser(r)
	id, valid := strconvUint(chi.URLParam(r, "id"))
	if !valid {
		fail(w, http.StatusBadRequest, "无效的申请编号")
		return
	}
	var req struct {
		Action string `json:"action"`
	}
	if err := decode(r, &req); err != nil || (req.Action != "approve" && req.Action != "reject") {
		fail(w, http.StatusBadRequest, "操作需为 approve 或 reject")
		return
	}
	db := s.DB()
	var rec store.AccountDeletionRequest
	if err := db.First(&rec, id).Error; err != nil {
		fail(w, http.StatusNotFound, "申请不存在")
		return
	}
	if rec.Status != "open" {
		fail(w, http.StatusConflict, "该申请已处理")
		return
	}
	now := time.Now()
	if req.Action == "reject" {
		rec.Status = "rejected"
	} else {
		if err := s.anonymizeAccount(rec.UserID); err != nil {
			fail(w, http.StatusInternalServerError, "注销执行失败："+err.Error())
			return
		}
		rec.Status = "approved"
	}
	rec.HandledBy, rec.HandledAt = admin.ID, &now
	db.Save(&rec)
	s.audit(admin.ID, "account.deletion_"+rec.Status, "user", rec.UserID, "审批注销申请")
	ok(w, map[string]any{"status": rec.Status})
}

// anonymizeAccount 执行账号注销：身份匿名化、吊销全部会话，内容归属「已注销用户」。
func (s *Server) anonymizeAccount(userID uint) error {
	db := s.DB()
	hash, err := bcrypt.GenerateFromPassword([]byte(randomToken()), bcrypt.DefaultCost)
	if err != nil {
		return err
	}
	updates := map[string]any{
		"username":       fmt.Sprintf("deleted_%d", userID),
		"email":          fmt.Sprintf("deleted_%d@invalid.local", userID),
		"nickname":       "已注销用户",
		"qq":             "",
		"bio":            "",
		"avatar":         "",
		"password_hash":  string(hash),
		"status":         "deleted",
		"email_verified": false,
	}
	if err := db.Model(&store.User{}).Where("id = ?", userID).Updates(updates).Error; err != nil {
		return err
	}
	db.Where("user_id = ?", userID).Delete(&store.Session{})
	db.Where("user_id = ?", userID).Delete(&store.EmailToken{})
	return nil
}

// blockedEmailDomain 判断邮箱域名是否被禁用（支持通配后缀写法）。
func (s *Server) blockedEmailDomain(email string) string {
	domain := ""
	if i := strings.LastIndex(email, "@"); i >= 0 {
		domain = strings.ToLower(strings.TrimSpace(email[i+1:]))
	}
	if domain == "" {
		return ""
	}
	db := s.DB()
	if db == nil {
		return ""
	}
	for _, rule := range splitList(store.GetSetting(db, "security.blocked_email_domains", "")) {
		r := strings.TrimPrefix(strings.ToLower(rule), "@")
		if r == "" {
			continue
		}
		if domain == r || (strings.HasPrefix(r, "*.") && strings.HasSuffix(domain, r[1:])) {
			return rule
		}
	}
	return ""
}

// normalizeRetention 保留天数只接受非负整数，非法值回落默认值。
func normalizeRetention(v, def string) string {
	v = strings.TrimSpace(v)
	if v == "" {
		return def
	}
	n, err := strconv.Atoi(v)
	if err != nil || n < 0 {
		return def
	}
	return strconv.Itoa(n)
}
