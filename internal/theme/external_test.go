package theme_test

import (
	"archive/zip"
	"bytes"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/hk0/tide/internal/theme"
)

func resetExternal(t *testing.T) {
	t.Helper()
	t.Cleanup(func() { _ = theme.LoadExternal("") })
}

func writeTheme(t *testing.T, dir, id, manifest, css string) {
	t.Helper()
	target := filepath.Join(dir, id)
	if err := os.MkdirAll(target, 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(target, "theme.json"), []byte(manifest), 0o644); err != nil {
		t.Fatal(err)
	}
	if css != "" {
		if err := os.WriteFile(filepath.Join(target, "theme.css"), []byte(css), 0o644); err != nil {
			t.Fatal(err)
		}
	}
}

const auroraManifest = `{
  "schemaVersion": 1,
  "id": "aurora",
  "name": "极光",
  "version": "1.0.0",
  "author": "tester",
  "description": "低饱和极光配色",
  "radius": "0.9rem",
  "tokens": {
    "light": {"background": "#f7fbff", "primary": "#3a6ea5"},
    "dark": {"background": "#0c1220"}
  },
  "css": "theme.css"
}`

func TestExternalThemeLoadsWithFallback(t *testing.T) {
	resetExternal(t)
	dir := t.TempDir()
	writeTheme(t, dir, "aurora", auroraManifest, ".aurora{color:var(--foreground)}")

	if err := theme.LoadExternal(dir); err != nil {
		t.Fatalf("LoadExternal: %v", err)
	}
	definition, ok := theme.Lookup("Aurora")
	if !ok {
		t.Fatal("aurora theme not loaded")
	}
	if definition.Source != theme.SourceExternal || definition.Name != "极光" || definition.Author != "tester" {
		t.Fatalf("metadata = %+v", definition)
	}
	if definition.Light["background"] != "#f7fbff" || definition.Light["primary"] != "#3a6ea5" {
		t.Fatalf("light overrides not applied: %+v", definition.Light)
	}
	if definition.Light["foreground"] != "#000000" {
		t.Fatalf("missing token should fall back to Tide: %q", definition.Light["foreground"])
	}
	if definition.Dark["background"] != "#0c1220" || definition.Dark["foreground"] != "#ffffff" {
		t.Fatalf("dark tokens = %+v", definition.Dark)
	}
	if definition.Defaults["radius"] != "0.9rem" {
		t.Fatalf("radius = %#v", definition.Defaults["radius"])
	}
	if !strings.Contains(definition.CSS, ".aurora") {
		t.Fatalf("css not loaded: %q", definition.CSS)
	}

	catalog := theme.Catalog()
	if last := catalog[len(catalog)-1]; last.ID != "aurora" {
		t.Fatalf("catalog tail = %q", last.ID)
	}
	if config := theme.Config("aurora", map[string]any{"radius": "1rem"}); config["radius"] != "1rem" {
		t.Fatalf("external config radius = %#v", config["radius"])
	}
}

func TestExternalThemeSanitizesTokens(t *testing.T) {
	resetExternal(t)
	dir := t.TempDir()
	writeTheme(t, dir, "sane", `{
      "id": "sane", "name": "安全测试",
      "tokens": {"light": {
        "background": "red;}</style>",
        "primary": "#123456",
        "card": "url(http://evil.example/x)",
        "evil-token": "#fff"
      }}
    }`, "")

	if err := theme.LoadExternal(dir); err != nil {
		t.Fatalf("LoadExternal: %v", err)
	}
	definition, ok := theme.Lookup("sane")
	if !ok {
		t.Fatal("sane theme not loaded")
	}
	if definition.Light["background"] != "#ffffff" {
		t.Fatalf("unsafe value not rejected: %q", definition.Light["background"])
	}
	if definition.Light["primary"] != "#123456" {
		t.Fatalf("valid value dropped: %q", definition.Light["primary"])
	}
	if definition.Light["card"] != "#ffffff" {
		t.Fatalf("url() value not rejected: %q", definition.Light["card"])
	}
	if _, exists := definition.Light["evil-token"]; exists {
		t.Fatal("unknown token leaked into definition")
	}
}

func TestExternalThemeRejectsInvalidPackages(t *testing.T) {
	cases := []struct {
		name     string
		manifest string
		css      string
		id       string
	}{
		{name: "bad-id", manifest: `{"id":"x","name":"x"}`, id: "x"},
		{name: "builtin-id", manifest: `{"id":"tide","name":"x"}`, id: "tide"},
		{name: "no-name", manifest: `{"id":"okid","name":""}`, id: "okid"},
		{name: "unsafe-css", manifest: `{"id":"cssid","name":"x","css":"theme.css"}`, css: "@import url(http://evil.example/x.css);", id: "cssid"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			resetExternal(t)
			dir := t.TempDir()
			writeTheme(t, dir, tc.name, tc.manifest, tc.css)
			if err := theme.LoadExternal(dir); err == nil {
				t.Fatal("expected validation error")
			}
			if definition, ok := theme.Lookup(tc.id); ok && definition.Source == theme.SourceExternal {
				t.Fatalf("invalid theme %q should not be registered externally", tc.id)
			}
		})
	}
}

