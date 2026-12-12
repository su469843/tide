package main

import (
	"context"
	"crypto/rand"
	"embed"
	"encoding/hex"
	"errors"
	"flag"
	"fmt"
	"io/fs"
	"log"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"strings"
	"syscall"
	"time"

	"gorm.io/gorm"

	"github.com/hk0/tide/internal/api"
	"github.com/hk0/tide/internal/backup"
	"github.com/hk0/tide/internal/config"
	"github.com/hk0/tide/internal/jobs"
	"github.com/hk0/tide/internal/store"
)

//go:embed all:plugins
var bundledPlugins embed.FS

//go:embed VERSION
var versionFile string

// seedBundledPlugins copies the plugins/ tree embedded at build time into the
// runtime plugins directory the first time each plugin is missing. Existing
// installs keep their on-disk copy so local edits or newer uploads win.
func seedBundledPlugins(dir string) {
	entries, err := fs.ReadDir(bundledPlugins, "plugins")
	if err != nil {
		return
	}
	for _, entry := range entries {
		if !entry.IsDir() {
			continue
		}
		if _, err := os.Stat(filepath.Join(dir, entry.Name(), "manifest.json")); err == nil {
			continue
		}
		_ = fs.WalkDir(bundledPlugins, "plugins/"+entry.Name(), func(path string, d fs.DirEntry, walkErr error) error {
			if walkErr != nil || d.IsDir() {
				return nil
			}
			rel := strings.TrimPrefix(path, "plugins/")
			target := filepath.Join(dir, rel)
			if err := os.MkdirAll(filepath.Dir(target), 0o755); err != nil {
				return nil
			}
			data, err := bundledPlugins.ReadFile(path)
			if err != nil {
				return nil
			}
			_ = os.WriteFile(target, data, 0o644)
			return nil
		})
	}
}

func main() {
	initLogging()

	portFlag := flag.Int("port", 0, "override listen port")
	flag.Parse()

	// 版本号唯一来源：编译期嵌入的 VERSION 文件。
	api.SetAppVersion(versionFile)

	cfg := config.Load()
	port := cfg.Port
	if *portFlag > 0 {
		port = *portFlag
	}

	_ = os.MkdirAll("data/uploads", 0o755)
	seedBundledPlugins(filepath.Join(config.Dir, "plugins"))

	var db *gorm.DB
	if cfg.Installed {
		// 后台提交的恢复任务在打开数据库之前应用：旧库留档，pending 顶替。
		if err := backup.ApplyPending(cfg.DB, config.Dir); err != nil {
			log.Printf("待恢复数据库应用失败: %v", err)
		}
		opened, err := store.Open(cfg.DB)
		if err != nil {
			log.Fatalf("数据库连接失败: %v", err)
		}
		if err := store.Migrate(opened); err != nil {
			log.Fatalf("数据表检查失败: %v", err)
		}
		api.EnsureFTS(opened)
		_ = store.Seed(opened, cfg.SiteName)
		db = opened
	}

	srv := api.New(cfg, db)

	jobsCtx, cancelJobs := context.WithCancel(context.Background())
	defer cancelJobs()
	if cfg.Installed {
		jobs.Start(jobsCtx, srv.DB())
		// 定时备份由管理员在后台开关，这里只负责按设置的间隔唤醒检查。
		jobs.StartBackupScheduler(jobsCtx, srv.DB(), config.Dir, func() string { return versionFile })
		// 插件定时钩子：每分钟一次节拍，由插件自己判断是否到点。
		srv.StartPluginScheduler(jobsCtx)
	}

	if !cfg.Installed && os.Getenv("TIDE_AUTO_INSTALL") == "1" {
		name := envOr("TIDE_SITE_NAME", "潮汐社区")
		tagline := envOr("TIDE_TAGLINE", "让每一次讨论都泛起涟漪")
		user := envOr("TIDE_ADMIN_USER", "admin")
		email := envOr("TIDE_ADMIN_EMAIL", "admin@example.com")
		pass := os.Getenv("TIDE_ADMIN_PASSWORD")
		if pass == "" {
			generated, err := temporaryPassword()
			if err != nil {
				log.Fatalf("生成临时管理员密码失败: %v", err)
			}
			pass = generated
			log.Printf("未提供 TIDE_ADMIN_PASSWORD，已生成临时密码: %s", pass)
		}
		if err := srv.AutoInstall(name, tagline, user, email, pass); err != nil {
			log.Fatalf("自动安装失败: %v", err)
		}
		log.Printf("站点已自动安装，管理员: %s", user)
	}

	httpSrv := &http.Server{
		Addr:              fmt.Sprintf(":%d", port),
		Handler:           srv.Router(),
		ReadHeaderTimeout: 10 * time.Second,
	}

	go func() {
		log.Printf("潮汐社区启动于 http://0.0.0.0:%d (installed=%v)", port, cfg.Installed)
		if err := httpSrv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Fatalf("服务启动失败: %v", err)
		}
	}()

	stop := make(chan os.Signal, 1)
	signal.Notify(stop, syscall.SIGINT, syscall.SIGTERM)
	<-stop
	cancelJobs()
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	_ = httpSrv.Shutdown(ctx)
	log.Println("已退出")
}

func temporaryPassword() (string, error) {
	b := make([]byte, 18)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	return "tide-" + hex.EncodeToString(b), nil
}

func envOr(key, def string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return def
}

// initLogging 配置结构化日志级别，可用 TIDE_LOG_LEVEL=debug|info|warn|error 覆盖。
// 访问日志在 info 级别下只输出慢请求与 5xx，debug 级别才逐条打印。
func initLogging() {
	level := slog.LevelInfo
	switch strings.ToLower(strings.TrimSpace(os.Getenv("TIDE_LOG_LEVEL"))) {
	case "debug":
		level = slog.LevelDebug
	case "warn":
		level = slog.LevelWarn
	case "error":
		level = slog.LevelError
	}
	slog.SetDefault(slog.New(slog.NewTextHandler(os.Stderr, &slog.HandlerOptions{Level: level})))
}
