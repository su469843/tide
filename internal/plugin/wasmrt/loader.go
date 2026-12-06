package wasmrt

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"sort"
)

// DefaultDir is the on-disk location for runtime-installed plugins.
const DefaultDir = "data/plugins"

// LoadAll loads every plugin directory under root. Individual failures are
// collected so one broken plugin cannot prevent the rest from starting.
func LoadAll(ctx context.Context, rt *Runtime, root string) ([]*Plugin, []error) {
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
		p, loadErr := LoadDir(ctx, rt, filepath.Join(root, name))
		if loadErr != nil {
			errs = append(errs, fmt.Errorf("%s: %w", name, loadErr))
			continue
		}
		plugins = append(plugins, p)
	}
	return plugins, errs
}

// LoadDir loads and compiles a single plugin directory.
func LoadDir(ctx context.Context, rt *Runtime, dir string) (*Plugin, error) {
	if !rt.Available() {
		return nil, errors.New("WASM 运行时不可用")
	}
	manifest, module, err := ReadPluginDir(dir)
	if err != nil {
		return nil, err
	}
	compiled, err := rt.Compile(ctx, module)
	if err != nil {
		return nil, fmt.Errorf("模块编译失败: %w", err)
	}
	return New(rt, manifest, compiled), nil
}

// Install validates, compiles and persists a plugin under root/<id>. It does
// not register the plugin; the caller owns registry wiring so a failed
// install cannot leave a broken plugin half-registered.
func Install(ctx context.Context, rt *Runtime, root string, manifestBytes, module []byte) (*Plugin, error) {
	if !rt.Available() {
		return nil, errors.New("WASM 运行时不可用")
	}
	if len(module) == 0 {
		return nil, errors.New("插件模块为空")
	}
	if len(module) > maxModuleBytes {
		return nil, errors.New("插件模块过大")
	}
	manifest, err := ParseManifest(manifestBytes)
	if err != nil {
		return nil, err
	}
	compiled, err := rt.Compile(ctx, module)
	if err != nil {
		return nil, fmt.Errorf("模块编译失败: %w", err)
	}
	normalizedManifest, err := marshalManifest(manifest)
	if err != nil {
		return nil, err
	}
	dir := filepath.Join(root, manifest.ID)
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return nil, err
	}
	if err := writeFileAtomic(filepath.Join(dir, manifestFileName), normalizedManifest); err != nil {
		return nil, err
	}
	if err := writeFileAtomic(filepath.Join(dir, manifest.Entry), module); err != nil {
		return nil, err
	}
	return New(rt, manifest, compiled), nil
}

func marshalManifest(m Manifest) ([]byte, error) {
	return json.MarshalIndent(m, "", "  ")
}

func writeFileAtomic(path string, data []byte) error {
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
