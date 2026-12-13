package theme

import "strings"

// DefaultID is the stable ID of the fallback theme.
const DefaultID = "tide"

const (
	// SourceBuiltin marks themes compiled into the binary.
	SourceBuiltin = "builtin"
	// SourceExternal marks themes loaded from data/themes at runtime.
	SourceExternal = "external"
)

// Tokens maps semantic CSS custom-property names, without the leading "--",
// to their values.
type Tokens map[string]string

// Definition describes a theme and its public configuration schema.
type Definition struct {
	ID          string         `json:"id"`
	Name        string         `json:"name"`
	Description string         `json:"description"`
	Version     string         `json:"version,omitempty"`
	Author      string         `json:"author,omitempty"`
	Homepage    string         `json:"homepage,omitempty"`
	License     string         `json:"license,omitempty"`
	Source      string         `json:"source,omitempty"`
	Light       Tokens         `json:"light"`
	Dark        Tokens         `json:"dark"`
	Defaults    map[string]any `json:"defaults"`
	// Settings is the public form schema a theme exposes in the admin UI.
	Settings []Setting `json:"settings,omitempty"`
	// CSS holds an optional stylesheet bundled with an external theme. It is
	// applied only for the active theme and is never part of the public catalog.
	CSS string `json:"-"`
	// Preview is the package-relative path of the preview image.
	Preview string `json:"-"`
	// PreviewURL is the public endpoint serving Preview, empty when the theme
	// ships no screenshot.
	PreviewURL string `json:"previewUrl,omitempty"`
	// Client is the package-relative path of an optional front-end module.
	Client string `json:"-"`
	// ClientURL is the public endpoint serving Client, empty when absent.
	ClientURL string `json:"clientUrl,omitempty"`
}

// Catalog returns every theme (built-in first, then external sorted by ID) in a
// stable display order. Returned definitions are detached copies and can be
// safely modified by callers.
func Catalog() []Definition {
	builtins := make([]Definition, len(builtinDefinitions))
	for i, definition := range builtinDefinitions {
		builtins[i] = cloneDefinition(definition)
	}
	externals := externalSnapshot()
	catalog := make([]Definition, 0, len(builtins)+len(externals))
	catalog = append(catalog, builtins...)
	for _, definition := range externals {
		catalog = append(catalog, cloneDefinition(definition))
	}
	return catalog
}

// Lookup finds a theme by ID. IDs are trimmed and case-insensitive. Built-in
// themes take precedence over external ones sharing the same ID.
func Lookup(id string) (Definition, bool) {
	if definition, ok := builtinByID[normalizeID(id)]; ok {
		return cloneDefinition(definition), true
	}
	if definition, ok := externalLookup(normalizeID(id)); ok {
		return cloneDefinition(definition), true
	}
	return Definition{}, false
}

// Resolve finds a theme by ID, falling back to Tide for an unknown ID.
func Resolve(id string) Definition {
	if definition, ok := Lookup(id); ok {
		return definition
	}
	definition, _ := Lookup(DefaultID)
	return definition
}

// Config merges a theme's stored public configuration with its defaults.
// Unsupported keys are omitted and radius values are normalized to safe CSS
// lengths. An unknown theme ID returns Tide defaults without applying overrides.
func Config(id string, stored map[string]any) map[string]any {
	definition, ok := Lookup(id)
	if !ok {
		definition, _ = Lookup(DefaultID)
		stored = nil
	}

	config := cloneJSONMap(definition.Defaults)
	for _, setting := range definition.Settings {
		value, exists := stored[setting.Key]
		if !exists {
			value = setting.Default
		}
		config[setting.Key] = normalizeSettingValue(setting, value)
	}
	fallback, hasRadius := definition.Defaults["radius"].(string)
	if hasRadius {
		if value, exists := stored["radius"]; exists {
			config["radius"] = normalizeRadius(value, fallback)
		}
	}
	return config
}

func normalizeID(id string) string {
	return strings.ToLower(strings.TrimSpace(id))
}

func cloneDefinition(definition Definition) Definition {
	definition.Light = cloneTokens(definition.Light)
	definition.Dark = cloneTokens(definition.Dark)
	definition.Defaults = cloneJSONMap(definition.Defaults)
	if definition.Settings != nil {
		definition.Settings = append([]Setting(nil), definition.Settings...)
		for i := range definition.Settings {
			if definition.Settings[i].Options != nil {
				definition.Settings[i].Options = append([]SettingOption(nil), definition.Settings[i].Options...)
			}
		}
	}
	return definition
}

func cloneTokens(tokens Tokens) Tokens {
	if tokens == nil {
		return nil
	}
	cloned := make(Tokens, len(tokens))
	for name, value := range tokens {
		cloned[name] = value
	}
	return cloned
}

func cloneJSONMap(values map[string]any) map[string]any {
	if values == nil {
		return nil
	}
	cloned := make(map[string]any, len(values))
	for key, value := range values {
		cloned[key] = cloneJSONValue(value)
	}
	return cloned
}

func cloneJSONValue(value any) any {
	switch value := value.(type) {
	case map[string]any:
		return cloneJSONMap(value)
	case []any:
		cloned := make([]any, len(value))
		for i, item := range value {
			cloned[i] = cloneJSONValue(item)
		}
		return cloned
	default:
		return value
	}
}
