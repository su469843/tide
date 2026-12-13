package appcenter

import (
	"testing"

	"github.com/hk0/tide/internal/plugin"
)

// TestTideVersionCompatibleUsesHostVersion 覆盖 P4：兼容性判断必须比站点真实
// 版本（VERSION 注入的 0.30.0），而不是应用中心插件自身的包版本 0.13.6。
func TestTideVersionCompatibleUsesHostVersion(t *testing.T) {
	const host = "0.30.0"
	tests := []struct {
		name string
		min  string
		max  string
		want bool
	}{
		{name: "no bounds", want: true},
		{name: "min below host", min: "0.20.0", want: true},
		{name: "min equal host", min: "0.30.0", want: true},
		{name: "min above host", min: "0.99.0", want: false},
		{name: "max below host", max: "0.20.0", want: false},
		{name: "max equal host", max: "0.30.0", want: true},
		{name: "max above host", max: "9.0.0", want: true},
		{name: "inside range", min: "0.20.0", max: "0.30.0", want: true},
		{name: "range above host", min: "0.31.0", max: "0.40.0", want: false},
	}
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			if got := tideVersionCompatible(host, test.min, test.max); got != test.want {
				t.Fatalf("tideVersionCompatible(%q, %q, %q) = %v; want %v", host, test.min, test.max, got, test.want)
			}
		})
	}
	// 旧实现比较的是插件包版本 Version（0.13.6），0.20.0 的下限会被误判为不兼容。
	if tideVersionCompatible(host, "0.20.0", "") != true {
		t.Fatalf("app requiring Tide 0.20.0 must be compatible with host %s", host)
	}
}

func TestTideVersionCompatibleUnknownHostAllows(t *testing.T) {
	if !tideVersionCompatible("", "0.99.0", "") {
		t.Fatal("unknown host version should not block downloads")
	}
	if !tideVersionCompatible("not-a-version", "0.99.0", "") {
		t.Fatal("unparseable host version should not block downloads")
	}
}

func TestHostVersionPrefersRequestContext(t *testing.T) {
	plugin.SetHostVersion("0.25.0")
	if got := hostVersion(nil); got != "0.25.0" {
		t.Fatalf("registry host version = %q, want 0.25.0", got)
	}
	if got := hostVersion(&plugin.Context{AppVersion: "0.30.0"}); got != "0.30.0" {
		t.Fatalf("context host version = %q, want 0.30.0", got)
	}
	if got := hostVersion(&plugin.Context{}); got != "0.25.0" {
		t.Fatalf("empty context should fall back to registry, got %q", got)
	}
}
