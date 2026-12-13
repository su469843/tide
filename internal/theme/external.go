package theme

import (
	"archive/zip"
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/url"
	"os"
	"path"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"sync"
)

const (
	manifestFileName = "theme.json"

	maxManifestBytes = 256 * 1024
	maxCSSBytes      = 256 * 1024
	maxPreviewBytes  = 512 * 1024
	maxZipBytes      = 4 * 1024 * 1024
	maxZipTotal      = 8 * 1024 * 1024
	maxZipFiles      = 400
	maxTokenValue    = 96
)

var themeIDPattern = regexp.MustCompile(`^[a-z0-9][a-z0-9_-]{1,31}$`)

// semanticTokenNames is the fixed set of CSS custom properties a theme may
// override. Keeping it closed prevents themes from smuggling arbitrary CSS into
// the root style declaration.
var semanticTokenNames = map[string]bool{
	"background":             true,
	"foreground":             true,
	"card":                   true,
	"card-foreground":        true,
	"popover":                true,
	"popover-foreground":     true,
	"primary":                true,
	"primary-foreground":     true,
	"secondary":              true,
	"secondary-foreground":   true,
	"muted":                  true,
	"muted-foreground":       true,
	"accent":                 true,
	"accent-foreground":      true,
	"destructive":            true,
	"destructive-foreground": true,
	"border":                 true,
	"input":                  true,
	"ring":                   true,
	"coral":                  true,
	"surface":                true,
}

type packageManifest struct {
	SchemaVersion int    `json:"schemaVersion"`
	ID            string `json:"id"`
	Name          string `json:"name"`
	Version       string `json:"version"`
	Description   string `json:"description"`
	Author        string `json:"author"`
	Homepage      string `json:"homepage"`
	License       string `json:"license"`
	Tokens        struct {
		Light Tokens `json:"light"`
		Dark  Tokens `json:"dark"`
	} `json:"tokens"`
	Radius   string         `json:"radius"`
	Defaults map[string]any `json:"defaults"`
	CSS      string         `json:"css"`
	// Preview 指向包内的预览图（png/jpeg/webp），主题市场用它展示效果截图。
	Preview  string    `json:"preview"`
	Client   string    `json:"client"`
	Settings []Setting `json:"settings"`
}

var (
	externalMu     sync.RWMutex
	externalDir    string
	externalThemes []Definition
	externalIndex  map[string]Definition
)

// LoadExternal scans dir for runtime theme packages (data/themes/<id>/theme.json)
// and replaces the external theme set. A missing directory clears the set. When
// individual packages fail validation they are skipped and reported, so one bad
// theme never blocks the rest.
func LoadExternal(dir string) error {
	dir = strings.TrimSpace(dir)
	setExternalDir(dir)

	if dir == "" {
		setExternal(nil, nil)
		return nil
	}

	entries, err := os.ReadDir(dir)
	if err != nil {
		if os.IsNotExist(err) {
			setExternal(nil, nil)
			return nil
		}
		return err
	}

	defs := make([]Definition, 0, len(entries))
	var errs []error
	for _, entry := range entries {
		if !entry.IsDir() {
			continue
		}
		definition, loadErr := loadThemeDir(filepath.Join(dir, entry.Name()))
		if loadErr != nil {
			errs = append(errs, fmt.Errorf("%s: %w", entry.Name(), loadErr))
			continue
		}
		defs = append(defs, definition)
	}

	sort.Slice(defs, func(i, j int) bool { return defs[i].ID < defs[j].ID })
	index := make(map[string]Definition, len(defs))
	for _, definition := range defs {
		index[definition.ID] = definition
	}
	setExternal(defs, index)

	if len(errs) > 0 {
		return errors.Join(errs...)
	}
	return nil
}

// ReloadExternal re-scans the directory configured by the last LoadExternal call.
func ReloadExternal() error {
	externalMu.RLock()
	dir := externalDir
	externalMu.RUnlock()
	return LoadExternal(dir)
}

// PackagePath returns the on-disk directory of an installed external theme.
// Built-in themes are not stored on disk, so they report false.
func PackagePath(id string) (string, bool) {
	definition, ok := externalLookup(normalizeID(id))
	if !ok {
		return "", false
	}
	root := ExternalDir()
	if root == "" {
		return "", false
	}
	return filepath.Join(root, definition.ID), true
}

