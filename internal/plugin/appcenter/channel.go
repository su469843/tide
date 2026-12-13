package appcenter

import (
	"net/http"
	"strings"

	"gorm.io/gorm"
)

// 版本通道。stable 是默认的稳定通道，beta 是测试版通道；两者各自维护
// 「最新版本」，因此同一个应用可以同时发布 stable 1.2.0 与 beta 1.2.0。
//
// 迁移说明：channel 列由 AutoMigrate 以 `default:stable` 追加，历史行
// 因此自动落为 stable，不需要单独的数据迁移。读取路径仍然把空值当作
// stable（见 normalizeChannel / channelScope），用于兼容：
//   - AutoMigrate 跳过默认值的旧库；
//   - 旧版 Hub 返回的目录 JSON（没有 channel 字段）。
const (
	ChannelStable = "stable"
	ChannelBeta   = "beta"

	// legacyVersionIndex 是通道上线前的唯一索引 (app_id, version)。
	// AutoMigrate 不会修改已存在的同名索引，换索引名后旧索引会残留并
	// 挡住 beta 的同号版本，所以 ensureSchema 里显式删除一次（幂等）。
	legacyVersionIndex = "idx_appcenter_version"
)

// IsVersionChannel 判断值是否是显式合法的通道名。
func IsVersionChannel(value string) bool {
	switch strings.ToLower(strings.TrimSpace(value)) {
	case ChannelStable, ChannelBeta:
		return true
	default:
		return false
	}
}

// normalizeChannel 把任意输入收敛为合法通道：只有 beta 是 beta，
// 空值与非法值一律回落 stable（产品语义：非法值不报错，按稳定版处理）。
func normalizeChannel(value string) string {
	if strings.EqualFold(strings.TrimSpace(value), ChannelBeta) {
		return ChannelBeta
	}
	return ChannelStable
}

// queryChannel 解析目录/下载接口的通道参数。`channel` 优先，`beta=1`
// 是等价别名（产品早期约定）。第二个返回值 false 表示显式传了非法值，
// 调用方据此返回 400，而不是静默降级。
func queryChannel(req *http.Request) (string, bool) {
	if req == nil {
		return ChannelStable, true
	}
	query := req.URL.Query()
	if raw := strings.TrimSpace(query.Get("channel")); raw != "" {
		if !IsVersionChannel(raw) {
			return ChannelStable, false
		}
		return normalizeChannel(raw), true
	}
	switch strings.ToLower(strings.TrimSpace(query.Get("beta"))) {
	case "1", "true", "yes", "on":
		return ChannelBeta, true
	}
	return ChannelStable, true
}

// channelExplicit 判断请求是否显式指定了通道（channel 或 beta 参数）。
// 未显式指定的请求来自不懂通道的旧客户端，下载解析允许跨通道回退。
func channelExplicit(req *http.Request) bool {
	if req == nil {
		return false
	}
	query := req.URL.Query()
	return strings.TrimSpace(query.Get("channel")) != "" || strings.TrimSpace(query.Get("beta")) != ""
}

// channelScope 把版本查询限定在某个通道；stable 同时接受历史的空值行，
// 这样旧库（channel 为 NULL 或空串）无需回填也能被解析。
func channelScope(query *gorm.DB, channel string) *gorm.DB {
	if normalizeChannel(channel) == ChannelBeta {
		return query.Where("channel = ?", ChannelBeta)
	}
	return query.Where("(channel = ? OR channel IS NULL OR channel = '')", ChannelStable)
}

// channelLabel 返回审核通知里用的通道后缀，stable 不带后缀保持原文案。
func channelLabel(channel string) string {
	if normalizeChannel(channel) == ChannelBeta {
		return "（测试版）"
	}
	return ""
}

// channelLatest 保存某个应用在各通道下的最新已发布版本。
type channelLatest struct {
	Stable *AppVersion
	Beta   *AppVersion
}

// latestByChannel 从已发布版本里按通道各取最新一条。入参必须已经按
// published_at desc, created_at desc 排序，函数按首次出现取值，不做重排。
func latestByChannel(releases []AppVersion) channelLatest {
	var out channelLatest
	for i := range releases {
		release := &releases[i]
		if normalizeChannel(release.Channel) == ChannelBeta {
			if out.Beta == nil {
				out.Beta = release
			}
			continue
		}
		if out.Stable == nil {
			out.Stable = release
		}
	}
	return out
}

// pick 返回指定通道的最新版本；该通道没有任何已发布版本时返回 nil。
func (l channelLatest) pick(channel string) *AppVersion {
	if normalizeChannel(channel) == ChannelBeta {
		return l.Beta
	}
	return l.Stable
}

// upgradeChannelSchema 处理 channel 列上线时 AutoMigrate 表达不了的两件事：
// 删除旧的 (app_id, version) 唯一索引，并把历史空值回填为 stable。
// 两步都幂等，可以在每次进程内首次建表时安全重复执行。
func upgradeChannelSchema(db *gorm.DB) error {
	if db == nil {
		return nil
	}
	if db.Migrator().HasIndex(&AppVersion{}, legacyVersionIndex) {
		if err := db.Migrator().DropIndex(&AppVersion{}, legacyVersionIndex); err != nil {
			return err
		}
	}
	return db.Model(&AppVersion{}).
		Where("channel IS NULL OR channel = ?", "").
		UpdateColumn("channel", ChannelStable).Error
}
