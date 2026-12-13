package appcenter

import (
	"io"
	"net/http"
	"net/http/httptest"
	"sync"
	"testing"
)

// 通道相关的基础行为在两种构建（client / tidehub）下都要成立，因此这里
// 不加 build tag：归一化、查询参数解析、只读实例转发，以及旧版 Hub 返回
// 的目录 JSON（没有 channel 字段）不能让代码崩溃。
func TestNormalizeChannel(t *testing.T) {
	for _, tc := range []struct {
		in   string
		want string
	}{
		{"", ChannelStable},
		{"stable", ChannelStable},
		{"STABLE", ChannelStable},
		{" beta ", ChannelBeta},
		{"Beta", ChannelBeta},
		{"nightly", ChannelStable},
		{"1", ChannelStable},
	} {
		if got := normalizeChannel(tc.in); got != tc.want {
			t.Fatalf("normalizeChannel(%q) = %q, want %q", tc.in, got, tc.want)
		}
	}
	if !IsVersionChannel("beta") || !IsVersionChannel("stable") || IsVersionChannel("canary") {
		t.Fatal("IsVersionChannel should accept only stable and beta")
	}
}

func TestQueryChannel(t *testing.T) {
	for _, tc := range []struct {
		query string
		want  string
		ok    bool
	}{
		{"", ChannelStable, true},
		{"?channel=stable", ChannelStable, true},
		{"?channel=beta", ChannelBeta, true},
		{"?beta=1", ChannelBeta, true},
		{"?beta=true", ChannelBeta, true},
		{"?beta=0", ChannelStable, true},
		// channel 优先于 beta 别名
		{"?beta=1&channel=stable", ChannelStable, true},
		// 显式非法值必须报错，交给调用方返回 400，而不是静默降级
		{"?channel=nightly", ChannelStable, false},
	} {
		req := httptest.NewRequest(http.MethodGet, "/catalog"+tc.query, nil)
		got, ok := queryChannel(req)
		if got != tc.want || ok != tc.ok {
			t.Fatalf("queryChannel(%q) = (%q, %v), want (%q, %v)", tc.query, got, ok, tc.want, tc.ok)
		}
	}
	if got, ok := queryChannel(nil); got != ChannelStable || !ok {
		t.Fatalf("queryChannel(nil) = (%q, %v)", got, ok)
	}
}

// TestClientDownloadForwardsChannel 覆盖只读实例：下载跳转必须把
// version 与 channel 一起转发给 Hub，否则 beta 版本会被解析成 stable。
func TestClientDownloadForwardsChannel(t *testing.T) {
	db := testDB(t)
	svc := &service{cache: map[string]remoteCacheEntry{}}
	runtime := testRuntime(t, db, nil, ModeClient, "https://hub.invalid")

	for _, tc := range []struct {
		query string
		want  string
	}{
		{"", "https://hub.invalid/api/plugins/app-center/apps/demo-app/download"},
		{"?version=1.2.0", "https://hub.invalid/api/plugins/app-center/apps/demo-app/download?version=1.2.0"},
		{
			"?channel=beta",
			"https://hub.invalid/api/plugins/app-center/apps/demo-app/download?channel=beta",
		},
		{
			"?version=1.2.0&channel=beta&beta=1",
			"https://hub.invalid/api/plugins/app-center/apps/demo-app/download?beta=1&channel=beta&version=1.2.0",
		},
	} {
		rec := request(t, svc, runtime, http.MethodGet, "/apps/demo-app/download"+tc.query, nil)
		if rec.Code != http.StatusFound {
			t.Fatalf("client download %q = %d %s", tc.query, rec.Code, rec.Body.String())
		}
		if location := rec.Header().Get("Location"); location != tc.want {
			t.Fatalf("client download %q location = %q, want %q", tc.query, location, tc.want)
		}
	}
}

