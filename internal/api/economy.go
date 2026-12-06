package api

import (
	"net/http"
	"strconv"

	"github.com/hk0/tide/internal/store"
)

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
		"pointsPerCoin": coinRate(db),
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
		PointsPerCoin int `json:"pointsPerCoin"`
	}
	if err := decode(r, &req); err != nil {
		fail(w, http.StatusBadRequest, "请求格式错误")
		return
	}
	if req.PointsPerCoin < 1 || req.PointsPerCoin > 1000 {
		fail(w, http.StatusBadRequest, "兑换比例需为 1-1000 积分兑 1 金币")
		return
	}
	store.SetSetting(db, "economy.points_per_coin", strconv.Itoa(req.PointsPerCoin))
	ok(w, map[string]any{"pointsPerCoin": req.PointsPerCoin})
}
