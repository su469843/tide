package api

import (
	"crypto/rand"
	"errors"
	"math/big"
	"net/http"
	"strconv"
	"time"

	"github.com/go-chi/chi/v5"
	"gorm.io/gorm"

	"github.com/hk0/tide/internal/store"
)

const (
	chatBodyLimit = 500
	dmBodyLimit   = 2000
)

// ---------- 全站群聊 ----------

func (s *Server) listChatMessages(w http.ResponseWriter, r *http.Request) {
	db := s.DB()
	if db == nil {
		fail(w, http.StatusServiceUnavailable, "站点尚未安装")
		return
	}
	limit := 50
	if n, err := strconv.Atoi(r.URL.Query().Get("limit")); err == nil && n > 0 && n <= 100 {
		limit = n
	}
	q := db.Preload("User").Preload("ReplyTo.User").Order("id desc").Limit(limit)
	if after, err := strconv.ParseUint(r.URL.Query().Get("after"), 10, 64); err == nil && after > 0 {
		q = db.Preload("User").Preload("ReplyTo.User").Where("id > ?", after).Order("id asc").Limit(limit)
	}
	var items []store.ChatMessage
	if err := q.Find(&items).Error; err != nil {
		fail(w, http.StatusInternalServerError, "读取群聊失败")
		return
	}
	ok(w, map[string]any{"items": items})
}

func (s *Server) sendChatMessage(w http.ResponseWriter, r *http.Request) {
	u := currentUser(r)
	db := s.DB()
	var req struct {
		Body      string `json:"body"`
		ReplyToID uint   `json:"replyToId"`
	}
	if err := decode(r, &req); err != nil {
		fail(w, http.StatusBadRequest, "请求格式错误")
		return
	}
	body := trim(req.Body)
	if body == "" || len([]rune(body)) > chatBodyLimit {
		fail(w, http.StatusBadRequest, "消息需为 1-500 字")
		return
	}
	if !s.moderateContent(w, r, "chat", body) {
		return
	}
	var reply *store.ChatMessage
	if req.ReplyToID > 0 {
		var target store.ChatMessage
		if err := db.First(&target, req.ReplyToID).Error; err != nil {
			fail(w, http.StatusBadRequest, "回复的消息不存在")
			return
		}
		reply = &target
	}
	msg := store.ChatMessage{UserID: u.ID, ReplyToID: req.ReplyToID, Body: body, CreatedAt: s.now()}
	if err := db.Create(&msg).Error; err != nil {
		fail(w, http.StatusInternalServerError, "发送失败")
		return
	}
	msg.User = u
	if reply != nil {
		msg.ReplyTo = reply
		s.notify(reply.UserID, u.ID, "chat_reply", 0, msg.ID)
	}
	ok(w, msg)
}

// ---------- 私信 ----------

type dmThread struct {
	User        *store.User         `json:"user"`
	LastMessage store.DirectMessage `json:"lastMessage"`
	Unread      int64               `json:"unread"`
}

func (s *Server) listDirectThreads(w http.ResponseWriter, r *http.Request) {
	u := currentUser(r)
	db := s.DB()
	var msgs []store.DirectMessage
	if err := db.Where("from_id = ? OR to_id = ?", u.ID, u.ID).
		Order("id desc").Limit(600).Find(&msgs).Error; err != nil {
		fail(w, http.StatusInternalServerError, "读取私信失败")
		return
	}
	type agg struct {
		lastID uint
		unread int64
	}
	latest := map[uint]*agg{}
	order := []uint{}
	for _, m := range msgs {
		other := m.FromID
		if other == u.ID {
			other = m.ToID
		}
		if other == 0 || other == u.ID {
			continue
		}
		a, exists := latest[other]
		if !exists {
			a = &agg{lastID: m.ID}
			latest[other] = a
			order = append(order, other)
		}
		if m.ToID == u.ID && m.ReadAt == nil {
			a.unread++
		}
	}
	if len(order) == 0 {
		ok(w, map[string]any{"items": []dmThread{}})
		return
	}
	ids := make([]uint, 0, len(order))
	for _, id := range order {
		ids = append(ids, id)
	}
	var users []store.User
	db.Where("id IN ?", ids).Find(&users)
	userByID := map[uint]*store.User{}
	for i := range users {
		userByID[users[i].ID] = &users[i]
	}
	lastByID := map[uint]store.DirectMessage{}
	for _, m := range msgs {
		lastByID[m.ID] = m
	}
	items := make([]dmThread, 0, len(order))
	for _, other := range order {
		a := latest[other]
		usr := userByID[other]
		if usr == nil {
			continue
		}
		items = append(items, dmThread{User: usr, LastMessage: lastByID[a.lastID], Unread: a.unread})
	}
	ok(w, map[string]any{"items": items})
}

