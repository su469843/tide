// Package communitypulse implements the compiled official community-pulse
// sample plugin without runtime installation or dynamic code loading.
package communitypulse

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"net/http"
	"sync"
	"time"

	"github.com/hk0/tide/internal/plugin"
	"github.com/hk0/tide/internal/store"
)

const (
	ID             = "community-pulse"
	Version        = "0.1.0"
	SummaryPath    = "/summary"
	NavigationPath = "/apps/community-pulse"

	defaultRecentLimit = 3
	maxRecentLimit     = 10
)

// TopicSummary is the public subset of a recently created public topic.
type TopicSummary struct {
	ID         uint      `json:"id"`
	Title      string    `json:"title"`
	CategoryID uint      `json:"categoryId"`
	CreatedAt  time.Time `json:"createdAt"`
}

// Summary contains aggregate community activity and hook observations.
type Summary struct {
	Users          int64          `json:"users"`
	Topics         int64          `json:"topics"`
	Posts          int64          `json:"posts"`
	Categories     int64          `json:"categories"`
	ActiveUsers7d  int64          `json:"activeUsers7d"`
	RecentTopics   []TopicSummary `json:"recentTopics"`
	ObservedTopics int64          `json:"observedTopics"`
	LastCreatedAt  *time.Time     `json:"lastCreatedAt,omitempty"`
}

// TopicAfterCreateResult reports the process-local observation count.
type TopicAfterCreateResult struct {
	ObservedTopics int64 `json:"observedTopics"`
}

type service struct {
	mu             sync.RWMutex
	observedTopics int64
	lastCreatedAt  *time.Time
}

// New constructs an isolated instance of the official plugin.
func New() plugin.Plugin {
	svc := &service{}
	return plugin.Plugin{
		Definition: plugin.Definition{
			ID:          ID,
			Name:        "社区脉搏",
			Version:     Version,
			Description: "展示社区公开讨论规模、近期活跃和最新主题，并演示主题创建钩子。",
			Official:    true,
			Defaults: plugin.Config{
				"recentLimit": defaultRecentLimit,
			},
			Navigation: &plugin.Navigation{
				Label: "社区脉搏",
				Path:  NavigationPath,
			},
		},
		Routes: svc.routes,
		Hooks: map[string]plugin.HookFunc{
			plugin.HookTopicAfterCreate: svc.topicAfterCreate,
		},
		NormalizeConfig: normalizeConfig,
	}
}

// Register explicitly adds the compiled official plugin to a registry.
func Register(registry *plugin.Registry) error {
	return registry.Register(New())
}

func (s *service) routes(runtime *plugin.Context) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != SummaryPath {
			plugin.Fail(w, http.StatusNotFound, "插件路由不存在")
			return
		}
		if r.Method != http.MethodGet {
			w.Header().Set("Allow", http.MethodGet)
			plugin.Fail(w, http.StatusMethodNotAllowed, "请求方法不支持")
			return
		}
		summary, err := s.summary(r.Context(), runtime)
		if err != nil {
			status := http.StatusInternalServerError
			if errors.Is(err, errDatabaseUnavailable) {
				status = http.StatusServiceUnavailable
			}
			plugin.Fail(w, status, "社区统计暂不可用")
			return
		}
		plugin.OK(w, summary)
	})
}

var errDatabaseUnavailable = errors.New("database unavailable")

