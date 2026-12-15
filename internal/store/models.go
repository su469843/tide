package store

import (
	"strings"
	"time"

	"gorm.io/gorm"
)

type UserGroup struct {
	ID          uint      `gorm:"primaryKey" json:"id"`
	Slug        string    `gorm:"uniqueIndex;size:32;not null" json:"slug"`
	Name        string    `gorm:"size:32;not null" json:"name"`
	Description string    `gorm:"size:160" json:"description"`
	Color       string    `gorm:"size:16" json:"color"`
	Perms       string    `gorm:"size:500" json:"-"`
	IsDefault   bool      `gorm:"index" json:"isDefault"`
	Position    int       `gorm:"default:0" json:"position"`
	UserCount   int64     `gorm:"-" json:"userCount"`
	Permissions []string  `gorm:"-" json:"permissions,omitempty"`
	CreatedAt   time.Time `json:"createdAt"`
}

const (
	PermAll         = "*"
	PermAdminAccess = "admin.access"
	PermContent     = "content.manage"
	PermReports     = "reports.manage"
	PermMembers     = "members.manage"
	PermSettings    = "settings.manage"
	PermTheme       = "theme.manage"
	PermMedia       = "media.manage"
	PermEmoji       = "emoji.manage"
	PermAudit       = "audit.view"
	PermApps        = "apps.manage"
	PermAppsReview  = "apps.review"
)

func (g *UserGroup) PermissionList() []string {
	if g == nil || strings.TrimSpace(g.Perms) == "" {
		return []string{}
	}
	parts := strings.Split(g.Perms, ",")
	out := make([]string, 0, len(parts))
	for _, p := range parts {
		if p = strings.TrimSpace(p); p != "" {
			out = append(out, p)
		}
	}
	return out
}

func (g *UserGroup) Has(perm string) bool {
	for _, p := range g.PermissionList() {
		if p == PermAll || p == perm {
			return true
		}
	}
	return false
}

func (u *User) HasPermission(perm string) bool {
	if u.Role == "admin" {
		return true
	}
	return u.Group != nil && u.Group.Has(perm)
}

func (u *User) Hydrate() {
	u.Permissions = []string{}
	if u.Role == "admin" {
		u.Permissions = []string{PermAll}
		return
	}
	if u.Group != nil {
		u.Permissions = u.Group.PermissionList()
	}
}

type User struct {
	ID            uint       `gorm:"primaryKey" json:"id"`
	Username      string     `gorm:"uniqueIndex;size:32;not null" json:"-"`
	Nickname      string     `gorm:"size:32" json:"nickname"`
	Email         string     `gorm:"uniqueIndex;size:160;not null" json:"-"`
	QQ            string     `gorm:"size:20" json:"-"`
	PasswordHash  string     `gorm:"size:255;not null" json:"-"`
	Role          string     `gorm:"size:16;default:member;index" json:"role"`
	GroupID       uint       `gorm:"index" json:"groupId"`
	Group         *UserGroup `gorm:"foreignKey:GroupID" json:"group,omitempty"`
	Permissions   []string   `gorm:"-" json:"permissions,omitempty"`
	Avatar        string     `gorm:"size:255" json:"avatar"`
	Bio           string     `gorm:"size:255" json:"bio"`
	Status        string     `gorm:"size:16;default:active" json:"status"`
	EmailVerified bool       `gorm:"not null;default:true" json:"-"`
	EmailNotify   bool       `gorm:"not null;default:false" json:"emailNotify"`
	AuthVersion   uint       `gorm:"not null;default:1" json:"-"`
	TopicCount    int        `json:"topicCount"`
	PostCount     int        `json:"postCount"`
	Points        int        `json:"points"`
	Coins         int        `gorm:"not null;default:0" json:"coins"`
	CreatedAt     time.Time  `json:"createdAt"`
	LastSeenAt    time.Time  `json:"lastSeenAt"`
}

type EmailToken struct {
	ID        uint       `gorm:"primaryKey"`
	UserID    uint       `gorm:"uniqueIndex:idx_email_tokens_user_purpose,priority:1;not null"`
	Purpose   string     `gorm:"size:32;uniqueIndex:idx_email_tokens_user_purpose,priority:2;not null"`
	Email     string     `gorm:"size:160;not null"`
	TokenHash string     `gorm:"size:64;uniqueIndex;not null"`
	ExpiresAt time.Time  `gorm:"index;not null"`
	UsedAt    *time.Time `gorm:"index"`
	CreatedAt time.Time
}

