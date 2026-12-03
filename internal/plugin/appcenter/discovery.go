package appcenter

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"

	"github.com/hk0/tide/internal/plugin"
)

const (
	discoveryURL         = "https://gitea.com/xkd/bbs/raw/branch/main/appcenter.json"
	discoveryTTL         = 6 * time.Hour
	discoveryRetryDelay  = 5 * time.Minute
	discoveryBodyLimit   = 64 << 10
	discoveryHTTPTimeout = 5 * time.Second
)

type hubPointer struct {
	HubURL string `json:"hubUrl"`
}

// resolveHub discovers the current official Hub for clients using the default
// endpoint. Custom Hub addresses remain explicit and are never overridden.
func (s *service) resolveHub(runtime *plugin.Context, settings plugin.Config) string {
	fallback := hubURL(settings)
	if modeOf(settings) != ModeClient || fallback != defaultHubURL {
		return fallback
	}

	now := time.Now()
	s.discoveryMu.Lock()
	defer s.discoveryMu.Unlock()
	if s.discoveredHub != "" && now.Before(s.discoveryNext) {
		return s.discoveredHub
	}
	if s.discoveredHub == "" && now.Before(s.discoveryNext) {
		return fallback
	}

	hub, err := fetchHubPointer(&http.Client{Timeout: discoveryHTTPTimeout}, discoveryURL)
	if err != nil {
		s.discoveryNext = now.Add(discoveryRetryDelay)
		if runtime != nil && runtime.Log != nil {
			runtime.Log.Warn("app-center hub discovery", "error", err)
		}
		if s.discoveredHub != "" {
			return s.discoveredHub
		}
		return fallback
	}
	s.discoveredHub = hub
	s.discoveryNext = now.Add(discoveryTTL)
	return hub
}

func fetchHubPointer(client *http.Client, endpoint string) (string, error) {
	req, err := http.NewRequest(http.MethodGet, endpoint, nil)
	if err != nil {
		return "", err
	}
	req.Header.Set("Accept", "application/json")
	req.Header.Set("User-Agent", "Tide-AppCenter/"+Version)
	resp, err := client.Do(req)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return "", fmt.Errorf("hub pointer returned %d", resp.StatusCode)
	}
	body, err := io.ReadAll(io.LimitReader(resp.Body, discoveryBodyLimit))
	if err != nil {
		return "", err
	}
	var pointer hubPointer
	if err := json.Unmarshal(body, &pointer); err != nil {
		return "", fmt.Errorf("invalid hub pointer")
	}
	hub := strings.TrimRight(strings.TrimSpace(pointer.HubURL), "/")
	if !validHTTPS(hub) {
		return "", fmt.Errorf("hub pointer must contain an HTTPS hubUrl")
	}
	return hub, nil
}