func (s *Server) directUnread(w http.ResponseWriter, r *http.Request) {
	u := currentUser(r)
	var n int64
	s.DB().Model(&store.DirectMessage{}).Where("to_id = ? AND read_at IS NULL", u.ID).Count(&n)
	ok(w, map[string]any{"unread": n})
}

func (s *Server) getDirectMessages(w http.ResponseWriter, r *http.Request) {
	u := currentUser(r)
	db := s.DB()
	otherID, valid := strconvUint(chi.URLParam(r, "id"))
	if !valid || otherID == 0 || otherID == u.ID {
		fail(w, http.StatusBadRequest, "无效的私信对象")
		return
	}
	var other store.User
	if err := db.First(&other, otherID).Error; err != nil || other.Status != "active" {
		fail(w, http.StatusNotFound, "用户不存在")
		return
	}
	q := db.Where("(from_id = ? AND to_id = ?) OR (from_id = ? AND to_id = ?)", u.ID, otherID, otherID, u.ID)
	if after, err := strconv.ParseUint(r.URL.Query().Get("after"), 10, 64); err == nil && after > 0 {
		q = q.Where("id > ?", after)
	}
	var msgs []store.DirectMessage
	if err := q.Preload("From").Order("id desc").Limit(100).Find(&msgs).Error; err != nil {
		fail(w, http.StatusInternalServerError, "读取私信失败")
		return
	}
	// 倒序取出后翻转为时间正序
	for i, j := 0, len(msgs)-1; i < j; i, j = i+1, j-1 {
		msgs[i], msgs[j] = msgs[j], msgs[i]
	}
	now := time.Now()
	db.Model(&store.DirectMessage{}).
		Where("from_id = ? AND to_id = ? AND read_at IS NULL", otherID, u.ID).
		Update("read_at", now)
	ok(w, map[string]any{"user": other, "items": msgs})
}

func (s *Server) sendDirectMessage(w http.ResponseWriter, r *http.Request) {
	u := currentUser(r)
	db := s.DB()
	otherID, valid := strconvUint(chi.URLParam(r, "id"))
	if !valid || otherID == 0 || otherID == u.ID {
		fail(w, http.StatusBadRequest, "无效的私信对象")
		return
	}
	var other store.User
	if err := db.First(&other, otherID).Error; err != nil || other.Status != "active" {
		fail(w, http.StatusNotFound, "用户不存在")
		return
	}
	var req struct {
		Body string `json:"body"`
	}
	if err := decode(r, &req); err != nil {
		fail(w, http.StatusBadRequest, "请求格式错误")
		return
	}
	body := trim(req.Body)
	if body == "" || len([]rune(body)) > dmBodyLimit {
		fail(w, http.StatusBadRequest, "私信需为 1-2000 字")
		return
	}
	if !s.moderateContent(w, r, "message", body) {
		return
	}
	msg := store.DirectMessage{FromID: u.ID, ToID: other.ID, Body: body, CreatedAt: s.now()}
	if err := db.Create(&msg).Error; err != nil {
		fail(w, http.StatusInternalServerError, "发送失败")
		return
	}
	msg.From = u
	msg.To = &other
	s.notify(other.ID, u.ID, "message", 0, msg.ID)
	ok(w, msg)
}

// ---------- 积分与虚拟币钱包 ----------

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

func (s *Server) walletSnapshot(db *gorm.DB, userID uint) map[string]any {
	var u store.User
	db.Select("id, points, coins").First(&u, userID)
	var ledger []store.CoinLedger
	db.Where("user_id = ?", userID).Order("id desc").Limit(30).Find(&ledger)
	var sent, received int64
	db.Model(&store.RedPacket{}).Where("sender_id = ?", userID).Count(&sent)
	db.Model(&store.RedPacketClaim{}).Where("user_id = ?", userID).Count(&received)
	return map[string]any{
		"points": u.Points, "coins": u.Coins, "rate": coinRate(db),
		"ledger": ledger,
		"stats":  map[string]any{"sentPackets": sent, "receivedPackets": received},
	}
}

