// Package backup 实现站内后台的备份、下载与「重启生效」式恢复。
//
// 备份目录结构：
//
//	data/backups/tide-20260101-120000/
//	    tide.db          SQLite VACUUM INTO 生成的一致性快照
//	    uploads.tar.gz   data/uploads（排除 .thumbs）
//	    manifest.json    版本、时间、大小、sha256 等元信息
//
// 恢复不会在线替换正在使用的数据库，而是落到 data/restore/pending.db，
// 由 main 在下次启动、打开数据库之前应用。
package backup

import (
	"archive/tar"
	"archive/zip"
	"compress/gzip"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"os"
	"path"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"time"

	"gorm.io/gorm"

	_ "github.com/glebarez/sqlite" // 注册 sqlite 驱动，用于校验备份库
	"github.com/hk0/tide/internal/config"
)

// Keep 是自动保留的最近备份份数。
const Keep = 10

// ErrUnsupported 表示当前数据库驱动不支持在线备份/恢复。
var ErrUnsupported = errors.New("当前数据库类型不支持站内备份")

// ErrInvalidName 表示备份目录名非法（路径穿越或格式不符）。
var ErrInvalidName = errors.New("备份名称不合法")

// ErrNotFound 表示备份不存在。
var ErrNotFound = errors.New("备份不存在")

// ErrInvalidDatabase 表示备份中的数据库文件损坏或不是 SQLite。
var ErrInvalidDatabase = errors.New("备份中的数据库文件无效")

var namePattern = regexp.MustCompile(`^tide-\d{8}-\d{6}(-\d+)?$`)

// FileInfo 描述备份内的单个文件。
type FileInfo struct {
	Name   string `json:"name"`
	Size   int64  `json:"size"`
	SHA256 string `json:"sha256"`
}

// Manifest 保存在每个备份目录的 manifest.json 中。
type Manifest struct {
	Name            string    `json:"name"`
	Version         string    `json:"version"`
	CreatedAt       time.Time `json:"createdAt"`
	Database        FileInfo  `json:"database"`
	Uploads         FileInfo  `json:"uploads"`
	UploadsIncluded bool      `json:"uploadsIncluded"`
	UploadFiles     int       `json:"uploadFiles"`
	Tables          int       `json:"tables,omitempty"`
}

// Entry 是列表接口返回的一项。
type Entry struct {
	Name            string    `json:"name"`
	CreatedAt       time.Time `json:"createdAt"`
	Size            int64     `json:"size"`
	UploadsIncluded bool      `json:"uploadsIncluded"`
	Version         string    `json:"version"`
}

// Pending 记录一次等待重启应用的恢复任务。
type Pending struct {
	Source       string    `json:"source"`
	CreatedAt    time.Time `json:"createdAt"`
	DatabaseSize int64     `json:"databaseSize"`
}

// Root 返回备份根目录。
func Root(dataDir string) string { return filepath.Join(dataDir, "backups") }

// RestoreDir 返回恢复暂存目录。
func RestoreDir(dataDir string) string { return filepath.Join(dataDir, "restore") }

// Create 生成一份新备份，保留份数取默认的 Keep。仅支持 SQLite，其它驱动返回 ErrUnsupported。
func Create(db *gorm.DB, dataDir, version string) (Manifest, error) {
	return CreateWithKeep(db, dataDir, version, Keep)
}

