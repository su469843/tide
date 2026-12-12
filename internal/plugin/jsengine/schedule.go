package jsengine

import (
	"context"
	"sync"
	"time"

	"github.com/hk0/tide/internal/plugin"
)

// scheduleState 记录每个插件的下次唤醒时间。宿主重启后从「现在 + 间隔」重新计时，
// 避免一次重启把所有插件的定时任务同时触发；卸载或覆盖安装时调用 ResetSchedule 清掉。
var scheduleState = struct {
	sync.Mutex
	next map[string]time.Time
}{next: map[string]time.Time{}}

// hookSchedule 是宿主每分钟调用一次的入口：到点才真正进 VM 执行 onHook("schedule")，
// 未声明 schedule 或未到间隔的插件直接返回，不产生任何沙箱开销。
func (p *Plugin) hookSchedule(ctx context.Context, rt *plugin.Context, _ any) (any, error) {
	spec := p.manifest.Schedule
	if spec == nil || spec.EveryMinutes <= 0 {
		return nil, nil
	}
	interval := time.Duration(spec.EveryMinutes) * time.Minute
	now := time.Now()

	scheduleState.Lock()
	next, seen := scheduleState.next[p.manifest.ID]
	if !seen {
		scheduleState.next[p.manifest.ID] = now.Add(interval)
		scheduleState.Unlock()
		return nil, nil
	}
	if now.Before(next) {
		scheduleState.Unlock()
		return nil, nil
	}
	scheduleState.next[p.manifest.ID] = now.Add(interval)
	scheduleState.Unlock()

	return p.callHook(ctx, rt, plugin.HookSchedule, map[string]any{
		"at":              now.Format(time.RFC3339),
		"intervalMinutes": spec.EveryMinutes,
	})
}

// NextScheduleAt 返回插件下次被唤醒的时间，供后台展示。未声明或尚未开始计时时 ok=false。
func NextScheduleAt(id string) (time.Time, bool) {
	if id == "" {
		return time.Time{}, false
	}
	scheduleState.Lock()
	defer scheduleState.Unlock()
	next, ok := scheduleState.next[id]
	return next, ok
}

// ResetSchedule 在插件卸载或覆盖安装后清理计时，避免新版本沿用旧节奏。
func ResetSchedule(id string) {
	if id == "" {
		return
	}
	scheduleState.Lock()
	delete(scheduleState.next, id)
	scheduleState.Unlock()
}
