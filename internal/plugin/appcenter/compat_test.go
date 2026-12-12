//go:build tidehub

package appcenter

import "testing"

func TestTideVersionCompatible(t *testing.T) {
	tests := []struct {
		name string
		min  string
		max  string
		want bool
	}{
		{name: "no bounds", want: true},
		{name: "min below current", min: "0.10.0", want: true},
		{name: "min equal current", min: Version, want: true},
		{name: "min above current", min: "9.0.0", want: false},
		{name: "max above current", max: "9.0.0", want: true},
		{name: "max equal current", max: Version, want: true},
		{name: "max below current", max: "0.10.0", want: false},
		{name: "inside range", min: "0.10.0", max: "9.0.0", want: true},
		{name: "outside range", min: "9.0.0", max: "10.0.0", want: false},
	}
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			if got := tideVersionCompatible(test.min, test.max); got != test.want {
				t.Fatalf("tideVersionCompatible(%q, %q) = %v; want %v", test.min, test.max, got, test.want)
			}
		})
	}
}
