package jsengine

import (
	"encoding/base64"
	"encoding/json"
	"errors"
	"io"
	"net"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"syscall"
	"time"

	"github.com/hk0/tide/internal/imageopt"
	"github.com/hk0/tide/internal/linkactions"
	"github.com/hk0/tide/internal/plugin"
	"github.com/hk0/tide/internal/store"
	"gorm.io/gorm"
)

const maxHTTPBody = 16 << 20

// 插件发币的硬性上限：单次 1000，单插件每日 5000。
const (
	maxGrantPerCall = 1000
	maxGrantPerDay  = 5000
)

func httpClient() *http.Client {
	dialer := &net.Dialer{
		Timeout: 8 * time.Second,
		Control: func(_, address string, _ syscall.RawConn) error {
			host, _, err := net.SplitHostPort(address)
			if err != nil {
				return err
			}
			ip := net.ParseIP(host)
			if ip == nil || blockedIP(ip) {
				return errors.New("目标地址不可访问")
			}
			return nil
		},
	}
	return &http.Client{
		Timeout: 20 * time.Second,
		Transport: &http.Transport{
			DialContext:           dialer.DialContext,
			MaxIdleConns:          8,
			IdleConnTimeout:       30 * time.Second,
			TLSHandshakeTimeout:   8 * time.Second,
			ResponseHeaderTimeout: 12 * time.Second,
		},
		CheckRedirect: func(req *http.Request, via []*http.Request) error {
			if len(via) >= 3 {
				return errors.New("重定向过多")
			}
			return validatePublicURL(req.URL.String())
		},
	}
}

var sharedHTTPClient = httpClient()

// streamHTTPClient serves media proxying. Media CDNs often redirect to plain
// HTTP and reject non-browser user agents, so it allows both schemes while the
// dialer still blocks private network addresses.
func allowedStreamPort(port string) bool {
	return port == "80" || port == "443"
}

var streamHTTPClient = func() *http.Client {
	dialer := &net.Dialer{
		Timeout: 8 * time.Second,
		Control: func(_, address string, _ syscall.RawConn) error {
			host, port, err := net.SplitHostPort(address)
			if err != nil {
				return err
			}
			ip := net.ParseIP(host)
			if ip == nil || blockedIP(ip) {
				return errors.New("目标地址不可访问")
			}
			if !allowedStreamPort(port) {
				return errors.New("目标端口不可访问")
			}
			return nil
		},
	}
	return &http.Client{
		Timeout: 30 * time.Second,
		Transport: &http.Transport{
			DialContext:         dialer.DialContext,
			MaxIdleConns:        8,
			IdleConnTimeout:     30 * time.Second,
			TLSHandshakeTimeout: 8 * time.Second,
		},
		CheckRedirect: func(req *http.Request, via []*http.Request) error {
			if len(via) >= 5 {
				return errors.New("重定向过多")
			}
			return validateProxyURL(req.URL.String())
		},
	}
}()

func validateProxyURL(raw string) error {
	u, err := url.Parse(strings.TrimSpace(raw))
	if err != nil {
		return errors.New("地址无效")
	}
	if u.Scheme != "http" && u.Scheme != "https" {
		return errors.New("地址协议无效")
	}
	if u.User != nil || u.Hostname() == "" {
		return errors.New("地址无效")
	}
	if ip := net.ParseIP(u.Hostname()); ip != nil && blockedIP(ip) {
		return errors.New("目标地址不可访问")
	}
	return nil
}

func blockedIP(ip net.IP) bool {
	return ip.IsLoopback() || ip.IsPrivate() || ip.IsLinkLocalUnicast() || ip.IsLinkLocalMulticast() || ip.IsUnspecified() || ip.IsMulticast()
}

