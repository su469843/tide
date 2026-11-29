package store

import "time"

type User struct {
	ID           uint      `gorm:"primaryKey" json:"id"`
	Username     string    `gorm:"uniqueIndex;size:32;not null" json:"-"`
	Nickname     string    `gorm:"size:32" json:"nickname"`
	Email        string    `gorm:"uniqueIndex;size:160;not null" json:"-"`
	QQ           string    `gorm:"size:20" json:"-"`
	PasswordHash string    `gorm:"size:255;not null" json:"-"`
	Role         string    `gorm:"size:16;default:member;index" json:"role"`
	Avatar       string    `gorm:"size:255" json:"avatar"`
	Bio          string    `gorm:"size:255" json:"bio"`
	Status       string    `gorm:"size:16;default:active" json:"status"`
	TopicCount   int       `json:"topicCount"`
	PostCount    int       `json:"postCount"`
	CreatedAt    time.Time `json:"createdAt"`
	LastSeenAt   time.Time `json:"lastSeenAt"`
}

type Session struct {
	Token     string    `gorm:"primaryKey;size:64"`
	UserID    uint      `gorm:"index;not null"`
	ExpiresAt time.Time `gorm:"index"`
	IP        string    `gorm:"size:64"`
	UserAgent string    `gorm:"size:255"`
	CreatedAt time.Time
}

type Category struct {
	ID          uint      `gorm:"primaryKey" json:"id"`
	Slug        string    `gorm:"uniqueIndex;size:64;not null" json:"slug"`
	Name        string    `gorm:"size:64;not null" json:"name"`
	Description string    `gorm:"size:255" json:"description"`
	Color       string    `gorm:"size:32" json:"color"`
	Position    int       `gorm:"default:0" json:"position"`
	TopicCount  int       `json:"topicCount"`
	CreatedAt   time.Time `json:"createdAt"`
}

type Topic struct {
	ID             uint      `gorm:"primaryKey" json:"id"`
	CategoryID     uint      `gorm:"index;not null" json:"categoryId"`
	UserID         uint      `gorm:"index;not null" json:"userId"`
	Title          string    `gorm:"size:200;not null" json:"title"`
	RawBody        string    `gorm:"type:text" json:"rawBody"`
	BodyHTML       string    `gorm:"type:text" json:"bodyHtml"`
	Cover          string    `gorm:"-" json:"cover,omitempty"`
	Pinned         bool      `json:"pinned"`
	Locked         bool      `json:"locked"`
	Deleted        bool      `gorm:"index" json:"-"`
	Views          int       `json:"views"`
	ReplyCount     int       `json:"replyCount"`
	LikeCount      int       `json:"likeCount"`
	LastPostAt     time.Time `gorm:"index" json:"lastPostAt"`
	LastPostUserID uint      `json:"lastPostUserId"`
	CreatedAt      time.Time `json:"createdAt"`
	UpdatedAt      time.Time `json:"updatedAt"`
	Category       *Category `gorm:"foreignKey:CategoryID" json:"category,omitempty"`
	User           *User     `gorm:"foreignKey:UserID" json:"user,omitempty"`
	Tags           []Tag     `gorm:"many2many:topic_tags;" json:"tags,omitempty"`
}

type Post struct {
	ID        uint      `gorm:"primaryKey" json:"id"`
	TopicID   uint      `gorm:"index;not null" json:"topicId"`
	UserID    uint      `gorm:"index;not null" json:"userId"`
	RawBody   string    `gorm:"type:text" json:"rawBody"`
	BodyHTML  string    `gorm:"type:text" json:"bodyHtml"`
	Floor     int       `json:"floor"`
	LikeCount int       `json:"likeCount"`
	Deleted   bool      `gorm:"index" json:"-"`
	CreatedAt time.Time `json:"createdAt"`
	UpdatedAt time.Time `json:"updatedAt"`
	User      *User     `gorm:"foreignKey:UserID" json:"user,omitempty"`
}

type Reaction struct {
	ID         uint   `gorm:"primaryKey"`
	UserID     uint   `gorm:"uniqueIndex:idx_reaction_unique"`
	TargetType string `gorm:"size:8;uniqueIndex:idx_reaction_unique"`
	TargetID   uint   `gorm:"uniqueIndex:idx_reaction_unique"`
	Kind       string `gorm:"size:16;uniqueIndex:idx_reaction_unique;default:like"`
	CreatedAt  time.Time
}

