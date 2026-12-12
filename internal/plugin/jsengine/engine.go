package jsengine

import (
	"archive/zip"
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/dop251/goja"
)

// DefaultDir is the on-disk location for runtime-installed plugins.
const DefaultDir = "data/plugins"

// LoadAll loads every plugin directory under root, collecting individual
// failures so one broken plugin cannot block the rest.
func LoadAll(root string) ([]*Plugin, []error) {
	// 日志放在插件目录的同级位置：data/logs/plugins/<id>.log。
	// 不能放进 root 内部，否则会被 LoadAll 当成一个插件目录去扫描。
	SetLogDir(filepath.Join(filepath.Dir(root), "logs", "plugins"))
	entries, err := os.ReadDir(root)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return nil, nil
		}
		return nil, []error{err}
	}
	names := make([]string, 0, len(entries))
	for _, entry := range entries {
		// Skip bookkeeping directories such as .backups and .staging-*. They
		// are managed by the installer and never contain loadable plugins.
		if entry.IsDir() && !strings.HasPrefix(entry.Name(), ".") {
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
// persists manifest.json and assets under root/<id>. Validation and compilation
// happen before any file is written; the payload is staged in a temp directory
// and swapped in with a rename so a failed install never leaves a half-written
// plugin behind or corrupts the currently running copy.
func InstallZip(root string, data []byte) (*Plugin, error) {
	p, _, err := InstallZipWithInfo(root, data)
	return p, err
}

// InstallInfo describes what an install replaced. It lets the API layer emit
// plugin.install vs plugin.upgrade audit entries and tell admins which backup
// can restore the previous version.
type InstallInfo struct {
	Replaced        bool
	PreviousVersion string
	Backup          string
}

// InstallZipWithInfo is InstallZip plus details about the replaced version.
func InstallZipWithInfo(root string, data []byte) (*Plugin, InstallInfo, error) {
	var info InstallInfo
	pkg, err := readZipPackage(data)
	if err != nil {
		return nil, info, err
	}
	manifest := pkg.manifest
	prog, err := goja.Compile(manifest.Entry, string(pkg.entry), false)
	if err != nil {
		return nil, info, fmt.Errorf("脚本编译失败: %w", err)
	}

	if err := os.MkdirAll(root, 0o755); err != nil {
		return nil, info, err
	}
	staging, err := os.MkdirTemp(root, ".staging-")
	if err != nil {
		return nil, info, err
	}
	committed := false
	defer func() {
		if !committed {
			_ = os.RemoveAll(staging)
		}
	}()

	for name, content := range pkg.files {
		path := filepath.Join(staging, filepath.FromSlash(name))
		if !strings.HasPrefix(path, staging+string(os.PathSeparator)) {
			return nil, info, errors.New("插件包包含非法路径")
		}
		if err := writeFileAtomic(path, content); err != nil {
			return nil, info, err
		}
	}
	normalized, err := json.MarshalIndent(manifest, "", "  ")
	if err != nil {
		return nil, info, err
	}
	if err := writeFileAtomic(filepath.Join(staging, manifestFileName), normalized); err != nil {
		return nil, info, err
	}

	final := filepath.Join(root, manifest.ID)
	var trash string
	if _, statErr := os.Stat(final); statErr == nil {
		info.Replaced = true
		if current, mErr := LoadManifest(filepath.Join(final, manifestFileName)); mErr == nil {
			info.PreviousVersion = current.Version
		}
		backup, bErr := createBackup(root, manifest.ID, final)
		if bErr != nil {
			return nil, info, bErr
		}
		info.Backup = backup.Name
		trash = final + ".old-" + strconv.FormatInt(time.Now().UnixNano(), 36)
		if err := os.Rename(final, trash); err != nil {
			return nil, info, err
		}
	}
	if err := os.Rename(staging, final); err != nil {
		if trash != "" {
			_ = os.Rename(trash, final)
		}
		return nil, info, err
	}
	committed = true
	if trash != "" {
		_ = os.RemoveAll(trash)
	}
	return New(manifest, prog), info, nil
}

type zipPackage struct {
	files    map[string][]byte
	manifest Manifest
	entry    []byte
}

// readZipPackage validates archive structure, manifest, and entry script in
// memory. It never touches the filesystem, so the admin inspect endpoint can
// reuse exactly the same checks as install.
func readZipPackage(data []byte) (*zipPackage, error) {
	files, err := readZipFiles(data)
	if err != nil {
		return nil, err
	}
	raw, ok := files[manifestFileName]
	if !ok {
		return nil, errors.New("插件包缺少 manifest.json")
	}
	manifest, err := ParseManifest(raw)
	if err != nil {
		return nil, err
	}
	entry, ok := files[manifest.Entry]
	if !ok {
		return nil, fmt.Errorf("插件包缺少入口脚本 %s", manifest.Entry)
	}
	return &zipPackage{files: files, manifest: manifest, entry: entry}, nil
}

// readZipFiles unpacks an archive into memory with the same size, count, and
// path-traversal guards used by install.
func readZipFiles(data []byte) (map[string][]byte, error) {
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
	return files, nil
}

// SHA256Hex returns the lowercase hex SHA-256 digest of data. It lets the
// install path verify an uploaded package against a previously published hash.
func SHA256Hex(data []byte) string {
	sum := sha256.Sum256(data)
	return hex.EncodeToString(sum[:])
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
