package api

import (
	"net/http"
	"strconv"
	"strings"

	"gorm.io/gorm"

	"github.com/hk0/tide/internal/store"
)

const defaultCoinName = "金币"

const settingPaywallEnabled = "economy.paywall_enabled"

// paywallEnabled reports whether authors are allowed to gate a topic behind a
// coin payment. Disabled globally means the feature is off entirely.
func paywallEnabled(db *gorm.DB) bool {
	return strings.TrimSpace(store.GetSetting(db, settingPaywallEnabled, "1")) != "0"
}

// coinName returns the administrator-configured display name for the coin
// currency, falling back to the default and capping its length.
func coinName(db *gorm.DB) string {
	name := strings.TrimSpace(store.GetSetting(db, "economy.coin_name", defaultCoinName))
	if name == "" {
		name = defaultCoinName
	}
	runes := []rune(name)
	if len(runes) > 8 {
		name = string(runes[:8])
	}
	return name
}

func (s *Server) getEconomy(w http.ResponseWriter, r *http.Request) {
	db := s.DB()
	var totalCoins, totalPoints int64
	db.Model(&store.User{}).Select("COALESCE(SUM(coins),0)").Scan(&totalCoins)
	db.Model(&store.User{}).Select("COALESCE(SUM(points),0)").Scan(&totalPoints)
	var ledgerCount, tipCount, packetCount int64
	db.Model(&store.CoinLedger{}).Count(&ledgerCount)
	db.Model(&store.Tip{}).Count(&tipCount)
	db.Model(&store.RedPacket{}).Count(&packetCount)
	ok(w, map[string]any{
		"pointsPerCoin":  coinRate(db),
		"coinName":       coinName(db),
		"paywallEnabled": paywallEnabled(db),
		"stats": map[string]any{
			"totalCoins":  totalCoins,
			"totalPoints": totalPoints,
			"ledgerCount": ledgerCount,
			"tipCount":    tipCount,
			"packetCount": packetCount,
		},
	})
}

func (s *Server) updateEconomy(w http.ResponseWriter, r *http.Request) {
	db := s.DB()
	var req struct {
		PointsPerCoin  int    `json:"pointsPerCoin"`
		CoinName       string `json:"coinName"`
		PaywallEnabled *bool  `json:"paywallEnabled"`
	}
	if err := decode(r, &req); err != nil {
		fail(w, http.StatusBadRequest, "请求格式错误")
		return
	}
	name := strings.TrimSpace(req.CoinName)
	if len([]rune(name)) > 8 {
		fail(w, http.StatusBadRequest, "货币名称最多 8 个字")
		return
	}
	if req.PointsPerCoin != 0 && (req.PointsPerCoin < 1 || req.PointsPerCoin > 1000) {
		fail(w, http.StatusBadRequest, "兑换比例需为 1-1000 积分兑 1 个货币")
		return
	}
	if name != "" {
		store.SetSetting(db, "economy.coin_name", name)
	}
	if req.PointsPerCoin != 0 {
		store.SetSetting(db, "economy.points_per_coin", strconv.Itoa(req.PointsPerCoin))
	}
	if req.PaywallEnabled != nil {
		value := "0"
		if *req.PaywallEnabled {
			value = "1"
		}
		store.SetSetting(db, settingPaywallEnabled, value)
	}
	s.invalidateSite()
	ok(w, map[string]any{
		"pointsPerCoin":  coinRate(db),
		"coinName":       coinName(db),
		"paywallEnabled": paywallEnabled(db),
	})
}
