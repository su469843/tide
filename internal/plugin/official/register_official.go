//go:build official

package official

import "github.com/hk0/tide/internal/plugin"

// Register adds the official Hub plugins. They stay disabled until an
// administrator enables each extension from the app center.
func Register(registry *plugin.Registry) error {
	for _, build := range []func() plugin.Plugin{newImageOptimizer, newMailTemplate, newWhois, newMusic} {
		if err := registry.Register(build()); err != nil {
			return err
		}
	}
	return nil
}
