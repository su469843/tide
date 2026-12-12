package api

import (
	"fmt"
	"html"
	"log"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/hk0/tide/internal/mailer"
	"github.com/hk0/tide/internal/store"
)

// notifyMailTypes 只给需要用户回来处理的互动发邮件，点赞、红包之类不打扰。
var notifyMailTypes = map[string]bool{
	"reply":      true,
	"post_reply": true,
	"mention":    true,
	"message":    true,
	"chat_reply": true,
}

const notifyMailDailyLimit = 10

type notifyMailGate struct {
	mu     sync.Mutex
	day    string
	counts map[uint]int
}

func (g *notifyMailGate) allow(id uint, limit int) bool {
	today := time.Now().Format("2006-01-02")
	g.mu.Lock()
	defer g.mu.Unlock()
	if g.day != today {
		g.day = today
		g.counts = map[uint]int{}
	}
	if g.counts[id] >= limit {
		return false
	}
	g.counts[id]++
	return true
}

var notificationMailGate = &notifyMailGate{counts: map[uint]int{}}

// sendNotificationMail 在站内通知写入后补一封邮件。
// 只有用户在设置里主动开启、邮箱已验证且当天未超限时才发送；
// 发信在 goroutine 里完成，不会拖慢发帖或回复。
func (s *Server) sendNotificationMail(base string, userID, actorID uint, typ string, topicID, postID uint) {
	if base == "" || !notifyMailTypes[typ] {
		return
	}
	db := s.DB()
	if db == nil {
		return
	}
	var u store.User
	if err := db.Select("id", "email", "email_notify", "email_verified").First(&u, userID).Error; err != nil {
		return
	}
	if !u.EmailNotify || u.Email == "" || !u.EmailVerified {
		return
	}
	cfg, ok := s.mailerConfig()
	if !ok {
		return
	}
	if !notificationMailGate.allow(u.ID, notifyMailDailyLimit) {
		return
	}

	var actor store.User
	db.Select("id", "nickname").First(&actor, actorID)
	who := strings.TrimSpace(actor.Nickname)
	if who == "" {
		who = "有人"
	}

	action, link, context := "", "", ""
	switch typ {
	case "message":
		action = "给你发来一条私信"
		link = base + "/chat?dm=" + strconv.FormatUint(uint64(actorID), 10)
		context = "私信"
	case "chat_reply":
		action = "回复了你的私信"
		link = base + "/chat?msg=" + strconv.FormatUint(uint64(postID), 10)
		context = "私信"
	case "mention":
		action = "在帖子里提到了你"
	case "reply":
		action = "回复了你的主题"
	case "post_reply":
		action = "回复了你的评论"
	default:
		return
	}
	if typ != "message" && typ != "chat_reply" {
		var t store.Topic
		if err := db.Select("id", "title").First(&t, topicID).Error; err != nil {
			return
		}
		context = t.Title
		link = base + "/t/" + strconv.FormatUint(uint64(topicID), 10)
		if postID > 0 {
			link += "#p" + strconv.FormatUint(uint64(postID), 10)
		}
	}

	siteName := store.GetSetting(db, "site.name", s.cfg.SiteName)
	subject := who + " " + action
	body := notificationMailBody(siteName, who, action, context, link, base)
	go func() {
		err := mailer.Send(cfg, []string{u.Email}, subject, body)
		if err != nil {
			log.Printf("mail delivery failed kind=notification type=%s", typ)
		}
		s.recordMailLog(u.ID, []string{u.Email}, "notify", subject, err)
	}()
}

func notificationMailBody(siteName, who, action, context, link, base string) string {
	contextLine := ""
	if context != "" {
		contextLine = fmt.Sprintf(`<p style="margin:0 0 16px;color:#444">《%s》</p>`, html.EscapeString(context))
	}
	return fmt.Sprintf(
		`<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;line-height:1.7;color:#111">`+
			`<h2 style="margin:0 0 12px">%s %s</h2>`+
			`%s`+
			`<p style="margin:0 0 24px"><a href="%s" style="display:inline-block;padding:10px 18px;border-radius:8px;background:#111;color:#fff;text-decoration:none">前往查看</a></p>`+
			`<p style="color:#888;font-size:12px">你收到这封邮件，是因为在 %s 开启了互动邮件提醒。<a href="%s/settings" style="color:#888">可以在这里关闭</a>。</p>`+
			`</div>`,
		html.EscapeString(who), html.EscapeString(action), contextLine,
		html.EscapeString(link), html.EscapeString(siteName), html.EscapeString(base),
	)
}
