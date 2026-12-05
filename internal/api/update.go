package api

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"
)

const (
	giteaRepoAPI                  = "https://gitea.com/api/v1/repos/xkd/bbs"
	giteaRepoWeb                  = "https://gitea.com/xkd/bbs"
	giteaLatestReleaseURL         = giteaRepoAPI + "/releases/latest"
	giteaTagsURL                  = giteaRepoAPI + "/tags?limit=10"
	giteaVersionURL               = giteaRepoWeb + "/raw/branch/main/VERSION"
	updateRequestTimeout          = 5 * time.Second
	updateCacheTTL                = 10 * time.Minute
	updateCacheKeyPrefix          = "admin:update:"
	maxReleaseResponseBytes int64 = 1 << 20
)

type updateStatus struct {
	CurrentVersion  string `json:"currentVersion"`
	LatestVersion   string `json:"latestVersion"`
	ReleaseURL      string `json:"releaseUrl"`
	Notes           string `json:"notes"`
	PublishedAt     string `json:"publishedAt"`
	UpdateAvailable bool   `json:"updateAvailable"`
}

type giteaRelease struct {
	TagName     string `json:"tag_name"`
	HTMLURL     string `json:"html_url"`
	Body        string `json:"body"`
	PublishedAt string `json:"published_at"`
	Draft       bool   `json:"draft"`
	Prerelease  bool   `json:"prerelease"`
}

func (s *Server) adminCheckUpdate(w http.ResponseWriter, r *http.Request) {
	cacheKey := updateCacheKeyPrefix + appVersion
	var cached updateStatus
	if s.cacheGetJSON(r.Context(), cacheKey, &cached) {
		ok(w, cached)
		return
	}

	client := &http.Client{Timeout: updateRequestTimeout}
	release, err := fetchLatestUpdate(r.Context(), client, giteaLatestReleaseURL, giteaTagsURL, giteaVersionURL, giteaRepoWeb)
	if err != nil {
		fail(w, http.StatusBadGateway, "无法检查更新，请稍后再试")
		return
	}
	comparison, err := compareVersions(release.TagName, appVersion)
	if err != nil {
		fail(w, http.StatusBadGateway, "无法检查更新，请稍后再试")
		return
	}

	result := updateStatus{
		CurrentVersion:  appVersion,
		LatestVersion:   release.TagName,
		ReleaseURL:      release.HTMLURL,
		Notes:           release.Body,
		PublishedAt:     release.PublishedAt,
		UpdateAvailable: comparison > 0,
	}
	s.cacheSetJSON(r.Context(), cacheKey, result, updateCacheTTL)
	ok(w, result)
}

type giteaTag struct {
	Name   string `json:"name"`
	Commit struct {
		Created string `json:"created"`
		HTMLURL string `json:"html_url"`
	} `json:"commit"`
}

// fetchLatestUpdate prefers a published Release, then the newest stable tag,
// and finally the repository VERSION file. The official Gitea repository may
// have no Release objects yet; in that case the check must still succeed
// instead of surfacing a 404 as an update-check failure.
func fetchLatestUpdate(ctx context.Context, client *http.Client, releaseURL, tagsURL, versionURL, webURL string) (giteaRelease, error) {
	release, releaseErr := fetchLatestRelease(ctx, client, releaseURL)
	if releaseErr == nil {
		return release, nil
	}
	if release, err := fetchLatestTag(ctx, client, tagsURL, webURL); err == nil {
		return release, nil
	}
	if release, err := fetchUpstreamVersion(ctx, client, versionURL, webURL); err == nil {
		return release, nil
	}
	return giteaRelease{}, releaseErr
}

func fetchLatestTag(ctx context.Context, client *http.Client, tagsURL, webURL string) (giteaRelease, error) {
	body, err := getJSONLimited(ctx, client, tagsURL, maxReleaseResponseBytes)
	if err != nil {
		return giteaRelease{}, err
	}
	var tags []giteaTag
	if err := json.Unmarshal(body, &tags); err != nil {
		return giteaRelease{}, fmt.Errorf("decode tags: %w", err)
	}
	var best *giteaRelease
	for _, tag := range tags {
		name := strings.TrimSpace(tag.Name)
		version, err := parseSemanticVersion(name)
		if err != nil || len(version.prerelease) > 0 {
			continue
		}
		candidate := giteaRelease{
			TagName:     name,
			HTMLURL:     strings.TrimRight(webURL, "/") + "/tags",
			Body:        "官方仓库尚未发布 Release 说明，当前最新标签为 " + name + "。",
			PublishedAt: strings.TrimSpace(tag.Commit.Created),
		}
		if best == nil {
			copy := candidate
			best = &copy
			continue
		}
		if comparison, err := compareVersions(candidate.TagName, best.TagName); err == nil && comparison > 0 {
			copy := candidate
			best = &copy
		}
	}
	if best == nil {
		return giteaRelease{}, fmt.Errorf("no eligible tags")
	}
	return *best, nil
}

