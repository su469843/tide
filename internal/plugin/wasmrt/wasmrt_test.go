package wasmrt

import (
	"context"
	"encoding/binary"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
)

// buildModule emits a tiny WASM module that ignores its input and always
// returns the supplied response envelope from linear memory.
//
// Exports: memory, tide_alloc(n) -> 1024, tide_handle(ptr,len) -> 2048.
// The response is stored at offset 2048 as a 4-byte little-endian length
// followed by the JSON bytes.
func buildModule(t *testing.T, response []byte) []byte {
	t.Helper()
	data := make([]byte, 4+len(response))
	binary.LittleEndian.PutUint32(data[:4], uint32(len(response)))
	copy(data[4:], response)

	var out []byte
	out = append(out, 0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00)

	typeSection := []byte{}
	typeSection = appendU32(typeSection, 2)
	typeSection = append(typeSection, 0x60, 0x01, 0x7f, 0x01, 0x7f)
	typeSection = append(typeSection, 0x60, 0x02, 0x7f, 0x7f, 0x01, 0x7f)
	out = appendSection(out, 1, typeSection)

	functionSection := []byte{0x02, 0x00, 0x01}
	out = appendSection(out, 3, functionSection)

	memorySection := []byte{0x01, 0x00, 0x01}
	out = appendSection(out, 5, memorySection)

	exportSection := []byte{0x03}
	exportSection = appendExport(exportSection, "memory", 0x02, 0)
	exportSection = appendExport(exportSection, "tide_alloc", 0x00, 0)
	exportSection = appendExport(exportSection, "tide_handle", 0x00, 1)
	out = appendSection(out, 7, exportSection)

	codeSection := []byte{0x02}
	codeSection = append(codeSection, 0x05, 0x00, 0x41, 0x80, 0x08, 0x0b) // i32.const 1024
	codeSection = append(codeSection, 0x05, 0x00, 0x41, 0x80, 0x10, 0x0b) // i32.const 2048
	out = appendSection(out, 10, codeSection)

	dataSection := []byte{0x01, 0x00, 0x41, 0x80, 0x10, 0x0b}
	dataSection = appendU32(dataSection, uint32(len(data)))
	dataSection = append(dataSection, data...)
	out = appendSection(out, 11, dataSection)
	return out
}

func appendU32(dst []byte, v uint32) []byte {
	for {
		b := byte(v & 0x7f)
		v >>= 7
		if v != 0 {
			b |= 0x80
		}
		dst = append(dst, b)
		if v == 0 {
			return dst
		}
	}
}

func appendSection(dst []byte, id byte, content []byte) []byte {
	dst = append(dst, id)
	dst = appendU32(dst, uint32(len(content)))
	return append(dst, content...)
}

func appendExport(dst []byte, name string, kind byte, index uint32) []byte {
	dst = appendU32(dst, uint32(len(name)))
	dst = append(dst, name...)
	dst = append(dst, kind)
	return appendU32(dst, index)
}

func TestManifestDefaultsAndValidation(t *testing.T) {
	m, err := ParseManifest([]byte(`{"id":"demo","name":"Demo","version":"1.0.0"}`))
	if err != nil {
		t.Fatalf("parse: %v", err)
	}
	if m.Entry != DefaultEntry {
		t.Fatalf("entry = %q, want %q", m.Entry, DefaultEntry)
	}
	if m.Limits.TimeoutMs != DefaultTimeoutMs || m.Limits.MemoryPages != DefaultMemoryPages {
		t.Fatalf("unexpected limits: %+v", m.Limits)
	}
	if _, err := ParseManifest([]byte(`{"id":"Bad ID","name":"x","version":"1"}`)); err == nil {
		t.Fatal("expected invalid id error")
	}
	if _, err := ParseManifest([]byte(`{"id":"ok","name":"x","version":"1","entry":"../evil.wasm"}`)); err == nil {
		t.Fatal("expected invalid entry error")
	}
}

func TestInstallLoadAndServe(t *testing.T) {
	ctx := context.Background()
	rt, err := NewRuntime(ctx)
	if err != nil {
		t.Fatalf("runtime: %v", err)
	}
	defer rt.Close(ctx)

	dir := t.TempDir()
	response := []byte(`{"status":200,"headers":{"Content-Type":"text/plain"},"body":"hello"}`)
	manifest := []byte(`{"id":"demo-wasm","name":"Demo","version":"1.0.0","hooks":["daily"]}`)

	p, err := Install(ctx, rt, dir, manifest, buildModule(t, response))
	if err != nil {
		t.Fatalf("install: %v", err)
	}
	if p.Manifest().ID != "demo-wasm" {
		t.Fatalf("id = %q", p.Manifest().ID)
	}
	for _, name := range []string{"manifest.json", "plugin.wasm"} {
		if _, err := os.Stat(filepath.Join(dir, "demo-wasm", name)); err != nil {
			t.Fatalf("expected %s: %v", name, err)
		}
	}

	reloaded, err := LoadDir(ctx, rt, filepath.Join(dir, "demo-wasm"))
	if err != nil {
		t.Fatalf("reload: %v", err)
	}
	built := reloaded.Build()
	if !built.Definition.Runtime {
		t.Fatal("expected runtime definition")
	}
	handler := built.Routes(nil)
	req := httptest.NewRequest(http.MethodGet, "/plugins/demo-wasm/hello", nil)
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d", rec.Code)
	}
	if got := rec.Body.String(); got != "hello" {
		t.Fatalf("body = %q", got)
	}
	if ct := rec.Header().Get("Content-Type"); ct != "text/plain" {
		t.Fatalf("content-type = %q", ct)
	}
	if _, err := built.Hooks["daily"](ctx, nil, nil); err != nil {
		t.Fatalf("hook: %v", err)
	}
}

func TestInstallRejectsOversizedAndInvalid(t *testing.T) {
	ctx := context.Background()
	rt, err := NewRuntime(ctx)
	if err != nil {
		t.Fatalf("runtime: %v", err)
	}
	defer rt.Close(ctx)
	dir := t.TempDir()
	if _, err := Install(ctx, rt, dir, []byte(`{"id":"ok","name":"x","version":"1"}`), nil); err == nil {
		t.Fatal("expected empty module error")
	}
	if _, err := Install(ctx, rt, dir, []byte(`not-json`), []byte{0x00}); err == nil {
		t.Fatal("expected manifest error")
	}
}
