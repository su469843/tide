package render

import (
	"strings"
	"testing"
)

func TestEmbedDirectMedia(t *testing.T) {
	r := New()
	video := r.HTML("[embed](https://cdn.example.com/clip.mp4)")
	if !strings.Contains(video, `<video`) || !strings.Contains(video, "clip.mp4") {
		t.Fatalf("direct video not rendered: %s", video)
	}
	audio := r.HTML("[embed](/uploads/202611/voice.mp3)")
	if !strings.Contains(audio, `<audio`) || !strings.Contains(audio, "voice.mp3") {
		t.Fatalf("direct audio not rendered: %s", audio)
	}
	if strings.Contains(audio, "下载音频") || strings.Contains(audio, "tide-media-download") {
		t.Fatalf("audio should not expose a download link: %s", audio)
	}
	page := r.HTML("[embed](https://example.com/article)")
	if strings.Contains(page, "iframe") || strings.Contains(page, "article") {
		t.Fatalf("unknown embed should be dropped: %s", page)
	}
}

func TestMusicShortcode(t *testing.T) {
	r := New()
	out := r.HTML("[music](qq:0039MnYb0qxYhV)")
	if !strings.Contains(out, `class="tide-media tide-media-music"`) ||
		!strings.Contains(out, `data-platform="qq"`) ||
		!strings.Contains(out, `data-id="0039MnYb0qxYhV"`) {
		t.Fatalf("music marker missing: %s", out)
	}
}

func TestMusicShortcodeRejectsInvalid(t *testing.T) {
	r := New()
	for _, src := range []string{
		"[music](spotify:abc)",
		"[music](qq:bad id)",
		"[music](qq:../etc/passwd)",
		"[music](qq:)",
	} {
		if out := r.HTML(src); strings.Contains(out, "tide-media-music") {
			t.Fatalf("invalid music %q should be dropped: %s", src, out)
		}
	}
}

func TestEmbedYouTube(t *testing.T) {
	r := New()
	out := r.HTML("[embed](https://www.youtube.com/watch?v=abc123)")
	if !strings.Contains(out, "youtube.com/embed/abc123") {
		t.Fatalf("youtube embed missing: %s", out)
	}
}

func TestTopTOC(t *testing.T) {
	r := New()
	out := r.Render("Intro\n\n[toc]\n\n## First\n\nBody\n\n### Child", Options{TopTOC: true})
	toc := strings.Index(out, `<details class="tide-toc"`)
	intro := strings.Index(out, "Intro")
	first := strings.Index(out, `<h2 id="first">`)
	if toc != 0 || intro < toc || first < toc {
		t.Fatalf("TOC should precede the article: %s", out)
	}
	if strings.Contains(out, tocToken) || strings.Count(out, `<details class="tide-toc"`) != 1 {
		t.Fatalf("TOC marker should be consumed exactly once: %s", out)
	}
	if !strings.Contains(out, `href="#first"`) || !strings.Contains(out, `href="#child"`) {
		t.Fatalf("TOC anchors missing: %s", out)
	}
}

func TestTOCStaysInlineByDefault(t *testing.T) {
	r := New()
	out := r.HTML("Intro\n\n[toc]\n\n## First")
	if strings.Index(out, "Intro") > strings.Index(out, `<details class="tide-toc"`) {
		t.Fatalf("default rendering should preserve marker position: %s", out)
	}
}

func TestImagesUseLazyLoading(t *testing.T) {
	r := New()
	out := r.HTML("![first](/uploads/202612/a.png)\n\n![second](https://cdn.example.com/b.jpg)")
	if strings.Count(out, `loading="lazy"`) != 2 || strings.Count(out, `decoding="async"`) != 2 {
		t.Fatalf("every image should load lazily and decode asynchronously: %s", out)
	}
	for _, want := range []string{`src="/uploads/202612/a.png"`, `alt="first"`, `src="https://cdn.example.com/b.jpg"`, `alt="second"`} {
		if !strings.Contains(out, want) {
			t.Fatalf("image attribute %q missing: %s", want, out)
		}
	}
}

func TestPlainTextStripsTOCMarker(t *testing.T) {
	cases := []string{
		"Intro\n\n[toc]\n\n## First\n\nBody",
		"[TOC]\nHello world",
		"Before [ToC] after",
	}
	for _, src := range cases {
		out := PlainText(src)
		lower := strings.ToLower(out)
		if strings.Contains(lower, "toc") {
			t.Fatalf("PlainText should strip [toc] marker, got %q for src %q", out, src)
		}
	}
	if out := PlainText("Intro\n\n[toc]\n\n## First\n\nBody"); !strings.Contains(out, "Intro") || !strings.Contains(out, "Body") {
		t.Fatalf("PlainText should keep real content, got %q", out)
	}
}

func TestTaskListCheckbox(t *testing.T) {
	r := New()
	out := r.HTML("- [x] done\n- [ ] todo")
	if strings.Count(out, `type="checkbox"`) != 2 {
		t.Fatalf("task list checkboxes missing: %s", out)
	}
	if !strings.Contains(out, "checked") {
		t.Fatalf("completed item should stay checked: %s", out)
	}
}

func TestUploadImageGetsResponsiveSrcset(t *testing.T) {
	r := New()
	out := r.HTML("![](/uploads/202612/abc.jpg)")
	if !strings.Contains(out, `srcset="/uploads/202612/abc.jpg?w=480 480w, /uploads/202612/abc.jpg?w=960 960w"`) {
		t.Fatalf("upload image should carry srcset: %s", out)
	}
	if !strings.Contains(out, `sizes="(max-width: 768px) 100vw, 760px"`) {
		t.Fatalf("upload image should carry sizes: %s", out)
	}
	if !strings.Contains(out, `loading="lazy"`) {
		t.Fatalf("upload image should stay lazy: %s", out)
	}
}

func TestExternalImageHasNoSrcset(t *testing.T) {
	r := New()
	out := r.HTML("![](https://cdn.example.com/a.jpg)")
	if strings.Contains(out, "srcset=") {
		t.Fatalf("external image should not get srcset: %s", out)
	}
}
