package wasmrt

import (
	"context"
	"encoding/json"
	"errors"
	"strconv"
	"strings"
	"time"

	"github.com/tetratelabs/wazero/api"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"github.com/hk0/tide/internal/plugin"
	"github.com/hk0/tide/internal/store"
)

const (
	// hostHostCallABI: tide.call(inPtr, inLen, outPtr, outCap) -> writtenBytes
	// The guest writes a JSON request into its own memory, provides an output
	// buffer, and receives the JSON response length. A negative return means
	// the call failed (buffer too small, bad request, or denied permission).
	hostMaxInput  = 64 << 10
	hostMaxKVSize = 64 << 10
	hostFail      = ^uint32(0)
)

type hostCtxKey struct{}

// hostEnv carries the per-call capabilities and caller identity. It is read by
// the shared host function so a single wazero host module can serve every
// plugin while enforcing each plugin's declared permissions.
type hostEnv struct {
	runtime  *plugin.Context
	pluginID string
	perms    map[string]bool
}

func withHostEnv(ctx context.Context, env *hostEnv) context.Context {
	return context.WithValue(ctx, hostCtxKey{}, env)
}

func hostEnvFrom(ctx context.Context) *hostEnv {
	env, _ := ctx.Value(hostCtxKey{}).(*hostEnv)
	return env
}

func permissionSet(perms []string) map[string]bool {
	set := make(map[string]bool, len(perms))
	for _, p := range perms {
		set[strings.TrimSpace(p)] = true
	}
	return set
}

func (e *hostEnv) allow(perm string) bool {
	return e != nil && e.perms[perm]
}

type hostRequest struct {
	Op         string `json:"op"`
	Key        string `json:"key,omitempty"`
	Value      string `json:"value,omitempty"`
	Coins      int    `json:"coins,omitempty"`
	ToUserID   uint   `json:"toUserId,omitempty"`
	ToUsername string `json:"toUsername,omitempty"`
	Memo       string `json:"memo,omitempty"`
}

type hostResponse struct {
	OK    bool   `json:"ok"`
	Error string `json:"error,omitempty"`
	Data  any    `json:"data,omitempty"`
}

func hostOK(data any) hostResponse { return hostResponse{OK: true, Data: data} }
func hostErr(msg string) hostResponse {
	return hostResponse{OK: false, Error: msg}
}

// hostCall is the single entry point exposed to sandboxed guests. It reads a
// JSON request from guest memory and writes a JSON response back into the
// caller-provided buffer.
func hostCall(ctx context.Context, m api.Module, inPtr, inLen, outPtr, outCap uint32) uint32 {
	env := hostEnvFrom(ctx)
	if env == nil || m == nil || m.Memory() == nil {
		return hostFail
	}
	if inLen == 0 || inLen > hostMaxInput {
		return writeHostOut(m, outPtr, outCap, hostErr("请求过大"))
	}
	raw, ok := m.Memory().Read(inPtr, inLen)
	if !ok {
		return hostFail
	}
	var req hostRequest
	if err := json.Unmarshal(raw, &req); err != nil {
		return writeHostOut(m, outPtr, outCap, hostErr("请求格式错误"))
	}
	return writeHostOut(m, outPtr, outCap, env.dispatch(req))
}

func writeHostOut(m api.Module, outPtr, outCap uint32, resp hostResponse) uint32 {
	data, err := json.Marshal(resp)
	if err != nil {
		return hostFail
	}
	if len(data) > int(outCap) {
		return hostFail
	}
	if !m.Memory().Write(outPtr, data) {
		return hostFail
	}
	return uint32(len(data))
}

