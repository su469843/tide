package theme

import (
	"fmt"
	"math"
	"regexp"
	"strconv"
	"strings"
)

// SettingType is the form control family a theme exposes for one configuration field.
type SettingType string

const (
	SettingNumber     SettingType = "number"
	SettingSelect     SettingType = "select"
	SettingSwitch     SettingType = "switch"
	SettingColor      SettingType = "color"
	SettingText       SettingType = "text"
	SettingCategories SettingType = "categories"
)

// SettingOption is one choice of a select setting.
type SettingOption struct {
	Value string `json:"value"`
	Label string `json:"label"`
}

// Setting describes one field a theme exposes in the admin form. Values are
// validated by the host; a theme never receives arbitrary input.
type Setting struct {
	Key     string          `json:"key"`
	Label   string          `json:"label"`
	Type    SettingType     `json:"type"`
	Default any             `json:"default"`
	Min     *float64        `json:"min,omitempty"`
	Max     *float64        `json:"max,omitempty"`
	Options []SettingOption `json:"options,omitempty"`
	Help    string          `json:"help,omitempty"`
	// Group 是设置面板里的分组标题，便于主题把设置分节展示。
	Group string `json:"group,omitempty"`
}

var (
	settingKeyPattern = regexp.MustCompile(`^[a-z][a-z0-9-]{0,31}$`)
	safeColorPattern  = regexp.MustCompile(`^(#[0-9a-fA-F]{3,8}|rgba?\([0-9 .,%/]+\)|hsla?\([0-9 .,%/]+\))$`)
)

// parseSettings validates at most 16 settings from theme.json. Unknown types
// or unsafe defaults reject the package instead of silently rendering a
// control the host cannot validate later.
func parseSettings(raw []Setting) ([]Setting, error) {
	if len(raw) == 0 {
		return nil, nil
	}
	if len(raw) > 16 {
		return nil, fmt.Errorf("主题设置不能超过 16 项")
	}
	seen := make(map[string]bool, len(raw))
	out := make([]Setting, 0, len(raw))
	for _, item := range raw {
		item.Key = strings.TrimSpace(item.Key)
		item.Label = strings.TrimSpace(item.Label)
		item.Help = strings.TrimSpace(item.Help)
		item.Group = strings.TrimSpace(item.Group)
		if len([]rune(item.Group)) > 16 {
			item.Group = string([]rune(item.Group)[:16])
		}
		if !settingKeyPattern.MatchString(item.Key) || seen[item.Key] {
			return nil, fmt.Errorf("主题设置 key 无效或重复：%s", item.Key)
		}
		seen[item.Key] = true
		if item.Label == "" || len([]rune(item.Label)) > 32 {
			return nil, fmt.Errorf("主题设置 %s 的名称无效", item.Key)
		}
		normalized, err := normalizeSetting(item)
		if err != nil {
			return nil, err
		}
		out = append(out, normalized)
	}
	return out, nil
}

func normalizeSetting(item Setting) (Setting, error) {
	switch item.Type {
	case SettingNumber:
		def, ok := toFloat(item.Default)
		if !ok {
			def = 0
		}
		min, max := float64(-10000), float64(10000)
		if item.Min != nil {
			min = *item.Min
		}
		if item.Max != nil {
			max = *item.Max
		}
		if max < min || max-min > 100000 {
			return Setting{}, fmt.Errorf("主题设置 %s 的范围无效", item.Key)
		}
		item.Min, item.Max = &min, &max
		item.Default = clampFloat(def, min, max)
	case SettingSwitch:
		def, _ := item.Default.(bool)
		item.Default = def
		item.Min, item.Max, item.Options = nil, nil, nil
	case SettingSelect:
		if len(item.Options) < 2 || len(item.Options) > 12 {
			return Setting{}, fmt.Errorf("主题设置 %s 的选项数量无效", item.Key)
		}
		options := make([]SettingOption, 0, len(item.Options))
		seen := make(map[string]bool, len(item.Options))
		for _, option := range item.Options {
			value := strings.TrimSpace(option.Value)
			label := strings.TrimSpace(option.Label)
			if value == "" || seen[value] || len([]rune(label)) == 0 || len([]rune(label)) > 24 {
				return Setting{}, fmt.Errorf("主题设置 %s 的选项无效", item.Key)
			}
			seen[value] = true
			options = append(options, SettingOption{Value: value, Label: label})
		}
		item.Options = options
		value, _ := item.Default.(string)
		if !seen[value] {
			value = options[0].Value
		}
		item.Default = value
		item.Min, item.Max = nil, nil
	case SettingColor:
		value, _ := item.Default.(string)
		if !safeColorPattern.MatchString(strings.TrimSpace(value)) {
			value = "#000000"
		}
		item.Default = strings.ToLower(strings.TrimSpace(value))
		item.Min, item.Max, item.Options = nil, nil, nil
	case SettingText:
		value, _ := item.Default.(string)
		if len([]rune(value)) > 120 || strings.ContainsAny(value, ";{}<>`") {
			value = ""
		}
		item.Default = value
		item.Min, item.Max, item.Options = nil, nil, nil
	case SettingCategories:
		value, _ := item.Default.(string)
		item.Default = cleanCategorySlugs(value)
		item.Min, item.Max, item.Options = nil, nil, nil
	default:
		return Setting{}, fmt.Errorf("主题设置 %s 的类型不支持：%s", item.Key, item.Type)
	}
	return item, nil
}

