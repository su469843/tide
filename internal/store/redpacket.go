package store

import (
	"crypto/rand"
	"errors"
	"math/big"
	"time"

	"gorm.io/gorm"
)

var (
	// ErrRedPacketInvalid covers malformed creation parameters.
	ErrRedPacketInvalid = errors.New("红包参数无效")
	// ErrRedPacketTopicNotFound is returned when the target topic is missing.
	ErrRedPacketTopicNotFound = errors.New("主题不存在")
	// ErrRedPacketNotFound is returned when claiming a missing packet.
	ErrRedPacketNotFound = errors.New("红包不存在")
	// ErrRedPacketExpired is returned when the packet passed its deadline.
	ErrRedPacketExpired = errors.New("红包已过期")
	// ErrRedPacketOwn is returned when the sender tries to claim their packet.
	ErrRedPacketOwn = errors.New("不能领取自己发的红包")
	// ErrRedPacketReplyRequired is returned when the viewer has not replied yet.
	ErrRedPacketReplyRequired = errors.New("回复该主题后才能领取红包")
	// ErrRedPacketFinished is returned when nothing is left to claim.
	ErrRedPacketFinished = errors.New("红包已被领完")
	// ErrRedPacketClaimed is returned on duplicate claims by the same user.
	ErrRedPacketClaimed = errors.New("你已经领过这个红包")
)

// FundRedPacket atomically debits the sender and creates an escrowed packet.
// The caller is responsible for surface-level validation; this function still
// guards the money-critical invariants.
func FundRedPacket(db *gorm.DB, senderID, topicID uint, coins, count int, message string, replyRequired bool, now time.Time) (*RedPacket, error) {
	if senderID == 0 || topicID == 0 || coins <= 0 || count <= 0 || coins < count {
		return nil, ErrRedPacketInvalid
	}
	var topic Topic
	if err := db.First(&topic, topicID).Error; err != nil || topic.Deleted {
		return nil, ErrRedPacketTopicNotFound
	}
	packet := RedPacket{
		TopicID: topicID, SenderID: senderID, Total: coins, Count: count,
		Remaining: coins, RemainingCount: count, Message: message,
		ReplyRequired: replyRequired,
		ExpiresAt:     now.Add(24 * time.Hour), CreatedAt: now,
	}
	err := db.Transaction(func(tx *gorm.DB) error {
		res := tx.Model(&User{}).Where("id = ? AND coins >= ?", senderID, coins).
			UpdateColumn("coins", gorm.Expr("coins - ?", coins))
		if res.Error != nil {
			return res.Error
		}
		if res.RowsAffected == 0 {
			return ErrInsufficientCoins
		}
		if err := tx.Create(&packet).Error; err != nil {
			return err
		}
		var balance int
		if err := tx.Model(&User{}).Where("id = ?", senderID).Select("coins").Scan(&balance).Error; err != nil {
			return err
		}
		return tx.Create(&CoinLedger{
			UserID: senderID, Delta: -coins, Balance: balance,
			Reason: "发红包", CreatedAt: now,
		}).Error
	})
	if err != nil {
		return nil, err
	}
	return &packet, nil
}