type Session struct {
	Token       string    `gorm:"primaryKey;size:64"`
	UserID      uint      `gorm:"index;not null"`
	AuthVersion uint      `gorm:"not null;default:1"`
	ExpiresAt   time.Time `gorm:"index"`
	IP          string    `gorm:"size:64"`
	UserAgent   string    `gorm:"size:255"`
	CheckInDay  string    `gorm:"size:10;index"`
	CreatedAt   time.Time
}

// TwoFactor 保存用户的 TOTP 两步验证配置。RecoveryCodes 是 bcrypt 哈希的
// JSON 数组，仅在启用时生成一次明文返回给用户。
type TwoFactor struct {
	UserID        uint   `gorm:"primaryKey;autoIncrement:false"`
	Secret        string `gorm:"size:64"`
	Enabled       bool   `gorm:"not null;default:false"`
	RecoveryCodes string `gorm:"type:text"`
	ConfirmedAt   *time.Time
	CreatedAt     time.Time
}

type Category struct {
	ID          uint      `gorm:"primaryKey" json:"id"`
	Slug        string    `gorm:"uniqueIndex;size:64;not null" json:"slug"`
	Name        string    `gorm:"size:64;not null" json:"name"`
	Description string    `gorm:"size:255" json:"description"`
	Color       string    `gorm:"size:32" json:"color"`
	Icon        string    `gorm:"size:255" json:"icon"`
	Position    int       `gorm:"default:0" json:"position"`
	TopicCount  int       `json:"topicCount"`
	CreatedAt   time.Time `json:"createdAt"`
}

type Topic struct {
	ID             uint      `gorm:"primaryKey" json:"id"`
	CategoryID     uint      `gorm:"index;index:idx_topics_cat_feed,priority:1;not null" json:"categoryId"`
	UserID         uint      `gorm:"index;not null" json:"userId"`
	Title          string    `gorm:"size:200;not null" json:"title"`
	RawBody        string    `gorm:"type:text" json:"rawBody"`
	BodyHTML       string    `gorm:"type:text" json:"bodyHtml"`
	Cover          string    `gorm:"-" json:"cover,omitempty"`
	Poll           *Poll     `gorm:"-" json:"poll,omitempty"`
	Pinned         bool      `json:"pinned"`
	PinScope       string    `gorm:"size:16;default:none;index" json:"pinScope"`
	Locked         bool      `json:"locked"`
	Visibility     string    `gorm:"size:16;default:public" json:"visibility"`
	PayCoins       int       `gorm:"default:0" json:"payCoins"`
	Unlocked       bool      `gorm:"-" json:"unlocked,omitempty"`
	Gated          bool      `gorm:"-" json:"gated,omitempty"`
	GatedReason    string    `gorm:"-" json:"gatedReason,omitempty"`
	Deleted        bool      `gorm:"index;index:idx_topics_cat_feed,priority:2;index:idx_topics_feed,priority:1" json:"-"`
	Views          int       `json:"views"`
	ReplyCount     int       `json:"replyCount"`
	LikeCount      int       `json:"likeCount"`
	LastPostAt     time.Time `gorm:"index;index:idx_topics_cat_feed,priority:3;index:idx_topics_feed,priority:2" json:"lastPostAt"`
	LastPostUserID uint      `json:"lastPostUserId"`
	CreatedAt      time.Time `gorm:"index" json:"createdAt"`
	UpdatedAt      time.Time `json:"updatedAt"`
	Category       *Category `gorm:"foreignKey:CategoryID" json:"category,omitempty"`
	User           *User     `gorm:"foreignKey:UserID" json:"user,omitempty"`
	Tags           []Tag     `gorm:"many2many:topic_tags;" json:"tags,omitempty"`
}

const (
	PinNone     = "none"
	PinCategory = "category"
	PinGlobal   = "global"
)

func NormalizePinScope(scope string) string {
	switch strings.ToLower(strings.TrimSpace(scope)) {
	case PinCategory:
		return PinCategory
	case PinGlobal:
		return PinGlobal
	default:
		return PinNone
	}
}

func (t *Topic) SetPinScope(scope string) {
	t.PinScope = NormalizePinScope(scope)
	t.Pinned = t.PinScope != PinNone
}

func (t *Topic) AfterFind(_ *gorm.DB) error {
	if strings.TrimSpace(t.PinScope) == "" {
		if t.Pinned {
			t.PinScope = PinGlobal
		} else {
			t.PinScope = PinNone
		}
	}
	t.SetPinScope(t.PinScope)
	return nil
}

