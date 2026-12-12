package jobs

import (
	"context"
	"errors"
	"log"
	"strconv"
	"strings"
	"time"

	"gorm.io/gorm"

	"github.com/hk0/tide/internal/backup"
	"github.com/hk0/tide/internal/store"
)

// 自动备份的可调范围与默认值。间隔按小时计，720 小时即 30 天；
// 保留份数上限 50，避免管理员填一个巨大的值把磁盘写满。
const (
	DefaultBackupHours = 24
	DefaultBackupKeep  = backup.Keep
	MinBackupHours     = 1
	MaxBackupHours     = 720
	MinBackupKeep      = 1
	MaxBackupKeep      = 50
)

const (
	keyBackupEnabled  = "backup.auto_enabled"
	keyBackupInterval = "backup.auto_interval_hours"
	keyBackupKeep     = "backup.auto_keep"
)

// BackupSchedule 是后台「定时备份」的配置。管理员可自行开关、设置间隔与保留份数。
type BackupSchedule struct {
	Enabled       bool `json:"enabled"`
	IntervalHours int  `json:"intervalHours"`
	Keep          int  `json:"keep"`
}

// NormalizeBackupSchedule 把越界的值收回到合法区间，空值回落到默认值。
func NormalizeBackupSchedule(s BackupSchedule) BackupSchedule {
	if s.IntervalHours <= 0 {
		s.IntervalHours = DefaultBackupHours
	}
	if s.IntervalHours < MinBackupHours {
		s.IntervalHours = MinBackupHours
	}
	if s.IntervalHours > MaxBackupHours {
		s.IntervalHours = MaxBackupHours
	}
	if s.Keep <= 0 {
		s.Keep = DefaultBackupKeep
	}
	if s.Keep < MinBackupKeep {
		s.Keep = MinBackupKeep
	}
	if s.Keep > MaxBackupKeep {
		s.Keep = MaxBackupKeep
	}
	return s
}

// ReadBackupSchedule 读取当前配置，缺失或非法字段自动回落到默认值。
// db 为空（未安装或测试桩）时返回默认值，调用方无需额外判空。
func ReadBackupSchedule(db *gorm.DB) BackupSchedule {
	if db == nil {
		return NormalizeBackupSchedule(BackupSchedule{})
	}
	s := BackupSchedule{
		Enabled:       strings.EqualFold(strings.TrimSpace(store.GetSetting(db, keyBackupEnabled, "false")), "true"),
		IntervalHours: settingInt(db, keyBackupInterval, DefaultBackupHours),
		Keep:          settingInt(db, keyBackupKeep, DefaultBackupKeep),
	}
	return NormalizeBackupSchedule(s)
}

// SaveBackupSchedule 写入配置（会先规整越界值）。
func SaveBackupSchedule(db *gorm.DB, s BackupSchedule) error {
	if db == nil {
		return errors.New("数据库未就绪")
	}
	s = NormalizeBackupSchedule(s)
	store.SetSetting(db, keyBackupEnabled, strconv.FormatBool(s.Enabled))
	store.SetSetting(db, keyBackupInterval, strconv.Itoa(s.IntervalHours))
	store.SetSetting(db, keyBackupKeep, strconv.Itoa(s.Keep))
	return nil
}

// LastBackupAt 返回最近一份备份的时间；没有任何备份时 has 为 false。
func LastBackupAt(dataDir string) (time.Time, bool) {
	entries, err := backup.List(dataDir)
	if err != nil || len(entries) == 0 {
		return time.Time{}, false
	}
	return entries[0].CreatedAt, true
}

// BackupDue 判断是否到了该备份的时间：从未备份过则立刻到期，
// 否则距上次备份满一个间隔才触发。抽成纯函数便于测试。
func BackupDue(s BackupSchedule, last time.Time, has bool, now time.Time) bool {
	if !s.Enabled {
		return false
	}
	if !has {
		return true
	}
	interval := time.Duration(s.IntervalHours) * time.Hour
	return !now.Before(last.Add(interval))
}

// NextBackupAt 估算下次备份时间，仅用于界面展示。
func NextBackupAt(s BackupSchedule, last time.Time, has bool, now time.Time) (time.Time, bool) {
	if !s.Enabled {
		return time.Time{}, false
	}
	if !has {
		return now, true
	}
	next := last.Add(time.Duration(s.IntervalHours) * time.Hour)
	if next.Before(now) {
		return now, true
	}
	return next, true
}

// RunBackupIfDue 在到期时创建一份备份，返回是否真的执行了。
// 是否到期以磁盘上最近一份备份的时间为准，因此重启、改配置都不会造成重复备份。
func RunBackupIfDue(db *gorm.DB, dataDir, version string) (bool, error) {
	if db == nil {
		return false, nil
	}
	s := ReadBackupSchedule(db)
	if !s.Enabled {
		return false, nil
	}
	last, has := LastBackupAt(dataDir)
	now := time.Now()
	if !BackupDue(s, last, has, now) {
		return false, nil
	}
	m, err := backup.CreateWithKeep(db, dataDir, version, s.Keep)
	if err != nil {
		return false, err
	}
	log.Printf("jobs: 自动备份完成 %s（%d MB），保留 %d 份", m.Name, m.Database.Size/1024/1024, s.Keep)
	return true, nil
}

// StartBackupScheduler 每 5 分钟检查一次是否该备份，启动 3 分钟后先检查一轮。
// 备份本身可能耗时较长，用 running 标记避免上一轮没跑完又叠加一轮。
func StartBackupScheduler(ctx context.Context, db *gorm.DB, dataDir string, version func() string) {
	if db == nil {
		return
	}
	go func() {
		timer := time.NewTimer(3 * time.Minute)
		defer timer.Stop()
		ticker := time.NewTicker(5 * time.Minute)
		defer ticker.Stop()

		running := false
		check := func() {
			if running {
				return
			}
			running = true
			defer func() { running = false }()
			v := "0.0.0-dev"
			if version != nil {
				if got := strings.TrimSpace(version()); got != "" {
					v = got
				}
			}
			if ran, err := RunBackupIfDue(db, dataDir, v); err != nil {
				log.Printf("jobs: 自动备份失败: %v", err)
			} else if ran {
				log.Printf("jobs: 自动备份已执行（间隔 %d 小时）", ReadBackupSchedule(db).IntervalHours)
			}
		}

		select {
		case <-ctx.Done():
			return
		case <-timer.C:
			check()
		}
		for {
			select {
			case <-ctx.Done():
				return
			case <-ticker.C:
				check()
			}
		}
	}()
}
