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
		// 示例主题是主题市场的门面，必须带预览图；清单声明与实际文件要一致。
		if def.PreviewURL == "" {
			t.Errorf("%s: 缺少预览图（theme.json 的 preview 字段）", def.ID)
			continue
		}
		preview := filepath.Join(root, entry.Name(), filepath.FromSlash(def.Preview))
		info, statErr := os.Stat(preview)
		if statErr != nil {
			t.Errorf("%s: 预览图不存在: %v", def.ID, statErr)
			continue
		}
		if info.Size() > maxPreviewBytes {
			t.Errorf("%s: 预览图 %d 字节，超过 512KB", def.ID, info.Size())
		}
	}
	if seen == 0 {
		t.Fatal("examples/themes 下没有主题包")
	}
}
