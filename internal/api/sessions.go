package api

import (
	"crypto/sha256"
	"encoding/hex"
	"net"
	"net/http"
	"time"

	"github.com/go-chi/chi/v5"

	"github.com/hk0/tide/internal/store"
)

// sessionID 以 token 的 sha256 前 16 位十六进制作为对外 ID，避免泄露原始令牌。
func sessionID(token string) string {
	sum := sha256.Sum256([]byte(token))
	return hex.EncodeToString(sum[:8])
}

// hostOnly 去掉 RemoteAddr 里的端口，只展示 IP。
func hostOnly(addr string) string {
	if host, _, err := net.SplitHostPort(addr); err == nil {
		return host
	}
	return addr
}

type sessionView struct {
	ID        string    `json:"id"`
	Current   bool      `json:"current"`
	IP        string    `json:"ip"`
	UserAgent string    `json:"userAgent"`
	CreatedAt time.Time `json:"createdAt"`
	ExpiresAt time.Time `json:"expiresAt"`
}

func (s *Server) currentSessionToken(r *http.Request) string {
	if c, err := r.Cookie(sessionCookie); err == nil {
		return c.Value
	}
	return ""
}

func (s *Server) listSessions(w http.ResponseWriter, r *http.Request) {
	u := currentUser(r)
	var sessions []store.Session
	if err := s.DB().Where("user_id = ? AND expires_at > ?", u.ID, time.Now()).
		Order("created_at desc").Find(&sessions).Error; err != nil {
		fail(w, http.StatusInternalServerError, "读取登录设备失败")
		return
	}
	current := s.currentSessionToken(r)
	out := make([]sessionView, 0, len(sessions))
	for _, sess := range sessions {
		out = append(out, sessionView{
			ID:        sessionID(sess.Token),
			Current:   sess.Token == current,
			IP:        hostOnly(sess.IP),
			UserAgent: sess.UserAgent,
			CreatedAt: sess.CreatedAt,
			ExpiresAt: sess.ExpiresAt,
		})
	}
	ok(w, out)
}

func (s *Server) deleteSession(w http.ResponseWriter, r *http.Request) {
	u := currentUser(r)
	id := chi.URLParam(r, "id")
	if id == "" {
		fail(w, http.StatusBadRequest, "参数错误")
		return
	}
	current := s.currentSessionToken(r)
	var sessions []store.Session
	if err := s.DB().Where("user_id = ? AND expires_at > ?", u.ID, time.Now()).Find(&sessions).Error; err != nil {
		fail(w, http.StatusInternalServerError, "退出设备失败")
		return
	}
	for _, sess := range sessions {
		if sessionID(sess.Token) != id {
			continue
		}
		if sess.Token == current {
			fail(w, http.StatusBadRequest, "不能退出当前设备，请使用退出登录")
			return
		}
		if err := s.DB().Delete(&store.Session{}, "token = ?", sess.Token).Error; err != nil {
			fail(w, http.StatusInternalServerError, "退出设备失败")
			return
		}
		ok(w, map[string]any{"revoked": true})
		return
	}
	fail(w, http.StatusNotFound, "登录设备不存在或已失效")
}

func (s *Server) revokeOtherSessions(w http.ResponseWriter, r *http.Request) {
	u := currentUser(r)
	query := s.DB().Where("user_id = ?", u.ID)
	if current := s.currentSessionToken(r); current != "" {
		query = query.Where("token <> ?", current)
	}
	res := query.Delete(&store.Session{})
	if res.Error != nil {
		fail(w, http.StatusInternalServerError, "退出其他设备失败")
		return
	}
	ok(w, map[string]any{"revoked": res.RowsAffected})
}
