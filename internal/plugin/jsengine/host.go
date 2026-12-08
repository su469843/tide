package jsengine

import (
	"encoding/json"
	"errors"
	"log/slog"
	"strconv"
	"strings"
	"time"

	"github.com/dop251/goja"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"github.com/hk0/tide/internal/plugin"
	"github.com/hk0/tide/internal/store"
)

const maxKVSize = 64 << 10

// newVM builds a fresh JS runtime for a single request. Host capabilities are
// closures over the caller identity and manifest permissions, so a plugin can
// only exercise what it declared.
func newVM(rt *plugin.Context, m Manifest) *goja.Runtime {
	vm := goja.New()
	perms := make(map[string]bool, len(m.Permissions))
	for _, p := range m.Permissions {
		perms[p] = true
	}
	allow := func(p string) error {
		if !perms[p] {
			return errors.New("缺少权限: " + p)
		}
		return nil
	}
	db := (*gorm.DB)(nil)
	user := (*store.User)(nil)
	if rt != nil {
		db = rt.DB
		user = rt.User
	}
	now := time.Now()
	hostVersion := ""
	if rt != nil {
		hostVersion = rt.AppVersion
	}

	tide := map[string]interface{}{
		"apiVersion":  plugin.PluginAPIVersion,
		"hostVersion": hostVersion,
		"compat": map[string]interface{}{
			"apiVersion": m.APIVersion,
			"current":    plugin.PluginAPIVersion,
			"min":        plugin.MinPluginAPIVersion,
			"deprecated": m.APIVersion < plugin.PluginAPIVersion,
		},
		"supports": func(version int) bool {
			return version >= plugin.MinPluginAPIVersion && version <= plugin.PluginAPIVersion
		},
		"user": func() (string, error) {
			if err := allow(PermUserRead); err != nil {
				return "", err
			}
			if user == nil {
				return "", errors.New("未登录")
			}
			name := strings.TrimSpace(user.Nickname)
			if name == "" {
				name = user.Username
			}
			return jsonStr(map[string]any{"id": user.ID, "name": name, "role": user.Role})
		},
		"auth": map[string]interface{}{
			"can": func(permission string) (bool, error) {
				if err := allow(PermUserRead); err != nil {
					return false, err
				}
				if user == nil || strings.TrimSpace(permission) == "" {
					return false, nil
				}
				return user.HasPermission(permission), nil
			},
		},
		"balance": func() (string, error) {
			if err := allow(PermCoinsRead); err != nil {
				return "", err
			}
			if user == nil || db == nil {
				return "", errors.New("未登录")
			}
			var wallet store.User
			if err := db.Select("id, coins, points").First(&wallet, user.ID).Error; err != nil {
				return "", errors.New("读取钱包失败")
			}
			return jsonStr(map[string]any{"coins": wallet.Coins, "points": wallet.Points, "rate": coinRate(db)})
		},
		"transfer": func(toUserID int64, coins int, memo string) (string, error) {
			if err := allow(PermCoinsTransfer); err != nil {
				return "", err
			}
			if user == nil || db == nil {
				return "", errors.New("未登录")
			}
			if coins < 1 || coins > 100000 {
				return "", errors.New("金额需为 1-100000")
			}
			if len([]rune(strings.TrimSpace(memo))) > 120 {
				return "", errors.New("附言最多 120 字")
			}
			err := db.Transaction(func(tx *gorm.DB) error {
				return store.TransferCoins(tx, user.ID, uint(toUserID), coins, "插件转出", "插件转入", time.Now())
			})
			if err != nil {
				if errors.Is(err, store.ErrInsufficientCoins) {
					return "", errors.New("金币不足")
				}
				return "", errors.New("转账失败")
			}
			return jsonStr(map[string]any{"toUserId": toUserID, "coins": coins})
		},
		"kv": map[string]interface{}{
			"get": func(key string) (string, error) {
				if err := allow(PermKV); err != nil {
					return "", err
				}
				if db == nil {
					return "", errors.New("存储不可用")
				}
				key = strings.TrimSpace(key)
				if key == "" || len(key) > 128 {
					return "", errors.New("键名无效")
				}
				var row store.PluginKV
				err := db.Where("plugin_id = ? AND key = ?", m.ID, key).First(&row).Error
				if err != nil {
					if errors.Is(err, gorm.ErrRecordNotFound) {
						return jsonStr(map[string]any{"value": "", "found": false})
					}
					return "", errors.New("读取失败")
				}
				return jsonStr(map[string]any{"value": row.Value, "found": true})
			},
			"set": func(key, value string) (string, error) {
				if err := allow(PermKV); err != nil {
					return "", err
				}
				if db == nil {
					return "", errors.New("存储不可用")
				}
				key = strings.TrimSpace(key)
				if key == "" || len(key) > 128 {
					return "", errors.New("键名无效")
				}
				if len(value) > maxKVSize {
					return "", errors.New("值过大")
				}
				row := store.PluginKV{PluginID: m.ID, Key: key, Value: value}
				err := db.Clauses(clause.OnConflict{
					Columns:   []clause.Column{{Name: "plugin_id"}, {Name: "key"}},
					DoUpdates: clause.AssignmentColumns([]string{"value", "updated_at"}),
				}).Create(&row).Error
				if err != nil {
					return "", errors.New("写入失败")
				}
				return jsonStr(map[string]any{"stored": true})
			},
			"del": func(key string) (string, error) {
				if err := allow(PermKV); err != nil {
					return "", err
				}
				if db == nil {
					return "", errors.New("存储不可用")
				}
				if err := db.Where("plugin_id = ? AND key = ?", m.ID, strings.TrimSpace(key)).Delete(&store.PluginKV{}).Error; err != nil {
					return "", errors.New("删除失败")
				}
				return jsonStr(map[string]any{"deleted": true})
			},
		},
		"redpacket": map[string]interface{}{
			"fund": func(topicID int64, coins int, count int, message string, replyRequired bool) (string, error) {
				if err := allow(PermRedPacketFund); err != nil {
					return "", err
				}
				if user == nil || db == nil {
					return "", errors.New("未登录")
				}
				if coins < 1 || coins > 100000 {
					return "", errors.New("红包金额需为 1-100000 金币")
				}
				if count < 1 || count > 100 {
					return "", errors.New("红包个数需为 1-100")
				}
				if coins < count {
					return "", errors.New("每个红包至少 1 金币")
				}
				msg := strings.TrimSpace(message)
				if len([]rune(msg)) > 120 {
					return "", errors.New("祝福语最多 120 字")
				}
				packet, err := store.FundRedPacket(db, user.ID, uint(topicID), coins, count, msg, replyRequired, now)
				if err != nil {
					return "", redPacketErr(err)
				}
				packet.Sender = user
				return jsonStr(packet)
			},
			"claim": func(packetID int64) (string, error) {
				if err := allow(PermRedPacketClaim); err != nil {
					return "", err
				}
				if user == nil || db == nil {
					return "", errors.New("未登录")
				}
				packet, got, err := store.ClaimRedPacket(db, user.ID, uint(packetID), now)
				if err != nil {
					return "", redPacketErr(err)
				}
				return jsonStr(map[string]any{
					"coins": got, "remaining": packet.Remaining,
					"remainingCount": packet.RemainingCount, "packet": packet,
				})
			},
			"list": func(topicID int64) (string, error) {
				if err := allow(PermRedPacketRead); err != nil {
					return "", err
				}
				if db == nil {
					return "", errors.New("存储不可用")
				}
				packets, err := store.ListTopicRedPackets(db, uint(topicID))
				if err != nil {
					return "", errors.New("读取红包失败")
				}
				return jsonStr(map[string]any{"items": packets})
			},
			"active": func() (string, error) {
				if err := allow(PermRedPacketRead); err != nil {
					return "", err
				}
				if db == nil {
					return "", errors.New("存储不可用")
				}
				items, err := store.ListActiveRedPackets(db, now)
				if err != nil {
					return "", errors.New("读取红包失败")
				}
				return jsonStr(map[string]any{"items": items})
			},
		},
		"log": func(msg string) {
			slog.Info("plugin", "id", m.ID, "msg", msg)
		},
	}
	pluginRef := &Plugin{manifest: m}
	pluginRef.hookHost(tide, rt)
	_ = vm.Set("tide", tide)
	return vm
}

func jsonStr(v any) (string, error) {
	raw, err := json.Marshal(v)
	if err != nil {
		return "", errors.New("序列化失败")
	}
	return string(raw), nil
}

func redPacketErr(err error) error {
	switch {
	case errors.Is(err, store.ErrInsufficientCoins):
		return errors.New("金币不足")
	case errors.Is(err, store.ErrRedPacketInvalid),
		errors.Is(err, store.ErrRedPacketTopicNotFound),
		errors.Is(err, store.ErrRedPacketNotFound),
		errors.Is(err, store.ErrRedPacketExpired),
		errors.Is(err, store.ErrRedPacketOwn),
		errors.Is(err, store.ErrRedPacketReplyRequired),
		errors.Is(err, store.ErrRedPacketFinished),
		errors.Is(err, store.ErrRedPacketClaimed):
		return err
	default:
		return errors.New("操作失败")
	}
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
