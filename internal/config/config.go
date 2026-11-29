package config

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
)

type DBConfig struct {
	Driver string `json:"driver"`
	DSN    string `json:"dsn"`
}

type Config struct {
	Installed bool     `json:"installed"`
	SiteName  string   `json:"siteName"`
	Tagline   string   `json:"tagline"`
	BaseURL   string   `json:"baseUrl"`
	Port      int      `json:"port"`
	Secret    string   `json:"secret"`
	DB        DBConfig `json:"db"`
}

const Dir = "data"
const File = "data/config.json"

func Default() *Config {
	return &Config{
		SiteName: "潮汐社区",
		Tagline:  "让每一次讨论都泛起涟漪",
		Port:     3910,
		Secret:   randomSecret(),
		DB:       DBConfig{Driver: "sqlite", DSN: filepath.Join(Dir, "tide.db")},
	}
}

func Load() *Config {
	b, err := os.ReadFile(File)
	if err != nil {
		return Default()
	}
	c := Default()
	if err := json.Unmarshal(b, c); err != nil {
		return Default()
	}
	if c.Secret == "" {
		c.Secret = randomSecret()
	}
	if c.Port == 0 {
		c.Port = 3910
	}
	if c.SiteName == "" {
		c.SiteName = "潮汐社区"
	}
	return c
}

func (c *Config) Save() error {
	if err := os.MkdirAll(Dir, 0o755); err != nil {
		return err
	}
	b, err := json.MarshalIndent(c, "", "  ")
	if err != nil {
		return err
	}
	tmp := File + ".tmp"
	if err := os.WriteFile(tmp, b, 0o600); err != nil {
		return err
	}
	return os.Rename(tmp, File)
}

func randomSecret() string {
	b := make([]byte, 32)
	if _, err := rand.Read(b); err != nil {
		return fmt.Sprintf("%d", os.Getpid())
	}
	return hex.EncodeToString(b)
}
