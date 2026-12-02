package theme

import "strings"

// DefaultID is the stable ID of the fallback theme.
const DefaultID = "tide"

// Tokens maps semantic CSS custom-property names, without the leading "--",
// to their values.
type Tokens map[string]string

// Definition describes a built-in theme and its public configuration schema.
type Definition struct {
	ID          string         `json:"id"`
	Name        string         `json:"name"`
	Description string         `json:"description"`
	Light       Tokens         `json:"light"`
	Dark        Tokens         `json:"dark"`
	Defaults    map[string]any `json:"defaults"`
}

// Catalog returns every built-in theme in a stable display order. Returned
// definitions are detached copies and can be safely modified by callers.
func Catalog() []Definition {
	catalog := make([]Definition, len(builtinDefinitions))
	for i, definition := range builtinDefinitions {
		catalog[i] = cloneDefinition(definition)
	}
	return catalog
}

// Lookup finds a built-in theme by ID. IDs are trimmed and case-insensitive.
func Lookup(id string) (Definition, bool) {
	definition, ok := builtinByID[normalizeID(id)]
	if !ok {
		return Definition{}, false
	}
	return cloneDefinition(definition), true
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
	definition, ok := builtinByID[normalizeID(id)]
	if !ok {
		definition = builtinByID[DefaultID]
		stored = nil
	}

	config := cloneJSONMap(definition.Defaults)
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
