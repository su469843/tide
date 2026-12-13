package store

import (
	"errors"
	"time"

	"gorm.io/gorm"
)

var (
	// ErrInsufficientCoins is returned when the sender cannot cover a transfer.
	ErrInsufficientCoins = errors.New("金币不足")
	// ErrInvalidTransfer is returned for malformed transfer requests.
	ErrInvalidTransfer = errors.New("转账参数无效")
)

// TransferCoins moves coins from one user to another inside the caller's
// transaction, writing one immutable ledger entry per side. It never moves
// coins for a user other than the explicit sender, and it fails atomically if
// the sender lacks funds or the recipient does not exist.
func TransferCoins(tx *gorm.DB, fromID, toID uint, coins int, debitReason, creditReason string, now time.Time) error {
	if coins <= 0 || fromID == 0 || toID == 0 || fromID == toID {
		return ErrInvalidTransfer
	}
	var recipients int64
	if err := tx.Model(&User{}).Where("id = ?", toID).Count(&recipients).Error; err != nil {
		return err
	}
	if recipients == 0 {
		return ErrInvalidTransfer
	}
	res := tx.Model(&User{}).Where("id = ? AND coins >= ?", fromID, coins).
		UpdateColumn("coins", gorm.Expr("coins - ?", coins))
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return ErrInsufficientCoins
	}
	var fromBalance int
	if err := tx.Model(&User{}).Where("id = ?", fromID).Select("coins").Scan(&fromBalance).Error; err != nil {
		return err
	}
	if err := tx.Create(&CoinLedger{
		UserID: fromID, Delta: -coins, Balance: fromBalance, Reason: debitReason, CreatedAt: now,
	}).Error; err != nil {
		return err
	}
	if err := tx.Model(&User{}).Where("id = ?", toID).
		UpdateColumn("coins", gorm.Expr("coins + ?", coins)).Error; err != nil {
		return err
	}
	var toBalance int
	if err := tx.Model(&User{}).Where("id = ?", toID).Select("coins").Scan(&toBalance).Error; err != nil {
		return err
	}
	return tx.Create(&CoinLedger{
		UserID: toID, Delta: coins, Balance: toBalance, Reason: creditReason, CreatedAt: now,
	}).Error
}

// GrantCoins 给指定用户发放金币（插件奖励、运营补偿），写入不可变流水。
// 与 TransferCoins 不同，它不需要付款方；调用方必须自行完成权限与额度校验。
func GrantCoins(tx *gorm.DB, userID uint, coins int, reason string, now time.Time) (int, error) {
	if coins <= 0 || userID == 0 {
		return 0, ErrInvalidTransfer
	}
	res := tx.Model(&User{}).Where("id = ? AND status = ?", userID, "active").
		UpdateColumn("coins", gorm.Expr("coins + ?", coins))
	if res.Error != nil {
		return 0, res.Error
	}
	if res.RowsAffected == 0 {
		return 0, ErrInvalidTransfer
	}
	var balance int
	if err := tx.Model(&User{}).Where("id = ?", userID).Select("coins").Scan(&balance).Error; err != nil {
		return 0, err
	}
	if err := tx.Create(&CoinLedger{
		UserID: userID, Delta: coins, Balance: balance, Reason: reason, CreatedAt: now,
	}).Error; err != nil {
		return 0, err
	}
	return balance, nil
}
