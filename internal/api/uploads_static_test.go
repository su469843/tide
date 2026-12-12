package api

import (
	"image"
	"image/color"
	"image/png"
	"os"
	"path/filepath"
	"testing"
)

func writeTestPNG(t *testing.T, path string, w, h int) {
	t.Helper()
	img := image.NewRGBA(image.Rect(0, 0, w, h))
	for y := 0; y < h; y++ {
		for x := 0; x < w; x++ {
			img.Set(x, y, color.RGBA{R: uint8(x % 255), G: 80, B: 120, A: 255})
		}
	}
	f, err := os.Create(path)
	if err != nil {
		t.Fatalf("create png: %v", err)
	}
	if err := png.Encode(f, img); err != nil {
		t.Fatalf("encode png: %v", err)
	}
	if err := f.Close(); err != nil {
		t.Fatalf("close png: %v", err)
	}
}

func TestBuildThumbScalesDown(t *testing.T) {
	dir := t.TempDir()
	src := filepath.Join(dir, "src.png")
	dst := filepath.Join(dir, "out.jpg")
	writeTestPNG(t, src, 1600, 1000)

	if ok := buildThumb(src, dst, 640); !ok {
		t.Fatal("expected thumbnail to be generated")
	}
	f, err := os.Open(dst)
	if err != nil {
		t.Fatalf("open thumb: %v", err)
	}
	defer f.Close()
	thumb, _, err := image.Decode(f)
	if err != nil {
		t.Fatalf("decode thumb: %v", err)
	}
	b := thumb.Bounds()
	if b.Dx() != 640 || b.Dy() != 400 {
		t.Fatalf("unexpected thumb size %dx%d", b.Dx(), b.Dy())
	}
}

func TestBuildThumbSkipsImageNarrowerThanTarget(t *testing.T) {
	dir := t.TempDir()
	src := filepath.Join(dir, "small.png")
	dst := filepath.Join(dir, "out.jpg")
	writeTestPNG(t, src, 300, 200)

	if ok := buildThumb(src, dst, 640); ok {
		t.Fatal("narrow image should be served as-is")
	}
	if _, err := os.Stat(dst); !os.IsNotExist(err) {
		t.Fatalf("thumb file should not exist, err=%v", err)
	}
}

func TestBuildThumbRejectsBrokenFile(t *testing.T) {
	dir := t.TempDir()
	src := filepath.Join(dir, "broken.jpg")
	dst := filepath.Join(dir, "out.jpg")
	if err := os.WriteFile(src, []byte("not an image"), 0o644); err != nil {
		t.Fatal(err)
	}
	if ok := buildThumb(src, dst, 320); ok {
		t.Fatal("broken image should not produce a thumb")
	}
}

func TestUploadRelPath(t *testing.T) {
	cases := []struct {
		in   string
		want string
		ok   bool
	}{
		{"/uploads/202612/abc.jpg", "202612/abc.jpg", true},
		{"/uploads/a.png", "a.png", true},
		{"/uploads/.thumbs/x.jpg", "", false},
		{"/uploads/../config.json", "", false},
		{"/other/abc.jpg", "", false},
	}
	for _, c := range cases {
		got, ok := uploadRelPath(c.in)
		if ok != c.ok || got != c.want {
			t.Fatalf("uploadRelPath(%q) = %q,%v want %q,%v", c.in, got, ok, c.want, c.ok)
		}
	}
}
