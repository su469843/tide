package appcenter

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"regexp"
	"strconv"
	"strings"
)

var (
	slugPattern    = regexp.MustCompile(`^[a-z0-9][a-z0-9-]{2,63}(_[a-z0-9][a-z0-9-]{0,31})?$`)
	authorPattern  = regexp.MustCompile(`^[a-z0-9][a-z0-9-]{0,31}_[a-z0-9][a-z0-9-]{1,31}$`)
	versionPattern = regexp.MustCompile(`^[0-9]+(\.[0-9]+){1,2}([-+][A-Za-z0-9.-]+)?$`)
	shaPattern     = regexp.MustCompile(`^[a-fA-F0-9]{64}$`)
)

func text(value string, max int) string {
	value = strings.TrimSpace(value)
	if len([]rune(value)) > max {
		return string([]rune(value)[:max])
	}
	return value
}

func validSlug(value string) bool {
	return slugPattern.MatchString(value)
}

func validAuthorSlug(value string) bool {
	return authorPattern.MatchString(value)
}

func validVersion(value string) bool {
	return versionPattern.MatchString(value)
}

func validSHA(value string) bool {
	return shaPattern.MatchString(value)
}

func validHTTPS(value string) bool {
	parsed, err := url.Parse(value)
	return err == nil && parsed.Scheme == "https" && parsed.Host != "" && parsed.User == nil
}

func optionalHTTPS(value string) bool {
	return value == "" || validHTTPS(value)
}

func queryInt(value string, fallback, min, max int) int {
	if value == "" {
		return fallback
	}
	parsed, err := strconv.Atoi(value)
	if err != nil {
		return fallback
	}
	if parsed < min {
		return min
	}
	if parsed > max {
		return max
	}
	return parsed
}

func decodeJSON(w http.ResponseWriter, r *http.Request, target any) error {
	r.Body = http.MaxBytesReader(w, r.Body, 1<<20)
	decoder := json.NewDecoder(r.Body)
	if err := decoder.Decode(target); err != nil {
		return fmt.Errorf("请求格式错误")
	}
	return nil
}

func normalizePage(page, size int) (int, int) {
	if page < 1 {
		page = 1
	}
	if size < 1 {
		size = 24
	}
	if size > 48 {
		size = 48
	}
	return page, size
}