// CreateWithKeep 生成一份新备份并按 keep 清理旧备份。keep <= 0 时回落到默认值。
func CreateWithKeep(db *gorm.DB, dataDir, version string, keep int) (Manifest, error) {
	if keep <= 0 {
		keep = Keep
	}
	var m Manifest
	if db == nil || db.Dialector == nil || db.Dialector.Name() != "sqlite" {
		return m, ErrUnsupported
	}
	root := Root(dataDir)
	if err := os.MkdirAll(root, 0o755); err != nil {
		return m, err
	}
	// 先在隐藏临时目录写入，完成后原子改名，避免列表/清理看到半成品。
	tmp, err := os.MkdirTemp(root, ".tmp-"+time.Now().Format("20060102-150405")+"-")
	if err != nil {
		return m, err
	}
	cleanup := true
	defer func() {
		if cleanup {
			_ = os.RemoveAll(tmp)
		}
	}()

	dbPath := filepath.Join(tmp, "tide.db")
	if err := vacuumInto(db, dbPath); err != nil {
		return m, err
	}
	dbInfo, err := fileInfo("tide.db", dbPath)
	if err != nil {
		return m, err
	}

	upInfo, files, included, err := writeUploadsTar(filepath.Join(dataDir, "uploads"), filepath.Join(tmp, "uploads.tar.gz"))
	if err != nil {
		return m, err
	}

	name := uniqueName(root, time.Now())
	m = Manifest{
		Name:            name,
		Version:         version,
		CreatedAt:       time.Now(),
		Database:        dbInfo,
		Uploads:         upInfo,
		UploadsIncluded: included,
		UploadFiles:     files,
		Tables:          tableCount(db),
	}
	raw, err := json.MarshalIndent(m, "", "  ")
	if err != nil {
		return m, err
	}
	if err := os.WriteFile(filepath.Join(tmp, "manifest.json"), raw, 0o644); err != nil {
		return m, err
	}

	final := filepath.Join(root, name)
	if err := os.Rename(tmp, final); err != nil {
		return m, err
	}
	cleanup = false
	// 创建成功后再清理旧备份；正在写入的临时目录前缀为 "."，不会被选中。
	prune(root, keep)
	return m, nil
}

// List 返回全部有效备份，按名称（时间）倒序。
func List(dataDir string) ([]Entry, error) {
	root := Root(dataDir)
	dirents, err := os.ReadDir(root)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return []Entry{}, nil
		}
		return nil, err
	}
	entries := make([]Entry, 0, len(dirents))
	for _, de := range dirents {
		if !de.IsDir() || !namePattern.MatchString(de.Name()) {
			continue
		}
		m, err := readManifest(filepath.Join(root, de.Name()))
		if err != nil {
			continue
		}
		entries = append(entries, Entry{
			Name:            de.Name(),
			CreatedAt:       m.CreatedAt,
			Size:            m.Database.Size + m.Uploads.Size,
			UploadsIncluded: m.UploadsIncluded,
			Version:         m.Version,
		})
	}
	sort.Slice(entries, func(i, j int) bool { return entries[i].Name > entries[j].Name })
	return entries, nil
}

