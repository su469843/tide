package jsengine

import (
	"sort"
	"sync"
	"time"
)

// maxLogsPerPlugin bounds the in-memory ring buffer. Logs are deliberately not
// persisted: they are diagnostic breadcrumbs, not an audit trail.
const maxLogsPerPlugin = 50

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
