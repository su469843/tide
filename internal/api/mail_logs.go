package api

import (
	"log"
	"net/http"
	"strings"
	"time"

	"github.com/hk0/tide/internal/store"
)

// recordMailLog 落库一次邮件发送结果。调用方只传入收件人、类型、主题与错误，
// 正文、验证 token、密码等敏感内容不会进入日志。
func (s *Server) recordMailLog(userID uint, to []string, kind, subject string, sendErr error) {
	db := s.DB()
	if db == nil {
		return
	}
	if kind == "" {
		kind = "other"
	}
	rec := store.MailLog{
		To:        clipRunes(strings.Join(to, ", "), 200),
		Kind:      clipRunes(kind, 32),
		Subject:   clipRunes(subject, 200),
		Status:    "sent",
		CreatedAt: time.Now(),
	}
	if userID > 0 {
		id := userID
		rec.UserID = &id
	}
	if sendErr != nil {
		rec.Status = "failed"
		rec.Error = clipRunes(sendErr.Error(), 500)
	}
	if err := db.Create(&rec).Error; err != nil {
		log.Printf("mail log write failed kind=%s: %v", kind, err)
	}
}

// clipRunes 按字符截断，不追加省略号，确保不超出字段长度。
func clipRunes(s string, n int) string {
	r := []rune(strings.TrimSpace(s))
	if len(r) <= n {
		return string(r)
	}
	return string(r[:n])
}

// adminMailLogs 返回邮件发送记录，支持按状态筛选与分页。
func (s *Server) adminMailLogs(w http.ResponseWriter, r *http.Request) {
	db := s.DB()
	page, size := pageParams(r)
	tx := db.Model(&store.MailLog{})
	switch r.URL.Query().Get("status") {
	case "sent", "failed":
		tx = tx.Where("status = ?", r.URL.Query().Get("status"))
	}
	var total int64
	tx.Count(&total)
	var items []store.MailLog
	tx.Order("id desc").Offset((page - 1) * size).Limit(size).Find(&items)
	if items == nil {
		items = []store.MailLog{}
	}

	var sent, failed, today int64
	db.Model(&store.MailLog{}).Where("status = ?", "sent").Count(&sent)
	db.Model(&store.MailLog{}).Where("status = ?", "failed").Count(&failed)
	start := time.Now().Truncate(24 * time.Hour)
	if loc := s.now().Location(); loc != nil {
		now := time.Now().In(loc)
		start = time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, loc)
	}
	db.Model(&store.MailLog{}).Where("created_at >= ?", start).Count(&today)

	ok(w, map[string]any{
		"items": items,
		"total": total,
		"page":  page,
		"size":  size,
		"stats": map[string]int64{"sent": sent, "failed": failed, "today": today},
	})
}