func (s *Server) getWallet(w http.ResponseWriter, r *http.Request) {
	u := currentUser(r)
	ok(w, s.walletSnapshot(s.DB(), u.ID))
}

func (s *Server) exchangeCoins(w http.ResponseWriter, r *http.Request) {
	u := currentUser(r)
	db := s.DB()
	var req struct {
		Points int `json:"points"`
	}
	if err := decode(r, &req); err != nil {
		fail(w, http.StatusBadRequest, "请求格式错误")
		return
	}
	rate := coinRate(db)
	if req.Points < rate || req.Points%rate != 0 {
		fail(w, http.StatusBadRequest, "兑换积分需为 "+strconv.Itoa(rate)+" 的整数倍")
		return
	}
	coins := req.Points / rate
	err := db.Transaction(func(tx *gorm.DB) error {
		res := tx.Model(&store.User{}).Where("id = ? AND points >= ?", u.ID, req.Points).
			UpdateColumn("points", gorm.Expr("points - ?", req.Points))
		if res.Error != nil {
			return res.Error
		}
		if res.RowsAffected == 0 {
			return errors.New("积分不足")
		}
		if err := tx.Model(&store.User{}).Where("id = ?", u.ID).
			UpdateColumn("coins", gorm.Expr("coins + ?", coins)).Error; err != nil {
			return err
		}
		var balance int
		tx.Model(&store.User{}).Where("id = ?", u.ID).Select("coins").Scan(&balance)
		return tx.Create(&store.CoinLedger{
			UserID: u.ID, Delta: coins, Balance: balance,
			Reason: "积分兑换", CreatedAt: s.now(),
		}).Error
	})
	if err != nil {
		fail(w, http.StatusBadRequest, err.Error())
		return
	}
	ok(w, s.walletSnapshot(db, u.ID))
}

// ---------- 主题红包 ----------

func (s *Server) listRedPackets(w http.ResponseWriter, r *http.Request) {
	db := s.DB()
	topicID, valid := strconvUint(chi.URLParam(r, "id"))
	if !valid || topicID == 0 {
		fail(w, http.StatusBadRequest, "无效的主题编号")
		return
	}
	var packets []store.RedPacket
	if err := db.Where("topic_id = ?", topicID).
		Preload("Sender").Preload("Claims.User").
		Order("id desc").Limit(10).Find(&packets).Error; err != nil {
		fail(w, http.StatusInternalServerError, "读取红包失败")
		return
	}
	ok(w, map[string]any{"items": packets})
}

func (s *Server) listActiveRedPackets(w http.ResponseWriter, r *http.Request) {
	db := s.DB()
	now := s.now()
	var packets []store.RedPacket
	if err := db.Where("remaining_count > 0 AND remaining > 0 AND expires_at > ?", now).
		Preload("Sender").Preload("Topic").
		Order("id desc").Limit(30).Find(&packets).Error; err != nil {
		fail(w, http.StatusInternalServerError, "读取红包失败")
		return
	}
	items := make([]store.RedPacket, 0, len(packets))
	for _, p := range packets {
		if p.Topic == nil || p.Topic.Deleted {
			continue
		}
		items = append(items, p)
	}
	ok(w, map[string]any{"items": items})
}

