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
	Slug              string     `json:"slug"`
	Kind              string     `json:"kind"`
	Name              string     `json:"name"`
	Summary           string     `json:"summary"`
	Description       string     `json:"description"`
	Homepage          string     `json:"homepage"`
	RepoURL           string     `json:"repoUrl"`
	License           string     `json:"license"`
	OwnerName         string     `json:"ownerName"`
	Channel           string     `json:"channel"`
	LatestVersion     string     `json:"latestVersion"`
	LatestBetaVersion string     `json:"latestBetaVersion,omitempty"`
	MinTideVersion    string     `json:"minTideVersion"`
	MaxTideVersion    string     `json:"maxTideVersion"`
	DownloadURL       string     `json:"downloadUrl"`
	SHA256            string     `json:"sha256"`
	Downloads         int64      `json:"downloads"`
	Featured          bool       `json:"featured"`
	PriceCoins        int        `json:"priceCoins"`
	PublishedAt       *time.Time `json:"publishedAt,omitempty"`
	Compiled          bool       `json:"compiled"`
	Installed         bool       `json:"installed"`
	Installable       bool       `json:"installable"`
	Configurable      bool       `json:"configurable"`
	Runtime           string     `json:"runtime"`
	LocalVersion      string     `json:"localVersion"`
	UpdateAvailable   bool       `json:"updateAvailable"`
}

type CatalogVersion struct {
	Version        string     `json:"version"`
	Channel        string     `json:"channel"`
	MinTideVersion string     `json:"minTideVersion"`
	MaxTideVersion string     `json:"maxTideVersion"`
	DownloadURL    string     `json:"downloadUrl"`
	SHA256         string     `json:"sha256"`
	Changelog      string     `json:"changelog"`
	PublishedAt    *time.Time `json:"publishedAt,omitempty"`
}

type AppDetail struct {
	Slug            string     `json:"slug"`
	Kind            string     `json:"kind"`
	Name            string     `json:"name"`
	Summary         string     `json:"summary"`
	Description     string     `json:"description"`
	DescriptionHTML string     `json:"descriptionHtml"`
	Homepage        string     `json:"homepage"`
	RepoURL         string     `json:"repoUrl"`
	License         string     `json:"license"`
	OwnerName       string     `json:"ownerName"`
	Downloads       int64      `json:"downloads"`
	Featured        bool       `json:"featured"`
	PriceCoins      int        `json:"priceCoins"`
	PublishedAt     *time.Time `json:"publishedAt,omitempty"`
	// 通道摘要：latestVersion 恒为稳定版最新，latestBetaVersion 仅在有
	// 已发布测试版时出现；两者各自带精确下载地址（含 channel 参数）。
	LatestVersion         string           `json:"latestVersion"`
	LatestBetaVersion     string           `json:"latestBetaVersion,omitempty"`
	LatestDownloadURL     string           `json:"latestDownloadUrl"`
	LatestBetaDownloadURL string           `json:"latestBetaDownloadUrl,omitempty"`
	Versions              []CatalogVersion `json:"versions"`
	Compiled              bool             `json:"compiled"`
	Installed             bool             `json:"installed"`
	Installable           bool             `json:"installable"`
	Configurable          bool             `json:"configurable"`
	Runtime               string           `json:"runtime"`
	LocalVersion          string           `json:"localVersion"`
	UpdateAvailable       bool             `json:"updateAvailable"`
}

type CatalogResponse struct {
	Items []CatalogItem `json:"items"`
	Total int           `json:"total"`
	Page  int           `json:"page"`
	Size  int           `json:"size"`
	Mode  string        `json:"mode"`
	Hub   string        `json:"hubUrl"`
}

func (s *service) remoteCatalog(runtime *plugin.Context, settings plugin.Config, kind, channel, query, featured string, page, size int) (*CatalogResponse, error) {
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
	// stable 是缺省值，不必多带参数；请求 beta 目录时明确转发。
	if channel = normalizeChannel(channel); channel != ChannelStable {
		values.Set("channel", channel)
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
		// 旧版 Hub 不返回 channel：空值按 stable 归一，前端不会拿到空通道。
		response.Items[i].Channel = normalizeChannel(response.Items[i].Channel)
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
		response.Versions[i].Channel = normalizeChannel(response.Versions[i].Channel)
	}
	// 旧版 Hub 没有通道摘要：用版本列表首项回退，保持升级前的展示行为。
	if response.LatestVersion == "" && len(response.Versions) > 0 {
		response.LatestVersion = response.Versions[0].Version
		response.LatestDownloadURL = response.Versions[0].DownloadURL
	}
	s.cacheSet(cacheKey, response, cacheMinutes(settings))
	return &response, nil
}

// httpClient 返回访问远端 Hub 用的客户端；测试可注入信任自签证书的实例。
func (s *service) httpClient() *http.Client {
	if s != nil && s.client != nil {
		return s.client
	}
	return &http.Client{Timeout: 8 * time.Second}
}

func (s *service) fetchRemote(runtime *plugin.Context, endpoint string, target any) error {
	client := s.httpClient()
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
