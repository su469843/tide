package appcenter

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/hk0/tide/internal/plugin"
)

func TestFetchHubPointer(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"hubUrl":"https://apps.example.com/"}`))
	}))
	defer server.Close()

	hub, err := fetchHubPointer(server.Client(), server.URL)
	if err != nil {
		t.Fatal(err)
	}
	if hub != "https://apps.example.com" {
		t.Fatalf("hub = %q", hub)
	}
}

func TestFetchHubPointerRejectsInvalidValues(t *testing.T) {
	for _, body := range []string{`{"hubUrl":"http://apps.example.com"}`, `{"hubUrl":""}`, `not-json`} {
		server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			_, _ = w.Write([]byte(body))
		}))
		_, err := fetchHubPointer(server.Client(), server.URL)
		server.Close()
		if err == nil {
			t.Fatalf("expected pointer error for %q", body)
		}
	}
}

func TestResolveHubPreservesCustomAndCachedEndpoints(t *testing.T) {
	svc := &service{}
	custom := plugin.Config{ConfigMode: ModeClient, ConfigHubURL: "https://custom.example.com"}
	if hub := svc.resolveHub(nil, custom); hub != "https://custom.example.com" {
		t.Fatalf("custom hub = %q", hub)
	}

	hubSettings := plugin.Config{ConfigMode: ModeHub, ConfigHubURL: defaultHubURL}
	if hub := svc.resolveHub(nil, hubSettings); hub != defaultHubURL {
		t.Fatalf("official hub = %q", hub)
	}

	svc.discoveredHub = "https://cached.example.com"
	svc.discoveryNext = time.Now().Add(time.Hour)
	if hub := svc.resolveHub(nil, plugin.Config{ConfigMode: ModeClient, ConfigHubURL: defaultHubURL}); hub != "https://cached.example.com" {
		t.Fatalf("cached hub = %q", hub)
	}
}
