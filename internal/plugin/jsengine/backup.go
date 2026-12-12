package jsengine

import (
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"time"
)

const (
	backupsDirName = ".backups"
	maxBackups     = 3
	backupTimeForm = "20060102-150405"
)

var backupNamePattern = regexp.MustCompile(`^[a-z0-9][a-z0-9._-]*$`)

// Backup describes a retained copy of a previously installed plugin version.
type Backup struct {
	Name      string    `json:"name"`
	Version   string    `json:"version"`
	CreatedAt time.Time `json:"createdAt"`
}

func backupsRoot(root string) string { return filepath.Join(root, backupsDirName) }

// ListBackups returns retained backups for a plugin, newest first.
func ListBackups(root, id string) ([]Backup, error) {
	if !manifestIDPattern.MatchString(id) {
		return nil, errors.New("插件标识无效")
	}
	items, err := listBackupDirs(root, id)
	if err != nil {
		return nil, err
	}
	return items, nil
}

func listBackupDirs(root, id string) ([]Backup, error) {
	dir := filepath.Join(backupsRoot(root), id)
	entries, err := os.ReadDir(dir)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return []Backup{}, nil
		}
		return nil, err
	}
	items := make([]Backup, 0, len(entries))
	for _, entry := range entries {
		if !entry.IsDir() || !backupNamePattern.MatchString(entry.Name()) {
			continue
		}
		info, err := entry.Info()
		if err != nil {
			continue
		}
		version := "unknown"
		if m, err := LoadManifest(filepath.Join(dir, entry.Name(), manifestFileName)); err == nil {
			version = m.Version
		}
		items = append(items, Backup{Name: entry.Name(), Version: version, CreatedAt: info.ModTime()})
	}
	sort.Slice(items, func(i, j int) bool {
		if items[i].CreatedAt.Equal(items[j].CreatedAt) {
			return items[i].Name > items[j].Name
		}
		return items[i].CreatedAt.After(items[j].CreatedAt)
	})
	return items, nil
}

// createBackup copies the currently installed plugin directory into
// .backups/<id>/<version>-<timestamp> and prunes older copies.
func createBackup(root, id, pluginDir string) (Backup, error) {
	if !manifestIDPattern.MatchString(id) {
		return Backup{}, errors.New("插件标识无效")
	}
	version := "unknown"
	if m, err := LoadManifest(filepath.Join(pluginDir, manifestFileName)); err == nil {
		version = m.Version
	}
	name := safeVersionName(version) + "-" + time.Now().UTC().Format(backupTimeForm)
	dir := filepath.Join(backupsRoot(root), id)
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return Backup{}, err
	}
	dest := filepath.Join(dir, name)
	if _, err := os.Stat(dest); err == nil {
		name += "-" + strconv.FormatInt(time.Now().UnixNano(), 36)
		dest = filepath.Join(dir, name)
	}
	if err := copyDir(pluginDir, dest); err != nil {
		_ = os.RemoveAll(dest)
		return Backup{}, err
	}
	_ = pruneBackups(root, id)
	return Backup{Name: name, Version: version, CreatedAt: time.Now()}, nil
}

func pruneBackups(root, id string) error {
	items, err := listBackupDirs(root, id)
	if err != nil {
		return err
	}
	for i := maxBackups; i < len(items); i++ {
		_ = os.RemoveAll(filepath.Join(backupsRoot(root), id, items[i].Name))
	}
	return nil
}

// Rollback restores a retained backup over the live plugin directory. An empty
// name selects the newest backup. The backup itself is kept so the admin can
// switch between versions again.
func Rollback(root, id, name string) (*Plugin, error) {
	if !manifestIDPattern.MatchString(id) {
		return nil, errors.New("插件标识无效")
	}
	items, err := listBackupDirs(root, id)
	if err != nil {
		return nil, err
	}
	if len(items) == 0 {
		return nil, errors.New("没有可用的备份")
	}
	if name == "" {
		name = items[0].Name
	} else if !backupNamePattern.MatchString(name) {
		return nil, errors.New("备份名称无效")
	}
	found := false
	for _, item := range items {
		if item.Name == name {
			found = true
			break
		}
	}
	if !found {
		return nil, errors.New("备份不存在")
	}
	src := filepath.Join(backupsRoot(root), id, name)
	manifest, err := LoadManifest(filepath.Join(src, manifestFileName))
	if err != nil {
		return nil, fmt.Errorf("备份清单损坏: %w", err)
	}
	if manifest.ID != id {
		return nil, errors.New("备份与插件标识不匹配")
	}

	staging, err := os.MkdirTemp(root, ".restore-")
	if err != nil {
		return nil, err
	}
	committed := false
	defer func() {
		if !committed {
			_ = os.RemoveAll(staging)
		}
	}()
	if err := copyDir(src, staging); err != nil {
		return nil, err
	}
	restored, err := LoadDir(staging)
	if err != nil {
		return nil, err
	}

	final := filepath.Join(root, id)
	var trash string
	if _, statErr := os.Stat(final); statErr == nil {
		trash = final + ".old-" + strconv.FormatInt(time.Now().UnixNano(), 36)
		if err := os.Rename(final, trash); err != nil {
			return nil, err
		}
	}
	if err := os.Rename(staging, final); err != nil {
		if trash != "" {
			_ = os.Rename(trash, final)
		}
		return nil, err
	}
	committed = true
	if trash != "" {
		_ = os.RemoveAll(trash)
	}
	return restored, nil
}

func safeVersionName(version string) string {
	var b strings.Builder
	for _, r := range strings.ToLower(strings.TrimSpace(version)) {
		switch {
		case r >= 'a' && r <= 'z', r >= '0' && r <= '9', r == '.', r == '-', r == '_':
			b.WriteRune(r)
		default:
			b.WriteByte('-')
		}
	}
	out := strings.Trim(b.String(), ".-_")
	if len(out) > 40 {
		out = out[:40]
	}
	if out == "" {
		out = "unknown"
	}
	return out
}

func copyDir(src, dst string) error {
	return filepath.WalkDir(src, func(path string, entry os.DirEntry, walkErr error) error {
		if walkErr != nil {
			return walkErr
		}
		rel, err := filepath.Rel(src, path)
		if err != nil {
			return err
		}
		target := filepath.Join(dst, rel)
		if entry.IsDir() {
			return os.MkdirAll(target, 0o755)
		}
		info, err := entry.Info()
		if err != nil {
			return err
		}
		if info.Mode()&os.ModeSymlink != 0 || !info.Mode().IsRegular() {
			return fmt.Errorf("插件目录包含不支持的文件: %s", rel)
		}
		in, err := os.Open(path)
		if err != nil {
			return err
		}
		out, err := os.OpenFile(target, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0o644)
		if err != nil {
			_ = in.Close()
			return err
		}
		_, copyErr := io.Copy(out, in)
		closeErr := out.Close()
		_ = in.Close()
		if copyErr != nil {
			return copyErr
		}
		return closeErr
	})
}
