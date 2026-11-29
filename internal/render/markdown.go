package render

import (
	"bytes"
	"sync"

	"github.com/microcosm-cc/bluemonday"
	"github.com/yuin/goldmark"
	"github.com/yuin/goldmark/extension"
	"github.com/yuin/goldmark/parser"
	"github.com/yuin/goldmark/renderer/html"
)

type Renderer struct {
	md *goldmark.Markdown
	pm *bluemonday.Policy
}

var (
	once     sync.Once
	instance *Renderer
)

func New() *Renderer {
	once.Do(func() {
		md := goldmark.New(
			goldmark.WithExtensions(extension.GFM),
			goldmark.WithParserOptions(parser.WithAutoHeadingID()),
			goldmark.WithRendererOptions(html.WithHardWraps()),
		)
		instance = &Renderer{md: &md, pm: bluemonday.UGCPolicy()}
	})
	return instance
}

func (r *Renderer) HTML(src string) string {
	var buf bytes.Buffer
	if err := (*r.md).Convert([]byte(src), &buf); err != nil {
		return ""
	}
	return r.pm.Sanitize(buf.String())
}