// Resolve 校验备份名并返回其目录。仅接受列表中的安全名字。
func Resolve(dataDir, name string) (string, error) {
	if !namePattern.MatchString(name) || name != filepath.Base(name) || strings.ContainsAny(name, `/\`) {
		return "", ErrInvalidName
	}
	dir := filepath.Join(Root(dataDir), name)
	// 二次确认目录确实位于备份根内，防符号链接/异常路径。
	absRoot, err := filepath.Abs(Root(dataDir))
	if err != nil {
		return "", err
	}
	absDir, err := filepath.Abs(dir)
	if err != nil {
		return "", err
	}
	if filepath.Dir(absDir) != absRoot {
		return "", ErrInvalidName
	}
	info, err := os.Stat(dir)
	if err != nil || !info.IsDir() {
		return "", ErrNotFound
	}
	if _, err := os.Stat(filepath.Join(dir, "manifest.json")); err != nil {
		return "", ErrNotFound
	}
	return dir, nil
}

// Delete 删除指定备份目录。
func Delete(dataDir, name string) error {
	dir, err := Resolve(dataDir, name)
	if err != nil {
		return err
	}
	return os.RemoveAll(dir)
}

// ArchiveZip 把备份目录打包写入 w，供下载。
func ArchiveZip(dir string, w io.Writer) error {
	zw := zip.NewWriter(w)
	err := filepath.Walk(dir, func(p string, info os.FileInfo, walkErr error) error {
		if walkErr != nil {
			return walkErr
		}
		rel, err := filepath.Rel(dir, p)
		if err != nil {
			return err
		}
		if rel == "." {
			return nil
		}
		rel = filepath.ToSlash(rel)
		if info.IsDir() {
			_, err := zw.Create(rel + "/")
			return err
		}
		hdr, err := zip.FileInfoHeader(info)
		if err != nil {
			return err
		}
		hdr.Name = rel
		hdr.Method = zip.Deflate
		dst, err := zw.CreateHeader(hdr)
		if err != nil {
			return err
		}
		src, err := os.Open(p)
		if err != nil {
			return err
		}
		_, copyErr := io.Copy(dst, src)
		_ = src.Close()
		return copyErr
	})
	if err != nil {
		_ = zw.Close()
		return err
	}
	return zw.Close()
}

// Restore 校验备份数据库并写入 pending，返回 true 表示需要重启生效。
func Restore(dataDir, name string) (Pending, error) {
	var p Pending
	dir, err := Resolve(dataDir, name)
	if err != nil {
		return p, err
	}
	src := filepath.Join(dir, "tide.db")
	if err := validateSQLite(src); err != nil {
		return p, err
	}
	info, err := os.Stat(src)
	if err != nil {
		return p, err
	}

	rdir := RestoreDir(dataDir)
	if err := os.MkdirAll(rdir, 0o755); err != nil {
		return p, err
	}
	marker := filepath.Join(rdir, "pending.json")
	if _, err := os.Stat(marker); err == nil {
		log.Printf("备份恢复：覆盖此前未应用的恢复任务 %s", marker)
	}
	tmp := filepath.Join(rdir, "pending.db.tmp")
	if err := copyFile(src, tmp); err != nil {
		return p, err
	}
	if err := os.Rename(tmp, filepath.Join(rdir, "pending.db")); err != nil {
		_ = os.Remove(tmp)
		return p, err
	}
	p = Pending{Source: name, CreatedAt: time.Now(), DatabaseSize: info.Size()}
	raw, err := json.MarshalIndent(p, "", "  ")
	if err != nil {
		return p, err
	}
	if err := os.WriteFile(marker, raw, 0o644); err != nil {
		return p, err
	}
	return p, nil
}

// ReadPending 读取尚未应用的恢复任务；不存在时返回 nil。
func ReadPending(dataDir string) (*Pending, error) {
	raw, err := os.ReadFile(filepath.Join(RestoreDir(dataDir), "pending.json"))
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return nil, nil
		}
		return nil, err
	}
	var p Pending
	if err := json.Unmarshal(raw, &p); err != nil {
		return nil, err
	}
	return &p, nil
}

// ApplyPending 在数据库打开前应用待恢复任务：当前库改名留档，pending.db 顶替其位置。
// 仅支持 SQLite；其它驱动返回错误且保留 pending 标记。
func ApplyPending(dbcfg config.DBConfig, dataDir string) error {
	p, err := ReadPending(dataDir)
	if err != nil {
		return err
	}
	if p == nil {
		return nil
	}
	if dbcfg.Driver != "sqlite" {
		return fmt.Errorf("待恢复数据库仅支持 sqlite，当前驱动为 %s（已跳过）", dbcfg.Driver)
	}
	rdir := RestoreDir(dataDir)
	pendingDB := filepath.Join(rdir, "pending.db")
	if _, err := os.Stat(pendingDB); err != nil {
		return fmt.Errorf("恢复暂存文件缺失: %w", err)
	}
	target := sqlitePath(dbcfg.DSN)
	if target == "" {
		return errors.New("数据库 DSN 为空，无法恢复")
	}
	if dir := filepath.Dir(target); dir != "" && dir != "." {
		if err := os.MkdirAll(dir, 0o755); err != nil {
			return err
		}
	}

	stamp := time.Now().Format("20060102-150405")
	previous := filepath.Join(rdir, "previous-"+stamp+".db")
	if _, err := os.Stat(target); err == nil {
		if err := moveFile(target, previous); err != nil {
			return fmt.Errorf("留档当前数据库失败: %w", err)
		}
	}
	// WAL/SHM 里可能残留旧事务，必须一并挪走，否则会污染恢复后的库。
	for _, suffix := range []string{"-wal", "-shm"} {
		if _, err := os.Stat(target + suffix); err == nil {
			_ = moveFile(target+suffix, previous+suffix)
		}
	}
	if err := moveFile(pendingDB, target); err != nil {
		return fmt.Errorf("替换数据库失败: %w", err)
	}
	if err := os.Remove(filepath.Join(rdir, "pending.json")); err != nil && !errors.Is(err, os.ErrNotExist) {
		return err
	}
	log.Printf("备份恢复已应用：来源 %s（%s），旧库留档 %s", p.Source, p.CreatedAt.Format(time.RFC3339), previous)
	return nil
}

// ---------- 内部实现 ----------

func vacuumInto(db *gorm.DB, dest string) error {
	if err := os.Remove(dest); err != nil && !errors.Is(err, os.ErrNotExist) {
		return err
	}
	// VACUUM INTO 需要一个安全引用的文件名；路径由本包生成，仅转义单引号。
	quoted := "'" + strings.ReplaceAll(dest, "'", "''") + "'"
	return db.Exec("VACUUM INTO " + quoted).Error
}

func uniqueName(root string, now time.Time) string {
	base := "tide-" + now.Format("20060102-150405")
	name := base
	for i := 2; ; i++ {
		if _, err := os.Stat(filepath.Join(root, name)); err != nil {
			return name
		}
		name = fmt.Sprintf("%s-%d", base, i)
	}
}

// prune 只保留按名称倒序的前 keep 份备份；任何以 "." 开头的临时目录都不处理。
func prune(root string, keep int) {
	dirents, err := os.ReadDir(root)
	if err != nil {
		return
	}
	names := make([]string, 0, len(dirents))
	for _, de := range dirents {
		if de.IsDir() && namePattern.MatchString(de.Name()) {
			names = append(names, de.Name())
		}
	}
	sort.Sort(sort.Reverse(sort.StringSlice(names)))
	for i, name := range names {
		if i < keep {
			continue
		}
		if err := os.RemoveAll(filepath.Join(root, name)); err != nil {
			log.Printf("备份清理失败 %s: %v", name, err)
		}
	}
}

func readManifest(dir string) (Manifest, error) {
	var m Manifest
	raw, err := os.ReadFile(filepath.Join(dir, "manifest.json"))
	if err != nil {
		return m, err
	}
	if err := json.Unmarshal(raw, &m); err != nil {
		return m, err
	}
	return m, nil
}

func fileInfo(name, p string) (FileInfo, error) {
	f, err := os.Open(p)
	if err != nil {
		return FileInfo{}, err
	}
	defer f.Close()
	h := sha256.New()
	n, err := io.Copy(h, f)
	if err != nil {
		return FileInfo{}, err
	}
	return FileInfo{Name: name, Size: n, SHA256: hex.EncodeToString(h.Sum(nil))}, nil
}

func tableCount(db *gorm.DB) int {
	tables, err := db.Migrator().GetTables()
	if err != nil {
		return 0
	}
	return len(tables)
}

// writeUploadsTar 把 uploads 目录写成 tar.gz，跳过 .thumbs 缓存目录。
func writeUploadsTar(uploadsDir, dest string) (FileInfo, int, bool, error) {
	out, err := os.Create(dest)
	if err != nil {
		return FileInfo{}, 0, false, err
	}
	gz := gzip.NewWriter(out)
	tw := tar.NewWriter(gz)
	files := 0
	included := false

	info, statErr := os.Stat(uploadsDir)
	if statErr == nil && info.IsDir() {
		included = true
		walkErr := filepath.Walk(uploadsDir, func(p string, fi os.FileInfo, err error) error {
			if err != nil {
				return err
			}
			rel, err := filepath.Rel(uploadsDir, p)
			if err != nil {
				return err
			}
			if rel == "." {
				return nil
			}
			if fi.IsDir() && fi.Name() == ".thumbs" {
				return filepath.SkipDir
			}
			if !fi.Mode().IsRegular() {
				return nil
			}
			hdr, err := tar.FileInfoHeader(fi, "")
			if err != nil {
				return err
			}
			hdr.Name = path.Join("uploads", filepath.ToSlash(rel))
			if err := tw.WriteHeader(hdr); err != nil {
				return err
			}
			src, err := os.Open(p)
			if err != nil {
				return err
			}
			_, copyErr := io.Copy(tw, src)
			_ = src.Close()
			if copyErr != nil {
				return copyErr
			}
			files++
			return nil
		})
		if walkErr != nil {
			_ = tw.Close()
			_ = gz.Close()
			_ = out.Close()
			return FileInfo{}, 0, included, walkErr
		}
	}

	if err := tw.Close(); err != nil {
		_ = gz.Close()
		_ = out.Close()
		return FileInfo{}, 0, included, err
	}
	if err := gz.Close(); err != nil {
		_ = out.Close()
		return FileInfo{}, 0, included, err
	}
	if err := out.Close(); err != nil {
		return FileInfo{}, 0, included, err
	}
	fi, err := fileInfo("uploads.tar.gz", dest)
	if err != nil {
		return FileInfo{}, 0, included, err
	}
	return fi, files, included, nil
}

var sqliteHeader = []byte("SQLite format 3\x00")

func validateSQLite(p string) error {
	f, err := os.Open(p)
	if err != nil {
		return err
	}
	head := make([]byte, len(sqliteHeader))
	_, readErr := io.ReadFull(f, head)
	_ = f.Close()
	if readErr != nil || !strings.HasPrefix(string(head), string(sqliteHeader)) {
		return ErrInvalidDatabase
	}
	db, err := sql.Open("sqlite", "file:"+p+"?mode=ro")
	if err != nil {
		return ErrInvalidDatabase
	}
	defer db.Close()
	var result string
	if err := db.QueryRow("PRAGMA integrity_check").Scan(&result); err != nil {
		return ErrInvalidDatabase
	}
	if !strings.EqualFold(result, "ok") {
		return fmt.Errorf("%w: integrity_check=%s", ErrInvalidDatabase, result)
	}
	return nil
}

func copyFile(src, dst string) error {
	in, err := os.Open(src)
	if err != nil {
		return err
	}
	defer in.Close()
	out, err := os.OpenFile(dst, os.O_CREATE|os.O_TRUNC|os.O_WRONLY, 0o600)
	if err != nil {
		return err
	}
	if _, err := io.Copy(out, in); err != nil {
		_ = out.Close()
		return err
	}
	return out.Close()
}

// moveFile 优先 rename；跨设备时退化为复制后删除。
func moveFile(src, dst string) error {
	if err := os.Rename(src, dst); err == nil {
		return nil
	}
	if err := copyFile(src, dst); err != nil {
		return err
	}
	return os.Remove(src)
}

// sqlitePath 从 DSN 中提取文件路径，忽略 file: 前缀与查询参数。
func sqlitePath(dsn string) string {
	p := strings.TrimSpace(dsn)
	p = strings.TrimPrefix(p, "file:")
	if i := strings.IndexAny(p, "?"); i >= 0 {
		p = p[:i]
	}
	return p
}
