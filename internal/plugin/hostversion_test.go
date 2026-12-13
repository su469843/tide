package plugin

import "testing"

func TestHostVersionRoundTrip(t *testing.T) {
	hostVersionMu.Lock()
	previous := hostVersion
	hostVersionMu.Unlock()
	t.Cleanup(func() {
		hostVersionMu.Lock()
		hostVersion = previous
		hostVersionMu.Unlock()
	})

	SetHostVersion(" 0.30.0 ")
	if got := HostVersion(); got != "0.30.0" {
		t.Fatalf("HostVersion = %q, want 0.30.0", got)
	}
	// 空白值不应覆盖已注入的版本。
	SetHostVersion("   ")
	if got := HostVersion(); got != "0.30.0" {
		t.Fatalf("blank SetHostVersion changed value to %q", got)
	}
}
