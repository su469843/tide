package captcha

import "testing"

func TestAllChallengeModesRender(t *testing.T) {
	slider := NewSliderStore(0, 0)
	ch, err := slider.NewBoundRotateBackdrops("login", "bind", true, nil)
	if err != nil || ch == nil || ch.Image == "" || ch.Thumb == "" {
		t.Fatalf("slider render failed: %v", err)
	}

	point := NewPointStore(0, 0)
	pc, err := point.NewBound("login", "bind")
	if err != nil || pc == nil || pc.Image == "" || pc.Count == 0 {
		t.Fatalf("point render failed: %v", err)
	}

	text := NewTextPointStore(0, 0)
	tc, err := text.NewBound("login", "bind")
	if err != nil || tc == nil || tc.Image == "" || tc.Count == 0 {
		t.Fatalf("text render failed: %v", err)
	}

	input := NewInputStore(0, 0)
	ic, err := input.NewCharsBound("login", "bind")
	if err != nil || ic == nil || ic.Image == "" {
		t.Fatalf("chars render failed: %v", err)
	}
	mc, err := input.NewMathBound("login", "bind")
	if err != nil || mc == nil || mc.Image == "" {
		t.Fatalf("math render failed: %v", err)
	}
}