func validatePublicURL(raw string) error {
	u, err := url.Parse(strings.TrimSpace(raw))
	if err != nil {
		return errors.New("地址无效")
	}
	if u.Scheme != "https" {
		return errors.New("仅支持 HTTPS 地址")
	}
	if u.User != nil || u.Hostname() == "" {
		return errors.New("地址无效")
	}
	if ip := net.ParseIP(u.Hostname()); ip != nil && blockedIP(ip) {
		return errors.New("目标地址不可访问")
	}
	return nil
}

func (p *Plugin) hookHost(api map[string]interface{}, rt *plugin.Context) {
	db := (*gorm.DB)(nil)
	settings := plugin.Config{}
	current := (*store.User)(nil)
	if rt != nil {
		db = rt.DB
		settings = rt.Settings
		current = rt.User
	}
	api["http"] = map[string]interface{}{
		"request": func(method, rawURL, headersJSON, body string) (string, error) {
			if err := p.require("http.request"); err != nil {
				return "", err
			}
			if err := validatePublicURL(rawURL); err != nil {
				return "", err
			}
			method = strings.ToUpper(strings.TrimSpace(method))
			if method == "" {
				method = http.MethodGet
			}
			var headers map[string]string
			if strings.TrimSpace(headersJSON) != "" {
				if err := json.Unmarshal([]byte(headersJSON), &headers); err != nil {
					return "", errors.New("请求头格式错误")
				}
			}
			req, err := http.NewRequest(method, rawURL, strings.NewReader(body))
			if err != nil {
				return "", errors.New("请求创建失败")
			}
			for key, value := range headers {
				req.Header.Set(key, value)
			}
			if req.Header.Get("User-Agent") == "" {
				req.Header.Set("User-Agent", "Tide-Plugin/"+p.manifest.ID)
			}
			resp, err := sharedHTTPClient.Do(req)
			if err != nil {
				return "", errors.New("上游请求失败")
			}
			defer resp.Body.Close()
			data, err := io.ReadAll(io.LimitReader(resp.Body, maxHTTPBody+1))
			if err != nil {
				return "", errors.New("上游响应读取失败")
			}
			if len(data) > maxHTTPBody {
				return "", errors.New("上游响应过大")
			}
			return jsonStr(map[string]any{"status": resp.StatusCode, "body": string(data)})
		},
	}
	api["config"] = map[string]interface{}{
		"get": func() (string, error) {
			if err := p.require("config.read"); err != nil {
				return "", err
			}
			return jsonStr(settings)
		},
		"save": func(raw string) (string, error) {
			if err := p.require("config.write"); err != nil {
				return "", err
			}
			if db == nil {
				return "", errors.New("存储不可用")
			}
			if len(raw) > 64<<10 {
				return "", errors.New("配置过大")
			}
			var value map[string]any
			if err := json.Unmarshal([]byte(raw), &value); err != nil {
				return "", errors.New("配置格式错误")
			}
			encoded, err := json.Marshal(value)
			if err != nil {
				return "", errors.New("配置格式错误")
			}
			store.SetSetting(db, "plugin."+p.manifest.ID+".config", string(encoded))
			return jsonStr(map[string]any{"saved": true})
		},
	}
	api["grantCoins"] = func(userID int64, coins int, memo string) (string, error) {
		if err := p.require(PermCoinsGrant); err != nil {
			return "", err
		}
		if db == nil {
			return "", errors.New("存储不可用")
		}
		if userID <= 0 {
			return "", errors.New("用户无效")
		}
		if coins <= 0 || coins > maxGrantPerCall {
			return "", errors.New("单次发放数量无效")
		}
		day := time.Now().Format("2006-01-02")
		key := "grant:" + day
		memo = strings.TrimSpace(memo)
		if len(memo) > 80 {
			memo = memo[:80]
		}
		var balance int
		err := db.Transaction(func(tx *gorm.DB) error {
			var row store.PluginKV
			used := 0
			if err := tx.Where("plugin_id = ? AND key = ?", p.manifest.ID, key).First(&row).Error; err == nil {
				if n, convErr := strconv.Atoi(row.Value); convErr == nil {
					used = n
				}
			}
			if used+coins > maxGrantPerDay {
				return errors.New("今日发放额度已用完")
			}
			bal, err := store.GrantCoins(tx, uint(userID), coins, "插件发放："+p.manifest.ID+" "+memo, time.Now())
			if err != nil {
				return errors.New("发放失败：用户不存在或未激活")
			}
			balance = bal
			if row.ID == 0 {
				if err := tx.Create(&store.PluginKV{PluginID: p.manifest.ID, Key: key, Value: strconv.Itoa(used + coins), UpdatedAt: time.Now()}).Error; err != nil {
					return err
				}
			} else if err := tx.Model(&row).Updates(map[string]any{"value": strconv.Itoa(used + coins), "updated_at": time.Now()}).Error; err != nil {
				return err
			}
			detail, _ := json.Marshal(map[string]any{"plugin": p.manifest.ID, "userId": userID, "coins": coins, "memo": memo})
			return tx.Create(&store.AuditLog{
				Action: "plugin.coins.grant", TargetType: "user", TargetID: uint(userID),
				Detail: string(detail), CreatedAt: time.Now(),
			}).Error
		})
		if err != nil {
			return "", err
		}
		return jsonStr(map[string]any{"granted": coins, "balance": balance})
	}
	api["members"] = map[string]interface{}{
		"get": func(id int64) (string, error) {
			if err := p.require(PermUserRead); err != nil {
				return "", err
			}
			if db == nil {
				return "", errors.New("存储不可用")
			}
			target := uint(id)
			if target == 0 && current != nil {
				target = current.ID
			}
			if target == 0 {
				return "", errors.New("未登录")
			}
			return memberJSON(db, target)
		},
		"top": func(limit int) (string, error) {
			if err := p.require(PermUserRead); err != nil {
				return "", err
			}
			if db == nil {
				return "", errors.New("存储不可用")
			}
			if limit <= 0 || limit > 50 {
				limit = 10
			}
			var users []store.User
			if err := db.Preload("Group").Where("status = ?", "active").
				Order("points desc, topic_count desc").Limit(limit).Find(&users).Error; err != nil {
				return "", errors.New("读取成员失败")
			}
			items := make([]map[string]any, 0, len(users))
			for _, u := range users {
				items = append(items, memberFields(u, -1, 0))
			}
			return jsonStr(items)
		},
	}
	api["image"] = map[string]interface{}{
		"optimize": func(encodedData, optionsJSON string) (string, error) {
			if err := p.require("image.optimize"); err != nil {
				return "", err
			}
			data, err := base64.StdEncoding.DecodeString(encodedData)
			if err != nil {
				return "", errors.New("图片数据无效")
			}
			opts := imageopt.Options{MaxWidth: 1920, MaxHeight: 1920, Quality: 82}
			if strings.TrimSpace(optionsJSON) != "" {
				var parsed struct {
					MaxWidth  int `json:"maxWidth"`
					MaxHeight int `json:"maxHeight"`
					Quality   int `json:"quality"`
				}
				if err := json.Unmarshal([]byte(optionsJSON), &parsed); err != nil {
					return "", errors.New("图片参数无效")
				}
				if parsed.MaxWidth > 0 {
					opts.MaxWidth = parsed.MaxWidth
				}
				if parsed.MaxHeight > 0 {
					opts.MaxHeight = parsed.MaxHeight
				}
				if parsed.Quality > 0 {
					opts.Quality = parsed.Quality
				}
			}
			result, err := imageopt.Optimize(data, opts)
			if err != nil {
				return "", err
			}
			out := map[string]any{"blocked": result.Blocked, "reason": result.Reason, "extension": result.Extension}
			if len(result.Data) > 0 {
				out["data"] = base64.StdEncoding.EncodeToString(result.Data)
			}
			return jsonStr(out)
		},
	}
	api["whois"] = map[string]interface{}{
		"decorate": func(bodyHTML, siteHost, optionsJSON string) (string, error) {
			if err := p.require("whois.decorate"); err != nil {
				return "", err
			}
			opts := struct {
				ButtonClass string `json:"buttonClass"`
				TitlePrefix string `json:"titlePrefix"`
				Icon        string `json:"icon"`
			}{
				ButtonClass: "tide-whois-btn",
				TitlePrefix: "查询 ",
				Icon:        `<svg class="tide-whois-icon" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>`,
			}
			if strings.TrimSpace(optionsJSON) != "" {
				_ = json.Unmarshal([]byte(optionsJSON), &opts)
			}
			if strings.TrimSpace(opts.TitlePrefix) == "" {
				opts.TitlePrefix = "查询 "
			}
			return linkactions.Decorate(bodyHTML, siteHost, opts.ButtonClass, opts.TitlePrefix, opts.Icon), nil
		},
	}
}

