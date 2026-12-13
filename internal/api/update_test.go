package api

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/hk0/tide/internal/plugin"
)

func TestFetchLatestReleaseParsesResponse(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet {
			t.Errorf("method = %s, want GET", r.Method)
		}
		if accept := r.Header.Get("Accept"); accept != "application/json" {
			t.Errorf("Accept = %q, want application/json", accept)
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{
			"tag_name":" v1.2.3 ",
			"html_url":" https://gitea.com/xkd/bbs/releases/v1.2.3 ",
			"body":"Release notes",
			"published_at":"2026-12-01T12:00:00Z",
			"draft":false,
			"prerelease":false
		}`))
	}))
	defer server.Close()

	release, err := fetchLatestRelease(context.Background(), server.Client(), server.URL)
	if err != nil {
		t.Fatalf("fetchLatestRelease() error = %v", err)
	}
	if release.TagName != "v1.2.3" {
		t.Errorf("TagName = %q, want v1.2.3", release.TagName)
	}
	if release.HTMLURL != "https://gitea.com/xkd/bbs/releases/v1.2.3" {
		t.Errorf("HTMLURL = %q", release.HTMLURL)
	}
	if release.Body != "Release notes" {
		t.Errorf("Body = %q", release.Body)
	}
	if release.PublishedAt != "2026-12-01T12:00:00Z" {
		t.Errorf("PublishedAt = %q", release.PublishedAt)
	}
}

func TestFetchLatestReleaseRejectsIneligibleReleases(t *testing.T) {
	tests := []struct {
		name    string
		payload string
	}{
		{name: "draft", payload: `{"tag_name":"v1.0.0","draft":true}`},
		{name: "prerelease flag", payload: `{"tag_name":"v1.0.0","prerelease":true}`},
		{name: "prerelease tag", payload: `{"tag_name":"v1.0.0-rc.1"}`},
		{name: "missing tag", payload: `{"html_url":"https://gitea.com/xkd/bbs/releases"}`},
		{name: "blank tag", payload: `{"tag_name":"  "}`},
		{name: "invalid tag", payload: `{"tag_name":"release-one"}`},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
				w.Header().Set("Content-Type", "application/json")
				_, _ = w.Write([]byte(tt.payload))
			}))
			defer server.Close()

			if _, err := fetchLatestRelease(context.Background(), server.Client(), server.URL); err == nil {
				t.Fatal("fetchLatestRelease() error = nil, want rejection")
			}
		})
	}
}

func TestCompareVersions(t *testing.T) {
	tests := []struct {
		name  string
		left  string
		right string
		want  int
	}{
		{name: "v prefix", left: "v1.2.3", right: "1.2.3", want: 0},
		{name: "uppercase v prefix", left: "V1.3.0", right: "1.2.9", want: 1},
		{name: "numeric components", left: "v1.10.0", right: "1.9.9", want: 1},
		{name: "missing components are zero", left: "1.2", right: "1.2.0.0", want: 0},
		{name: "additional component", left: "1.2.0.1", right: "1.2", want: 1},
		{name: "arbitrary precision", left: "1.999999999999999999999999", right: "1.100000000000000000000000", want: 1},
		{name: "prerelease below stable", left: "1.0.0-rc.1", right: "v1.0.0", want: -1},
		{name: "stable above prerelease", left: "1.0.0", right: "1.0.0-rc.1", want: 1},
		{name: "numeric prerelease identifiers", left: "1.0.0-alpha.2", right: "1.0.0-alpha.10", want: -1},
		{name: "numeric below alphanumeric prerelease", left: "1.0.0-alpha.1", right: "1.0.0-alpha.beta", want: -1},
		{name: "prerelease identifier count", left: "1.0.0-alpha", right: "1.0.0-alpha.1", want: -1},
		{name: "prerelease lexical order", left: "1.0.0-beta", right: "1.0.0-alpha", want: 1},
		{name: "build metadata ignored", left: "1.0.0+build.2", right: "v1.0.0+build.10", want: 0},
		{name: "prerelease build metadata ignored", left: "1.0.0-rc.1+local", right: "1.0.0-rc.1+ci", want: 0},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got, err := compareVersions(tt.left, tt.right)
			if err != nil {
				t.Fatalf("compareVersions() error = %v", err)
			}
			if got != tt.want {
				t.Errorf("compareVersions(%q, %q) = %d, want %d", tt.left, tt.right, got, tt.want)
			}
		})
	}
}

func TestCompareVersionsRejectsInvalidInput(t *testing.T) {
	versions := []string{
		"",
		"v",
		"1..2",
		"1.x",
		"1.0.0-",
		"1.0.0+",
		"1.0.0-alpha..1",
		"1.0.0+bad_meta",
		"1.0.0+build+again",
	}
	for _, version := range versions {
		t.Run(version, func(t *testing.T) {
			if _, err := compareVersions(version, "1.0.0"); err == nil {
				t.Fatalf("compareVersions(%q, 1.0.0) error = nil", version)
			}
		})
	}
}

func TestFetchLatestReleaseHTTPStatusErrors(t *testing.T) {
	for _, status := range []int{http.StatusNotFound, http.StatusInternalServerError} {
		t.Run(http.StatusText(status), func(t *testing.T) {
			server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
				http.Error(w, "upstream failure", status)
			}))
			defer server.Close()

			_, err := fetchLatestRelease(context.Background(), server.Client(), server.URL)
			if err == nil {
				t.Fatal("fetchLatestRelease() error = nil")
			}
			if !strings.Contains(err.Error(), "upstream status") {
				t.Errorf("error = %q, want controlled status error", err)
			}
		})
	}
}

type updateRoundTripFunc func(*http.Request) (*http.Response, error)

func (fn updateRoundTripFunc) RoundTrip(r *http.Request) (*http.Response, error) {
	return fn(r)
}

func TestFetchLatestReleaseTransportError(t *testing.T) {
	client := &http.Client{Transport: updateRoundTripFunc(func(*http.Request) (*http.Response, error) {
		return nil, errors.New("transport unavailable")
	})}

	_, err := fetchLatestRelease(context.Background(), client, "http://gitea.invalid/releases/latest")
	if err == nil {
		t.Fatal("fetchLatestRelease() error = nil")
	}
	if !strings.Contains(err.Error(), "transport unavailable") {
		t.Errorf("error = %q, want transport failure", err)
	}
}

func TestFetchLatestReleaseRejectsInvalidJSON(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		_, _ = w.Write([]byte(`{"tag_name":`))
	}))
	defer server.Close()

	if _, err := fetchLatestRelease(context.Background(), server.Client(), server.URL); err == nil {
		t.Fatal("fetchLatestRelease() error = nil, want JSON error")
	}
}

func TestFetchLatestReleaseRejectsOversizedBody(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		_, _ = w.Write([]byte(strings.Repeat("x", int(maxReleaseResponseBytes)+1)))
	}))
	defer server.Close()

	_, err := fetchLatestRelease(context.Background(), server.Client(), server.URL)
	if err == nil {
		t.Fatal("fetchLatestRelease() error = nil")
	}
	if !strings.Contains(err.Error(), "response exceeds") {
		t.Errorf("error = %q, want response-size error", err)
	}
}

func TestFetchLatestUpdateFallsBackToTag(t *testing.T) {
	mux := http.NewServeMux()
	mux.HandleFunc("/releases/latest", func(w http.ResponseWriter, _ *http.Request) { http.NotFound(w, nil) })
	mux.HandleFunc("/tags", func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`[
			{"name":"v1.3.0-rc.1","commit":{"created":"2026-12-05T00:00:00Z"}},
			{"name":" v1.2.3 ","commit":{"created":"2026-12-01T12:00:00Z","html_url":"https://gitea.com/xkd/bbs/commit/abc"}}
		]`))
	})
	mux.HandleFunc("/VERSION", func(w http.ResponseWriter, _ *http.Request) {
		_, _ = w.Write([]byte("v9.9.9"))
	})
	server := httptest.NewServer(mux)
	defer server.Close()

	release, err := fetchLatestUpdate(context.Background(), server.Client(), server.URL+"/releases/latest", server.URL+"/tags", server.URL+"/VERSION", "https://gitea.com/xkd/bbs")
	if err != nil {
		t.Fatalf("fetchLatestUpdate() error = %v", err)
	}
	if release.TagName != "v1.2.3" {
		t.Errorf("TagName = %q, want v1.2.3", release.TagName)
	}
	if release.PublishedAt != "2026-12-01T12:00:00Z" {
		t.Errorf("PublishedAt = %q", release.PublishedAt)
	}
	if release.HTMLURL != "https://gitea.com/xkd/bbs/tags" {
		t.Errorf("HTMLURL = %q", release.HTMLURL)
	}
}

func TestFetchLatestUpdateFallsBackToVersionFile(t *testing.T) {
	mux := http.NewServeMux()
	mux.HandleFunc("/releases/latest", func(w http.ResponseWriter, _ *http.Request) { http.NotFound(w, nil) })
	mux.HandleFunc("/tags", func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`[]`))
	})
	mux.HandleFunc("/VERSION", func(w http.ResponseWriter, _ *http.Request) {
		_, _ = w.Write([]byte(" 0.9.13 \n"))
	})
	server := httptest.NewServer(mux)
	defer server.Close()

	release, err := fetchLatestUpdate(context.Background(), server.Client(), server.URL+"/releases/latest", server.URL+"/tags", server.URL+"/VERSION", "https://gitea.com/xkd/bbs")
	if err != nil {
		t.Fatalf("fetchLatestUpdate() error = %v", err)
	}
	if release.TagName != "0.9.13" {
		t.Errorf("TagName = %q, want 0.9.13", release.TagName)
	}
	if !strings.Contains(release.Body, "VERSION") {
		t.Errorf("Body = %q, want VERSION note", release.Body)
	}
}

func TestFetchLatestUpdateFailsWhenAllSourcesFail(t *testing.T) {
	mux := http.NewServeMux()
	mux.HandleFunc("/releases/latest", func(w http.ResponseWriter, _ *http.Request) { http.NotFound(w, nil) })
	mux.HandleFunc("/tags", func(w http.ResponseWriter, _ *http.Request) { http.NotFound(w, nil) })
	mux.HandleFunc("/VERSION", func(w http.ResponseWriter, _ *http.Request) { http.NotFound(w, nil) })
	server := httptest.NewServer(mux)
	defer server.Close()

	if _, err := fetchLatestUpdate(context.Background(), server.Client(), server.URL+"/releases/latest", server.URL+"/tags", server.URL+"/VERSION", "https://gitea.com/xkd/bbs"); err == nil {
		t.Fatal("fetchLatestUpdate() error = nil, want failure")
	}
}

func TestSetAppVersionTrimsAndIgnoresEmpty(t *testing.T) {
	original := appVersion
	t.Cleanup(func() { appVersion = original })

	SetAppVersion(" 1.2.3\n")
	if appVersion != "1.2.3" {
		t.Fatalf("appVersion = %q, want 1.2.3", appVersion)
	}
	// 站点版本还要同步给插件注册表，应用中心才能按真实版本判断兼容性。
	if got := plugin.HostVersion(); got != "1.2.3" {
		t.Fatalf("plugin.HostVersion = %q, want 1.2.3", got)
	}

	SetAppVersion("   ")
	if appVersion != "1.2.3" {
		t.Fatalf("empty SetAppVersion should keep previous value, got %q", appVersion)
	}
}
