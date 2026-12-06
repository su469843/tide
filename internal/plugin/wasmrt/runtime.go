package wasmrt

import (
	"context"
	"sync"

	"github.com/tetratelabs/wazero"
)

// Runtime owns a single wazero runtime shared by all installed WASM plugins.
// Each call instantiates a fresh module so plugin state cannot leak between
// requests, while compiled code is reused for speed.
type Runtime struct {
	rt wazero.Runtime
	mu sync.Mutex
}

// NewRuntime builds a wazero runtime with a hard cap on guest memory. The cap
// is runtime-wide; individual plugins additionally gate concurrency and time.
func NewRuntime(ctx context.Context) (*Runtime, error) {
	cfg := wazero.NewRuntimeConfig().WithMemoryLimitPages(DefaultMemoryPages)
	return &Runtime{rt: wazero.NewRuntimeWithConfig(ctx, cfg)}, nil
}

// Compile validates and compiles a module once at install/load time.
func (r *Runtime) Compile(ctx context.Context, module []byte) (wazero.CompiledModule, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	return r.rt.CompileModule(ctx, module)
}

// Close releases the underlying runtime. It should be called once on shutdown.
func (r *Runtime) Close(ctx context.Context) error {
	if r == nil || r.rt == nil {
		return nil
	}
	return r.rt.Close(ctx)
}

// Available reports whether the runtime is usable.
func (r *Runtime) Available() bool {
	return r != nil && r.rt != nil
}
