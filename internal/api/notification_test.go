package api

import (
	"testing"

	"github.com/hk0/tide/internal/store"
)

func TestNotifyWithoutTopicPersists(t *testing.T) {
	s, db, _ := newTestServer(t)
	actor := &store.User{Username: "actor", Nickname: "actor", Email: "actor@example.com", PasswordHash: "x", Status: "active", Role: "member"}
	target := &store.User{Username: "target", Nickname: "target", Email: "target@example.com", PasswordHash: "x", Status: "active", Role: "member"}
	if err := db.Create(actor).Error; err != nil {
		t.Fatalf("create actor: %v", err)
	}
	if err := db.Create(target).Error; err != nil {
		t.Fatalf("create target: %v", err)
	}

	// 私信通知没有主题，topicID 传 0 时外键必须允许 NULL。
	s.notify("", target.ID, actor.ID, "message", 0, 1)

	var rows []store.Notification
	if err := db.Find(&rows).Error; err != nil {
		t.Fatalf("list notifications: %v", err)
	}
	if len(rows) != 1 {
		t.Fatalf("expected one notification, got %d", len(rows))
	}
	if rows[0].TopicID != nil {
		t.Fatalf("topic id should be nil, got %v", *rows[0].TopicID)
	}
	if rows[0].PostID != 1 || rows[0].Type != "message" {
		t.Fatalf("unexpected notification: %+v", rows[0])
	}
}