func (s *service) summary(ctx context.Context, runtime *plugin.Context) (Summary, error) {
	out := Summary{RecentTopics: []TopicSummary{}}
	if runtime == nil || runtime.DB == nil {
		return out, errDatabaseUnavailable
	}
	db := runtime.DB.WithContext(ctx)
	if err := db.Model(&store.User{}).Count(&out.Users).Error; err != nil {
		return out, fmt.Errorf("count users: %w", err)
	}
	if err := db.Model(&store.Topic{}).Where("deleted = ?", false).Count(&out.Topics).Error; err != nil {
		return out, fmt.Errorf("count topics: %w", err)
	}
	if err := db.Model(&store.Post{}).Where("deleted = ?", false).Count(&out.Posts).Error; err != nil {
		return out, fmt.Errorf("count posts: %w", err)
	}
	if err := db.Model(&store.Category{}).Count(&out.Categories).Error; err != nil {
		return out, fmt.Errorf("count categories: %w", err)
	}
	if err := db.Model(&store.User{}).Where("last_seen_at > ?", time.Now().AddDate(0, 0, -7)).Count(&out.ActiveUsers7d).Error; err != nil {
		return out, fmt.Errorf("count active users: %w", err)
	}

	limit := configuredRecentLimit(runtime.Settings)
	if limit > 0 {
		var topics []store.Topic
		if err := db.Where("deleted = ? AND (visibility = ? OR visibility = ? OR visibility IS NULL)", false, "public", "").
			Order("created_at desc, id desc").Limit(limit).Find(&topics).Error; err != nil {
			return out, fmt.Errorf("list recent public topics: %w", err)
		}
		for _, topic := range topics {
			out.RecentTopics = append(out.RecentTopics, TopicSummary{
				ID:         topic.ID,
				Title:      topic.Title,
				CategoryID: topic.CategoryID,
				CreatedAt:  topic.CreatedAt,
			})
		}
	}

	s.mu.RLock()
	out.ObservedTopics = s.observedTopics
	if s.lastCreatedAt != nil {
		createdAt := *s.lastCreatedAt
		out.LastCreatedAt = &createdAt
	}
	s.mu.RUnlock()
	return out, nil
}

func (s *service) topicAfterCreate(_ context.Context, _ *plugin.Context, raw any) (any, error) {
	payload, ok := raw.(plugin.TopicAfterCreatePayload)
	if !ok || payload.Topic == nil {
		return nil, errors.New("topic.after_create requires plugin.TopicAfterCreatePayload with a topic")
	}
	createdAt := payload.Topic.CreatedAt
	if createdAt.IsZero() {
		createdAt = time.Now().UTC()
	}
	s.mu.Lock()
	s.observedTopics++
	s.lastCreatedAt = &createdAt
	observed := s.observedTopics
	s.mu.Unlock()
	return TopicAfterCreateResult{ObservedTopics: observed}, nil
}

func normalizeConfig(raw plugin.Config) (plugin.Config, error) {
	limit := defaultRecentLimit
	if value, exists := raw["recentLimit"]; exists {
		parsed, err := parseRecentLimit(value)
		if err != nil {
			return nil, err
		}
		limit = parsed
	}
	return plugin.Config{"recentLimit": limit}, nil
}

func configuredRecentLimit(settings plugin.Config) int {
	value, exists := settings["recentLimit"]
	if !exists {
		return defaultRecentLimit
	}
	limit, err := parseRecentLimit(value)
	if err != nil {
		return defaultRecentLimit
	}
	return limit
}

func parseRecentLimit(value any) (int, error) {
	var number float64
	switch typed := value.(type) {
	case int:
		number = float64(typed)
	case int8:
		number = float64(typed)
	case int16:
		number = float64(typed)
	case int32:
		number = float64(typed)
	case int64:
		number = float64(typed)
	case uint:
		number = float64(typed)
	case uint8:
		number = float64(typed)
	case uint16:
		number = float64(typed)
	case uint32:
		number = float64(typed)
	case uint64:
		number = float64(typed)
	case float32:
		number = float64(typed)
	case float64:
		number = typed
	case json.Number:
		parsed, err := typed.Float64()
		if err != nil {
			return 0, fmt.Errorf("recentLimit must be an integer from 0 to %d", maxRecentLimit)
		}
		number = parsed
	default:
		return 0, fmt.Errorf("recentLimit must be an integer from 0 to %d", maxRecentLimit)
	}
	if math.IsNaN(number) || math.IsInf(number, 0) || number != math.Trunc(number) || number < 0 || number > maxRecentLimit {
		return 0, fmt.Errorf("recentLimit must be an integer from 0 to %d", maxRecentLimit)
	}
	return int(number), nil
}
