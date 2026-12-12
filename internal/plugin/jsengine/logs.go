package jsengine

import (
	"encoding/json"
	"os"
	"path/filepath"
	"sort"
	"sync"
	"time"
)

// maxLogsPerPlugin bounds the in-memory ring buffer used by the admin panel.
const maxLogsPerPlugin = 50

// maxLogFileBytes 控制单插件日志文件大小，超过后滚动为 <id>.log.1（只留一份历史）。
const maxLogFileBytes = 1 << 20

// 落盘日志用于「面板只留 50 条、但事后还要查」的场景：一次调用一行 JSON，
// 可直接 grep，也不进审计库，避免诊断信息污染审计。
var logFile = struct {
	sync.Mutex
	dir string
}{}

// SetLogDir 设置日志目录；传空字符串表示只保留内存缓冲（测试用）。
func SetLogDir(dir string) {
	logFile.Lock()
	logFile.dir = dir
	logFile.Unlock()
}

func appendLogFile(entry LogEntry) {
	logFile.Lock()
	dir := logFile.dir
	logFile.Unlock()
	if dir == "" {
		return
	}
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return
	}
	path := filepath.Join(dir, entry.PluginID+".log")
	if st, err := os.Stat(path); err == nil && st.Size() >= maxLogFileBytes {
		_ = os.Rename(path, path+".1")
	}
	line, err := json.Marshal(entry)
	if err != nil {
		return
	}
	f, err := os.OpenFile(path, os.O_APPEND|os.O_CREATE|os.O_WRONLY, 0o644)
	if err != nil {
		return
	}
	defer f.Close()
	_, _ = f.Write(append(line, '\n'))
}

// LogEntry records one plugin route or hook invocation. Request bodies, tokens,
// and user data are never captured.
type LogEntry struct {
	At         time.Time `json:"at"`
	PluginID   string    `json:"pluginId"`
	Kind       string    `json:"kind"`
	Name       string    `json:"name"`
	Status     int       `json:"status"`
	DurationMs int64     `json:"durationMs"`
	Error      string    `json:"error,omitempty"`
}

var pluginLogs = struct {
	sync.Mutex
	byPlugin map[string][]LogEntry
}{byPlugin: map[string][]LogEntry{}}

func recordLog(entry LogEntry) {
	if entry.PluginID == "" {
		return
	}
	if len(entry.Error) > 280 {
		entry.Error = entry.Error[:280] + "…"
	}
	appendLogFile(entry)
	pluginLogs.Lock()
	defer pluginLogs.Unlock()
	items := append(pluginLogs.byPlugin[entry.PluginID], entry)
	if len(items) > maxLogsPerPlugin {
		items = items[len(items)-maxLogsPerPlugin:]
	}
	pluginLogs.byPlugin[entry.PluginID] = items
}

// RecentLogs returns the newest entries for a plugin, or across all plugins
// when pluginID is empty. Limit is clamped to [1, maxLogsPerPlugin*4].
func RecentLogs(pluginID string, limit int) []LogEntry {
	if limit <= 0 {
		limit = maxLogsPerPlugin
	}
	maxLimit := maxLogsPerPlugin * 4
	if limit > maxLimit {
		limit = maxLimit
	}
	pluginLogs.Lock()
	defer pluginLogs.Unlock()
	var items []LogEntry
	if pluginID != "" {
		items = append(items, pluginLogs.byPlugin[pluginID]...)
	} else {
		for _, entries := range pluginLogs.byPlugin {
			items = append(items, entries...)
		}
	}
	sort.Slice(items, func(i, j int) bool {
		if items[i].At.Equal(items[j].At) {
			return items[i].PluginID < items[j].PluginID
		}
		return items[i].At.After(items[j].At)
	})
	if len(items) > limit {
		items = items[:limit]
	}
	if items == nil {
		items = []LogEntry{}
	}
	return items
}

// ResetLogs clears the buffer. It is used by tests.
func ResetLogs(pluginID string) {
	pluginLogs.Lock()
	defer pluginLogs.Unlock()
	if pluginID == "" {
		pluginLogs.byPlugin = map[string][]LogEntry{}
		return
	}
	delete(pluginLogs.byPlugin, pluginID)
}
