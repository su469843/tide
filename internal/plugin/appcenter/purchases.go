//go:build tidehub

package appcenter

import (
	"errors"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"gorm.io/gorm"

	"github.com/hk0/tide/internal/plugin"
	"github.com/hk0/tide/internal/store"
)

const commissionEarnedKey = "plugin." + ID + ".commission_earned"

// purchasedFor reports whether the current viewer may download a paid app.
// Free apps, owners and managers are always allowed.
func (s *service) purchasedFor(runtime *plugin.Context, app *App) bool {
	if app == nil || app.PriceCoins <= 0 {
		return true
	}
	if runtime == nil || runtime.User == nil {
		return false
	}
	if app.OwnerID == runtime.User.ID || viewerCanManage(runtime) {
		return true
	}
	db := s.DB(runtime)
	if db == nil {
		return false
	}
	var count int64
	db.Model(&AppPurchase{}).Where("app_id = ? AND user_id = ?", app.ID, runtime.User.ID).Count(&count)
	return count > 0
}

// purchase charges a member for a paid app, splits the coins between the
// author and the platform, and records the entitlement.
func (s *service) purchase(w http.ResponseWriter, req *http.Request, runtime *plugin.Context) {
	settings := s.settings(runtime)
	if !isHub(settings) {
		plugin.Fail(w, http.StatusForbidden, "当前实例为只读应用目录")
		return
	}
	user := currentUser(runtime)
	if user == nil {
		plugin.Fail(w, http.StatusUnauthorized, "请先登录")
		return
	}
	slug := strings.TrimSpace(chi.URLParam(req, "slug"))
	if !validSlug(slug) {
		plugin.Fail(w, http.StatusNotFound, "应用不存在")
		return
	}
	db, err := s.database(runtime)
	if err != nil {
		plugin.Fail(w, http.StatusServiceUnavailable, "应用中心暂不可用")
		return
	}
	var app App
	if err := db.Where("slug = ? AND status = ?", slug, AppPublished).First(&app).Error; err != nil {
		plugin.Fail(w, http.StatusNotFound, "应用不存在")
		return
	}
	if app.PriceCoins <= 0 || app.OwnerID == user.ID || viewerCanManage(runtime) {
		plugin.OK(w, map[string]any{"purchased": true, "charged": 0})
		return
	}
	var existing int64
	db.Model(&AppPurchase{}).Where("app_id = ? AND user_id = ?", app.ID, user.ID).Count(&existing)
	if existing > 0 {
		plugin.OK(w, map[string]any{"purchased": true, "charged": 0, "already": true})
		return
	}
	pct := commissionPercent(settings)
	commission := app.PriceCoins * pct / 100
	authorShare := app.PriceCoins - commission
	now := time.Now()
	err = db.Transaction(func(tx *gorm.DB) error {
		if err := store.TransferCoins(tx, user.ID, app.OwnerID, authorShare,
			"购买应用："+app.Name, "应用销售收入："+app.Name, now); err != nil {
			return err
		}
		if commission > 0 {
			res := tx.Model(&store.User{}).
				Where("id = ? AND coins >= ?", user.ID, commission).
				UpdateColumn("coins", gorm.Expr("coins - ?", commission))
			if res.Error != nil {
				return res.Error
			}
			if res.RowsAffected == 0 {
				return store.ErrInsufficientCoins
			}
			var balance int
			if err := tx.Model(&store.User{}).Where("id = ?", user.ID).Select("coins").Scan(&balance).Error; err != nil {
				return err
			}
			if err := tx.Create(&store.CoinLedger{
				UserID: user.ID, Delta: -commission, Balance: balance,
				Reason: "应用中心抽成：" + app.Name, CreatedAt: now,
			}).Error; err != nil {
				return err
			}
		}
		return tx.Create(&AppPurchase{
			AppID: app.ID, UserID: user.ID, Coins: app.PriceCoins,
			Commission: commission, CreatedAt: now,
		}).Error
	})
	if err != nil {
		if errors.Is(err, store.ErrInsufficientCoins) {
			plugin.Fail(w, http.StatusBadRequest, "余额不足，无法购买")
			return
		}
		plugin.Fail(w, http.StatusInternalServerError, "购买失败")
		return
	}
	s.addCommissionEarned(db, commission)
	plugin.OK(w, map[string]any{"purchased": true, "charged": app.PriceCoins})
}

func (s *service) addCommissionEarned(db *gorm.DB, delta int) {
	if delta <= 0 {
		return
	}
	current, _ := strconv.Atoi(strings.TrimSpace(store.GetSetting(db, commissionEarnedKey, "0")))
	store.SetSetting(db, commissionEarnedKey, strconv.Itoa(current+delta))
}