func TestInstallZipWithRootFolder(t *testing.T) {
	resetExternal(t)
	root := t.TempDir()
	data := makeZip(t, map[string]string{
		"aurora/theme.json": auroraManifest,
		"aurora/theme.css":  ".aurora{color:var(--primary)}",
	})

	definition, err := theme.InstallZip(root, data)
	if err != nil {
		t.Fatalf("InstallZip: %v", err)
	}
	if definition.ID != "aurora" {
		t.Fatalf("installed id = %q", definition.ID)
	}
	if _, err := os.Stat(filepath.Join(root, "aurora", "theme.json")); err != nil {
		t.Fatalf("theme.json not written: %v", err)
	}
	if theme.ExternalDir() != root {
		t.Fatalf("external dir = %q", theme.ExternalDir())
	}
	if _, ok := theme.Lookup("aurora"); !ok {
		t.Fatal("installed theme not registered")
	}
}

func TestInstallZipRejectsTraversal(t *testing.T) {
	resetExternal(t)
	root := t.TempDir()
	data := makeZip(t, map[string]string{
		"theme.json":    `{"id":"evil","name":"x"}`,
		"../escape.txt": "owned",
	})

	if _, err := theme.InstallZip(root, data); err == nil || !strings.Contains(err.Error(), "非法路径") {
		t.Fatalf("traversal install err = %v", err)
	}
	if _, err := os.Stat(filepath.Join(filepath.Dir(root), "escape.txt")); err == nil {
		t.Fatal("zip traversal wrote outside target")
	}
}

func TestReloadExternalPicksUpNewDir(t *testing.T) {
	resetExternal(t)
	dir := t.TempDir()
	if err := theme.LoadExternal(dir); err != nil {
		t.Fatalf("LoadExternal empty: %v", err)
	}
	if _, ok := theme.Lookup("late"); ok {
		t.Fatal("unexpected theme before writing")
	}
	writeTheme(t, dir, "late", `{"id":"late","name":"后置"}`, "")
	if err := theme.ReloadExternal(); err != nil {
		t.Fatalf("ReloadExternal: %v", err)
	}
	if _, ok := theme.Lookup("late"); !ok {
		t.Fatal("theme added after startup not reloaded")
	}
}

func makeZip(t *testing.T, files map[string]string) []byte {
	t.Helper()
	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	for name, content := range files {
		writer, err := zw.Create(name)
		if err != nil {
			t.Fatal(err)
		}
		if _, err := writer.Write([]byte(content)); err != nil {
			t.Fatal(err)
		}
	}
	if err := zw.Close(); err != nil {
		t.Fatal(err)
	}
	return buf.Bytes()
}

func TestInstallThemeWithPreview(t *testing.T) {
	resetExternal(t)
	root := t.TempDir()
	png := "\x89PNG\r\n\x1a\n" + strings.Repeat("pixel", 32)
	data := makeZip(t, map[string]string{
		"theme.json":         `{"id":"shot","name":"带预览图","preview":"assets/preview.png"}`,
		"assets/preview.png": png,
	})

	definition, err := theme.InstallZip(root, data)
	if err != nil {
		t.Fatalf("InstallZip: %v", err)
	}
	if definition.PreviewURL != "/api/themes/shot/preview" {
		t.Fatalf("PreviewURL = %q", definition.PreviewURL)
	}
	if _, err := os.Stat(filepath.Join(root, "shot", "assets", "preview.png")); err != nil {
		t.Fatalf("preview not written: %v", err)
	}
	if dir, ok := theme.PackagePath("shot"); !ok || dir == "" {
		t.Fatal("PackagePath missing for installed theme")
	}

	if err := theme.Remove("shot"); err != nil {
		t.Fatalf("Remove: %v", err)
	}
	if _, ok := theme.Lookup("shot"); ok {
		t.Fatal("theme still visible after removal")
	}
}

func TestThemePreviewRejectsInvalidPackage(t *testing.T) {
	resetExternal(t)
	cases := []struct {
		name  string
		files map[string]string
		want  string
	}{
		{
			name:  "伪装成图片的脚本",
			files: map[string]string{"theme.json": `{"id":"fake","name":"x","preview":"p.png"}`, "p.png": "<script>alert(1)</script>"},
			want:  "不是有效的",
		},
		{
			name:  "不支持的扩展名",
			files: map[string]string{"theme.json": `{"id":"svg","name":"x","preview":"p.svg"}`, "p.svg": "<svg/>"},
			want:  "仅支持",
		},
		{
			name:  "声明了却不存在的预览图",
			files: map[string]string{"theme.json": `{"id":"missing","name":"x","preview":"p.png"}`},
			want:  "读取预览图失败",
		},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			_, err := theme.InstallZip(t.TempDir(), makeZip(t, tc.files))
			if err == nil || !strings.Contains(err.Error(), tc.want) {
				t.Fatalf("err = %v, want contains %q", err, tc.want)
			}
		})
	}
}

func TestBuiltinThemeCannotBeRemoved(t *testing.T) {
	resetExternal(t)
	if err := theme.Remove(theme.DefaultID); err == nil {
		t.Fatal("builtin theme removal should fail")
	}
}
