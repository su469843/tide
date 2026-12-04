package api

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/hk0/tide/internal/config"
)

func TestServeSPAInstallPageWithoutDatabase(t *testing.T) {
	server := New(config.Default(), nil)
	recorder := httptest.NewRecorder()
	request := httptest.NewRequest(http.MethodGet, "http://example.test/install", nil)

	server.serveSPA(recorder, request)

	if recorder.Code != http.StatusOK {
		t.Fatalf("status = %d, want %d", recorder.Code, http.StatusOK)
	}
	if !strings.Contains(recorder.Body.String(), `<div id="root">`) {
		t.Fatal("install page should return the SPA shell")
	}
}

func TestServeSPAInjectsSEOOnHomepage(t *testing.T) {
	cfg := config.Default()
	cfg.SiteName = "SEO Test"
	cfg.Tagline = "Test discussions"
	server := New(cfg, nil)
	recorder := httptest.NewRecorder()
	request := httptest.NewRequest(http.MethodGet, "http://example.test/", nil)

	server.serveSPA(recorder, request)

	if recorder.Code != http.StatusOK {
		t.Fatalf("status = %d, want %d", recorder.Code, http.StatusOK)
	}
	body := recorder.Body.String()
	for _, expected := range []string{
		`<link rel="canonical" href="http://example.test/">`,
		`<meta property="og:title"`,
		`data-tide-seo-server`,
		`"name":"SEO Test"`,
	} {
		if !strings.Contains(body, expected) {
			t.Errorf("homepage response does not contain %q", expected)
		}
	}
}