func (e *hostEnv) dispatch(req hostRequest) hostResponse {
	switch req.Op {
	case "ping":
		return hostOK(map[string]any{"pong": true})
	case "user.read":
		if !e.allow(PermUserRead) {
			return hostErr("缺少权限: " + PermUserRead)
		}
		u := e.currentUser()
		if u == nil {
			return hostErr("未登录")
		}
		name := strings.TrimSpace(u.Nickname)
		if name == "" {
			name = u.Username
		}
		return hostOK(map[string]any{"id": u.ID, "name": name, "role": u.Role})
	case "coins.balance":
		if !e.allow(PermCoinsRead) {
			return hostErr("缺少权限: " + PermCoinsRead)
		}
		u := e.currentUser()
		db := e.db()
		if u == nil || db == nil {
			return hostErr("未登录")
		}
		var wallet store.User
		if err := db.Select("id, coins, points").First(&wallet, u.ID).Error; err != nil {
			return hostErr("读取钱包失败")
		}
		return hostOK(map[string]any{
			"coins": wallet.Coins, "points": wallet.Points, "rate": coinRate(db),
		})
	case "coins.transfer":
		if !e.allow(PermCoinsTransfer) {
			return hostErr("缺少权限: " + PermCoinsTransfer)
		}
		return e.dispatchTransfer(req)
	case "kv.get", "kv.set", "kv.del":
		if !e.allow(PermKV) {
			return hostErr("缺少权限: " + PermKV)
		}
		return e.dispatchKV(req)
	default:
		return hostErr("未知操作: " + req.Op)
	}
}

func (e *hostEnv) dispatchKV(req hostRequest) hostResponse {
	db := e.db()
	if db == nil {
		return hostErr("存储不可用")
	}
	key := strings.TrimSpace(req.Key)
	if key == "" || len(key) > 128 {
		return hostErr("键名无效")
	}
	switch req.Op {
	case "kv.get":
		var row store.PluginKV
		err := db.Where("plugin_id = ? AND key = ?", e.pluginID, key).First(&row).Error
		if err != nil {
			if err == gorm.ErrRecordNotFound {
				return hostOK(map[string]any{"value": "", "found": false})
			}
			return hostErr("读取失败")
		}
		return hostOK(map[string]any{"value": row.Value, "found": true})
	case "kv.set":
		if len(req.Value) > hostMaxKVSize {
			return hostErr("值过大")
		}
		row := store.PluginKV{PluginID: e.pluginID, Key: key, Value: req.Value}
		err := db.Clauses(clause.OnConflict{
			Columns:   []clause.Column{{Name: "plugin_id"}, {Name: "key"}},
			DoUpdates: clause.AssignmentColumns([]string{"value", "updated_at"}),
		}).Create(&row).Error
		if err != nil {
			return hostErr("写入失败")
		}
		return hostOK(map[string]any{"stored": true})
	case "kv.del":
		if err := db.Where("plugin_id = ? AND key = ?", e.pluginID, key).Delete(&store.PluginKV{}).Error; err != nil {
			return hostErr("删除失败")
		}
		return hostOK(map[string]any{"deleted": true})
	}
	return hostErr("未知操作")
}

func (e *hostEnv) dispatchTransfer(req hostRequest) hostResponse {
	u := e.currentUser()
	db := e.db()
	if u == nil || db == nil {
		return hostErr("未登录")
	}
	if req.Coins < 1 || req.Coins > 100000 {
		return hostErr("金额需为 1-100000")
	}
	if len([]rune(strings.TrimSpace(req.Memo))) > 120 {
		return hostErr("附言最多 120 字")
	}
	toID := req.ToUserID
	if toID == 0 && strings.TrimSpace(req.ToUsername) != "" {
		var target store.User
		if err := db.Select("id").Where("username = ?", strings.TrimSpace(req.ToUsername)).First(&target).Error; err != nil {
			return hostErr("收款人不存在")
		}
		toID = target.ID
	}
	if toID == 0 {
		return hostErr("缺少收款人")
	}
	now := time.Now()
	err := db.Transaction(func(tx *gorm.DB) error {
		return store.TransferCoins(tx, u.ID, toID, req.Coins, "插件转出", "插件转入", now)
	})
	if err != nil {
		if errors.Is(err, store.ErrInsufficientCoins) {
			return hostErr("金币不足")
		}
		return hostErr("转账失败")
	}
	return hostOK(map[string]any{"toUserId": toID, "coins": req.Coins})
}

func (e *hostEnv) currentUser() *store.User {
	if e == nil || e.runtime == nil {
		return nil
	}
	return e.runtime.User
}

func (e *hostEnv) db() *gorm.DB {
	if e == nil || e.runtime == nil {
		return nil
	}
	return e.runtime.DB
}

func coinRate(db *gorm.DB) int {
	rate, err := strconv.Atoi(store.GetSetting(db, "economy.points_per_coin", "10"))
	if err != nil || rate < 1 {
		rate = 10
	}
	if rate > 1000 {
		rate = 1000
	}
	return rate
}
