package wasmrt

import (
	"encoding/json"
	"testing"

	"github.com/glebarez/sqlite"
	"gorm.io/gorm"

	plug "github.com/hk0/tide/internal/plugin"
	"github.com/hk0/tide/internal/store"
)

func newHostDB(t *testing.T) *gorm.DB {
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

func newEnv(t *testing.T, db *gorm.DB, pluginID string, perms []string) (*hostEnv, *store.User) {
	t.Helper()
	user := &store.User{Username: "alice", Nickname: "Alice", Email: "alice@example.com", PasswordHash: "x", Status: "active", Role: "member", Coins: 120, Points: 40}
	if err := db.Create(user).Error; err != nil {
		t.Fatalf("create user: %v", err)
	}
	return &hostEnv{
		runtime:  &plug.Context{DB: db, User: user},
		pluginID: pluginID,
		perms:    permissionSet(perms),
	}, user
}

func dataOf(t *testing.T, resp hostResponse) map[string]any {
	t.Helper()
	if !resp.OK {
		t.Fatalf("response not ok: %s", resp.Error)
	}
	raw, err := json.Marshal(resp.Data)
	if err != nil {
		t.Fatalf("marshal data: %v", err)
	}
	var m map[string]any
	if err := json.Unmarshal(raw, &m); err != nil {
		t.Fatalf("unmarshal data: %v", err)
	}
	return m
}

func TestHostPing(t *testing.T) {
	env, _ := newEnv(t, newHostDB(t), "demo", nil)
	got := dataOf(t, env.dispatch(hostRequest{Op: "ping"}))
	if got["pong"] != true {
		t.Fatalf("expected pong, got %v", got)
	}
}

func TestHostCoinsBalanceRequiresPermission(t *testing.T) {
	env, _ := newEnv(t, newHostDB(t), "demo", []string{PermUserRead})
	if resp := env.dispatch(hostRequest{Op: "coins.balance"}); resp.OK {
		t.Fatal("coins.balance should be denied without coins.read")
	}
}

func TestHostCoinsBalance(t *testing.T) {
	env, _ := newEnv(t, newHostDB(t), "demo", []string{PermCoinsRead})
	got := dataOf(t, env.dispatch(hostRequest{Op: "coins.balance"}))
	if got["coins"].(float64) != 120 || got["points"].(float64) != 40 {
		t.Fatalf("unexpected wallet: %v", got)
	}
	if got["rate"].(float64) < 1 {
		t.Fatalf("unexpected rate: %v", got["rate"])
	}
}

func TestHostUserRead(t *testing.T) {
	env, _ := newEnv(t, newHostDB(t), "demo", []string{PermUserRead})
	got := dataOf(t, env.dispatch(hostRequest{Op: "user.read"}))
	if got["name"] != "Alice" || got["role"] != "member" {
		t.Fatalf("unexpected user: %v", got)
	}
}

func TestHostKVIsNamespaced(t *testing.T) {
	db := newHostDB(t)
	env, _ := newEnv(t, db, "demo", []string{PermKV})
	other := &hostEnv{runtime: env.runtime, pluginID: "other", perms: permissionSet([]string{PermKV})}

	if resp := env.dispatch(hostRequest{Op: "kv.set", Key: "token", Value: "v1"}); !resp.OK {
		t.Fatalf("kv.set failed: %s", resp.Error)
	}
	if got := dataOf(t, env.dispatch(hostRequest{Op: "kv.get", Key: "token"})); got["value"] != "v1" {
		t.Fatalf("kv.get mismatch: %v", got)
	}
	if got := dataOf(t, other.dispatch(hostRequest{Op: "kv.get", Key: "token"})); got["found"] != false {
		t.Fatalf("plugin namespace leaked: %v", got)
	}
	if resp := env.dispatch(hostRequest{Op: "kv.del", Key: "token"}); !resp.OK {
		t.Fatalf("kv.del failed: %s", resp.Error)
	}
	if got := dataOf(t, env.dispatch(hostRequest{Op: "kv.get", Key: "token"})); got["found"] != false {
		t.Fatalf("kv.del did not remove: %v", got)
	}
}

func TestHostCoinsTransfer(t *testing.T) {
	db := newHostDB(t)
	env, user := newEnv(t, db, "demo", []string{PermCoinsTransfer})
	recipient := &store.User{Username: "bob", Nickname: "Bob", Email: "bob@example.com", PasswordHash: "x", Status: "active", Role: "member"}
	if err := db.Create(recipient).Error; err != nil {
		t.Fatalf("create recipient: %v", err)
	}
	got := dataOf(t, env.dispatch(hostRequest{Op: "coins.transfer", Coins: 30, ToUserID: recipient.ID}))
	if got["toUserId"].(float64) != float64(recipient.ID) || got["coins"].(float64) != 30 {
		t.Fatalf("unexpected transfer result: %v", got)
	}
	var sender, receiver store.User
	db.First(&sender, user.ID)
	db.First(&receiver, recipient.ID)
	if sender.Coins != 90 || receiver.Coins != 30 {
		t.Fatalf("balances not updated: sender=%d receiver=%d", sender.Coins, receiver.Coins)
	}
	var ledgers int64
	db.Model(&store.CoinLedger{}).Count(&ledgers)
	if ledgers != 2 {
		t.Fatalf("expected 2 ledger entries, got %d", ledgers)
	}
}

func TestHostCoinsTransferRejectsInsufficient(t *testing.T) {
	env, _ := newEnv(t, newHostDB(t), "demo", []string{PermCoinsTransfer})
	recipient := &store.User{Username: "dave", Nickname: "Dave", Email: "dave@example.com", PasswordHash: "x", Status: "active", Role: "member"}
	if err := env.runtime.DB.Create(recipient).Error; err != nil {
		t.Fatalf("create recipient: %v", err)
	}
	resp := env.dispatch(hostRequest{Op: "coins.transfer", Coins: 1000, ToUserID: recipient.ID})
	if resp.OK || resp.Error != "金币不足" {
		t.Fatalf("expected insufficient error, got ok=%v err=%q", resp.OK, resp.Error)
	}
}

func TestHostKVRequiresPermission(t *testing.T) {
	env, _ := newEnv(t, newHostDB(t), "demo", nil)
	if resp := env.dispatch(hostRequest{Op: "kv.get", Key: "x"}); resp.OK {
		t.Fatal("kv ops should be denied without kv permission")
	}
}
