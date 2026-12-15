package jsengine

import (
	"strings"
	"testing"
)

func TestSanitizePageImageBlocks(t *testing.T) {
	body := `{"ok":true,"data":{"blocks":[` +
		`{"type":"image","src":"/uploads/202612/a.jpg"},` +
		`{"type":"image","src":"http://127.0.0.1/x.jpg"},` +
		`{"type":"image","src":"javascript:alert(1)"},` +
		`{"type":"image","src":"https://example.com/b.jpg","href":"http://bad"},` +
		`{"type":"text","text":"keep"}]}}`
	out := sanitizePageImageBlocks("/page", body)
	for _, banned := range []string{"127.0.0.1", "javascript:", `"http://bad"`} {
		if strings.Contains(out, banned) {
			t.Fatalf("expected %q removed, got %s", banned, out)
		}
	}
	for _, kept := range []string{"/uploads/202612/a.jpg", "https://example.com/b.jpg", "keep"} {
		if !strings.Contains(out, kept) {
			t.Fatalf("expected %q kept, got %s", kept, out)
		}
	}
}

func TestSanitizeSkipsNonPageRoutes(t *testing.T) {
	body := `{"data":{"blocks":[{"type":"image","src":"http://127.0.0.1/x.jpg"}]}}`
	if out := sanitizePageImageBlocks("/today", body); out != body {
		t.Fatalf("non-page route should be untouched")
	}
}

func TestSanitizeRendersMarkdownBlock(t *testing.T) {
	body := `{"data":{"blocks":[{"type":"markdown","text":"# 标题\n\n<script>alert(1)</script>\n\n**加粗**"}]}}`
	out := sanitizePageImageBlocks("/page", body)
	if strings.Contains(out, "<script") {
		t.Fatalf("script should be stripped: %s", out)
	}
	if !strings.Contains(out, "html") || !strings.Contains(out, "加粗") {
		t.Fatalf("markdown should be rendered to html: %s", out)
	}
}
