package theme

import (
	"regexp"
	"strings"
)

const (
	// TideID identifies the original monochrome theme.
	TideID = DefaultID
	// WarmID identifies the warm variant of the Tide token system.
	WarmID = "warm"
)

var tideLightTokens = Tokens{
	"background":             "#ffffff",
	"foreground":             "#000000",
	"card":                   "#ffffff",
	"card-foreground":        "#000000",
	"popover":                "#ffffff",
	"popover-foreground":     "#000000",
	"primary":                "#000000",
	"primary-foreground":     "#ffffff",
	"secondary":              "#f5f5f5",
	"secondary-foreground":   "#000000",
	"muted":                  "#f5f5f5",
	"muted-foreground":       "#666666",
	"accent":                 "#f5f5f5",
	"accent-foreground":      "#000000",
	"destructive":            "#e5484d",
	"destructive-foreground": "#ffffff",
	"border":                 "#e5e5e5",
	"input":                  "#e5e5e5",
	"ring":                   "#000000",
	"coral":                  "#e5484d",
	"surface":                "#f5f5f5",
}

var tideDarkTokens = Tokens{
	"background":             "#000000",
	"foreground":             "#ffffff",
	"card":                   "#000000",
	"card-foreground":        "#ffffff",
	"popover":                "#111111",
	"popover-foreground":     "#ffffff",
	"primary":                "#ffffff",
	"primary-foreground":     "#000000",
	"secondary":              "#111111",
	"secondary-foreground":   "#ffffff",
	"muted":                  "#111111",
	"muted-foreground":       "#a3a3a3",
	"accent":                 "#111111",
	"accent-foreground":      "#ffffff",
	"destructive":            "#ff5c6c",
	"destructive-foreground": "#ffffff",
	"border":                 "#333333",
	"input":                  "#333333",
	"ring":                   "#ffffff",
	"coral":                  "#ff5c6c",
	"surface":                "#111111",
}

var builtinDefinitions = []Definition{
	{
		ID:          TideID,
		Name:        "Tide",
		Source:      SourceBuiltin,
		Description: "延续潮汐的黑白阅读体验，保持清晰、克制的内容层次。",
		Light:       tideLightTokens,
		Dark:        tideDarkTokens,
		Defaults:    map[string]any{"radius": "0.75rem"},
	},
	{
		ID:          WarmID,
		Name:        "暖阳",
		Source:      SourceBuiltin,
		Description: "基于潮汐语义令牌的暖色阅读方案，保留熟悉的社区布局。",
		Light: withOverrides(tideLightTokens, Tokens{
			"background":         "#fffdf8",
			"foreground":         "#241a12",
			"primary":            "#8a4b2a",
			"primary-foreground": "#ffffff",
			"border":             "#eadfd2",
		}),
		Dark: withOverrides(tideDarkTokens, Tokens{
			"background":         "#17110d",
			"foreground":         "#f6eee6",
			"primary":            "#e5b48a",
			"primary-foreground": "#1a120c",
			"border":             "#3a2c23",
		}),
		Defaults: map[string]any{"radius": "1rem"},
	},
}

var builtinByID = map[string]Definition{
	TideID: builtinDefinitions[0],
	WarmID: builtinDefinitions[1],
}

var radiusPattern = regexp.MustCompile(`^(0|([0-9]+(\.[0-9]+)?|\.[0-9]+)(px|rem|em))$`)

func withOverrides(base, overrides Tokens) Tokens {
	tokens := cloneTokens(base)
	for name, value := range overrides {
		tokens[name] = value
	}
	return tokens
}

func normalizeRadius(value any, fallback string) string {
	radius, ok := value.(string)
	if !ok {
		return fallback
	}
	radius = strings.ToLower(strings.TrimSpace(radius))
	if len(radius) > 32 || !radiusPattern.MatchString(radius) {
		return fallback
	}
	return radius
}