type Poll struct {
	ID         uint         `gorm:"primaryKey" json:"id"`
	TopicID    uint         `gorm:"uniqueIndex;not null" json:"topicId"`
	Question   string       `gorm:"size:200;not null" json:"question"`
	Multiple   bool         `json:"multiple"`
	ClosesAt   *time.Time   `json:"closesAt,omitempty"`
	Options    []PollOption `gorm:"foreignKey:PollID" json:"options,omitempty"`
	TotalVotes int          `gorm:"-" json:"totalVotes"`
	MyVotes    []uint       `gorm:"-" json:"myVotes,omitempty"`
	CreatedAt  time.Time    `json:"createdAt"`
}

type PollOption struct {
	ID       uint   `gorm:"primaryKey" json:"id"`
	PollID   uint   `gorm:"index;not null" json:"-"`
	Text     string `gorm:"size:200;not null" json:"text"`
	Position int    `gorm:"default:0" json:"-"`
	Votes    int    `gorm:"-" json:"votes"`
}

type PollVote struct {
	ID        uint      `gorm:"primaryKey" json:"-"`
	PollID    uint      `gorm:"index:idx_poll_vote_option_user,unique;not null" json:"pollId"`
	OptionID  uint      `gorm:"index:idx_poll_vote_option_user,unique;not null" json:"optionId"`
	UserID    uint      `gorm:"index:idx_poll_vote_option_user,unique;index;not null" json:"userId"`
	CreatedAt time.Time `json:"createdAt"`
}

// TopicUnlock records that a member paid to reveal a paywalled topic.
type TopicUnlock struct {
	ID        uint      `gorm:"primaryKey" json:"id"`
	TopicID   uint      `gorm:"uniqueIndex:idx_topic_unlock;not null" json:"topicId"`
	UserID    uint      `gorm:"uniqueIndex:idx_topic_unlock;not null" json:"userId"`
	Coins     int       `json:"coins"`
	CreatedAt time.Time `json:"createdAt"`
}

func (TopicUnlock) TableName() string { return "topic_unlocks" }

