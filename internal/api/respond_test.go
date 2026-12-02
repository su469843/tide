package api

import (
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestWriteJSONDefaultsToNoStore(t *testing.T) {
	rec := httptest.NewRecorder()
	writeJSON(rec, http.StatusOK, map[string]any{"ok": true})

	if got := rec.Header().Get("Cache-Control"); got != "no-store" {
		t.Fatalf("Cache-Control = %q, want no-store", got)
	}
}

func TestWriteJSONKeepsExplicitCachePolicy(t *testing.T) {
	rec := httptest.NewRecorder()
	rec.Header().Set("Cache-Control", "private, max-age=60")
	writeJSON(rec, http.StatusOK, map[string]any{"ok": true})

	if got := rec.Header().Get("Cache-Control"); got != "private, max-age=60" {
		t.Fatalf("Cache-Control = %q, want explicit policy", got)
	}
}
