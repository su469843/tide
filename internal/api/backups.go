package api

import (
	"errors"
	"log"
	"net/http"

	"github.com/go-chi/chi/v5"

	"github.com/hk0/tide/internal/backup"
)

// dataDirPath 返回运行数据目录，默认 data/，测试可覆盖。
func (s *Server) dataDirPath() string {
	if s.dataDir != "" {
		return s.dataDir
	}
	return "data"
}

// adminListBackups 返回最近备份列表（按时间倒序）。
func (s *Server) adminListBackups(w http.ResponseWriter, r *http.Request) {
	items, err := backup.List(s.dataDirPath())
	if err != nil {
		fail(w, http.StatusInternalServerError, "读取备份列表失败："+err.Error())
		return
	}
	ok(w, map[string]any{"items": items})
}

// adminCreateBackup 创建一份新备份并返回 manifest。
func (s *Server) adminCreateBackup(w http.ResponseWriter, r *http.Request) {
	m, err := backup.Create(s.DB(), s.dataDirPath(), appVersion)
	if err != nil {
		switch {
		case errors.Is(err, backup.ErrUnsupported):
			fail(w, http.StatusBadRequest, "站内备份目前仅支持 SQLite 数据库")
		default:
			fail(w, http.StatusInternalServerError, "创建备份失败："+err.Error())
		}
		return
	}
	s.audit(currentUser(r).ID, "backup.create", "backup", 0, m.Name)
	ok(w, m)
}

// adminDownloadBackup 把整个备份目录打成 zip 下载。
func (s *Server) adminDownloadBackup(w http.ResponseWriter, r *http.Request) {
	name := chi.URLParam(r, "name")
	dir, err := backup.Resolve(s.dataDirPath(), name)
	if err != nil {
		status := http.StatusBadRequest
		if errors.Is(err, backup.ErrNotFound) {
			status = http.StatusNotFound
		}
		fail(w, status, "备份不存在或名称不合法")
		return
	}
	w.Header().Set("Content-Type", "application/zip")
	w.Header().Set("Content-Disposition", `attachment; filename="`+name+`.zip"`)
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.WriteHeader(http.StatusOK)
	if err := backup.ArchiveZip(dir, w); err != nil {
		// 响应头已发出，只能记录日志。
		log.Printf("备份下载中断 %s: %v", name, err)
	}
}

// adminDeleteBackup 删除指定备份并记录审计。
func (s *Server) adminDeleteBackup(w http.ResponseWriter, r *http.Request) {
	name := chi.URLParam(r, "name")
	if err := backup.Delete(s.dataDirPath(), name); err != nil {
		status := http.StatusBadRequest
		if errors.Is(err, backup.ErrNotFound) {
			status = http.StatusNotFound
		}
		fail(w, status, "备份不存在或名称不合法")
		return
	}
	s.audit(currentUser(r).ID, "backup.delete", "backup", 0, name)
	ok(w, map[string]any{"deleted": true})
}

// adminRestoreBackup 校验备份库并写入待恢复文件；实际替换发生在下次启动。
func (s *Server) adminRestoreBackup(w http.ResponseWriter, r *http.Request) {
	name := chi.URLParam(r, "name")
	pending, err := backup.Restore(s.dataDirPath(), name)
	if err != nil {
		switch {
		case errors.Is(err, backup.ErrInvalidName), errors.Is(err, backup.ErrNotFound):
			fail(w, http.StatusNotFound, "备份不存在或名称不合法")
		case errors.Is(err, backup.ErrInvalidDatabase):
			fail(w, http.StatusBadRequest, "备份中的数据库文件校验失败，已拒绝恢复")
		default:
			fail(w, http.StatusInternalServerError, "准备恢复失败："+err.Error())
		}
		return
	}
	s.audit(currentUser(r).ID, "backup.restore", "backup", 0, name+"（重启生效）")
	ok(w, map[string]any{"restartRequired": true, "pending": pending})
}
