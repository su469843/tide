package api

import (
	"errors"
	"fmt"
	"log"
	"net/http"
	"time"

	"github.com/go-chi/chi/v5"
	"gorm.io/gorm"

	"github.com/hk0/tide/internal/backup"
	"github.com/hk0/tide/internal/jobs"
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

// adminCreateBackup 创建一份新备份并返回 manifest。保留份数与定时备份共用同一设置。
func (s *Server) adminCreateBackup(w http.ResponseWriter, r *http.Request) {
	keep := jobs.ReadBackupSchedule(s.DB()).Keep
	m, err := backup.CreateWithKeep(s.DB(), s.dataDirPath(), appVersion, keep)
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

// backupScheduleResponse 是定时备份的读接口返回体，附带最近与下次执行时间。
type backupScheduleResponse struct {
	Enabled       bool       `json:"enabled"`
	IntervalHours int        `json:"intervalHours"`
	Keep          int        `json:"keep"`
	LastAt        *time.Time `json:"lastAt"`
	NextAt        *time.Time `json:"nextAt"`
}

func (s *Server) scheduleResponse(db *gorm.DB) backupScheduleResponse {
	sched := jobs.ReadBackupSchedule(db)
	resp := backupScheduleResponse{
		Enabled:       sched.Enabled,
		IntervalHours: sched.IntervalHours,
		Keep:          sched.Keep,
	}
	last, has := jobs.LastBackupAt(s.dataDirPath())
	if has {
		t := last
		resp.LastAt = &t
	}
	if next, okNext := jobs.NextBackupAt(sched, last, has, time.Now()); okNext {
		t := next
		resp.NextAt = &t
	}
	return resp
}

// adminBackupSchedule 返回定时备份配置。
func (s *Server) adminBackupSchedule(w http.ResponseWriter, r *http.Request) {
	ok(w, s.scheduleResponse(s.DB()))
}

// adminUpdateBackupSchedule 保存定时备份配置。开关一开就按当前时间判定是否该立刻备份，
// 但不会在请求里同步执行备份——真正执行交给后台任务，避免请求超时。
func (s *Server) adminUpdateBackupSchedule(w http.ResponseWriter, r *http.Request) {
	var req jobs.BackupSchedule
	if err := decode(r, &req); err != nil {
		fail(w, http.StatusBadRequest, "请求格式不正确")
		return
	}
	if err := jobs.SaveBackupSchedule(s.DB(), req); err != nil {
		fail(w, http.StatusInternalServerError, "保存失败："+err.Error())
		return
	}
	saved := jobs.ReadBackupSchedule(s.DB())
	s.audit(currentUser(r).ID, "backup.schedule", "backup", 0,
		fmt.Sprintf("enabled=%t interval=%dh keep=%d", saved.Enabled, saved.IntervalHours, saved.Keep))
	ok(w, s.scheduleResponse(s.DB()))
}