// Remove deletes an installed external theme and reloads the catalog. The
// return value reports a reload error, which may be non-nil even when the
// directory was deleted successfully.
func Remove(id string) error {
	definition, ok := externalLookup(normalizeID(id))
	if !ok {
		return errors.New("主题不存在，或为内置主题，无法卸载")
	}
	root := ExternalDir()
	if root == "" {
		return errors.New("未配置主题目录")
	}
	if err := os.RemoveAll(filepath.Join(root, definition.ID)); err != nil {
		return fmt.Errorf("删除主题目录失败: %w", err)
	}
	return LoadExternal(root)
}

// ExternalDir returns the directory currently used for runtime themes.
func ExternalDir() string {
	externalMu.RLock()
	defer externalMu.RUnlock()
	return externalDir
}

// InstallZip validates a theme package, writes it to root/<id>, and reloads the
// external theme set. Validation happens before any file is written, so a bad
// package leaves the existing themes untouched. The archive may either place
// theme.json at its root or inside a single top-level directory.
func InstallZip(root string, data []byte) (Definition, error) {
	root = strings.TrimSpace(root)
	if root == "" {
		return Definition{}, errors.New("未配置主题目录")
	}
	if len(data) == 0 {
		return Definition{}, errors.New("主题包为空")
	}
	if len(data) > maxZipBytes {
		return Definition{}, errors.New("主题包过大")
	}

	zr, err := zip.NewReader(bytes.NewReader(data), int64(len(data)))
	if err != nil {
		return Definition{}, errors.New("主题包不是有效的 zip")
	}

	files := make(map[string][]byte)
	var total int64
	for _, file := range zr.File {
		if file.FileInfo().IsDir() {
			continue
		}
		name := filepath.ToSlash(file.Name)
		if !safeZipPath(name) {
			return Definition{}, errors.New("主题包包含非法路径")
		}
		if len(files) >= maxZipFiles {
			return Definition{}, errors.New("主题包文件过多")
		}
		rc, err := file.Open()
		if err != nil {
			return Definition{}, errors.New("读取主题包失败")
		}
		content, err := io.ReadAll(io.LimitReader(rc, maxZipTotal+1))
		_ = rc.Close()
		if err != nil {
			return Definition{}, errors.New("读取主题包失败")
		}
		total += int64(len(content))
		if total > maxZipTotal {
			return Definition{}, errors.New("主题包解压后过大")
		}
		files[name] = content
	}
	files = stripCommonRoot(files)

	raw, ok := files[manifestFileName]
	if !ok {
		return Definition{}, errors.New("主题包缺少 theme.json")
	}
	definition, err := buildDefinition(raw, func(name string) ([]byte, error) {
		content, exists := files[name]
		if !exists {
			return nil, fmt.Errorf("缺少资源文件 %s", name)
		}
		return content, nil
	})
	if err != nil {
		return Definition{}, err
	}

	if err := os.MkdirAll(root, 0o755); err != nil {
		return Definition{}, fmt.Errorf("创建主题目录失败: %w", err)
	}
	staging, err := os.MkdirTemp(root, ".install-")
	if err != nil {
		return Definition{}, fmt.Errorf("创建临时目录失败: %w", err)
	}
	defer os.RemoveAll(staging)

	for name, content := range files {
		target := filepath.Join(staging, filepath.FromSlash(name))
		if err := os.MkdirAll(filepath.Dir(target), 0o755); err != nil {
			return Definition{}, fmt.Errorf("写入主题文件失败: %w", err)
		}
		if err := os.WriteFile(target, content, 0o644); err != nil {
			return Definition{}, fmt.Errorf("写入主题文件失败: %w", err)
		}
	}

	target := filepath.Join(root, definition.ID)
	if err := os.RemoveAll(target); err != nil {
		return Definition{}, fmt.Errorf("替换主题目录失败: %w", err)
	}
	if err := os.Rename(staging, target); err != nil {
		return Definition{}, fmt.Errorf("安装主题失败: %w", err)
	}

	if err := LoadExternal(root); err != nil {
		return definition, err
	}
	return definition, nil
}

func setExternalDir(dir string) {
	externalMu.Lock()
	externalDir = dir
	externalMu.Unlock()
}

func setExternal(defs []Definition, index map[string]Definition) {
	externalMu.Lock()
	defer externalMu.Unlock()
	externalThemes = defs
	if index == nil {
		index = map[string]Definition{}
	}
	externalIndex = index
}

