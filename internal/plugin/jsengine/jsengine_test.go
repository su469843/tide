package jsengine

import (
	"archive/zip"
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strconv"
	"testing"

	"github.com/glebarez/sqlite"
	"gorm.io/gorm"

	plug "github.com/hk0/tide/internal/plugin"
	"github.com/hk0/tide/internal/store"
)

const redPacketDir = "../../../plugins/red-packet"

func testDB(t *testing.T) *gorm.DB {
	t.Helper()
	dsn := "file:" + t.Name() + "?mode=memory&cache=shared"
	db, err := gorm.Open(sqlite.Open(dsn), &gorm.Config{})
	if err != nil {
		t.Fatalf("open db: %v", err)
	}
	if err := store.Migrate(db); err != nil {
		t.Fatalf("migrate: %v", err)
	}
	return db
}

func testUser(t *testing.T, db *gorm.DB, name string, coins int) *store.User {
	t.Helper()
	u := &store.User{Username: name, Nickname: name, Email: name + "@example.com", PasswordHash: "x", Status: "active", Role: "member", Coins: coins}
	if err := db.Create(u).Error; err != nil {
		t.Fatalf("create user: %v", err)
	}
	return u
}

func loadRedPacket(t *testing.T) *Plugin {
	t.Helper()
	p, err := LoadDir(filepath.Clean(redPacketDir))
	if err != nil {
		t.Fatalf("load plugin: %v", err)
	}
	return p
}

func call(t *testing.T, p *Plugin, db *gorm.DB, user *store.User, method, path, body string) (int, map[string]any) {
	t.Helper()
	req := httptest.NewRequest(method, path, bytes.NewBufferString(body))
	rec := httptest.NewRecorder()
	p.Build().Routes(&plug.Context{DB: db, User: user}).ServeHTTP(rec, req)
	var out map[string]any
	_ = json.Unmarshal(rec.Body.Bytes(), &out)
	return rec.Code, out
}

func TestRedPacketJSPlugin(t *testing.T) {
	db := testDB(t)
	alice := testUser(t, db, "alice", 120)
	bob := testUser(t, db, "bob", 0)
	topic := &store.Topic{CategoryID: 1, UserID: bob.ID, Title: "红包测试", Visibility: "public"}
	if err := db.Create(topic).Error; err != nil {
		t.Fatalf("create topic: %v", err)
	}
	p := loadRedPacket(t)
	tid := strconv.Itoa(int(topic.ID))

	code, out := call(t, p, db, alice, http.MethodPost, "/topics/"+tid+"/redpackets", `{"coins":30,"count":3,"message":"恭喜"}`)
	if code != http.StatusOK || out["ok"] != true {
		t.Fatalf("fund failed: code=%d out=%v", code, out)
	}
	packet := out["data"].(map[string]any)["packet"].(map[string]any)
	pid := strconv.Itoa(int(packet["id"].(float64)))
	if packet["total"].(float64) != 30 {
		t.Fatalf("unexpected packet: %v", packet)
	}
	var wallet store.User
	db.First(&wallet, alice.ID)
	if wallet.Coins != 90 {
		t.Fatalf("sender not debited: %d", wallet.Coins)
	}

	code, out = call(t, p, db, bob, http.MethodGet, "/topics/"+tid+"/redpackets", "")
	if code != http.StatusOK || out["ok"] != true {
		t.Fatalf("list failed: code=%d out=%v", code, out)
	}

	code, out = call(t, p, db, bob, http.MethodPost, "/redpackets/"+pid+"/claim", "")
	if code != http.StatusOK || out["ok"] != true {
		t.Fatalf("claim failed: code=%d out=%v", code, out)
	}
	got := int(out["data"].(map[string]any)["coins"].(float64))
	var bobWallet store.User
	db.First(&bobWallet, bob.ID)
	if bobWallet.Coins != got || got < 1 {
		t.Fatalf("claim not credited: got=%d wallet=%d", got, bobWallet.Coins)
	}
}

func TestRedPacketJSPluginRequiresPermission(t *testing.T) {
	db := testDB(t)
	alice := testUser(t, db, "alice", 120)
	bob := testUser(t, db, "bob", 0)
	topic := &store.Topic{CategoryID: 1, UserID: bob.ID, Title: "红包测试", Visibility: "public"}
	if err := db.Create(topic).Error; err != nil {
		t.Fatalf("create topic: %v", err)
	}
	base := loadRedPacket(t).manifest
	base.Permissions = []string{PermRedPacketRead}
	p := New(base, loadRedPacket(t).prog)

	code, out := call(t, p, db, alice, http.MethodPost, "/topics/"+strconv.Itoa(int(topic.ID))+"/redpackets", `{"coins":5,"count":1}`)
	if code == http.StatusOK || out["ok"] == true {
		t.Fatalf("fund without permission should fail: code=%d out=%v", code, out)
	}
}

func TestInstallZipRoundTrip(t *testing.T) {
	buf := &bytes.Buffer{}
	zw := zip.NewWriter(buf)
	for _, name := range []string{"manifest.json", "main.js"} {
		raw, err := os.ReadFile(filepath.Join(filepath.Clean(redPacketDir), name))
		if err != nil {
			t.Fatalf("read %s: %v", name, err)
		}
		w, err := zw.Create(name)
		if err != nil {
			t.Fatalf("zip create: %v", err)
		}
		if _, err := w.Write(raw); err != nil {
			t.Fatalf("zip write: %v", err)
		}
	}
	if err := zw.Close(); err != nil {
		t.Fatalf("zip close: %v", err)
	}
	root := t.TempDir()
	p, err := InstallZip(root, buf.Bytes())
	if err != nil {
		t.Fatalf("install: %v", err)
	}
	if p.Manifest().ID != "red-packet" {
		t.Fatalf("unexpected id: %s", p.Manifest().ID)
	}
	if _, err := os.Stat(filepath.Join(root, "red-packet", "main.js")); err != nil {
		t.Fatalf("installed script missing: %v", err)
	}
}

func TestInstallZipRejectsTraversal(t *testing.T) {
	buf := &bytes.Buffer{}
	zw := zip.NewWriter(buf)
	w, _ := zw.Create("../evil.js")
	_, _ = w.Write([]byte("x"))
	_ = zw.Close()
	if _, err := InstallZip(t.TempDir(), buf.Bytes()); err == nil {
		t.Fatal("expected traversal rejection")
	}
}