func fetchUpstreamVersion(ctx context.Context, client *http.Client, versionURL, webURL string) (giteaRelease, error) {
	body, err := getJSONLimited(ctx, client, versionURL, 256)
	if err != nil {
		return giteaRelease{}, err
	}
	version := strings.TrimSpace(string(body))
	parsed, err := parseSemanticVersion(version)
	if err != nil || len(parsed.prerelease) > 0 {
		return giteaRelease{}, fmt.Errorf("invalid VERSION file")
	}
	return giteaRelease{
		TagName: version,
		HTMLURL: strings.TrimRight(webURL, "/") + "/releases",
		Body:    "官方仓库尚未发布 Release 说明，版本读取自仓库 VERSION 文件。",
	}, nil
}

func getJSONLimited(ctx context.Context, client *http.Client, endpoint string, limit int64) ([]byte, error) {
	if client == nil {
		client = &http.Client{Timeout: updateRequestTimeout}
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return nil, fmt.Errorf("create update request: %w", err)
	}
	req.Header.Set("Accept", "application/json")
	resp, err := client.Do(req)
	if err != nil {
		return nil, fmt.Errorf("fetch update source: %w", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("update source status %d", resp.StatusCode)
	}
	body, err := io.ReadAll(io.LimitReader(resp.Body, limit+1))
	if err != nil {
		return nil, fmt.Errorf("read update source: %w", err)
	}
	if int64(len(body)) > limit {
		return nil, fmt.Errorf("update source exceeds %d bytes", limit)
	}
	return body, nil
}

func fetchLatestRelease(ctx context.Context, client *http.Client, releaseURL string) (giteaRelease, error) {
	var release giteaRelease
	if client == nil {
		client = &http.Client{Timeout: updateRequestTimeout}
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, releaseURL, nil)
	if err != nil {
		return release, fmt.Errorf("create release request: %w", err)
	}
	req.Header.Set("Accept", "application/json")

	resp, err := client.Do(req)
	if err != nil {
		return release, fmt.Errorf("fetch latest release: %w", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return release, fmt.Errorf("fetch latest release: upstream status %d", resp.StatusCode)
	}

	body, err := io.ReadAll(io.LimitReader(resp.Body, maxReleaseResponseBytes+1))
	if err != nil {
		return release, fmt.Errorf("read latest release: %w", err)
	}
	if int64(len(body)) > maxReleaseResponseBytes {
		return release, fmt.Errorf("read latest release: response exceeds %d bytes", maxReleaseResponseBytes)
	}
	if err := json.Unmarshal(body, &release); err != nil {
		return release, fmt.Errorf("decode latest release: %w", err)
	}

	release.TagName = strings.TrimSpace(release.TagName)
	release.HTMLURL = strings.TrimSpace(release.HTMLURL)
	if release.Draft {
		return giteaRelease{}, fmt.Errorf("latest release is a draft")
	}
	if release.Prerelease {
		return giteaRelease{}, fmt.Errorf("latest release is a prerelease")
	}
	if release.TagName == "" {
		return giteaRelease{}, fmt.Errorf("latest release has no tag")
	}
	version, err := parseSemanticVersion(release.TagName)
	if err != nil {
		return giteaRelease{}, fmt.Errorf("latest release has an invalid tag: %w", err)
	}
	if len(version.prerelease) > 0 {
		return giteaRelease{}, fmt.Errorf("latest release tag is a prerelease")
	}
	return release, nil
}

type semanticVersion struct {
	core       []string
	prerelease []versionIdentifier
}

type versionIdentifier struct {
	value   string
	numeric bool
}

func parseSemanticVersion(raw string) (semanticVersion, error) {
	var version semanticVersion
	value := strings.TrimSpace(raw)
	if value == "" {
		return version, fmt.Errorf("empty version")
	}
	if value[0] == 'v' || value[0] == 'V' {
		value = value[1:]
	}
	if value == "" {
		return version, fmt.Errorf("empty version")
	}

	coreAndPrerelease := value
	if plus := strings.IndexByte(value, '+'); plus >= 0 {
		coreAndPrerelease = value[:plus]
		if _, err := parseVersionIdentifiers(value[plus+1:]); err != nil {
			return version, fmt.Errorf("invalid build metadata: %w", err)
		}
	}

	core := coreAndPrerelease
	prerelease := ""
	if hyphen := strings.IndexByte(coreAndPrerelease, '-'); hyphen >= 0 {
		core = coreAndPrerelease[:hyphen]
		prerelease = coreAndPrerelease[hyphen+1:]
	}

	components := strings.Split(core, ".")
	version.core = make([]string, len(components))
	for i, component := range components {
		if !isNumericIdentifier(component) {
			return semanticVersion{}, fmt.Errorf("invalid numeric component %q", component)
		}
		version.core[i] = normalizeNumericIdentifier(component)
	}
	if prerelease != "" || strings.Contains(coreAndPrerelease, "-") {
		identifiers, err := parseVersionIdentifiers(prerelease)
		if err != nil {
			return semanticVersion{}, fmt.Errorf("invalid prerelease: %w", err)
		}
		version.prerelease = identifiers
	}
	return version, nil
}

func parseVersionIdentifiers(value string) ([]versionIdentifier, error) {
	if value == "" {
		return nil, fmt.Errorf("empty identifier list")
	}
	parts := strings.Split(value, ".")
	identifiers := make([]versionIdentifier, len(parts))
	for i, part := range parts {
		if part == "" {
			return nil, fmt.Errorf("empty identifier")
		}
		for _, char := range part {
			if (char < '0' || char > '9') && (char < 'A' || char > 'Z') &&
				(char < 'a' || char > 'z') && char != '-' {
				return nil, fmt.Errorf("invalid character in identifier %q", part)
			}
		}
		identifiers[i] = versionIdentifier{value: part, numeric: isNumericIdentifier(part)}
	}
	return identifiers, nil
}

func compareVersions(left, right string) (int, error) {
	leftVersion, err := parseSemanticVersion(left)
	if err != nil {
		return 0, err
	}
	rightVersion, err := parseSemanticVersion(right)
	if err != nil {
		return 0, err
	}

	componentCount := len(leftVersion.core)
	if len(rightVersion.core) > componentCount {
		componentCount = len(rightVersion.core)
	}
	for i := 0; i < componentCount; i++ {
		leftComponent, rightComponent := "0", "0"
		if i < len(leftVersion.core) {
			leftComponent = leftVersion.core[i]
		}
		if i < len(rightVersion.core) {
			rightComponent = rightVersion.core[i]
		}
		if comparison := compareNumericIdentifiers(leftComponent, rightComponent); comparison != 0 {
			return comparison, nil
		}
	}
	return comparePrerelease(leftVersion.prerelease, rightVersion.prerelease), nil
}

func comparePrerelease(left, right []versionIdentifier) int {
	if len(left) == 0 || len(right) == 0 {
		switch {
		case len(left) == 0 && len(right) == 0:
			return 0
		case len(left) == 0:
			return 1
		default:
			return -1
		}
	}

	identifierCount := len(left)
	if len(right) < identifierCount {
		identifierCount = len(right)
	}
	for i := 0; i < identifierCount; i++ {
		leftIdentifier, rightIdentifier := left[i], right[i]
		switch {
		case leftIdentifier.numeric && rightIdentifier.numeric:
			if comparison := compareNumericIdentifiers(leftIdentifier.value, rightIdentifier.value); comparison != 0 {
				return comparison
			}
		case leftIdentifier.numeric:
			return -1
		case rightIdentifier.numeric:
			return 1
		default:
			if comparison := strings.Compare(leftIdentifier.value, rightIdentifier.value); comparison != 0 {
				return comparison
			}
		}
	}
	switch {
	case len(left) < len(right):
		return -1
	case len(left) > len(right):
		return 1
	default:
		return 0
	}
}

func isNumericIdentifier(value string) bool {
	if value == "" {
		return false
	}
	for _, char := range value {
		if char < '0' || char > '9' {
			return false
		}
	}
	return true
}

func normalizeNumericIdentifier(value string) string {
	normalized := strings.TrimLeft(value, "0")
	if normalized == "" {
		return "0"
	}
	return normalized
}

func compareNumericIdentifiers(left, right string) int {
	left = normalizeNumericIdentifier(left)
	right = normalizeNumericIdentifier(right)
	if len(left) < len(right) {
		return -1
	}
	if len(left) > len(right) {
		return 1
	}
	return strings.Compare(left, right)
}
