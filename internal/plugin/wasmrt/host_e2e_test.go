package wasmrt

import (
	"context"
	_ "embed"
	"encoding/json"
	"testing"

	plug "github.com/hk0/tide/internal/plugin"
	"github.com/hk0/tide/internal/store"
)

//go:embed testdata/probe.wasm
var probeModule []byte

func TestHostImportCoinsBalance(t *testing.T) {
	db := newHostDB(t)
	user := &store.User{Username: "bob", Nickname: "Bob", Email: "bob@example.com", PasswordHash: "x", Status: "active", Role: "member", Coins: 77, Points: 11}
	if err := db.Create(user).Error; err != nil {
		t.Fatalf("create user: %v", err)
	}

	ctx := context.Background()
	rt, err := NewRuntime(ctx)
	if err != nil {
		t.Fatalf("new runtime: %v", err)
	}
	defer func() { _ = rt.Close(ctx) }()
	compiled, err := rt.Compile(ctx, probeModule)
	if err != nil {
		t.Fatalf("compile: %v", err)
	}
	manifest, err := (Manifest{ID: "probe", Name: "Probe", Version: "0.0.1", Permissions: []string{PermCoinsRead}}).Normalize()
	if err != nil {
		t.Fatalf("manifest: %v", err)
	}
	p := New(rt, manifest, compiled)
	resp, err := p.call(ctx, &plug.Context{DB: db, User: user}, Request{Kind: "hook", Name: "probe"})
	if err != nil {
		t.Fatalf("call: %v", err)
	}
	if resp.Result == nil {
		t.Fatal("empty result")
	}
	var got map[string]any
	if err := json.Unmarshal(resp.Result, &got); err != nil {
		t.Fatalf("unmarshal result: %v", err)
	}
	if got["ok"] != true {
		t.Fatalf("host response not ok: %s", string(resp.Result))
	}
	data, _ := got["data"].(map[string]any)
	if data == nil || data["coins"].(float64) != 77 || data["points"].(float64) != 11 {
		t.Fatalf("unexpected wallet: %v", data)
	}
}

func TestHostImportDeniedWithoutPermission(t *testing.T) {
	db := newHostDB(t)
	user := &store.User{Username: "carol", Nickname: "Carol", Email: "carol@example.com", PasswordHash: "x", Status: "active", Role: "member", Coins: 5}
	if err := db.Create(user).Error; err != nil {
		t.Fatalf("create user: %v", err)
	}
	ctx := context.Background()
	rt, err := NewRuntime(ctx)
	if err != nil {
		t.Fatalf("new runtime: %v", err)
	}
	defer func() { _ = rt.Close(ctx) }()
	compiled, err := rt.Compile(ctx, probeModule)
	if err != nil {
		t.Fatalf("compile: %v", err)
	}
	manifest, err := (Manifest{ID: "probe", Name: "Probe", Version: "0.0.1"}).Normalize()
	if err != nil {
		t.Fatalf("manifest: %v", err)
	}
	p := New(rt, manifest, compiled)
	resp, err := p.call(ctx, &plug.Context{DB: db, User: user}, Request{Kind: "hook", Name: "probe"})
	if err != nil {
		t.Fatalf("call: %v", err)
	}
	var got map[string]any
	if err := json.Unmarshal(resp.Result, &got); err != nil {
		t.Fatalf("unmarshal result: %v", err)
	}
	if got["ok"] != false {
		t.Fatalf("expected denied, got %s", string(resp.Result))
	}
}