// TestClientCatalogToleratesLegacyHubPayload 覆盖客户端只读远端目录：新版
// 客户端请求 channel=beta 时旧 Hub 会忽略该参数并返回没有 channel /
// latestBetaVersion 字段的 JSON，解析不能失败，通道按 stable 归一。
func TestClientCatalogToleratesLegacyHubPayload(t *testing.T) {
	var (
		mu      sync.Mutex
		gotPath string
		gotCh   string
	)
	hub := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		mu.Lock()
		gotPath, gotCh = r.URL.Path, r.URL.Query().Get("channel")
		mu.Unlock()
		w.Header().Set("Content-Type", "application/json")
		// 混合新旧字段：第一条是旧 Hub 的形状（无 channel），后两条带 channel。
		_, _ = io.WriteString(w, `{"ok":true,"data":{"items":[`+
			`{"slug":"legacy-app","kind":"plugin","name":"旧版条目",`+
			`"latestVersion":"1.0.0","downloadUrl":"/api/plugins/app-center/apps/legacy-app/download?version=1.0.0"},`+
			`{"slug":"beta-app","kind":"theme","name":"测试版条目","channel":"beta",`+
			`"latestVersion":"2.0.0-beta","latestBetaVersion":"2.0.0-beta",`+
			`"downloadUrl":"/api/plugins/app-center/apps/beta-app/download?version=2.0.0-beta"},`+
			`{"slug":"only-beta","kind":"plugin","name":"只有测试版","channel":"beta",`+
			`"latestVersion":"0.1.0","latestBetaVersion":"0.1.0"}`+
			`],"total":3,"page":1,"size":24}}`)
	}))
	defer hub.Close()

	db := testDB(t)
	svc := &service{cache: map[string]remoteCacheEntry{}, client: hub.Client()}
	runtime := testRuntime(t, db, nil, ModeClient, hub.URL)

	data := responseData(t, request(t, svc, runtime, http.MethodGet, "/catalog?channel=beta", nil))
	items, _ := data["items"].([]any)
	if len(items) != 3 {
		t.Fatalf("legacy hub items = %v", data["items"])
	}
	legacy := items[0].(map[string]any)
	if legacy["slug"] != "legacy-app" || legacy["latestVersion"] != "1.0.0" {
		t.Fatalf("legacy item = %+v", legacy)
	}
	if legacy["channel"] != ChannelStable {
		t.Fatalf("legacy item channel = %v, want stable", legacy["channel"])
	}
	if legacy["downloadUrl"] != hub.URL+"/api/plugins/app-center/apps/legacy-app/download?version=1.0.0" {
		t.Fatalf("legacy item downloadUrl = %v", legacy["downloadUrl"])
	}
	if _, exists := legacy["latestBetaVersion"]; exists {
		t.Fatalf("legacy item should not advertise a beta version: %+v", legacy)
	}
	beta := items[1].(map[string]any)
	if beta["channel"] != ChannelBeta || beta["latestBetaVersion"] != "2.0.0-beta" {
		t.Fatalf("beta item = %+v", beta)
	}

	mu.Lock()
	path, channel := gotPath, gotCh
	mu.Unlock()
	if path != "/api/plugins/app-center/hub/catalog" {
		t.Fatalf("hub path = %q", path)
	}
	if channel != ChannelBeta {
		t.Fatalf("hub channel param = %q, want beta", channel)
	}
}

// TestCatalogRejectsInvalidChannel 在两种构建下都是 400：显式写错通道不应该
// 被静默当成 stable 返回。
func TestCatalogRejectsInvalidChannel(t *testing.T) {
	db := testDB(t)
	svc := &service{cache: map[string]remoteCacheEntry{}}
	runtime := testRuntime(t, db, nil, ModeClient, "https://hub.invalid")
	rec := request(t, svc, runtime, http.MethodGet, "/catalog?channel=nightly", nil)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("invalid channel catalog = %d %s", rec.Code, rec.Body.String())
	}
	if message := responseError(t, rec); message != "版本通道无效" {
		t.Fatalf("invalid channel error = %q", message)
	}
}
