package theme

import (
	"os"
	"path/filepath"
	"testing"
)

// TestExampleThemesValid 保证 examples/themes 下的主题包都能被运行时加载，
// 避免发布示例主题后才在后台发现清单或令牌非法。
func TestExampleThemesValid(t *testing.T) {
	root := filepath.Join("..", "..", "examples", "themes")
	entries, err := os.ReadDir(root)
	if err != nil {
		t.Fatalf("read examples: %v", err)
	}
	required := []string{"background", "foreground", "primary", "primary-foreground", "border"}
	seen := 0
	for _, entry := range entries {
		if !entry.IsDir() {
			continue
		}
		seen++
		def, err := loadThemeDir(filepath.Join(root, entry.Name()))
		if err != nil {
			t.Errorf("%s: %v", entry.Name(), err)
			continue
		}
		if def.ID != entry.Name() {
			t.Errorf("%s: id = %q，目录名需与 id 一致", entry.Name(), def.ID)
		}
		for _, mode := range []struct {
			name   string
			tokens Tokens
		}{{"light", def.Light}, {"dark", def.Dark}} {
			for _, key := range required {
				if mode.tokens[key] == "" {
					t.Errorf("%s/%s: 缺少令牌 %s", def.ID, mode.name, key)
				}
			}
		}
	}
	if seen == 0 {
		t.Fatal("examples/themes 下没有主题包")
	}
}