// ClaimRedPacket claims one share for the viewer, enforcing ownership, expiry,
// reply, availability and duplicate rules inside a single transaction.
func ClaimRedPacket(db *gorm.DB, userID, packetID uint, now time.Time) (*RedPacket, int, error) {
	if userID == 0 || packetID == 0 {
		return nil, 0, ErrRedPacketInvalid
	}
	var packet RedPacket
	if err := db.First(&packet, packetID).Error; err != nil {
		return nil, 0, ErrRedPacketNotFound
	}
	if packet.SenderID == userID {
		return nil, 0, ErrRedPacketOwn
	}
	if now.After(packet.ExpiresAt) {
		return nil, 0, ErrRedPacketExpired
	}
	if packet.ReplyRequired {
		var replies int64
		if err := db.Model(&Post{}).Where("topic_id = ? AND user_id = ? AND deleted = ?", packet.TopicID, userID, false).
			Count(&replies).Error; err != nil {
			return nil, 0, err
		}
		if replies == 0 {
			return nil, 0, ErrRedPacketReplyRequired
		}
	}
	if packet.RemainingCount <= 0 || packet.Remaining <= 0 {
		return nil, 0, ErrRedPacketFinished
	}
	var got int
	err := db.Transaction(func(tx *gorm.DB) error {
		var existing int64
		if err := tx.Model(&RedPacketClaim{}).Where("packet_id = ? AND user_id = ?", packet.ID, userID).
			Count(&existing).Error; err != nil {
			return err
		}
		if existing > 0 {
			return ErrRedPacketClaimed
		}
		amount := packet.Remaining
		if packet.RemainingCount > 1 {
			amount = randomCoin(packet.Remaining, packet.RemainingCount)
		}
		res := tx.Model(&RedPacket{}).
			Where("id = ? AND remaining_count > 0 AND remaining >= ?", packet.ID, amount).
			Updates(map[string]any{
				"remaining":       gorm.Expr("remaining - ?", amount),
				"remaining_count": gorm.Expr("remaining_count - 1"),
			})
		if res.Error != nil {
			return res.Error
		}
		if res.RowsAffected == 0 {
			return ErrRedPacketFinished
		}
		if err := tx.Create(&RedPacketClaim{
			PacketID: packet.ID, UserID: userID, Coins: amount, CreatedAt: now,
		}).Error; err != nil {
			return err
		}
		if err := tx.Model(&User{}).Where("id = ?", userID).
			UpdateColumn("coins", gorm.Expr("coins + ?", amount)).Error; err != nil {
			return err
		}
		var balance int
		if err := tx.Model(&User{}).Where("id = ?", userID).Select("coins").Scan(&balance).Error; err != nil {
			return err
		}
		if err := tx.Create(&CoinLedger{
			UserID: userID, Delta: amount, Balance: balance,
			Reason: "领取红包", CreatedAt: now,
		}).Error; err != nil {
			return err
		}
		got = amount
		return nil
	})
	if err != nil {
		return nil, 0, err
	}
	if err := db.First(&packet, packet.ID).Error; err != nil {
		return nil, got, err
	}
	return &packet, got, nil
}

// ListTopicRedPackets returns the most recent packets for a topic.
func ListTopicRedPackets(db *gorm.DB, topicID uint) ([]RedPacket, error) {
	var packets []RedPacket
	err := db.Where("topic_id = ?", topicID).
		Preload("Sender").Preload("Claims.User").
		Order("id desc").Limit(10).Find(&packets).Error
	return packets, err
}

// ListActiveRedPackets returns unexpired packets with remaining shares.
func ListActiveRedPackets(db *gorm.DB, now time.Time) ([]RedPacket, error) {
	var packets []RedPacket
	err := db.Where("remaining_count > 0 AND remaining > 0 AND expires_at > ?", now).
		Preload("Sender").Preload("Topic").
		Order("id desc").Limit(30).Find(&packets).Error
	if err != nil {
		return nil, err
	}
	items := make([]RedPacket, 0, len(packets))
	for _, p := range packets {
		if p.Topic == nil || p.Topic.Deleted {
			continue
		}
		items = append(items, p)
	}
	return items, nil
}

// randomCoin splits the remaining amount so each share keeps at least 1 coin
// and seldom drifts toward the maximum.
func randomCoin(remaining, count int) int {
	max := remaining - (count - 1)
	avg := remaining / count
	if cap := avg * 2; cap < max && cap >= 1 {
		max = cap
	}
	if max < 1 {
		max = 1
	}
	n, err := rand.Int(rand.Reader, big.NewInt(int64(max)))
	if err != nil {
		return 1
	}
	return int(n.Int64()) + 1
}
