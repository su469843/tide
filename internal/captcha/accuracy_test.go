package captcha

import (
	"math"
	"testing"
	"time"
)

func TestCollapseAccidentalTaps(t *testing.T) {
	base := time.Now().UnixMilli()
	clicks := []Click{
		{X: 100, Y: 100, T: float64(base)},
		// 同点双击（<280ms、<14px）：合并掉
		{X: 101, Y: 101, T: float64(base + 90)},
		{X: 200, Y: 200, T: float64(base + 900)},
	}
	got := collapseAccidentalTaps(clicks)
	if len(got) != 2 {
		t.Fatalf("dedupe = %d clicks, want 2", len(got))
	}
	if got[1].X != 200 {
		t.Fatalf("second click = %v", got[1])
	}

	// 间隔与位移都超出窗口时不应合并，这是两个真实目标。
	separate := []Click{
		{X: 100, Y: 100, T: 0},
		{X: 130, Y: 100, T: 400},
	}
	if len(collapseAccidentalTaps(separate)) != 2 {
		t.Fatal("distinct clicks must be preserved")
	}
}

func seedPointEntry(s *PointStore, id string, targets []pointGlyph) {
	now := time.Now()
	s.mu.Lock()
	defer s.mu.Unlock()
	s.m[id] = &pointEntry{
		target:  targets,
		issued:  now.Add(-2 * time.Second),
		expires: now.Add(2 * time.Minute),
	}
}

func TestPointToleranceScalesWithGlyphRadius(t *testing.T) {
	store := NewPointStore(0, 0)
	id := "tol"
	glyph := pointGlyph{x: 150, y: 110, r: 27}
	seedPointEntry(store, id, []pointGlyph{glyph})

	// 半径 27 → 容差 25.6px；距中心 24px 的手指点在图形边缘也应命中。
	ok, reason, _ := store.VerifyClicksBound(id, []Click{{X: 174, Y: 110, T: 1000}}, "")
	if !ok {
		t.Fatalf("24px off center should pass with radius-based tolerance: %s", reason)
	}

	store2 := NewPointStore(0, 0)
	seedPointEntry(store2, "tol2", []pointGlyph{{x: 150, y: 110, r: 21}})
	if ok, reason, _ := store2.VerifyClicksBound("tol2", []Click{{X: 150 + 24, Y: 110, T: 1000}}, ""); ok {
		hint := math.Max(pointTolDefault, 21*0.95)
		t.Fatalf("24px off should fail with %.1fpx tolerance", hint)
	} else if reason != "miss" {
		t.Fatalf("reason = %s, want miss", reason)
	}
}

func TestPointVerifiesDespiteDoubleTap(t *testing.T) {
	store := NewPointStore(0, 0)
	id := "double"
	targets := []pointGlyph{{x: 80, y: 60, r: 27}, {x: 210, y: 150, r: 27}}
	seedPointEntry(store, id, targets)

	base := float64(time.Now().UnixMilli())
	clicks := []Click{
		{X: 80, Y: 60, T: base},
		{X: 81, Y: 61, T: base + 70}, // 双击
		{X: 210, Y: 150, T: base + 900},
	}
	ok, reason, _ := store.VerifyClicksBound(id, clicks, "")
	if !ok {
		t.Fatalf("double tap should be collapsed: %s", reason)
	}
}
