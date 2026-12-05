package api

import (
	"testing"

	"github.com/hk0/tide/internal/plugin/contentreview"
)

func TestContentReviewDefaultsOnAndCanBeDisabled(t *testing.T) {
	server, _, _ := newTestServer(t)
	if !server.plugins.Enabled(contentreview.ID) {
		t.Fatal("content review should default to enabled when no setting exists")
	}
	if err := server.plugins.SetEnabled(contentreview.ID, false); err != nil {
		t.Fatalf("disable content review: %v", err)
	}
	if server.plugins.Enabled(contentreview.ID) {
		t.Fatal("content review should be disabled after explicit toggle")
	}
	if err := server.plugins.SetEnabled(contentreview.ID, true); err != nil {
		t.Fatalf("enable content review: %v", err)
	}
	if !server.plugins.Enabled(contentreview.ID) {
		t.Fatal("content review should be enabled after explicit toggle")
	}
}
