package store

import (
	"errors"
	"testing"
	"time"

	"gorm.io/gorm"
)

func newFundTestTopic(t *testing.T, db *gorm.DB, userID uint) *Topic {
	t.Helper()
	var category Category
	if err := db.FirstOrCreate(&category, Category{Slug: "test", Name: "测试版块"}).Error; err != nil {
		t.Fatalf("创建分类失败: %v", err)
	}
	topic := &Topic{CategoryID: category.ID, UserID: userID, Title: "红包测试主题", RawBody: "正文", Visibility: "public"}
	if err := db.Create(topic).Error; err != nil {
		t.Fatalf("创建主题失败: %v", err)
	}
	return topic
}

func TestFundRedPacketEscrowsCoins(t *testing.T) {
	db := newFundTestDB(t)
	sender := newFundTestUser(t, db, "sender", 100)
	topic := newFundTestTopic(t, db, sender.ID)
	now := time.Now()

	packet, err := FundRedPacket(db, sender.ID, topic.ID, 50, 5, "恭喜发财", false, now)
	if err != nil {
		t.Fatalf("发红包失败: %v", err)
	}
	if packet.Total != 50 || packet.Count != 5 || packet.Remaining != 50 || packet.RemainingCount != 5 {
		t.Fatalf("红包字段异常: %+v", packet)
	}
	if got := coinBalance(t, db, sender.ID); got != 50 {
		t.Fatalf("发红包后发送者余额 = %d, 期望 50", got)
	}

	var ledgers []CoinLedger
	db.Find(&ledgers)
	if len(ledgers) != 1 || ledgers[0].Delta != -50 || ledgers[0].Balance != 50 {
		t.Fatalf("发红包账本异常: %+v", ledgers)
	}
}

func TestFundRedPacketRejectsInvalid(t *testing.T) {
	db := newFundTestDB(t)
	sender := newFundTestUser(t, db, "sender", 10)
	topic := newFundTestTopic(t, db, sender.ID)
	now := time.Now()

	cases := []struct {
		name      string
		senderID  uint
		topicID   uint
		coins     int
		count     int
		expectErr error
	}{
		{"金额为零", sender.ID, topic.ID, 0, 1, ErrRedPacketInvalid},
		{"份数为零", sender.ID, topic.ID, 10, 0, ErrRedPacketInvalid},
		{"金额小于份数", sender.ID, topic.ID, 2, 5, ErrRedPacketInvalid},
		{"主题不存在", sender.ID, 9999, 10, 1, ErrRedPacketTopicNotFound},
		{"余额不足", sender.ID, topic.ID, 100, 2, ErrInsufficientCoins},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			if _, err := FundRedPacket(db, c.senderID, c.topicID, c.coins, c.count, "", false, now); !errors.Is(err, c.expectErr) {
				t.Fatalf("错误 = %v, 期望 %v", err, c.expectErr)
			}
		})
	}

	if got := coinBalance(t, db, sender.ID); got != 10 {
		t.Fatalf("非法请求后余额 = %d, 期望 10", got)
	}
	var packets int64
	db.Model(&RedPacket{}).Count(&packets)
	if packets != 0 {
		t.Fatalf("非法请求不应创建红包，实际 %d 个", packets)
	}
}

