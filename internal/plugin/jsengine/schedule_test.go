package jsengine

import (
	"context"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	plug "github.com/hk0/tide/internal/plugin"
)

const scheduleManifest = `{
  "id": "tide_schedule-demo",
  "name": "定时示例",
  "version": "1.0.0",
  "apiVersion": 2,
  "entry": "main.js",
  "schedule": { "everyMinutes": 5 }
}`

const scheduleScript = `function onHook(name, payload) {
  return { hook: name, at: JSON.parse(payload || "{}").at };
}`

func TestScheduleHookGating(t *testing.T) {
	dir := filepath.Join(t.TempDir(), "tide_schedule-demo")
	if err := os.MkdirAll(dir, 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(dir, "manifest.json"), []byte(scheduleManifest), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(dir, "main.js"), []byte(scheduleScript), 0o644); err != nil {
		t.Fatal(err)
	}
	p, err := LoadDir(dir)
	if err != nil {
		t.Fatal(err)
	}
	id := p.Manifest().ID
	ResetSchedule(id)

	// 第一次只是开始计时，不执行脚本。
	if res, err := p.hookSchedule(context.TODO(), &plug.Context{}, nil); err != nil || res != nil {
		t.Fatalf("首次调用不应执行: res=%v err=%v", res, err)
	}
	if next, okNext := NextScheduleAt(id); !okNext || time.Until(next) > 5*time.Minute+time.Minute {
		t.Fatalf("下次时间异常: %v %v", next, okNext)
	}

	// 间隔未到，仍然不执行。
	if res, err := p.hookSchedule(context.TODO(), &plug.Context{}, nil); err != nil || res != nil {
		t.Fatalf("未到间隔不应执行: res=%v err=%v", res, err)
	}

	// 手动把计时拨到过去，模拟到点。
	scheduleState.Lock()
	scheduleState.next[id] = time.Now().Add(-time.Second)
	scheduleState.Unlock()
	res, err := p.hookSchedule(context.TODO(), &plug.Context{}, nil)
	if err != nil {
		t.Fatalf("到点执行失败: %v", err)
	}
	out, isMap := res.(map[string]any)
	if !isMap || out["hook"] != plug.HookSchedule {
		t.Fatalf("钩子返回值不符: %#v", res)
	}
	if _, okAt := out["at"]; !okAt {
		t.Fatalf("载荷缺少 at: %#v", res)
	}

	// 执行后重新计时，不会连续触发。
	if res, err := p.hookSchedule(context.TODO(), &plug.Context{}, nil); err != nil || res != nil {
		t.Fatalf("执行后应重新计时: res=%v err=%v", res, err)
	}
	ResetSchedule(id)
	if _, okNext := NextScheduleAt(id); okNext {
		t.Fatal("ResetSchedule 后不应有下次时间")
	}
}

func TestManifestScheduleValidation(t *testing.T) {
	base := Manifest{ID: "tide_demo", Name: "demo", Version: "1.0.0", Entry: "main.js"}

	bad := base
	bad.Schedule = &Schedule{EveryMinutes: 0}
	if _, err := bad.Normalize(); err == nil {
		t.Fatal("everyMinutes 为 0 应报错")
	}

	tooLong := base
	tooLong.Schedule = &Schedule{EveryMinutes: MaxScheduleMinutes + 1}
	if _, err := tooLong.Normalize(); err == nil {
		t.Fatal("超过 7 天应报错")
	}

	clamped := base
	clamped.Schedule = &Schedule{EveryMinutes: -5}
	if _, err := clamped.Normalize(); err == nil {
		t.Fatal("负值应报错（未填视为缺省）")
	}

	okManifest := base
	okManifest.Schedule = &Schedule{EveryMinutes: 30}
	got, err := okManifest.Normalize()
	if err != nil {
		t.Fatalf("合法配置被拒: %v", err)
	}
	if got.Schedule == nil || got.Schedule.EveryMinutes != 30 {
		t.Fatalf("配置丢失: %#v", got.Schedule)
	}
}

func TestPluginLogsPersisted(t *testing.T) {
	dir := t.TempDir()
	SetLogDir(dir)
	defer SetLogDir("")
	ResetLogs("")

	recordLog(LogEntry{At: time.Now(), PluginID: "tide_demo", Kind: "hook", Name: "schedule", Status: 200, DurationMs: 3})
	raw, err := os.ReadFile(filepath.Join(dir, "tide_demo.log"))
	if err != nil {
		t.Fatalf("日志未落盘: %v", err)
	}
	text := string(raw)
	if !strings.Contains(text, `"name":"schedule"`) || !strings.Contains(text, `"pluginId":"tide_demo"`) {
		t.Fatalf("日志内容不符: %s", text)
	}
	if !strings.HasSuffix(text, "\n") {
		t.Fatal("日志应为逐行 JSON，末尾带换行")
	}
}
