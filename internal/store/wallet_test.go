package store

import (
	"errors"
	"path/filepath"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"gorm.io/gorm"

	"github.com/hk0/tide/internal/config"
)

func newFundTestDB(t *testing.T) *gorm.DB {
	t.Helper()
	db, err := Open(config.DBConfig{Driver: "sqlite", DSN: filepath.Join(t.TempDir(), "fund.db")})
	if err != nil {
		t.Fatalf("打开测试数据库失败: %v", err)
	}
	if err := Migrate(db); err != nil {
		t.Fatalf("迁移测试数据库失败: %v", err)
	}
	return db
}

func newFundTestUser(t *testing.T, db *gorm.DB, name string, coins int) *User {
	t.Helper()
	var group UserGroup
	if err := db.Where("is_default = ?", true).First(&group).Error; err != nil {
		if err := db.Order("position asc").First(&group).Error; err != nil {
			t.Fatalf("读取默认用户组失败: %v", err)
		}
	}
	u := &User{
		Username: name, Email: name + "@example.com", PasswordHash: "x",
		Coins: coins, Status: "active", GroupID: group.ID,
	}
	if err := db.Create(u).Error; err != nil {
		t.Fatalf("创建用户 %s 失败: %v", name, err)
	}
	return u
}

func coinBalance(t *testing.T, db *gorm.DB, id uint) int {
	t.Helper()
	var u User
	if err := db.First(&u, id).Error; err != nil {
		t.Fatalf("读取用户 %d 余额失败: %v", id, err)
	}
	return u.Coins
}

func TestTransferCoinsMovesFundsAndWritesLedger(t *testing.T) {
	db := newFundTestDB(t)
	alice := newFundTestUser(t, db, "alice", 100)
	bob := newFundTestUser(t, db, "bob", 0)
	now := time.Now()

	if err := db.Transaction(func(tx *gorm.DB) error {
		return TransferCoins(tx, alice.ID, bob.ID, 30, "转账", "收款", now)
	}); err != nil {
		t.Fatalf("转账失败: %v", err)
	}

	if got := coinBalance(t, db, alice.ID); got != 70 {
		t.Fatalf("alice 余额 = %d, 期望 70", got)
	}
	if got := coinBalance(t, db, bob.ID); got != 30 {
		t.Fatalf("bob 余额 = %d, 期望 30", got)
	}

	var ledgers []CoinLedger
	if err := db.Order("id asc").Find(&ledgers).Error; err != nil {
		t.Fatalf("读取账本失败: %v", err)
	}
	if len(ledgers) != 2 {
		t.Fatalf("账本条数 = %d, 期望 2", len(ledgers))
	}
	if ledgers[0].UserID != alice.ID || ledgers[0].Delta != -30 || ledgers[0].Balance != 70 {
		t.Fatalf("扣款分录异常: %+v", ledgers[0])
	}
	if ledgers[1].UserID != bob.ID || ledgers[1].Delta != 30 || ledgers[1].Balance != 30 {
		t.Fatalf("入账分录异常: %+v", ledgers[1])
	}
}

func TestTransferCoinsRejectsInsufficientFunds(t *testing.T) {
	db := newFundTestDB(t)
	alice := newFundTestUser(t, db, "alice", 10)
	bob := newFundTestUser(t, db, "bob", 0)

	err := db.Transaction(func(tx *gorm.DB) error {
		return TransferCoins(tx, alice.ID, bob.ID, 50, "转账", "收款", time.Now())
	})
	if !errors.Is(err, ErrInsufficientCoins) {
		t.Fatalf("错误 = %v, 期望 ErrInsufficientCoins", err)
	}
	if got := coinBalance(t, db, alice.ID); got != 10 {
		t.Fatalf("失败转账后 alice 余额 = %d, 期望 10", got)
	}
	if got := coinBalance(t, db, bob.ID); got != 0 {
		t.Fatalf("失败转账后 bob 余额 = %d, 期望 0", got)
	}
	var n int64
	db.Model(&CoinLedger{}).Count(&n)
	if n != 0 {
		t.Fatalf("失败转账不应产生账本记录，实际 %d 条", n)
	}
}

func TestTransferCoinsRejectsInvalidInput(t *testing.T) {
	db := newFundTestDB(t)
	alice := newFundTestUser(t, db, "alice", 100)
	bob := newFundTestUser(t, db, "bob", 0)

	cases := []struct {
		name   string
		from   uint
		to     uint
		coins  int
		expect error
	}{
		{"金额为零", alice.ID, bob.ID, 0, ErrInvalidTransfer},
		{"金额为负", alice.ID, bob.ID, -5, ErrInvalidTransfer},
		{"转给自己", alice.ID, alice.ID, 10, ErrInvalidTransfer},
		{"缺少发送者", 0, bob.ID, 10, ErrInvalidTransfer},
		{"收款人不存在", alice.ID, 9999, 10, ErrInvalidTransfer},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			err := db.Transaction(func(tx *gorm.DB) error {
				return TransferCoins(tx, c.from, c.to, c.coins, "转账", "收款", time.Now())
			})
			if !errors.Is(err, c.expect) {
				t.Fatalf("错误 = %v, 期望 %v", err, c.expect)
			}
		})
	}

	if got := coinBalance(t, db, alice.ID); got != 100 {
		t.Fatalf("非法请求后 alice 余额 = %d, 期望 100", got)
	}
}

// TestTransferCoinsNeverOverdraws 并发扣款校验两条不变量：
// 余额不会变负，且转账前后资金守恒（成功次数 × 单次金额 + 剩余余额 = 初始余额）。
func TestTransferCoinsNeverOverdraws(t *testing.T) {
	db := newFundTestDB(t)
	alice := newFundTestUser(t, db, "alice", 100)
	bob := newFundTestUser(t, db, "bob", 0)

	const attempts = 20
	const each = 10
	var success int64
	var wg sync.WaitGroup

	for i := 0; i < attempts; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			err := db.Transaction(func(tx *gorm.DB) error {
				return TransferCoins(tx, alice.ID, bob.ID, each, "转账", "收款", time.Now())
			})
			if err == nil {
				atomic.AddInt64(&success, 1)
			}
		}()
	}
	wg.Wait()

	finalAlice := coinBalance(t, db, alice.ID)
	finalBob := coinBalance(t, db, bob.ID)

	if finalAlice < 0 {
		t.Fatalf("并发扣款后余额为负: %d", finalAlice)
	}
	if finalAlice+int(success)*each != 100 {
		t.Fatalf("资金不守恒: 余额 %d + 成功 %d×%d != 100", finalAlice, success, each)
	}
	if finalAlice+finalBob != 100 {
		t.Fatalf("双方总额不守恒: %d + %d != 100", finalAlice, finalBob)
	}
	if success == 0 {
		t.Fatal("并发场景下至少应有一次转账成功")
	}
}
