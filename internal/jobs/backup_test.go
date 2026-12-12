package jobs

import (
	"encoding/json"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/hk0/tide/internal/backup"
)

func TestNormalizeBackupSchedule(t *testing.T) {
	cases := []struct {
		name string
		in   BackupSchedule
		want BackupSchedule
	}{
		{"补默认值", BackupSchedule{}, BackupSchedule{Enabled: false, IntervalHours: DefaultBackupHours, Keep: DefaultBackupKeep}},
		{"间隔过小", BackupSchedule{IntervalHours: -3, Keep: 10}, BackupSchedule{IntervalHours: DefaultBackupHours, Keep: 10}},
		{"间隔过大", BackupSchedule{IntervalHours: 100000, Keep: 10}, BackupSchedule{IntervalHours: MaxBackupHours, Keep: 10}},
		{"保留过小", BackupSchedule{IntervalHours: 24, Keep: -1}, BackupSchedule{IntervalHours: 24, Keep: DefaultBackupKeep}},
		{"保留过大", BackupSchedule{IntervalHours: 24, Keep: 9999}, BackupSchedule{IntervalHours: 24, Keep: MaxBackupKeep}},
	}
	for _, c := range cases {
		if got := NormalizeBackupSchedule(c.in); got != c.want {
			t.Errorf("%s: got %+v, want %+v", c.name, got, c.want)
		}
	}
}

func TestBackupDue(t *testing.T) {
	now := time.Date(2026, 12, 12, 12, 0, 0, 0, time.Local)
	last := now.Add(-25 * time.Hour)
	sched := BackupSchedule{Enabled: true, IntervalHours: 24, Keep: 10}

	if BackupDue(BackupSchedule{Enabled: false, IntervalHours: 24}, last, true, now) {
		t.Error("关闭时不应到期")
	}
	if !BackupDue(sched, time.Time{}, false, now) {
		t.Error("从未备份过应立即到期")
	}
	if !BackupDue(sched, last, true, now) {
		t.Error("超过间隔应到期")
	}
	if BackupDue(sched, now.Add(-time.Hour), true, now) {
		t.Error("未到间隔不应到期")
	}

	next, okNext := NextBackupAt(sched, now.Add(-time.Hour), true, now)
	if !okNext || !next.Equal(now.Add(23*time.Hour)) {
		t.Errorf("下次时间计算错误: %v %v", next, okNext)
	}
	if _, okNext := NextBackupAt(BackupSchedule{Enabled: false}, last, true, now); okNext {
		t.Error("关闭时不应给出下次时间")
	}
}

func TestSaveAndReadBackupSchedule(t *testing.T) {
	db := newDB(t)

	// 默认值：关闭、24 小时、10 份。
	def := ReadBackupSchedule(db)
	if def.Enabled || def.IntervalHours != DefaultBackupHours || def.Keep != DefaultBackupKeep {
		t.Fatalf("默认值不符: %+v", def)
	}

	if err := SaveBackupSchedule(db, BackupSchedule{Enabled: true, IntervalHours: 6, Keep: 20}); err != nil {
		t.Fatal(err)
	}
	got := ReadBackupSchedule(db)
	if !got.Enabled || got.IntervalHours != 6 || got.Keep != 20 {
		t.Fatalf("读取结果不符: %+v", got)
	}

	// 越界值写入时被收回到合法区间。
	if err := SaveBackupSchedule(db, BackupSchedule{Enabled: true, IntervalHours: 9000, Keep: 0}); err != nil {
		t.Fatal(err)
	}
	got = ReadBackupSchedule(db)
	if got.IntervalHours != MaxBackupHours || got.Keep != DefaultBackupKeep {
		t.Fatalf("越界值未规整: %+v", got)
	}
}

func TestRunBackupIfDue(t *testing.T) {
	db := newDB(t)
	dir := t.TempDir()

	// 关闭时什么都不做。
	if ran, err := RunBackupIfDue(db, dir, "test"); err != nil || ran {
		t.Fatalf("关闭状态下不应备份: ran=%v err=%v", ran, err)
	}
	if entries, _ := backup.List(dir); len(entries) != 0 {
		t.Fatalf("不应产生备份: %d", len(entries))
	}

	// 开启后首次检查立即备份，并遵守保留份数。
	if err := SaveBackupSchedule(db, BackupSchedule{Enabled: true, IntervalHours: 24, Keep: 2}); err != nil {
		t.Fatal(err)
	}
	if ran, err := RunBackupIfDue(db, dir, "test"); err != nil || !ran {
		t.Fatalf("首次应备份: ran=%v err=%v", ran, err)
	}
	// 紧接着再跑一次不应重复备份。
	if ran, err := RunBackupIfDue(db, dir, "test"); err != nil || ran {
		t.Fatalf("间隔未到不应重复备份: ran=%v err=%v", ran, err)
	}
	entries, err := backup.List(dir)
	if err != nil || len(entries) != 1 {
		t.Fatalf("应有 1 份备份: %d %v", len(entries), err)
	}

	// 把最后一份备份的时间改到 3 天前，模拟到期；保留 2 份时不应淘汰仍在保留期内的旧备份。
	oldName := entries[0].Name
	oldStamp := time.Now().Add(-72 * time.Hour).Format("20060102-150405")
	oldDir := filepath.Join(backup.Root(dir), "tide-"+oldStamp)
	if err := os.Rename(filepath.Join(backup.Root(dir), oldName), oldDir); err != nil {
		t.Fatal(err)
	}
	mPath := filepath.Join(oldDir, "manifest.json")
	raw, err := os.ReadFile(mPath)
	if err != nil {
		t.Fatal(err)
	}
	var man backup.Manifest
	if err := json.Unmarshal(raw, &man); err != nil {
		t.Fatal(err)
	}
	man.CreatedAt = time.Now().Add(-72 * time.Hour)
	raw, err = json.Marshal(man)
	if err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(mPath, raw, 0o644); err != nil {
		t.Fatal(err)
	}
	if ran, err := RunBackupIfDue(db, dir, "test"); err != nil || !ran {
		t.Fatalf("到期后应备份: ran=%v err=%v", ran, err)
	}
	if entries, _ = backup.List(dir); len(entries) != 2 {
		t.Fatalf("保留 2 份，实际 %d", len(entries))
	}
}