type Setting struct {
	Key   string `gorm:"primaryKey;size:64"`
	Value string `gorm:"type:text"`
}

type Tag struct {
	ID         uint      `gorm:"primaryKey" json:"id"`
	Name       string    `gorm:"size:32;not null" json:"name"`
	Slug       string    `gorm:"uniqueIndex;size:32;not null" json:"slug"`
	TopicCount int       `gorm:"-" json:"topicCount"`
	CreatedAt  time.Time `json:"createdAt"`
}

type Bookmark struct {
	ID        uint      `gorm:"primaryKey" json:"id"`
	UserID    uint      `gorm:"uniqueIndex:idx_bookmark_user_topic" json:"userId"`
	TopicID   uint      `gorm:"uniqueIndex:idx_bookmark_user_topic" json:"topicId"`
	CreatedAt time.Time `json:"createdAt"`
	Topic     *Topic    `gorm:"foreignKey:TopicID" json:"topic,omitempty"`
}

type Notification struct {
	ID        uint      `gorm:"primaryKey" json:"id"`
	UserID    uint      `gorm:"index:idx_notification_user_read" json:"-"`
	ActorID   uint      `gorm:"index" json:"actorId"`
	Type      string    `gorm:"size:24;index" json:"type"`
	TopicID   uint      `gorm:"index" json:"topicId"`
	PostID    uint      `json:"postId"`
	Read      bool      `gorm:"index:idx_notification_user_read;default:false" json:"read"`
	CreatedAt time.Time `json:"createdAt"`
	Actor     *User     `gorm:"foreignKey:ActorID" json:"actor,omitempty"`
	Topic     *Topic    `gorm:"foreignKey:TopicID" json:"topic,omitempty"`
}

type Report struct {
	ID         uint      `gorm:"primaryKey" json:"id"`
	ReporterID uint      `gorm:"index" json:"reporterId"`
	TargetType string    `gorm:"size:8;index" json:"targetType"`
	TargetID   uint      `gorm:"index" json:"targetId"`
	Reason     string    `gorm:"size:500" json:"reason"`
	Status     string    `gorm:"size:16;default:open;index" json:"status"`
	CreatedAt  time.Time `json:"createdAt"`
	Reporter   *User     `gorm:"foreignKey:ReporterID" json:"reporter,omitempty"`
}

type AuditLog struct {
	ID         uint      `gorm:"primaryKey" json:"id"`
	ActorID    uint      `gorm:"index" json:"actorId"`
	Action     string    `gorm:"size:32;index" json:"action"`
	TargetType string    `gorm:"size:16" json:"targetType"`
	TargetID   uint      `json:"targetId"`
	Detail     string    `gorm:"size:500" json:"detail"`
	CreatedAt  time.Time `json:"createdAt"`
	Actor      *User     `gorm:"foreignKey:ActorID" json:"actor,omitempty"`
}

type EmojiPack struct {
	ID        uint        `gorm:"primaryKey" json:"id"`
	Slug      string      `gorm:"uniqueIndex;size:32;not null" json:"slug"`
	Name      string      `gorm:"size:32;not null" json:"name"`
	Position  int         `gorm:"default:0" json:"position"`
	Enabled   bool        `gorm:"default:true" json:"enabled"`
	CreatedAt time.Time   `json:"createdAt"`
	Items     []EmojiItem `gorm:"foreignKey:PackID" json:"items,omitempty"`
}

type EmojiItem struct {
	ID        uint      `gorm:"primaryKey" json:"id"`
	PackID    uint      `gorm:"index;not null" json:"packId"`
	Code      string    `gorm:"uniqueIndex;size:64;not null" json:"code"`
	Name      string    `gorm:"size:32;not null" json:"name"`
	Src       string    `gorm:"size:255;not null" json:"src"`
	Position  int       `gorm:"default:0" json:"position"`
	Enabled   bool      `gorm:"default:true" json:"enabled"`
	CreatedAt time.Time `json:"createdAt"`
}
