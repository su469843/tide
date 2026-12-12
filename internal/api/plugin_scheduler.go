package api

import (
	"context"
	"log/slog"
	"time"

	"github.com/hk0/tide/internal/plugin"
)

// StartPluginScheduler 每分钟给所有插件一次节拍，只有声明了 schedule 且到点的插件
// 才会真正进沙箱执行 onHook("schedule")。宿主持有节拍、插件自己判断是否该跑，
// 这样既不需要为每个插件单开 goroutine，也不会因重启把所有任务挤在一起。
func (s *Server) StartPluginScheduler(ctx context.Context) {
	if s.plugins == nil {
		return
	}
	go func() {
		ticker := time.NewTicker(time.Minute)
		defer ticker.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case now := <-ticker.C:
				rt := s.pluginRuntime("", nil)
				if _, err := s.plugins.Emit(ctx, rt, plugin.HookSchedule, map[string]any{
					"tick": now.Format(time.RFC3339),
				}); err != nil {
					slog.Error("插件定时任务失败", "err", err)
				}
			}
		}
	}()
}
