package theme

import "testing"

func TestParseSettingsAndConfig(t *testing.T) {
	min, max := 1.0, 3.0
	settings, err := parseSettings([]Setting{
		{Key: "columns", Label: "列数", Type: SettingNumber, Default: 2.0, Min: &min, Max: &max},
		{Key: "card-opacity", Label: "卡片", Type: SettingNumber, Default: 72.0, Min: floatPtr(45), Max: floatPtr(95)},
		{Key: "wallpaper", Label: "壁纸", Type: SettingSelect, Default: "a", Options: []SettingOption{{Value: "a", Label: "A"}, {Value: "b", Label: "B"}}},
		{Key: "glass", Label: "玻璃", Type: SettingSwitch, Default: true},
		{Key: "tone", Label: "色调", Type: SettingColor, Default: "#AABBCC"},
	})
	if err != nil {
		t.Fatalf("parse: %v", err)
	}
	if len(settings) != 5 || settings[1].Default.(float64) != 72 || settings[4].Default != "#aabbcc" {
		t.Fatalf("normalized settings = %+v", settings)
	}

	result := ConfigForTest(settings, map[string]any{
		"columns":      9.0, // clamp 3
		"card-opacity": 10,  // clamp 45
		"wallpaper":    "zzz",
		"glass":        "true",
		"tone":         "#123456",
	})
	if result["columns"] != 3.0 || result["card-opacity"] != 45.0 || result["wallpaper"] != "a" || result["glass"] != true || result["tone"] != "#123456" {
		t.Fatalf("config = %+v", result)
	}
}

func ConfigForTest(settings []Setting, stored map[string]any) map[string]any {
	def := Definition{Defaults: map[string]any{}, Settings: settings}
	base := make(map[string]any)
	for _, setting := range def.Settings {
		base[setting.Key] = normalizeSettingValue(setting, stored[setting.Key])
	}
	return base
}

func floatPtr(v float64) *float64 { return &v }

func TestParseSettingsRejectsInvalid(t *testing.T) {
	cases := [][]Setting{
		{{Key: "BadKey", Label: "x", Type: SettingSwitch}, {Key: "b", Label: "y", Type: SettingSwitch}},
		{{Key: "ok", Label: "", Type: SettingSwitch}},
		{{Key: "ok", Label: "x", Type: SettingType("range")}},
		{{Key: "ok", Label: "x", Type: SettingSelect, Options: []SettingOption{{Value: "a", Label: "A"}}}},
	}
	for _, list := range cases {
		if _, err := parseSettings(list); err == nil {
			t.Fatalf("expected error for %+v", list)
		}
	}
}
