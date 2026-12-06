package main

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"flag"
	"fmt"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"gorm.io/gorm"

	"github.com/hk0/tide/internal/api"
	"github.com/hk0/tide/internal/config"
	"github.com/hk0/tide/internal/jobs"
	"github.com/hk0/tide/internal/store"
)

func main() {
	portFlag := flag.Int("port", 0, "override listen port")
	flag.Parse()

	cfg := config.Load()
	port := cfg.Port
	if *portFlag > 0 {
		port = *portFlag
	}

	_ = os.MkdirAll("data/uploads", 0o755)

	var db *gorm.DB
	if cfg.Installed {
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
