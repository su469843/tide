package api

import (
	"flag"
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"testing"

	"github.com/go-chi/chi/v5"
)

// updateAPIRoutes 重新生成 docs/API_ROUTES.md，路由改动后跑一次即可。
var updateAPIRoutes = flag.Bool("update-api-routes", false, "regenerate docs/API_ROUTES.md")

var apiRoutesPath = filepath.Join("..", "..", "docs", "API_ROUTES.md")

type apiRoute struct {
	Method string
	Path   string
}

func collectAPIRoutes(t *testing.T, handler http.Handler) []apiRoute {
	t.Helper()
	seen := map[apiRoute]bool{}
	var out []apiRoute
	walkRoutes(t, handler, func(method, path string) {
		if method == "" {
			method = "ANY"
		}
		route := apiRoute{Method: strings.ToUpper(method), Path: path}
		if seen[route] {
			return
		}
		seen[route] = true
		out = append(out, route)
	})
	sort.Slice(out, func(i, j int) bool {
		if out[i].Path == out[j].Path {
			return out[i].Method < out[j].Method
		}
		return out[i].Path < out[j].Path
	})
	return out
}

func walkRoutes(t *testing.T, handler http.Handler, fn func(method, path string)) {
	t.Helper()
	routes, ok := handler.(chi.Routes)
	if !ok {
		t.Fatalf("路由不是 chi.Routes: %T", handler)
	}
	err := chi.Walk(routes, func(method, route string, _ http.Handler, _ ...func(http.Handler) http.Handler) error {
		if route != "/api" && !strings.HasPrefix(route, "/api/") {
			return nil
		}
		fn(method, route)
		return nil
	})
	if err != nil {
		t.Fatalf("枚举路由失败: %v", err)
	}
}

func renderAPIRoutes(routes []apiRoute) string {
	var b strings.Builder
	b.WriteString("# API 路由清单\n\n")
	b.WriteString("> 本文件由 `make api-routes`（`go test ./internal/api -run TestAPIRoutesDoc -args -update-api-routes`）生成，请勿手改。\n")
	b.WriteString("> 路由增删会先改这里，再同步到 [API 说明](API.md) 的表格；CI 会对账。`ANY` 表示未限定方法。\n")
	b.WriteString("> 插件自身的子路由（如 `/api/plugins/content-review/admin/settings`）由 `/api/plugins/{id}/*` 分发，不单独列出。\n\n")
	fmt.Fprintf(&b, "共 %d 个接口，均以 `/api` 开头。\n\n", len(routes))
	b.WriteString("| 方法 | 路径 |\n| --- | --- |\n")
	for _, route := range routes {
		fmt.Fprintf(&b, "| %s | `%s` |\n", route.Method, route.Path)
	}
	return b.String()
}

func TestAPIRoutesDoc(t *testing.T) {
	server, _, _ := newTestServer(t)
	routes := collectAPIRoutes(t, server.Router())
	if len(routes) == 0 {
		t.Fatal("未枚举到任何 /api 路由")
	}
	got := renderAPIRoutes(routes)
	if *updateAPIRoutes {
		if err := os.WriteFile(apiRoutesPath, []byte(got), 0o644); err != nil {
			t.Fatalf("写入 %s: %v", apiRoutesPath, err)
		}
		t.Logf("已更新 %s（%d 条路由）", apiRoutesPath, len(routes))
		return
	}
	raw, err := os.ReadFile(apiRoutesPath)
	if err != nil {
		t.Fatalf("读取 %s 失败（先跑 -update-api-routes 生成）: %v", apiRoutesPath, err)
	}
	if want := string(raw); want != got {
		t.Fatalf("docs/API_ROUTES.md 与路由不一致，请执行 `make api-routes` 后重新提交。\n--- 磁盘 ---\n%s\n--- 生成 ---\n%s", want, got)
	}
}

// routePattern 把 chi 的 {param} 与末尾 * 转成匹配具体路径的正则，用于校验文档里的具体实例。
func routePattern(path string) *regexp.Regexp {
	if re, ok := patternCache[path]; ok {
		return re
	}
	escaped := regexp.QuoteMeta(path)
	escaped = regexp.MustCompile(`\\?\{[^}]+\}`).ReplaceAllString(escaped, `[^/]+`)
	if strings.HasSuffix(escaped, `/\*`) {
		escaped = strings.TrimSuffix(escaped, `/\*`) + `/.*`
	} else if strings.HasSuffix(escaped, `\*`) {
		escaped = strings.TrimSuffix(escaped, `\*`) + `.*`
	}
	re := regexp.MustCompile("^" + escaped + "$")
	patternCache[path] = re
	return re
}

var patternCache = map[string]*regexp.Regexp{}

func matchAnyRoutePattern(patterns map[string]*regexp.Regexp, route apiRoute) bool {
	for path, re := range patterns {
		if re.MatchString(route.Path) {
			if strings.Contains(path, "/*") || strings.Contains(path, "*") {
				return true
			}
		}
	}
	return false
}

// docs/API.md 里的表格路径必须真实存在，避免文档描述已删除或改名的接口。
func TestAPITablesReferenceExistingRoutes(t *testing.T) {
	server, _, _ := newTestServer(t)
	routes := collectAPIRoutes(t, server.Router())
	exists := map[apiRoute]bool{}
	paths := map[string]bool{}
	for _, route := range routes {
		exists[route] = true
		paths[route.Path] = true
	}

	raw, err := os.ReadFile(filepath.Join("..", "..", "docs", "API.md"))
	if err != nil {
		t.Fatalf("读取 docs/API.md: %v", err)
	}
	patterns := map[string]*regexp.Regexp{}
	for route := range exists {
		patterns[route.Path] = routePattern(route.Path)
	}
	row := regexp.MustCompile("^\\|\\s*(GET|POST|PUT|PATCH|DELETE)\\s*\\|\\s*`([^`]+)`")
	checked := 0
	var missing []string
	for _, line := range strings.Split(string(raw), "\n") {
		m := row.FindStringSubmatch(strings.TrimSpace(line))
		if m == nil {
			continue
		}
		checked++
		route := apiRoute{Method: m[1], Path: m[2]}
		if exists[route] || exists[apiRoute{Method: "ANY", Path: route.Path}] || matchAnyRoutePattern(patterns, route) {
			continue
		}
		missing = append(missing, m[1]+" "+m[2])
	}
	if checked == 0 {
		t.Fatal("docs/API.md 未解析到任何接口表格")
	}
	if len(missing) > 0 {
		sort.Strings(missing)
		t.Fatalf("docs/API.md 引用了不存在的接口：\n%s", strings.Join(missing, "\n"))
	}
}
