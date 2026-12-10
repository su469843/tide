package theme_test

import (
	"encoding/json"
	"reflect"
	"testing"

	"github.com/hk0/tide/internal/theme"
)

func TestCatalogIsDeterministicAndDetached(t *testing.T) {
	first := theme.Catalog()
	second := theme.Catalog()
	if !reflect.DeepEqual(first, second) {
		t.Fatalf("catalog order or content changed between calls: %#v != %#v", first, second)
	}

	ids := make([]string, 0, len(first))
	for _, definition := range first {
		ids = append(ids, definition.ID)
		if definition.Name == "" || definition.Description == "" {
			t.Errorf("theme %q has incomplete metadata", definition.ID)
		}
	}
	if want := []string{theme.TideID}; !reflect.DeepEqual(ids, want) {
		t.Fatalf("catalog IDs = %v; want %v", ids, want)
	}

	first[0].Name = "changed"
	first[0].Light["background"] = "changed"
	first[0].Dark["background"] = "changed"
	first[0].Defaults["radius"] = "changed"

	fresh, ok := theme.Lookup(theme.TideID)
	if !ok {
		t.Fatal("Tide is missing from the registry")
	}
	if fresh.Name != "Tide" || fresh.Light["background"] != "#ffffff" ||
		fresh.Dark["background"] != "#000000" || fresh.Defaults["radius"] != "0.75rem" {
		t.Fatalf("mutating a catalog result changed the registry: %#v", fresh)
	}
}

func TestLookupAndResolve(t *testing.T) {
	tests := []struct {
		name string
		id   string
		want string
	}{
		{name: "Tide", id: theme.TideID, want: theme.TideID},
		{name: "trimmed", id: "  tide\t", want: theme.TideID},
		{name: "case insensitive", id: "TIDE", want: theme.TideID},
	}
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			definition, ok := theme.Lookup(test.id)
			if !ok || definition.ID != test.want {
				t.Fatalf("Lookup(%q) = (%q, %v); want (%q, true)", test.id, definition.ID, ok, test.want)
			}
		})
	}

	for _, id := range []string{"", "missing", "tide-extra", "warm"} {
		if definition, ok := theme.Lookup(id); ok || definition.ID != "" {
			t.Errorf("Lookup(%q) = (%q, %v); want zero value and false", id, definition.ID, ok)
		}
		fallback := theme.Resolve(id)
		if fallback.ID != theme.DefaultID {
			t.Errorf("Resolve(%q).ID = %q; want %q", id, fallback.ID, theme.DefaultID)
		}
	}
	if got := theme.Resolve(" WARM ").ID; got != theme.DefaultID {
		t.Errorf("Resolve of removed theme = %q; want fallback %q", got, theme.DefaultID)
	}
}

func TestTideTokensMatchIndexCSS(t *testing.T) {
	definition := theme.Resolve(theme.TideID)
	wantLight := theme.Tokens{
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
	wantDark := theme.Tokens{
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
	if !reflect.DeepEqual(definition.Light, wantLight) {
		t.Errorf("Tide light tokens = %#v; want %#v", definition.Light, wantLight)
	}
	if !reflect.DeepEqual(definition.Dark, wantDark) {
		t.Errorf("Tide dark tokens = %#v; want %#v", definition.Dark, wantDark)
	}
}

func TestConfigNormalizesRadius(t *testing.T) {
	tests := []struct {
		name  string
		value any
		want  string
	}{
		{name: "valid rem", value: " 1.25REM ", want: "1.25rem"},
		{name: "valid px", value: "16px", want: "16px"},
		{name: "valid em", value: "1.5em", want: "1.5em"},
		{name: "leading decimal", value: ".5rem", want: ".5rem"},
		{name: "zero", value: "0", want: "0"},
		{name: "empty", value: " ", want: "0.75rem"},
		{name: "non string", value: float64(12), want: "0.75rem"},
		{name: "unitless nonzero", value: "12", want: "0.75rem"},
		{name: "negative", value: "-1rem", want: "0.75rem"},
		{name: "unsupported unit", value: "10pt", want: "0.75rem"},
		{name: "CSS function", value: "calc(100% - 1px)", want: "0.75rem"},
		{name: "CSS injection", value: "1rem;--foreground:red", want: "0.75rem"},
		{name: "overlong", value: "100000000000000000000000000000000rem", want: "0.75rem"},
	}
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			config := theme.Config(theme.TideID, map[string]any{"radius": test.value})
			if got := config["radius"]; got != test.want {
				t.Errorf("Config radius = %#v; want %q", got, test.want)
			}
		})
	}

	if got := theme.Config(theme.TideID, nil)["radius"]; got != "0.75rem" {
		t.Errorf("Tide default radius = %#v; want 0.75rem", got)
	}
	if got := theme.Config("missing", map[string]any{"radius": "2rem"})["radius"]; got != "0.75rem" {
		t.Errorf("unknown theme fallback radius = %#v; want 0.75rem", got)
	}

	config := theme.Config(theme.TideID, map[string]any{
		"radius": "1rem",
		"color":  "red",
	})
	if want := map[string]any{"radius": "1rem"}; !reflect.DeepEqual(config, want) {
		t.Errorf("Config filtered output = %#v; want %#v", config, want)
	}
}

func TestConfigIsIndependentPerCall(t *testing.T) {
	stored := map[string]any{"radius": "0.5rem"}
	first := theme.Config(theme.TideID, stored)
	if first["radius"] != "0.5rem" {
		t.Fatalf("Tide config = %#v; want 0.5rem", first)
	}

	first["radius"] = "2rem"
	if got := theme.Config(theme.TideID, stored)["radius"]; got != "0.5rem" {
		t.Errorf("mutating a returned config changed stored configuration: %#v", got)
	}

	definition := theme.Resolve(theme.TideID)
	definition.Defaults["radius"] = "0"
	if got := theme.Config(theme.TideID, nil)["radius"]; got != "0.75rem" {
		t.Errorf("mutating resolved defaults changed Tide config: %#v", got)
	}
}

func TestDefinitionsAndConfigsAreJSONCompatible(t *testing.T) {
	for _, definition := range theme.Catalog() {
		if _, err := json.Marshal(definition); err != nil {
			t.Errorf("marshal theme %q: %v", definition.ID, err)
		}
		config := theme.Config(definition.ID, map[string]any{"radius": "0.75rem"})
		if _, err := json.Marshal(config); err != nil {
			t.Errorf("marshal config for %q: %v", definition.ID, err)
		}
	}
}