type Post struct {
	ID        uint      `gorm:"primaryKey" json:"id"`
	TopicID   uint      `gorm:"index;index:idx_posts_topic_floor,priority:1;not null" json:"topicId"`
	UserID    uint      `gorm:"index;not null" json:"userId"`
	RawBody   string    `gorm:"type:text" json:"rawBody"`
	BodyHTML  string    `gorm:"type:text" json:"bodyHtml"`
	Floor     int       `gorm:"index:idx_posts_topic_floor,priority:3" json:"floor"`
	ParentID  uint      `gorm:"index" json:"parentId"`
	ReplyToID uint      `json:"replyToId"`
	LikeCount int       `json:"likeCount"`
	Deleted   bool      `gorm:"index;index:idx_posts_topic_floor,priority:2" json:"-"`
	CreatedAt time.Time `json:"createdAt"`
	UpdatedAt time.Time `json:"updatedAt"`
	User      *User     `gorm:"foreignKey:UserID" json:"user,omitempty"`
	Topic     *Topic    `gorm:"foreignKey:TopicID" json:"topic,omitempty"`
	ReplyTo   *User     `gorm:"-" json:"replyTo,omitempty"`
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

// PluginKV is the namespaced key/value store exposed to sandboxed plugins.
// Each plugin can only read and write its own rows.
type PluginKV struct {
	ID        uint      `gorm:"primaryKey"`
	PluginID  string    `gorm:"size:64;uniqueIndex:idx_plugin_kv,priority:1;not null"`
	Key       string    `gorm:"size:128;uniqueIndex:idx_plugin_kv,priority:2;not null"`
	Value     string    `gorm:"type:text"`
	UpdatedAt time.Time `json:"updatedAt"`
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
	ID      uint   `gorm:"primaryKey" json:"id"`
	UserID  uint   `gorm:"index:idx_notification_user_read" json:"-"`
	ActorID uint   `gorm:"index" json:"actorId"`
	Type    string `gorm:"size:24;index" json:"type"`
	// TopicID 可空：私信、群聊等通知没有主题，不能再用 0 触发外键。
	TopicID   *uint     `gorm:"index" json:"topicId,omitempty"`
	PostID    uint      `json:"postId"`
	Title     string    `gorm:"size:120" json:"title,omitempty"`
	Body      string    `gorm:"size:500" json:"body,omitempty"`
	Target    string    `gorm:"size:255" json:"target,omitempty"`
	Read      bool      `gorm:"index:idx_notification_user_read;default:false" json:"read"`
	CreatedAt time.Time `json:"createdAt"`
	Actor     *User     `gorm:"foreignKey:ActorID" json:"actor,omitempty"`
	Topic     *Topic    `gorm:"foreignKey:TopicID" json:"topic,omitempty"`
}

type FriendLink struct {
	ID          uint      `gorm:"primaryKey" json:"id"`
	Name        string    `gorm:"size:40;not null" json:"name"`
	URL         string    `gorm:"size:255;not null" json:"url"`
	Description string    `gorm:"size:160" json:"description"`
	Position    int       `gorm:"default:0" json:"position"`
	Enabled     bool      `gorm:"default:true;index" json:"enabled"`
	CreatedAt   time.Time `json:"createdAt"`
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
	ActorID    *uint     `gorm:"index" json:"actorId,omitempty"`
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
	ItemCount int64       `gorm:"-" json:"itemCount"`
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

type CheckIn struct {
	ID        uint      `gorm:"primaryKey" json:"id"`
	UserID    uint      `gorm:"uniqueIndex:idx_checkin_user_day;not null" json:"userId"`
	Day       string    `gorm:"uniqueIndex:idx_checkin_user_day;size:10;not null" json:"day"`
	Points    int       `json:"points"`
	Streak    int       `json:"streak"`
	CreatedAt time.Time `json:"createdAt"`
	User      *User     `gorm:"foreignKey:UserID" json:"user,omitempty"`
}

type InteractionTask struct {
	ID        uint      `gorm:"primaryKey" json:"id"`
	Title     string    `gorm:"size:60;not null" json:"title"`
	Action    string    `gorm:"size:16;not null" json:"action"`
	Goal      int       `gorm:"default:1" json:"goal"`
	Reward    int       `gorm:"default:1" json:"reward"`
	Period    string    `gorm:"size:16;default:daily" json:"period"`
	Enabled   bool      `gorm:"default:true" json:"enabled"`
	Position  int       `gorm:"default:0" json:"position"`
	CreatedAt time.Time `json:"createdAt"`
	UpdatedAt time.Time `json:"updatedAt"`
}

type TaskClaim struct {
	ID        uint      `gorm:"primaryKey" json:"id"`
	UserID    uint      `gorm:"uniqueIndex:idx_claim_user_task_period;not null" json:"userId"`
	TaskID    uint      `gorm:"uniqueIndex:idx_claim_user_task_period;not null" json:"taskId"`
	PeriodKey string    `gorm:"uniqueIndex:idx_claim_user_task_period;size:16;not null" json:"periodKey"`
	Reward    int       `json:"reward"`
	CreatedAt time.Time `json:"createdAt"`
}

type Redirect struct {
	ID        uint      `gorm:"primaryKey" json:"id"`
	From      string    `gorm:"uniqueIndex;size:190;not null" json:"from"`
	To        string    `gorm:"size:500;not null" json:"to"`
	Code      int       `gorm:"default:301" json:"code"`
	Enabled   bool      `gorm:"default:true" json:"enabled"`
	Hits      int64     `gorm:"default:0" json:"hits"`
	CreatedAt time.Time `json:"createdAt"`
	UpdatedAt time.Time `json:"updatedAt"`
}

// AccountDeletionRequest 记录用户的注销申请，待管理员审批后执行匿名化。
type AccountDeletionRequest struct {
	ID        uint       `gorm:"primaryKey" json:"id"`
	UserID    uint       `gorm:"uniqueIndex;not null" json:"userId"`
	Reason    string     `gorm:"size:500" json:"reason"`
	Status    string     `gorm:"size:16;default:open;index" json:"status"`
	HandledBy uint       `json:"handledBy"`
	HandledAt *time.Time `json:"handledAt,omitempty"`
	CreatedAt time.Time  `json:"createdAt"`
	User      *User      `gorm:"foreignKey:UserID" json:"user,omitempty"`
}

// ChatMessage 是全站群聊大厅的一条消息。
type ChatMessage struct {
	ID        uint         `gorm:"primaryKey" json:"id"`
	UserID    uint         `gorm:"index;not null" json:"userId"`
	ReplyToID *uint        `gorm:"index" json:"replyToId,omitempty"`
	Body      string       `gorm:"size:1000;not null" json:"body"`
	CreatedAt time.Time    `gorm:"index" json:"createdAt"`
	User      *User        `gorm:"foreignKey:UserID" json:"user,omitempty"`
	ReplyTo   *ChatMessage `gorm:"foreignKey:ReplyToID" json:"replyTo,omitempty"`
}

// DirectMessage 是两名用户之间的私信。
type DirectMessage struct {
	ID        uint       `gorm:"primaryKey" json:"id"`
	FromID    uint       `gorm:"index:idx_dm_pair_from;not null" json:"fromId"`
	ToID      uint       `gorm:"index:idx_dm_pair_to;index:idx_dm_unread;not null" json:"toId"`
	Body      string     `gorm:"size:2000;not null" json:"body"`
	ReadAt    *time.Time `gorm:"index:idx_dm_unread" json:"readAt,omitempty"`
	CreatedAt time.Time  `gorm:"index" json:"createdAt"`
	From      *User      `gorm:"foreignKey:FromID" json:"from,omitempty"`
	To        *User      `gorm:"foreignKey:ToID" json:"to,omitempty"`
}

// CoinLedger 记录虚拟币的每次变动，Balance 为变动后余额。
type CoinLedger struct {
	ID        uint      `gorm:"primaryKey" json:"id"`
	UserID    uint      `gorm:"index;not null" json:"userId"`
	Delta     int       `gorm:"not null" json:"delta"`
	Balance   int       `gorm:"not null" json:"balance"`
	Reason    string    `gorm:"size:80;not null" json:"reason"`
	CreatedAt time.Time `gorm:"index" json:"createdAt"`
}

// RedPacket 是挂在主题下的虚拟币红包。
type RedPacket struct {
	ID             uint             `gorm:"primaryKey" json:"id"`
	TopicID        uint             `gorm:"index;not null" json:"topicId"`
	SenderID       uint             `gorm:"index;not null" json:"senderId"`
	Total          int              `gorm:"not null" json:"total"`
	Count          int              `gorm:"not null" json:"count"`
	Remaining      int              `gorm:"not null" json:"remaining"`
	RemainingCount int              `gorm:"not null" json:"remainingCount"`
	Message        string           `gorm:"size:120" json:"message"`
	ReplyRequired  bool             `gorm:"not null;default:false" json:"replyRequired"`
	ExpiresAt      time.Time        `gorm:"index" json:"expiresAt"`
	CreatedAt      time.Time        `json:"createdAt"`
	Sender         *User            `gorm:"foreignKey:SenderID" json:"sender,omitempty"`
	Topic          *Topic           `gorm:"foreignKey:TopicID" json:"topic,omitempty"`
	Claims         []RedPacketClaim `gorm:"foreignKey:PacketID" json:"claims,omitempty"`
}

// RedPacketClaim 记录单个用户领取红包的结果，每人每个红包只能领一次。
type RedPacketClaim struct {
	ID        uint      `gorm:"primaryKey" json:"id"`
	PacketID  uint      `gorm:"uniqueIndex:idx_packet_claim_user;not null" json:"packetId"`
	UserID    uint      `gorm:"uniqueIndex:idx_packet_claim_user;not null" json:"userId"`
	Coins     int       `gorm:"not null" json:"coins"`
	CreatedAt time.Time `json:"createdAt"`
	User      *User     `gorm:"foreignKey:UserID" json:"user,omitempty"`
}

// MailLog 记录邮件发送结果。只保存收件人、类型、主题与失败原因，
// 绝不落库邮件正文、验证 token 或密码。
type MailLog struct {
	ID        uint      `gorm:"primaryKey" json:"id"`
	UserID    *uint     `gorm:"index" json:"userId,omitempty"`
	To        string    `gorm:"size:200;not null" json:"to"`
	Kind      string    `gorm:"size:32;index;not null" json:"kind"`
	Subject   string    `gorm:"size:200" json:"subject"`
	Status    string    `gorm:"size:12;index;not null" json:"status"`
	Error     string    `gorm:"size:500" json:"error,omitempty"`
	CreatedAt time.Time `gorm:"index" json:"createdAt"`
}

// Tip 记录读者对主题作者的打赏，与「发红包」区分：打赏是给他人内容的馈赠。
type Tip struct {
	ID        uint      `gorm:"primaryKey" json:"id"`
	TopicID   uint      `gorm:"index;not null" json:"topicId"`
	FromID    uint      `gorm:"index;not null" json:"fromId"`
	ToID      uint      `gorm:"index;not null" json:"toId"`
	Coins     int       `gorm:"not null" json:"coins"`
	Message   string    `gorm:"size:120" json:"message"`
	CreatedAt time.Time `gorm:"index" json:"createdAt"`
	From      *User     `gorm:"foreignKey:FromID" json:"from,omitempty"`
	To        *User     `gorm:"foreignKey:ToID" json:"to,omitempty"`
}