func externalSnapshot() []Definition {
	externalMu.RLock()
	defer externalMu.RUnlock()
	if len(externalThemes) == 0 {
		return nil
	}
	out := make([]Definition, len(externalThemes))
	copy(out, externalThemes)
	return out
}

func externalLookup(id string) (Definition, bool) {
	externalMu.RLock()
	defer externalMu.RUnlock()
	definition, ok := externalIndex[id]
	return definition, ok
}

func loadThemeDir(dir string) (Definition, error) {
	raw, err := os.ReadFile(filepath.Join(dir, manifestFileName))
	if err != nil {
		return Definition{}, fmt.Errorf("缺少或无法读取 %s", manifestFileName)
	}
	return buildDefinition(raw, func(name string) ([]byte, error) {
		return os.ReadFile(filepath.Join(dir, filepath.FromSlash(name)))
	})
}

func buildDefinition(raw []byte, readFile func(string) ([]byte, error)) (Definition, error) {
	if len(raw) > maxManifestBytes {
		return Definition{}, errors.New("theme.json 过大")
	}
	var manifest packageManifest
	if err := json.Unmarshal(raw, &manifest); err != nil {
		return Definition{}, errors.New("theme.json 解析失败")
	}

	id := normalizeID(manifest.ID)
	name := strings.TrimSpace(manifest.Name)
	if !themeIDPattern.MatchString(id) {
		return Definition{}, errors.New("主题 ID 不合法（需 2-32 位小写字母、数字、连字符或下划线）")
	}
	if name == "" {
		return Definition{}, errors.New("主题名称不能为空")
	}
	if _, exists := builtinByID[id]; exists {
		return Definition{}, errors.New("主题 ID 与内置主题冲突")
	}

	definition := Definition{
		ID:          id,
		Name:        truncate(name, 64),
		Description: truncate(strings.TrimSpace(manifest.Description), 500),
		Version:     truncate(strings.TrimSpace(manifest.Version), 32),
		Author:      truncate(strings.TrimSpace(manifest.Author), 64),
		Homepage:    truncate(strings.TrimSpace(manifest.Homepage), 256),
		License:     truncate(strings.TrimSpace(manifest.License), 32),
		Source:      SourceExternal,
		Light:       mergeTokens(tideLightTokens, sanitizeTokens(manifest.Tokens.Light)),
		Dark:        mergeTokens(tideDarkTokens, sanitizeTokens(manifest.Tokens.Dark)),
	}

	defaults := cloneJSONMap(manifest.Defaults)
	if defaults == nil {
		defaults = map[string]any{}
	}
	radius := manifest.Radius
	if strings.TrimSpace(radius) == "" {
		if stored, exists := defaults["radius"].(string); exists {
			radius = stored
		}
	}
	defaults["radius"] = normalizeRadius(radius, "0.75rem")
	settings, err := parseSettings(manifest.Settings)
	if err != nil {
		return Definition{}, err
	}
	definition.Defaults = defaults
	definition.Settings = settings

	if cssName := strings.TrimSpace(manifest.CSS); cssName != "" {
		cssName = filepath.ToSlash(cssName)
		if !safeZipPath(cssName) {
			return Definition{}, errors.New("主题样式路径不合法")
		}
		content, err := readFile(cssName)
		if err != nil {
			return Definition{}, fmt.Errorf("读取主题样式失败: %w", err)
		}
		css, err := sanitizeCSS(content)
		if err != nil {
			return Definition{}, err
		}
		definition.CSS = css
	}

	if clientName := strings.TrimSpace(manifest.Client); clientName != "" {
		clientName = filepath.ToSlash(clientName)
		if !safeZipPath(clientName) || !strings.EqualFold(path.Ext(clientName), ".js") || !strings.HasPrefix(clientName, "assets/") {
			return Definition{}, errors.New("主题脚本必须是 assets/ 下的 .js 文件")
		}
		content, err := readFile(clientName)
		if err != nil {
			return Definition{}, fmt.Errorf("读取主题脚本失败: %w", err)
		}
		if len(content) > 256*1024 {
			return Definition{}, errors.New("主题脚本不能超过 256KB")
		}
		definition.Client = clientName
		definition.ClientURL = "/api/themes/" + url.PathEscape(id) + "/asset/" + strings.TrimPrefix(clientName, "assets/")
	}

	if previewName := strings.TrimSpace(manifest.Preview); previewName != "" {
		previewName = filepath.ToSlash(previewName)
		if !safeZipPath(previewName) {
			return Definition{}, errors.New("预览图路径不合法")
		}
		if !previewExtAllowed(previewName) {
			return Definition{}, errors.New("预览图仅支持 png / jpeg / webp")
		}
		content, err := readFile(previewName)
		if err != nil {
			return Definition{}, fmt.Errorf("读取预览图失败: %w", err)
		}
		if len(content) > maxPreviewBytes {
			return Definition{}, errors.New("预览图不能超过 512KB")
		}
		if !sniffImage(content) {
			return Definition{}, errors.New("预览图内容不是有效的 png / jpeg / webp")
		}
		definition.Preview = previewName
		definition.PreviewURL = "/api/themes/" + url.PathEscape(id) + "/preview"
	}

	return definition, nil
}

