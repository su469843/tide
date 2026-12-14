package jsengine

import "testing"

func TestNavigationSlotNormalization(t *testing.T) {
	cases := []struct {
		raw  string
		want string
	}{
		{`"quick"`, "quick"},
		{`"more"`, "more"},
		{`"home"`, "home"},
		{`"none"`, "none"},
		{`"header"`, "header"},
		{`"unknown"`, "header"},
		{``, "header"},
	}
	for _, tc := range cases {
		slot := tc.raw
		if slot != "" {
			slot = `"slot": ` + slot + `,`
		}
		raw := `{"id":"tide_nav","name":"导航","version":"1.0.0","entry":"main.js","navigation":{"label":"入口","path":"/p/x",` + slot + `"icon":""}}`
		m, err := ParseManifest([]byte(raw))
		if err != nil {
			t.Fatalf("parse %s: %v", tc.raw, err)
		}
		if m.Navigation == nil || m.Navigation.Slot != tc.want {
			t.Fatalf("slot %s = %+v, want %s", tc.raw, m.Navigation, tc.want)
		}
	}
}
