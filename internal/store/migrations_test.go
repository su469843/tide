package store

import (
	"fmt"
	"strings"
	"testing"

	"github.com/glebarez/sqlite"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

func openMigrationDB(t *testing.T) *gorm.DB {
	t.Helper()
	dsn := fmt.Sprintf("file:mig_%s?mode=memory&cache=shared", strings.NewReplacer("/", "_", " ", "_").Replace(t.Name()))
	db, err := gorm.Open(sqlite.Open(dsn), &gorm.Config{Logger: logger.Default.LogMode(logger.Silent)})
	if err != nil {
		t.Fatalf("open db: %v", err)
	}
	return db
}

func appliedVersions(t *testing.T, db *gorm.DB) []string {
	t.Helper()
	rows, err := AppliedMigrations(db)
	if err != nil {
		t.Fatalf("read applied migrations: %v", err)
	}
	out := make([]string, 0, len(rows))
	for _, row := range rows {
		out = append(out, row.Version)
	}
	return out
}

func TestRunMigrationsAppliesOnceInOrder(t *testing.T) {
	db := openMigrationDB(t)
	var calls []string
	list := []migration{
		{version: "0002", name: "second", up: func(*gorm.DB) error { calls = append(calls, "0002"); return nil }},
		{version: "0001", name: "first", up: func(*gorm.DB) error { calls = append(calls, "0001"); return nil }},
	}
	if err := runMigrations(db, list); err != nil {
		t.Fatalf("run migrations: %v", err)
	}
	if got := strings.Join(calls, ","); got != "0002,0001" {
		t.Fatalf("执行顺序应按列表：got %s", got)
	}
	if got := strings.Join(appliedVersions(t, db), ","); got != "0001,0002" {
		t.Fatalf("登记顺序应按版本：got %s", got)
	}

	calls = nil
	if err := runMigrations(db, list); err != nil {
		t.Fatalf("rerun migrations: %v", err)
	}
	if len(calls) != 0 {
		t.Fatalf("已应用的迁移不应重复执行：got %v", calls)
	}
}

func TestRunMigrationsFailureRollsBackAndRetries(t *testing.T) {
	db := openMigrationDB(t)
	var third bool
	broken := true
	list := []migration{
		{version: "0001", name: "ok", up: func(tx *gorm.DB) error { return tx.Exec("CREATE TABLE t_first (id integer)").Error }},
		{version: "0002", name: "bad", up: func(tx *gorm.DB) error {
			if broken {
				return fmt.Errorf("boom")
			}
			return tx.Exec("CREATE TABLE t_second (id integer)").Error
		}},
		{version: "0003", name: "later", up: func(*gorm.DB) error { third = true; return nil }},
	}

	err := runMigrations(db, list)
	if err == nil || !strings.Contains(err.Error(), "0002") {
		t.Fatalf("应返回 0002 的错误：got %v", err)
	}
	if got := strings.Join(appliedVersions(t, db), ","); got != "0001" {
		t.Fatalf("失败版本不应登记：got %s", got)
	}
	if third {
		t.Fatal("失败后不应继续执行后续迁移")
	}
	if db.Migrator().HasTable("t_second") {
		t.Fatal("失败的迁移不应留下表")
	}

	broken = false
	if err := runMigrations(db, list); err != nil {
		t.Fatalf("修复后重试：%v", err)
	}
	if got := strings.Join(appliedVersions(t, db), ","); got != "0001,0002,0003" {
		t.Fatalf("重试应补齐：got %s", got)
	}
	if !third {
		t.Fatal("修复后应执行后续迁移")
	}
}

func TestRunMigrationsRejectsInvalidList(t *testing.T) {
	db := openMigrationDB(t)
	noop := func(*gorm.DB) error { return nil }
	cases := []struct {
		name string
		list []migration
		want string
	}{
		{"未填写版本", []migration{{name: "x", up: noop}}, "无效"},
		{"缺少名称", []migration{{version: "0001", up: noop}}, "无效"},
		{"重复版本", []migration{{"0001", "a", noop}, {"0001", "b", noop}}, "重复"},
	}
	for _, tc := range cases {
		err := runMigrations(db, tc.list)
		if err == nil || !strings.Contains(err.Error(), tc.want) {
			t.Fatalf("%s 应报错包含 %q：got %v", tc.name, tc.want, err)
		}
	}
}

func TestMigrationsCoverPinScopeBackfill(t *testing.T) {
	db := openMigrationDB(t)
	if err := db.Exec("CREATE TABLE topics (id integer PRIMARY KEY, pinned boolean, pin_scope text)").Error; err != nil {
		t.Fatalf("create topics: %v", err)
	}
	rows := []struct {
		id     int
		pinned bool
		scope  *string
	}{{1, true, nil}, {2, false, nil}, {3, true, strPtr(PinCategory)}, {4, true, strPtr(PinGlobal)}}
	for _, row := range rows {
		if err := db.Exec("INSERT INTO topics (id, pinned, pin_scope) VALUES (?, ?, ?)", row.id, row.pinned, row.scope).Error; err != nil {
			t.Fatalf("seed topic %d: %v", row.id, err)
		}
	}

	if err := runMigrations(db, migrations()); err != nil {
		t.Fatalf("run listed migrations: %v", err)
	}
	var got []struct {
		ID       int
		PinScope string
	}
	if err := db.Raw("SELECT id, pin_scope FROM topics ORDER BY id").Scan(&got).Error; err != nil {
		t.Fatalf("read backfill: %v", err)
	}
	if len(got) != 4 {
		t.Fatalf("unexpected row count: %d", len(got))
	}
	if got[0].PinScope != PinGlobal || got[1].PinScope != PinNone {
		t.Fatalf("回填结果不符：global=%q none=%q", got[0].PinScope, got[1].PinScope)
	}
	if got[2].PinScope != PinCategory || got[3].PinScope != PinGlobal {
		t.Fatalf("已有归属不应被覆盖：%q %q", got[2].PinScope, got[3].PinScope)
	}
	if versions := appliedVersions(t, db); len(versions) != len(migrations()) {
		t.Fatalf("应用条数不符：%v", versions)
	}
}

func strPtr(s string) *string { return &s }
