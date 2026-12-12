package appcenter

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/hk0/tide/internal/plugin"
)

type remoteCacheEntry struct {
	expires time.Time
	data    any
}

type CatalogItem struct {
	Slug            string     `json:"slug"`
	Kind            string     `json:"kind"`
	Name            string     `json:"name"`
	Summary         string     `json:"summary"`
	Description     string     `json:"description"`
	Homepage        string     `json:"homepage"`
	RepoURL         string     `json:"repoUrl"`
	License         string     `json:"license"`
	OwnerName       string     `json:"ownerName"`
	LatestVersion   string     `json:"latestVersion"`
	MinTideVersion  string     `json:"minTideVersion"`
	MaxTideVersion  string     `json:"maxTideVersion"`
	DownloadURL     string     `json:"downloadUrl"`
	SHA256          string     `json:"sha256"`
	Downloads       int64      `json:"downloads"`
	Featured        bool       `json:"featured"`
	PriceCoins      int        `json:"priceCoins"`
	PublishedAt     *time.Time `json:"publishedAt,omitempty"`
	Compiled        bool       `json:"compiled"`
	Installed       bool       `json:"installed"`
	Installable     bool       `json:"installable"`
	Configurable    bool       `json:"configurable"`
	Runtime         string     `json:"runtime"`
	LocalVersion    string     `json:"localVersion"`
	UpdateAvailable bool       `json:"updateAvailable"`
}

type CatalogVersion struct {
	Version        string     `json:"version"`
	MinTideVersion string     `json:"minTideVersion"`
	MaxTideVersion string     `json:"maxTideVersion"`
	DownloadURL    string     `json:"downloadUrl"`
	SHA256         string     `json:"sha256"`
	Changelog      string     `json:"changelog"`
	PublishedAt    *time.Time `json:"publishedAt,omitempty"`
}

type AppDetail struct {
	Slug            string           `json:"slug"`
	Kind            string           `json:"kind"`
	Name            string           `json:"name"`
	Summary         string           `json:"summary"`
	Description     string           `json:"description"`
	DescriptionHTML string           `json:"descriptionHtml"`
	Homepage        string           `json:"homepage"`
	RepoURL         string           `json:"repoUrl"`
	License         string           `json:"license"`
	OwnerName       string           `json:"ownerName"`
	Downloads       int64            `json:"downloads"`
	Featured        bool             `json:"featured"`
	PriceCoins      int              `json:"priceCoins"`
	PublishedAt     *time.Time       `json:"publishedAt,omitempty"`
	Versions        []CatalogVersion `json:"versions"`
	Compiled        bool             `json:"compiled"`
	Installed       bool             `json:"installed"`
	Installable     bool             `json:"installable"`
	Configurable    bool             `json:"configurable"`
	Runtime         string           `json:"runtime"`
	LocalVersion    string           `json:"localVersion"`
	UpdateAvailable bool             `json:"updateAvailable"`
}

type CatalogResponse struct {
	Items []CatalogItem `json:"items"`
	Total int           `json:"total"`
	Page  int           `json:"page"`
	Size  int           `json:"size"`
	Mode  string        `json:"mode"`
	Hub   string        `json:"hubUrl"`
}

func (s *service) remoteCatalog(runtime *plugin.Context, settings plugin.Config, kind, query, featured string, page, size int) (*CatalogResponse, error) {
	hub := s.resolveHub(runtime, settings)
	values := url.Values{}
	if kind != "" {
		values.Set("kind", kind)
	}
	if query != "" {
		values.Set("q", query)
	}
	if featured != "" {
		values.Set("featured", featured)
	}
	values.Set("page", fmt.Sprint(page))
	values.Set("size", fmt.Sprint(size))
	cacheKey := "catalog:" + hub + ":" + values.Encode()
	var cached CatalogResponse
	if s.cacheGet(cacheKey, cacheMinutes(settings), &cached) {
		return &cached, nil
	}

	endpoint := hub + "/api/plugins/app-center/hub/catalog?" + values.Encode()
	var response CatalogResponse
	if err := s.fetchRemote(runtime, endpoint, &response); err != nil {
		return nil, err
	}
	response.Mode = ModeClient
	response.Hub = hub
	for i := range response.Items {
		response.Items[i].DownloadURL = absoluteHubURL(hub, response.Items[i].DownloadURL)
	}
	s.cacheSet(cacheKey, response, cacheMinutes(settings))
	return &response, nil
}

func (s *service) remoteApp(runtime *plugin.Context, settings plugin.Config, slug string) (*AppDetail, error) {
	hub := s.resolveHub(runtime, settings)
	cacheKey := "app:" + hub + ":" + slug
	var cached AppDetail
	if s.cacheGet(cacheKey, cacheMinutes(settings), &cached) {
		return &cached, nil
	}

	endpoint := hub + "/api/plugins/app-center/hub/apps/" + url.PathEscape(slug)
	var response AppDetail
	if err := s.fetchRemote(runtime, endpoint, &response); err != nil {
		return nil, err
	}
	for i := range response.Versions {
		response.Versions[i].DownloadURL = absoluteHubURL(hub, response.Versions[i].DownloadURL)
	}
	s.cacheSet(cacheKey, response, cacheMinutes(settings))
	return &response, nil
}

func (s *service) fetchRemote(runtime *plugin.Context, endpoint string, target any) error {
	client := &http.Client{Timeout: 8 * time.Second}
	req, err := http.NewRequest(http.MethodGet, endpoint, nil)
	if err != nil {
		return err
	}
	req.Header.Set("Accept", "application/json")
	req.Header.Set("User-Agent", "Tide-AppCenter/"+Version)
	resp, err := client.Do(req)
	if err != nil {
		if runtime != nil && runtime.Log != nil {
			runtime.Log.Warn("app-center remote request", "url", endpoint, "error", err)
		}
		return fmt.Errorf("官方应用目录暂不可用")
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("官方应用目录暂不可用")
	}
	var envelope struct {
		OK   bool            `json:"ok"`
		Data json.RawMessage `json:"data"`
	}
	body, err := io.ReadAll(io.LimitReader(resp.Body, 2<<20))
	if err != nil {
		return fmt.Errorf("官方应用目录响应读取失败")
	}
	if err := json.Unmarshal(body, &envelope); err != nil || !envelope.OK {
		return fmt.Errorf("官方应用目录响应格式错误")
	}
	if err := json.Unmarshal(envelope.Data, target); err != nil {
		return fmt.Errorf("官方应用目录响应格式错误")
	}
	return nil
}

func (s *service) cacheGet(key string, minutes int, target any) bool {
	s.cacheMu.Lock()
	entry, ok := s.cache[key]
	s.cacheMu.Unlock()
	if !ok || time.Now().After(entry.expires) {
		return false
	}
	raw, err := json.Marshal(entry.data)
	if err != nil {
		return false
	}
	return json.Unmarshal(raw, target) == nil
}

func (s *service) cacheSet(key string, data any, minutes int) {
	s.cacheMu.Lock()
	if s.cache == nil {
		s.cache = map[string]remoteCacheEntry{}
	}
	s.cache[key] = remoteCacheEntry{expires: time.Now().Add(time.Duration(minutes) * time.Minute), data: data}
	s.cacheMu.Unlock()
}

func absoluteHubURL(hub, value string) string {
	if strings.HasPrefix(value, "/") {
		return strings.TrimRight(hub, "/") + value
	}
	return value
}
