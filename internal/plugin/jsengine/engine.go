package jsengine

import (
	"archive/zip"
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"sort"
	"strings"

	"github.com/dop251/goja"
)

// DefaultDir is the on-disk location for runtime-installed plugins.
const DefaultDir = "data/plugins"

// LoadAll loads every plugin directory under root, collecting individual
// failures so one broken plugin cannot block the rest.
func LoadAll(root string) ([]*Plugin, []error) {
	entries, err := os.ReadDir(root)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return nil, nil
		}
		return nil, []error{err}
	}
	names := make([]string, 0, len(entries))
	for _, entry := range entries {
		if entry.IsDir() {
			names = append(names, entry.Name())
		}
	}
	sort.Strings(names)
	plugins := make([]*Plugin, 0, len(names))
	var errs []error
	for _, name := range names {
		p, loadErr := LoadDir(filepath.Join(root, name))
		if loadErr != nil {
			errs = append(errs, fmt.Errorf("%s: %w", name, loadErr))
			continue
		}
		plugins = append(plugins, p)
	}
	return plugins, errs
}

// LoadDir loads and compiles a single plugin directory.
func LoadDir(dir string) (*Plugin, error) {
	manifest, src, err := ReadPluginDir(dir)
	if err != nil {
		return nil, err
	}
	prog, err := goja.Compile(manifest.Entry, string(src), false)
	if err != nil {
		return nil, fmt.Errorf("脚本编译失败: %w", err)
	}
	return New(manifest, prog), nil
}

// InstallZip validates a single ZIP package, compiles the entry script, then
// persists manifest.json and assets under root/<id>. Any validation failure
// happens before files are written, so a bad package never touches the disk.
func InstallZip(root string, data []byte) (*Plugin, error) {
	if len(data) == 0 {
		return nil, errors.New("插件包为空")
	}
	if len(data) > maxZipBytes {
		return nil, errors.New("插件包过大")
	}
	zr, err := zip.NewReader(bytes.NewReader(data), int64(len(data)))
	if err != nil {
		return nil, errors.New("插件包不是有效的 zip")
	}
	files := make(map[string][]byte)
	var total int64
	count := 0
	for _, f := range zr.File {
		if f.FileInfo().IsDir() {
			continue
		}
		name := filepath.ToSlash(f.Name)
		if !safeZipPath(name) {
			return nil, errors.New("插件包包含非法路径")
		}
		count++
		if count > maxZipFiles {
			return nil, errors.New("插件包文件过多")
		}
		rc, err := f.Open()
		if err != nil {
			return nil, errors.New("读取插件包失败")
		}
		content, err := io.ReadAll(io.LimitReader(rc, maxZipTotal+1))
		_ = rc.Close()
		if err != nil {
			return nil, errors.New("读取插件包失败")
		}
		total += int64(len(content))
		if total > maxZipTotal {
			return nil, errors.New("插件包解压后过大")
		}
		files[name] = content
	}
	raw, ok := files[manifestFileName]
	if !ok {
		return nil, errors.New("插件包缺少 manifest.json")
	}
	manifest, err := ParseManifest(raw)
	if err != nil {
		return nil, err
	}
	src, ok := files[manifest.Entry]
	if !ok {
		return nil, fmt.Errorf("插件包缺少入口脚本 %s", manifest.Entry)
	}
	prog, err := goja.Compile(manifest.Entry, string(src), false)
	if err != nil {
		return nil, fmt.Errorf("脚本编译失败: %w", err)
	}
	dir := filepath.Join(root, manifest.ID)
	for name, content := range files {
		path := filepath.Join(dir, filepath.FromSlash(name))
		if !strings.HasPrefix(path, dir+string(os.PathSeparator)) {
			return nil, errors.New("插件包包含非法路径")
		}
		if err := writeFileAtomic(path, content); err != nil {
			return nil, err
		}
	}
	normalized, err := json.MarshalIndent(manifest, "", "  ")
	if err != nil {
		return nil, err
	}
	if err := writeFileAtomic(filepath.Join(dir, manifestFileName), normalized); err != nil {
		return nil, err
	}
	return New(manifest, prog), nil
}

func safeZipPath(name string) bool {
	if name == "" || strings.HasPrefix(name, "/") || strings.Contains(name, "\\") {
		return false
	}
	for _, part := range strings.Split(name, "/") {
		if part == "" || part == "." || part == ".." {
			return false
		}
	}
	return true
}

func writeFileAtomic(path string, data []byte) error {
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		return err
	}
	tmp, err := os.CreateTemp(filepath.Dir(path), ".tmp-*")
	if err != nil {
		return err
	}
	name := tmp.Name()
	defer func() { _ = os.Remove(name) }()
	if _, err := tmp.Write(data); err != nil {
		_ = tmp.Close()
		return err
	}
	if err := tmp.Close(); err != nil {
		return err
	}
	return os.Rename(name, path)
}
