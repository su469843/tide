//go:build tidehub

package appcenter

import (
	"fmt"
	"strconv"
	"strings"
)

func validateDeveloper(input developerRequest) error {
	if n := len([]rune(input.DisplayName)); n < 2 || n > 60 {
		return fmt.Errorf("展示名称需为 2-60 字")
	}
	if n := len([]rune(input.RealName)); n < 2 || n > 60 {
		return fmt.Errorf("真实姓名需为 2-60 字")
	}
	if n := len([]rune(input.Contact)); n < 5 || n > 160 {
		return fmt.Errorf("联系方式需为 5-160 字")
	}
	if n := len([]rune(input.Experience)); n < 10 || n > 2000 {
		return fmt.Errorf("开发经历需为 10-2000 字")
	}
	if !optionalHTTPS(input.Portfolio) {
		return fmt.Errorf("作品链接需使用 HTTPS")
	}
	return nil
}

func validateAppMeta(input appRequest) (App, error) {
	app := App{
		Name:        text(input.Name, 80),
		Slug:        strings.ToLower(text(input.Slug, 64)),
		Kind:        strings.ToLower(text(input.Kind, 16)),
		Summary:     text(input.Summary, 200),
		Description: text(input.Description, 20000),
		Homepage:    text(input.Homepage, 255),
		RepoURL:     text(input.RepoURL, 255),
		License:     text(input.License, 40),
	}
	if n := len([]rune(app.Name)); n < 2 || n > 80 {
		return App{}, fmt.Errorf("应用名称需为 2-80 字")
	}
	if !validSlug(app.Slug) {
		return App{}, fmt.Errorf("应用标识需为 3-64 位小写字母、数字或短横线")
	}
	if !IsKind(app.Kind) {
		return App{}, fmt.Errorf("应用类型需为 plugin 或 theme")
	}
	if n := len([]rune(app.Summary)); n < 10 || n > 200 {
		return App{}, fmt.Errorf("应用摘要需为 10-200 字")
	}
	if n := len([]rune(app.Description)); n < 20 || n > 20000 {
		return App{}, fmt.Errorf("应用说明需为 20-20000 字")
	}
	if app.License == "" || len([]rune(app.License)) > 40 {
		return App{}, fmt.Errorf("许可证需为 1-40 字")
	}
	if !optionalHTTPS(app.Homepage) {
		return App{}, fmt.Errorf("项目主页需使用 HTTPS")
	}
	if !optionalHTTPS(app.RepoURL) {
		return App{}, fmt.Errorf("代码仓库需使用 HTTPS")
	}
	return app, nil
}

func validateVersion(input versionRequest) (AppVersion, error) {
	release := AppVersion{
		Version:        text(input.Version, 32),
		MinTideVersion: text(input.MinTideVersion, 32),
		MaxTideVersion: text(input.MaxTideVersion, 32),
		DownloadURL:    text(input.DownloadURL, 500),
		SHA256:         strings.ToLower(text(input.SHA256, 64)),
		Changelog:      text(input.Changelog, 5000),
	}
	if !validVersion(release.Version) {
		return AppVersion{}, fmt.Errorf("版本号格式无效")
	}
	if release.MinTideVersion != "" && !validVersion(release.MinTideVersion) {
		return AppVersion{}, fmt.Errorf("最低 Tide 版本格式无效")
	}
	if release.MaxTideVersion != "" && !validVersion(release.MaxTideVersion) {
		return AppVersion{}, fmt.Errorf("最高 Tide 版本格式无效")
	}
	if release.MinTideVersion != "" && release.MaxTideVersion != "" &&
		compareVersion(release.MinTideVersion, release.MaxTideVersion) > 0 {
		return AppVersion{}, fmt.Errorf("最低 Tide 版本不能高于最高 Tide 版本")
	}
	if !validHTTPS(release.DownloadURL) {
		return AppVersion{}, fmt.Errorf("下载地址需使用 HTTPS")
	}
	if !validSHA(release.SHA256) {
		return AppVersion{}, fmt.Errorf("SHA-256 需为 64 位十六进制字符串")
	}
	if n := len([]rune(release.Changelog)); n < 1 || n > 5000 {
		return AppVersion{}, fmt.Errorf("更新说明需为 1-5000 字")
	}
	return release, nil
}

func validateNewApp(input appRequest) (App, AppVersion, error) {
	app, err := validateAppMeta(input)
	if err != nil {
		return App{}, AppVersion{}, err
	}
	release, err := validateVersion(versionRequest{
		Version: input.Version, MinTideVersion: input.MinTideVersion,
		MaxTideVersion: input.MaxTideVersion, DownloadURL: input.DownloadURL,
		SHA256: input.SHA256, Changelog: input.Changelog,
	})
	if err != nil {
		return App{}, AppVersion{}, err
	}
	return app, release, nil
}

func compareVersion(a, b string) int {
	partsA := versionNumbers(a)
	partsB := versionNumbers(b)
	for i := 0; i < 3; i++ {
		if partsA[i] < partsB[i] {
			return -1
		}
		if partsA[i] > partsB[i] {
			return 1
		}
	}
	return 0
}

func versionNumbers(value string) [3]int {
	value = strings.SplitN(value, "-", 2)[0]
	value = strings.SplitN(value, "+", 2)[0]
	parts := strings.Split(value, ".")
	var out [3]int
	for i := 0; i < len(parts) && i < 3; i++ {
		out[i], _ = strconv.Atoi(parts[i])
	}
	return out
}

// tideVersionCompatible reports whether the running Tide version satisfies the
// declared [min, max] range. Empty bounds are treated as open.
func tideVersionCompatible(min, max string) bool {
	if min != "" && compareVersion(Version, min) < 0 {
		return false
	}
	if max != "" && compareVersion(Version, max) > 0 {
		return false
	}
	return true
}