func (p *Plugin) require(permission string) error {
	for _, item := range p.manifest.Permissions {
		if item == permission {
			return nil
		}
	}
	return errors.New("缺少权限: " + permission)
}

func (p *Plugin) serveProxy(w http.ResponseWriter, r *http.Request, rawURL string) {
	if err := p.require("http.proxy"); err != nil {
		writeError(w, http.StatusForbidden, err.Error())
		return
	}
	if err := validateProxyURL(rawURL); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	method := http.MethodGet
	if r.Method == http.MethodHead {
		method = http.MethodHead
	}
	req, err := http.NewRequestWithContext(r.Context(), method, rawURL, nil)
	if err != nil {
		writeError(w, http.StatusBadRequest, "代理地址无效")
		return
	}
	if rng := r.Header.Get("Range"); rng != "" {
		req.Header.Set("Range", rng)
	}
	req.Header.Set("User-Agent", "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36")
	req.Header.Set("Accept", "*/*")
	resp, err := streamHTTPClient.Do(req)
	if err != nil {
		writeError(w, http.StatusBadGateway, "上游请求失败")
		return
	}
	defer resp.Body.Close()
	for _, key := range []string{"Content-Type", "Content-Length", "Accept-Ranges", "Content-Range", "Cache-Control", "Last-Modified", "ETag"} {
		if value := resp.Header.Get(key); value != "" {
			w.Header().Set(key, value)
		}
	}
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.WriteHeader(resp.StatusCode)
	_, _ = io.Copy(w, resp.Body)
}

