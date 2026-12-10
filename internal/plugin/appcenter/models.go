package appcenter

import (
	"time"

	"github.com/hk0/tide/internal/store"
)

const (
	KindPlugin = "plugin"
	KindTheme  = "theme"

	DeveloperPending  = "pending"
	DeveloperApproved = "approved"
	DeveloperRejected = "rejected"
	DeveloperRevoked  = "revoked"

	AppDraft     = "draft"
	AppPending   = "pending"
	AppPublished = "published"
	AppRejected  = "rejected"
	AppArchived  = "archived"

	VersionPending   = "pending"
	VersionPublished = "published"
	VersionRejected  = "rejected"
	VersionArchived  = "archived"

	ModeClient = "client"
	ModeHub    = "hub"
)

type Developer struct {
	ID          uint        `gorm:"primaryKey" json:"id"`
	UserID      uint        `gorm:"uniqueIndex;not null" json:"userId"`
	DisplayName string      `gorm:"size:60;not null" json:"displayName"`
	RealName    string      `gorm:"size:60;not null" json:"realName"`
	Contact     string      `gorm:"size:160;not null" json:"contact"`
	Experience  string      `gorm:"type:text" json:"experience"`
	Portfolio   string      `gorm:"size:255" json:"portfolio"`
	Status      string      `gorm:"size:16;index;default:pending" json:"status"`
	ReviewNote  string      `gorm:"size:500" json:"reviewNote"`
	ReviewedBy  uint        `json:"reviewedBy"`
	ReviewedAt  *time.Time  `json:"reviewedAt,omitempty"`
	CreatedAt   time.Time   `json:"createdAt"`
	UpdatedAt   time.Time   `json:"updatedAt"`
	User        *store.User `gorm:"foreignKey:UserID" json:"user,omitempty"`
}

func (Developer) TableName() string { return "appcenter_developers" }

type App struct {
	ID          uint         `gorm:"primaryKey" json:"id"`
	OwnerID     uint         `gorm:"index;not null" json:"ownerId"`
	Slug        string       `gorm:"uniqueIndex;size:64;not null" json:"slug"`
	Kind        string       `gorm:"size:16;index;not null" json:"kind"`
	Name        string       `gorm:"size:80;not null" json:"name"`
	Summary     string       `gorm:"size:200" json:"summary"`
	Description string       `gorm:"type:text" json:"description"`
	Homepage    string       `gorm:"size:255" json:"homepage"`
	RepoURL     string       `gorm:"size:255" json:"repoUrl"`
	License     string       `gorm:"size:40" json:"license"`
	Status      string       `gorm:"size:16;index;default:draft" json:"status"`
	Featured    bool         `json:"featured"`
	PriceCoins  int          `gorm:"default:0" json:"priceCoins"`
	Downloads   int64        `gorm:"default:0" json:"downloads"`
	ReviewNote  string       `gorm:"size:500" json:"reviewNote"`
	ReviewedBy  uint         `json:"reviewedBy"`
	ReviewedAt  *time.Time   `json:"reviewedAt,omitempty"`
	PublishedAt *time.Time   `json:"publishedAt,omitempty"`
	CreatedAt   time.Time    `json:"createdAt"`
	UpdatedAt   time.Time    `json:"updatedAt"`
	Owner       *store.User  `gorm:"foreignKey:OwnerID" json:"owner,omitempty"`
	Versions    []AppVersion `gorm:"foreignKey:AppID" json:"versions,omitempty"`
}

func (App) TableName() string { return "appcenter_apps" }

type AppVersion struct {
	ID             uint       `gorm:"primaryKey" json:"id"`
	AppID          uint       `gorm:"uniqueIndex:idx_appcenter_version;index;not null" json:"appId"`
	Version        string     `gorm:"uniqueIndex:idx_appcenter_version;size:32;not null" json:"version"`
	MinTideVersion string     `gorm:"size:32" json:"minTideVersion"`
	MaxTideVersion string     `gorm:"size:32" json:"maxTideVersion"`
	DownloadURL    string     `gorm:"size:500;not null" json:"downloadUrl"`
	SHA256         string     `gorm:"size:64;not null" json:"sha256"`
	Changelog      string     `gorm:"type:text" json:"changelog"`
	Status         string     `gorm:"size:16;index;default:pending" json:"status"`
	ReviewNote     string     `gorm:"size:500" json:"reviewNote"`
	ReviewedBy     uint       `json:"reviewedBy"`
	ReviewedAt     *time.Time `json:"reviewedAt,omitempty"`
	PublishedAt    *time.Time `json:"publishedAt,omitempty"`
	CreatedAt      time.Time  `json:"createdAt"`
	UpdatedAt      time.Time  `json:"updatedAt"`
}

func (AppVersion) TableName() string { return "appcenter_app_versions" }

// AppPurchase records that a member paid the coin price of a paid app. It
// makes repeat downloads free and prevents double charging.
type AppPurchase struct {
	ID         uint      `gorm:"primaryKey" json:"id"`
	AppID      uint      `gorm:"uniqueIndex:idx_appcenter_purchase;not null" json:"appId"`
	UserID     uint      `gorm:"uniqueIndex:idx_appcenter_purchase;not null" json:"userId"`
	Coins      int       `json:"coins"`
	Commission int       `json:"commission"`
	CreatedAt  time.Time `json:"createdAt"`
}

func (AppPurchase) TableName() string { return "appcenter_purchases" }

func IsKind(value string) bool {
	return value == KindPlugin || value == KindTheme
}

func IsDeveloperStatus(value string) bool {
	switch value {
	case DeveloperPending, DeveloperApproved, DeveloperRejected, DeveloperRevoked:
		return true
	default:
		return false
	}
}

func IsAppStatus(value string) bool {
	switch value {
	case AppDraft, AppPending, AppPublished, AppRejected, AppArchived:
		return true
	default:
		return false
	}
}
