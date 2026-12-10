package jsengine

import (
	"archive/zip"
	"bytes"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func zipWithMain(t *testing.T, mainJS string) []byte {
	t.Helper()
	buf := &bytes.Buffer{}
	zw := zip.NewWriter(buf)
	raw, err := os.ReadFile(filepath.Join(fixtureDir(t), "manifest.json"))
	if err != nil {
		t.Fatalf("read manifest: %v", err)
	}
	w, err := zw.Create("manifest.json")
	if err != nil {
		t.Fatalf("zip create manifest: %v", err)
	}
	if _, err := w.Write(raw); err != nil {
		t.Fatalf("zip write manifest: %v", err)
	}
	script, err := zw.Create("main.js")
	if err != nil {
		t.Fatalf("zip create script: %v", err)
	}
	if _, err := script.Write([]byte(mainJS)); err != nil {
		t.Fatalf("zip write script: %v", err)
	}
	if err := zw.Close(); err != nil {
		t.Fatalf("zip close: %v", err)
	}
	return buf.Bytes()
}

func TestInstallZipReplacesExistingAtomically(t *testing.T) {
	root := t.TempDir()
	if _, err := InstallZip(root, zipWithMain(t, "var v = 1")); err != nil {
		t.Fatalf("first install: %v", err)
	}
	if _, err := InstallZip(root, zipWithMain(t, "var v = 2")); err != nil {
		t.Fatalf("second install: %v", err)
	}
	got, err := os.ReadFile(filepath.Join(root, "tide_red-packet", "main.js"))
	if err != nil {
		t.Fatalf("read installed script: %v", err)
	}
	if string(got) != "var v = 2" {
		t.Fatalf("installed script = %q; want replaced content", got)
	}
	entries, err := os.ReadDir(root)
	if err != nil {
		t.Fatalf("read root: %v", err)
	}
	for _, entry := range entries {
		if strings.HasPrefix(entry.Name(), ".staging-") || strings.Contains(entry.Name(), ".bak-") {
			t.Fatalf("leftover directory after install: %s", entry.Name())
		}
	}
}

func TestSHA256Hex(t *testing.T) {
	const want = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
	if got := SHA256Hex([]byte("abc")); got != want {
		t.Fatalf("SHA256Hex(abc) = %s; want %s", got, want)
	}
}