func (s *Server) createRedPacket(w http.ResponseWriter, r *http.Request) {
	u := currentUser(r)
	db := s.DB()
	topicID, valid := strconvUint(chi.URLParam(r, "id"))
	if !valid || topicID == 0 {
		fail(w, http.StatusBadRequest, "无效的主题编号")
		return
	}
	var topic store.Topic
	if err := db.First(&topic, topicID).Error; err != nil || topic.Deleted {
		fail(w, http.StatusNotFound, "主题不存在")
		return
	}
	var req struct {
		Coins   int    `json:"coins"`
		Count   int    `json:"count"`
		Message string `json:"message"`
	}
	if err := decode(r, &req); err != nil {
		fail(w, http.StatusBadRequest, "请求格式错误")
		return
	}
	if req.Coins < 1 || req.Coins > 100000 {
		fail(w, http.StatusBadRequest, "红包金额需为 1-100000 金币")
		return
	}
	if req.Count < 1 || req.Count > 100 {
		fail(w, http.StatusBadRequest, "红包个数需为 1-100")
		return
	}
	if req.Coins < req.Count {
		fail(w, http.StatusBadRequest, "每个红包至少 1 金币")
		return
	}
	msg := trim(req.Message)
	if len([]rune(msg)) > 120 {
		fail(w, http.StatusBadRequest, "祝福语最多 120 字")
		return
	}
	now := s.now()
	packet := store.RedPacket{
		TopicID: topic.ID, SenderID: u.ID, Total: req.Coins, Count: req.Count,
		Remaining: req.Coins, RemainingCount: req.Count, Message: msg,
		ExpiresAt: now.Add(24 * time.Hour), CreatedAt: now,
	}
	err := db.Transaction(func(tx *gorm.DB) error {
		res := tx.Model(&store.User{}).Where("id = ? AND coins >= ?", u.ID, req.Coins).
			UpdateColumn("coins", gorm.Expr("coins - ?", req.Coins))
		if res.Error != nil {
			return res.Error
		}
		if res.RowsAffected == 0 {
			return errors.New("金币不足")
		}
		if err := tx.Create(&packet).Error; err != nil {
			return err
		}
		var balance int
		tx.Model(&store.User{}).Where("id = ?", u.ID).Select("coins").Scan(&balance)
		return tx.Create(&store.CoinLedger{
			UserID: u.ID, Delta: -req.Coins, Balance: balance,
			Reason: "发红包", CreatedAt: now,
		}).Error
	})
	if err != nil {
		fail(w, http.StatusBadRequest, err.Error())
		return
	}
	packet.Sender = u
	s.notify(topic.UserID, u.ID, "redpacket", topic.ID, 0)
	ok(w, packet)
}

func (s *Server) claimRedPacket(w http.ResponseWriter, r *http.Request) {
	u := currentUser(r)
	db := s.DB()
	packetID, valid := strconvUint(chi.URLParam(r, "id"))
	if !valid || packetID == 0 {
		fail(w, http.StatusBadRequest, "无效的红包编号")
		return
	}
	var packet store.RedPacket
	if err := db.First(&packet, packetID).Error; err != nil {
		fail(w, http.StatusNotFound, "红包不存在")
		return
	}
	if packet.SenderID == u.ID {
		fail(w, http.StatusBadRequest, "不能领取自己发的红包")
		return
	}
	if s.now().After(packet.ExpiresAt) {
		fail(w, http.StatusBadRequest, "红包已过期")
		return
	}
	if packet.RemainingCount <= 0 || packet.Remaining <= 0 {
		fail(w, http.StatusBadRequest, "红包已被领完")
		return
	}
	var got int
	err := db.Transaction(func(tx *gorm.DB) error {
		var existing int64
		tx.Model(&store.RedPacketClaim{}).Where("packet_id = ? AND user_id = ?", packet.ID, u.ID).Count(&existing)
		if existing > 0 {
			return errors.New("你已经领过这个红包")
		}
		amount := packet.Remaining
		if packet.RemainingCount > 1 {
			amount = randomCoin(packet.Remaining, packet.RemainingCount)
		}
		res := tx.Model(&store.RedPacket{}).
			Where("id = ? AND remaining_count > 0 AND remaining >= ?", packet.ID, amount).
			Updates(map[string]any{
				"remaining":       gorm.Expr("remaining - ?", amount),
				"remaining_count": gorm.Expr("remaining_count - 1"),
			})
		if res.Error != nil {
			return res.Error
		}
		if res.RowsAffected == 0 {
			return errors.New("红包已被领完")
		}
		if err := tx.Create(&store.RedPacketClaim{
			PacketID: packet.ID, UserID: u.ID, Coins: amount, CreatedAt: s.now(),
		}).Error; err != nil {
			return err
		}
		if err := tx.Model(&store.User{}).Where("id = ?", u.ID).
			UpdateColumn("coins", gorm.Expr("coins + ?", amount)).Error; err != nil {
			return err
		}
		var balance int
		tx.Model(&store.User{}).Where("id = ?", u.ID).Select("coins").Scan(&balance)
		if err := tx.Create(&store.CoinLedger{
			UserID: u.ID, Delta: amount, Balance: balance,
			Reason: "领取红包", CreatedAt: s.now(),
		}).Error; err != nil {
			return err
		}
		got = amount
		return nil
	})
	if err != nil {
		fail(w, http.StatusBadRequest, err.Error())
		return
	}
	ok(w, map[string]any{"coins": got, "remaining": packet.Remaining - got, "remainingCount": packet.RemainingCount - 1})
}