func previewExtAllowed(name string) bool {
	switch strings.ToLower(path.Ext(name)) {
	case ".png", ".jpg", ".jpeg", ".webp":
		return true
	}
	return false
}

// sniffImage 只检查文件头，避免把伪装成图片的 HTML/SVG 存下来再被浏览器当页面渲染。
func sniffImage(content []byte) bool {
	if len(content) < 12 {
		return false
	}
	if bytes.HasPrefix(content, []byte("\x89PNG\r\n\x1a\n")) {
		return true
	}
	if bytes.HasPrefix(content, []byte{0xFF, 0xD8, 0xFF}) {
		return true
	}
	if bytes.HasPrefix(content, []byte("RIFF")) && bytes.Equal(content[8:12], []byte("WEBP")) {
		return true
	}
	return false
}

func sanitizeTokens(tokens Tokens) Tokens {
	if len(tokens) == 0 {
		return nil
	}
	clean := make(Tokens, len(tokens))
	for name, value := range tokens {
		name = strings.ToLower(strings.TrimSpace(name))
		if !semanticTokenNames[name] {
			continue
		}
		if safe, ok := sanitizeTokenValue(value); ok {
			clean[name] = safe
		}
	}
	return clean
}

func sanitizeTokenValue(value string) (string, bool) {
	value = strings.TrimSpace(value)
	if value == "" || len(value) > maxTokenValue {
		return "", false
	}
	lower := strings.ToLower(value)
	if strings.ContainsAny(value, ";{}<>\\") ||
		strings.Contains(lower, "url(") ||
		strings.Contains(lower, "expression(") ||
		strings.Contains(lower, "javascript:") {
		return "", false
	}
	return value, true
}

func sanitizeCSS(content []byte) (string, error) {
	if len(content) > maxCSSBytes {
		return "", errors.New("主题样式过大")
	}
	css := strings.TrimSpace(string(content))
	lower := strings.ToLower(css)
	for _, blocked := range []string{"<script", "javascript:", "expression(", "@import"} {
		if strings.Contains(lower, blocked) {
			return "", errors.New("主题样式包含不允许的内容")
		}
	}
	return css, nil
}

func mergeTokens(base Tokens, overrides Tokens) Tokens {
	merged := cloneTokens(base)
	if merged == nil {
		merged = Tokens{}
	}
	for name, value := range overrides {
		merged[name] = value
	}
	return merged
}

func truncate(value string, limit int) string {
	if len(value) <= limit {
		return value
	}
	return value[:limit]
}

func safeZipPath(name string) bool {
	name = filepath.ToSlash(strings.TrimSpace(name))
	if name == "" || strings.HasPrefix(name, "/") {
		return false
	}
	clean := path.Clean(name)
	if clean == "." || clean == ".." || strings.HasPrefix(clean, "../") {
		return false
	}
	if strings.Contains(clean, "..") {
		return false
	}
	return true
}

func stripCommonRoot(files map[string][]byte) map[string][]byte {
	if _, ok := files[manifestFileName]; ok {
		return files
	}
	root := ""
	for name := range files {
		index := strings.IndexByte(name, '/')
		if index < 0 {
			return files
		}
		first := name[:index]
		if root == "" {
			root = first
		} else if root != first {
			return files
		}
	}
	if root == "" {
		return files
	}
	prefix := root + "/"
	if _, ok := files[prefix+manifestFileName]; !ok {
		return files
	}
	stripped := make(map[string][]byte, len(files))
	for name, content := range files {
		stripped[strings.TrimPrefix(name, prefix)] = content
	}
	return stripped
}