func TestClaimRedPacketConservesTotal(t *testing.T) {
	db := newFundTestDB(t)
	sender := newFundTestUser(t, db, "sender", 100)
	topic := newFundTestTopic(t, db, sender.ID)
	now := time.Now()

	packet, err := FundRedPacket(db, sender.ID, topic.ID, 50, 5, "", false, now)
	if err != nil {
		t.Fatalf("发红包失败: %v", err)
	}

	claimers := make([]*User, 5)
	for i := range claimers {
		claimers[i] = newFundTestUser(t, db, "claimer"+string(rune('a'+i)), 0)
	}

	total := 0
	for i, u := range claimers {
		got, amount, err := ClaimRedPacket(db, u.ID, packet.ID, now)
		if err != nil {
			t.Fatalf("第 %d 次领取失败: %v", i+1, err)
		}
		if amount < 1 {
			t.Fatalf("领取金额应至少为 1，实际 %d", amount)
		}
		if got.RemainingCount != 5-(i+1) {
			t.Fatalf("剩余份数 = %d, 期望 %d", got.RemainingCount, 5-(i+1))
		}
		total += amount
	}

	if total != 50 {
		t.Fatalf("领取总额 = %d, 期望 50", total)
	}

	// 第 6 人应收到已领完
	extra := newFundTestUser(t, db, "extra", 0)
	if _, _, err := ClaimRedPacket(db, extra.ID, packet.ID, now); !errors.Is(err, ErrRedPacketFinished) {
		t.Fatalf("领完后错误 = %v, 期望 ErrRedPacketFinished", err)
	}

	// 资金守恒：发送者剩余 50 + 领取总额 50 = 100
	sumClaims := 0
	for _, u := range claimers {
		sumClaims += coinBalance(t, db, u.ID)
	}
	if sumClaims != 50 {
		t.Fatalf("领取者余额合计 = %d, 期望 50", sumClaims)
	}
	if coinBalance(t, db, sender.ID)+sumClaims != 100 {
		t.Fatalf("资金不守恒: 发送者 %d + 领取者 %d != 100", coinBalance(t, db, sender.ID), sumClaims)
	}
}

func TestClaimRedPacketRules(t *testing.T) {
	db := newFundTestDB(t)
	sender := newFundTestUser(t, db, "sender", 100)
	topic := newFundTestTopic(t, db, sender.ID)
	now := time.Now()

	t.Run("不能领取自己的红包", func(t *testing.T) {
		packet, err := FundRedPacket(db, sender.ID, topic.ID, 10, 2, "", false, now)
		if err != nil {
			t.Fatalf("发红包失败: %v", err)
		}
		if _, _, err := ClaimRedPacket(db, sender.ID, packet.ID, now); !errors.Is(err, ErrRedPacketOwn) {
			t.Fatalf("错误 = %v, 期望 ErrRedPacketOwn", err)
		}
	})

	t.Run("重复领取被拒绝", func(t *testing.T) {
		packet, err := FundRedPacket(db, sender.ID, topic.ID, 10, 2, "", false, now)
		if err != nil {
			t.Fatalf("发红包失败: %v", err)
		}
		u := newFundTestUser(t, db, "dup", 0)
		if _, _, err := ClaimRedPacket(db, u.ID, packet.ID, now); err != nil {
			t.Fatalf("首次领取失败: %v", err)
		}
		if _, _, err := ClaimRedPacket(db, u.ID, packet.ID, now); !errors.Is(err, ErrRedPacketClaimed) {
			t.Fatalf("重复领取错误 = %v, 期望 ErrRedPacketClaimed", err)
		}
	})

	t.Run("过期红包不可领取", func(t *testing.T) {
		packet, err := FundRedPacket(db, sender.ID, topic.ID, 10, 2, "", false, now)
		if err != nil {
			t.Fatalf("发红包失败: %v", err)
		}
		if err := db.Model(&RedPacket{}).Where("id = ?", packet.ID).
			Update("expires_at", now.Add(-time.Hour)).Error; err != nil {
			t.Fatalf("修改过期时间失败: %v", err)
		}
		u := newFundTestUser(t, db, "late", 0)
		if _, _, err := ClaimRedPacket(db, u.ID, packet.ID, now); !errors.Is(err, ErrRedPacketExpired) {
			t.Fatalf("错误 = %v, 期望 ErrRedPacketExpired", err)
		}
	})

	t.Run("未回复不可领取", func(t *testing.T) {
		packet, err := FundRedPacket(db, sender.ID, topic.ID, 10, 2, "", true, now)
		if err != nil {
			t.Fatalf("发红包失败: %v", err)
		}
		u := newFundTestUser(t, db, "noreply", 0)
		if _, _, err := ClaimRedPacket(db, u.ID, packet.ID, now); !errors.Is(err, ErrRedPacketReplyRequired) {
			t.Fatalf("错误 = %v, 期望 ErrRedPacketReplyRequired", err)
		}

		if err := db.Create(&Post{TopicID: topic.ID, UserID: u.ID, RawBody: "先回复", Floor: 1}).Error; err != nil {
			t.Fatalf("创建回复失败: %v", err)
		}
		if _, _, err := ClaimRedPacket(db, u.ID, packet.ID, now); err != nil {
			t.Fatalf("回复后领取失败: %v", err)
		}
	})
}
