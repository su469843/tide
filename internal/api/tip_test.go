package api

import (
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/hk0/tide/internal/store"
)

func TestCreateTipTransfersCoins(t *testing.T) {
	server, db, _ := newTestServer(t)
	cat := store.Category{Slug: "test", Name: "Test"}
	if err := db.Create(&cat).Error; err != nil {
		t.Fatalf("create category: %v", err)
	}
	now := time.Now()
	author := store.User{
		Username: "author", Email: "author@example.test", Nickname: "Author",
		PasswordHash: "x", Role: "member", Status: "active", Coins: 0,
		CreatedAt: now, LastSeenAt: now,
	}
	tipper := store.User{
		Username: "tipper", Email: "tipper@example.test", Nickname: "Tipper",
		PasswordHash: "x", Role: "member", Status: "active", Coins: 100,
		CreatedAt: now, LastSeenAt: now,
	}
	if err := db.Create(&author).Error; err != nil {
		t.Fatalf("create author: %v", err)
	}
	if err := db.Create(&tipper).Error; err != nil {
		t.Fatalf("create tipper: %v", err)
	}
	topic := store.Topic{
		CategoryID: cat.ID, UserID: author.ID, Title: "hello",
		RawBody: "body", LastPostAt: now, CreatedAt: now, UpdatedAt: now,
	}
	if err := db.Create(&topic).Error; err != nil {
		t.Fatalf("create topic: %v", err)
	}
	if err := db.Create(&store.Session{Token: "tip-token", UserID: tipper.ID, ExpiresAt: now.Add(time.Hour)}).Error; err != nil {
		t.Fatalf("create session: %v", err)
	}

	body := strings.NewReader(`{"coins":30,"message":"赞"}`)
	req := httptest.NewRequest(http.MethodPost, fmt.Sprintf("/api/topics/%d/tips", topic.ID), body)
	req.Header.Set("Content-Type", "application/json")
	req.AddCookie(&http.Cookie{Name: sessionCookie, Value: "tip-token"})
	rec := httptest.NewRecorder()
	server.Router().ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("tip status = %d, body = %s", rec.Code, rec.Body.String())
	}

	var gotAuthor, gotTipper store.User
	db.First(&gotAuthor, author.ID)
	db.First(&gotTipper, tipper.ID)
	if gotAuthor.Coins != 30 {
		t.Errorf("author coins = %d, want 30", gotAuthor.Coins)
	}
	if gotTipper.Coins != 70 {
		t.Errorf("tipper coins = %d, want 70", gotTipper.Coins)
	}
	var tipCount int64
	db.Model(&store.Tip{}).Where("topic_id = ?", topic.ID).Count(&tipCount)
	if tipCount != 1 {
		t.Errorf("tip rows = %d, want 1", tipCount)
	}
	var ledgerCount int64
	db.Model(&store.CoinLedger{}).Count(&ledgerCount)
	if ledgerCount != 2 {
		t.Errorf("ledger rows = %d, want 2 (debit + credit)", ledgerCount)
	}
}

func TestCreateTipRejectsSelf(t *testing.T) {
	server, db, _ := newTestServer(t)
	cat := store.Category{Slug: "test", Name: "Test"}
	if err := db.Create(&cat).Error; err != nil {
		t.Fatalf("create category: %v", err)
	}
	now := time.Now()
	author := store.User{
		Username: "selfauthor", Email: "self@example.test", Nickname: "Self",
		PasswordHash: "x", Role: "member", Status: "active", Coins: 50,
		CreatedAt: now, LastSeenAt: now,
	}
	if err := db.Create(&author).Error; err != nil {
		t.Fatalf("create author: %v", err)
	}
	topic := store.Topic{
		CategoryID: cat.ID, UserID: author.ID, Title: "mine",
		RawBody: "body", LastPostAt: now, CreatedAt: now, UpdatedAt: now,
	}
	if err := db.Create(&topic).Error; err != nil {
		t.Fatalf("create topic: %v", err)
	}
	if err := db.Create(&store.Session{Token: "self-token", UserID: author.ID, ExpiresAt: now.Add(time.Hour)}).Error; err != nil {
		t.Fatalf("create session: %v", err)
	}

	do := func(payload string) int {
		req := httptest.NewRequest(http.MethodPost, fmt.Sprintf("/api/topics/%d/tips", topic.ID), strings.NewReader(payload))
		req.Header.Set("Content-Type", "application/json")
		req.AddCookie(&http.Cookie{Name: sessionCookie, Value: "self-token"})
		rec := httptest.NewRecorder()
		server.Router().ServeHTTP(rec, req)
		return rec.Code
	}

	if code := do(`{"coins":10}`); code != http.StatusBadRequest {
		t.Errorf("self tip status = %d, want 400", code)
	}
}