// normalizeSettingValue clamps a stored value to the setting schema. Values
// that do not match fall back to the theme's default.
func normalizeSettingValue(item Setting, value any) any {
	switch item.Type {
	case SettingNumber:
		fallback, _ := toFloat(item.Default)
		min, max := fallback, fallback
		if item.Min != nil {
			min = *item.Min
		}
		if item.Max != nil {
			max = *item.Max
		}
		raw, ok := toFloat(value)
		if !ok {
			raw = fallback
		}
		return clampFloat(raw, min, max)
	case SettingSwitch:
		fallback, _ := item.Default.(bool)
		if next, ok := value.(bool); ok {
			return next
		}
		return fallback
	case SettingSelect:
		fallback, _ := item.Default.(string)
		next, _ := value.(string)
		for _, option := range item.Options {
			if option.Value == next {
				return next
			}
		}
		return fallback
	case SettingColor:
		fallback, _ := item.Default.(string)
		next, _ := value.(string)
		next = strings.ToLower(strings.TrimSpace(next))
		if safeColorPattern.MatchString(next) {
			return next
		}
		return fallback
	case SettingText:
		fallback, _ := item.Default.(string)
		next, _ := value.(string)
		next = strings.TrimSpace(next)
		if len([]rune(next)) > 120 || strings.ContainsAny(next, ";{}<>`") {
			return fallback
		}
		return next
	case SettingCategories:
		fallback, _ := item.Default.(string)
		next, _ := value.(string)
		cleaned := cleanCategorySlugs(next)
		if cleaned == "" && strings.TrimSpace(next) != "" {
			return fallback
		}
		return cleaned
	}
	return item.Default
}

func clampFloat(value, min, max float64) float64 {
	if math.IsNaN(value) {
		return min
	}
	if value < min {
		return min
	}
	if value > max {
		return max
	}
	return value
}

func toFloat(value any) (float64, bool) {
	switch v := value.(type) {
	case float64:
		return v, true
	case float32:
		return float64(v), true
	case int:
		return float64(v), true
	case int64:
		return float64(v), true
	case string:
		parsed, err := strconv.ParseFloat(strings.TrimSpace(v), 64)
		if err != nil {
			return 0, false
		}
		return parsed, true
	}
	return 0, false
}

var categorySlugPattern = regexp.MustCompile(`^[a-z0-9][a-z0-9-]{0,31}$`)

// cleanCategorySlugs keeps at most 20 unique category slugs in input order.
func cleanCategorySlugs(raw string) string {
	seen := make(map[string]bool)
	out := make([]string, 0, 4)
	for _, part := range strings.Split(raw, ",") {
		slug := strings.ToLower(strings.TrimSpace(part))
		if slug == "" || seen[slug] || !categorySlugPattern.MatchString(slug) {
			continue
		}
		seen[slug] = true
		out = append(out, slug)
		if len(out) == 20 {
			break
		}
	}
	return strings.Join(out, ",")
}
