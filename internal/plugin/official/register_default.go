//go:build !official

// Package official contains Tide's official-only plugins. The default build
// leaves the package empty so community editions only ship the core registry.
package official

import "github.com/hk0/tide/internal/plugin"

// Register is a no-op in community builds. Build with -tags official on the
// official Hub to include image, mail, and WHOIS plugins.
func Register(_ *plugin.Registry) error {
	return nil
}