// memberJSON 汇总单个成员对等级插件有用的统计，避免插件多次往返宿主。
func memberJSON(db *gorm.DB, id uint) (string, error) {
	var u store.User
	if err := db.Preload("Group").First(&u, id).Error; err != nil {
		return "", errors.New("用户不存在")
	}
	var checkins int64
	if err := db.Model(&store.CheckIn{}).Where("user_id = ?", id).Count(&checkins).Error; err != nil {
		return "", errors.New("读取签到失败")
	}
	var latest store.CheckIn
	db.Where("user_id = ?", id).Order("day desc").Limit(1).Find(&latest)
	return jsonStr(memberFields(u, int(checkins), latest.Streak))
}

func memberFields(u store.User, checkins, streak int) map[string]any {
	group := ""
	if u.Group != nil {
		group = u.Group.Name
	}
	days := int(time.Since(u.CreatedAt).Hours() / 24)
	if days < 0 {
		days = 0
	}
	fields := map[string]any{
		"id":         u.ID,
		"name":       memberDisplayName(u),
		"role":       u.Role,
		"group":      group,
		"coins":      u.Coins,
		"points":     u.Points,
		"topics":     u.TopicCount,
		"posts":      u.PostCount,
		"joinedDays": days,
	}
	if checkins >= 0 {
		fields["checkins"] = checkins
		fields["streak"] = streak
	}
	return fields
}

func memberDisplayName(u store.User) string {
	if name := strings.TrimSpace(u.Nickname); name != "" {
		return name
	}
	return u.Username
}