// ---------- 主题打赏 ----------

func (s *Server) listTips(w http.ResponseWriter, r *http.Request) {
	db := s.DB()
	topicID, valid := strconvUint(chi.URLParam(r, "id"))
	if !valid || topicID == 0 {
		fail(w, http.StatusBadRequest, "无效的主题编号")
		return
	}
	var tips []store.Tip
	if err := db.Where("topic_id = ?", topicID).
		Preload("From").Order("id desc").Limit(20).Find(&tips).Error; err != nil {
		fail(w, http.StatusInternalServerError, "读取打赏失败")
		return
	}
	var total int64
	db.Model(&store.Tip{}).Where("topic_id = ?", topicID).
		Select("COALESCE(SUM(coins),0)").Scan(&total)
	ok(w, map[string]any{"items": tips, "total": total})
}

func (s *Server) createTip(w http.ResponseWriter, r *http.Request) {
	u := currentUser(r)
	db := s.DB()
	topicID, valid := strconvUint(chi.URLParam(r, "id"))
	if !valid || topicID == 0 {
		fail(w, http.StatusBadRequest, "无效的主题编号")
		return
	}
	var topic store.Topic
	if err := db.First(&topic, topicID).Error; err != nil || topic.Deleted {
		fail(w, http.StatusNotFound, "主题不存在")
		return
	}
	if topic.UserID == u.ID {
		fail(w, http.StatusBadRequest, "不能给自己的帖子打赏")
		return
	}
	var req struct {
		Coins   int    `json:"coins"`
		Message string `json:"message"`
	}
	if err := decode(r, &req); err != nil {
		fail(w, http.StatusBadRequest, "请求格式错误")
		return
	}
	if req.Coins < 1 || req.Coins > 100000 {
		fail(w, http.StatusBadRequest, "打赏金额需为 1-100000 金币")
		return
	}
	msg := trim(req.Message)
	if len([]rune(msg)) > 120 {
		fail(w, http.StatusBadRequest, "附言最多 120 字")
		return
	}
	now := s.now()
	tip := store.Tip{
		TopicID: topic.ID, FromID: u.ID, ToID: topic.UserID,
		Coins: req.Coins, Message: msg, CreatedAt: now,
	}
	err := db.Transaction(func(tx *gorm.DB) error {
		res := tx.Model(&store.User{}).Where("id = ? AND coins >= ?", u.ID, req.Coins).
			UpdateColumn("coins", gorm.Expr("coins - ?", req.Coins))
		if res.Error != nil {
			return res.Error
		}
		if res.RowsAffected == 0 {
			return errors.New("金币不足")
		}
		var senderBalance int
		tx.Model(&store.User{}).Where("id = ?", u.ID).Select("coins").Scan(&senderBalance)
		if err := tx.Create(&store.CoinLedger{
			UserID: u.ID, Delta: -req.Coins, Balance: senderBalance,
			Reason: "打赏", CreatedAt: now,
		}).Error; err != nil {
			return err
		}
		if err := tx.Model(&store.User{}).Where("id = ?", topic.UserID).
			UpdateColumn("coins", gorm.Expr("coins + ?", req.Coins)).Error; err != nil {
			return err
		}
		var authorBalance int
		tx.Model(&store.User{}).Where("id = ?", topic.UserID).Select("coins").Scan(&authorBalance)
		if err := tx.Create(&store.CoinLedger{
			UserID: topic.UserID, Delta: req.Coins, Balance: authorBalance,
			Reason: "收到打赏", CreatedAt: now,
		}).Error; err != nil {
			return err
		}
		return tx.Create(&tip).Error
	})
	if err != nil {
		fail(w, http.StatusBadRequest, err.Error())
		return
	}
	s.notify(topic.UserID, u.ID, "tip", topic.ID, 0)
	ok(w, map[string]any{"tip": tip, "coins": req.Coins})
}

// randomCoin 在剩余金额中随机分配，保证每份至少 1 金币且不过度偏向最大值。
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
