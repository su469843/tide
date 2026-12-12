package api

import (
	"net/http"
	"regexp"
	"strings"
	"unicode/utf8"

	"github.com/hk0/tide/internal/store"
)

// mentionPattern 匹配正文中的 @提及。用户名规则与注册一致（2-24 位中英文、数字、下划线、短横线），
// 前面紧邻字母、数字、下划线、点或短横线时不匹配，避免把邮箱和链接里的 @ 当成提及。
var mentionPattern = regexp.MustCompile(`(^|[^\p{L}\p{N}_.-])@([\p{Han}A-Za-z0-9_-]{2,24})`)

// maxMentionsPerContent 限制单条内容最多处理多少个 @，避免一次粘贴大量提及刷屏。
const maxMentionsPerContent = 10

// parseMentionNames 按出现顺序提取 @ 后的候选用户名，保留原始大小写。
func parseMentionNames(body string) []string {
	matches := mentionPattern.FindAllStringSubmatch(body, -1)
	names := make([]string, 0, len(matches))
	seen := map[string]bool{}
	for _, m := range matches {
		name := m[2]
		if name == "" || seen[strings.ToLower(name)] {
			continue
		}
		seen[strings.ToLower(name)] = true
		names = append(names, name)
		if len(names) >= maxMentionsPerContent {
			break
		}
	}
	return names
}

// mentionUsers 把候选串解析为真实用户。
// 中文用户名后直接跟正文时（如“@小明你好”），正则会把“小明你好”整体截出来，
// 因此对每个候选生成 2..n 的前缀一起查询，再按最长匹配归属，保证只提醒真正被 @ 的人。
func (s *Server) mentionUsers(body string) []store.User {
	raw := parseMentionNames(body)
	if len(raw) == 0 {
		return nil
	}
	db := s.DB()
	if db == nil {
		return nil
	}
	candidates := map[string]bool{}
	for _, name := range raw {
		runes := []rune(strings.ToLower(name))
		for i := 2; i <= len(runes); i++ {
			candidates[string(runes[:i])] = true
		}
	}
	names := make([]string, 0, len(candidates))
	for name := range candidates {
		names = append(names, name)
	}
	var users []store.User
	if err := db.Select("id", "username", "nickname").Where("lower(username) IN ?", names).Find(&users).Error; err != nil {
		return nil
	}
	byName := make(map[string]store.User, len(users))
	for _, u := range users {
		byName[strings.ToLower(u.Username)] = u
	}
	seen := map[uint]bool{}
	var out []store.User
	for _, name := range raw {
		runes := []rune(strings.ToLower(name))
		for i := len(runes); i >= 2; i-- {
			u, found := byName[string(runes[:i])]
			if !found {
				continue
			}
			if !seen[u.ID] {
				seen[u.ID] = true
				out = append(out, u)
			}
			break
		}
	}
	return out
}

// notifyMentions 给正文中 @ 到的用户发提醒。
// skip 中的用户已经因为回复或主题收到通知，不再重复提醒；作者本人始终跳过。
func (s *Server) notifyMentions(base, body string, actorID, topicID, postID uint, skip map[uint]bool) {
	for _, u := range s.mentionUsers(body) {
		if u.ID == actorID || skip[u.ID] {
			continue
		}
		s.notify(base, u.ID, actorID, "mention", topicID, postID)
	}
}

// mentionUser 是 @ 选择器需要的公开字段：用户名用于插入正文，User 模型默认隐藏了 username。
type mentionUser struct {
	ID       uint   `json:"id"`
	Username string `json:"username"`
	Nickname string `json:"nickname"`
	Avatar   string `json:"avatar"`
}

// searchUsers 为登录用户的 @ 选择器提供轻量搜索，按用户名或昵称匹配，最多返回 8 条。
func (s *Server) searchUsers(w http.ResponseWriter, r *http.Request) {
	q := strings.TrimSpace(r.URL.Query().Get("q"))
	items := []mentionUser{}
	if q == "" || utf8.RuneCountInString(q) > 32 {
		ok(w, map[string]any{"items": items})
		return
	}
	like := "%" + q + "%"
	s.DB().Model(&store.User{}).
		Select("id", "username", "nickname", "avatar").
		Where("status = ? AND (username LIKE ? OR nickname LIKE ?)", "active", like, like).
		Order("last_seen_at desc, id asc").
		Limit(8).
		Scan(&items)
	ok(w, map[string]any{"items": items})
}

// markdownSpecial 是昵称写回正文前需要转义的字符，避免昵称里的 * _ [ 等被当成 Markdown 语法。
const markdownSpecial = "\\`*_{}[]()#+-.!|>~<&"

func escapeMarkdownText(s string) string {
	var b strings.Builder
	b.Grow(len(s) + 8)
	for _, r := range s {
		if strings.ContainsRune(markdownSpecial, r) {
			b.WriteByte('\\')
		}
		b.WriteRune(r)
	}
	return b.String()
}

// fencedCodeRanges 返回围栏代码块（``` 或 ~~~）覆盖的字节区间，
// 渲染昵称时跳过这些位置，避免改动帖子里的示例代码。
func fencedCodeRanges(s string) [][2]int {
	var ranges [][2]int
	offset := 0
	openStart := -1
	var fenceChar byte
	fenceLen := 0
	for _, line := range strings.SplitAfter(s, "\n") {
		trimmed := strings.TrimLeft(line, " \t")
		indent := len(line) - len(trimmed)
		if openStart < 0 {
			if indent <= 3 && len(trimmed) >= 3 && (trimmed[0] == '`' || trimmed[0] == '~') {
				ch := trimmed[0]
				n := 0
				for n < len(trimmed) && trimmed[n] == ch {
					n++
				}
				if n >= 3 {
					openStart, fenceChar, fenceLen = offset, ch, n
				}
			}
		} else if len(trimmed) >= fenceLen && trimmed[0] == fenceChar {
			n := 0
			for n < len(trimmed) && trimmed[n] == fenceChar {
				n++
			}
			if n >= fenceLen {
				ranges = append(ranges, [2]int{openStart, offset + len(line)})
				openStart = -1
			}
		}
		offset += len(line)
	}
	if openStart >= 0 {
		ranges = append(ranges, [2]int{openStart, offset})
	}
	return ranges
}

// renderMentionDisplay 把正文里的 @登录名 换成 @昵称，只影响渲染结果。
// 存储仍保留登录名：通知解析、搜索都基于登录名，用户名唯一而昵称可能重复。
func (s *Server) renderMentionDisplay(body string) string {
	if len(body) > 100000 || !strings.Contains(body, "@") {
		return body
	}
	users := s.mentionUsers(body)
	if len(users) == 0 {
		return body
	}
	display := make(map[string]string, len(users))
	for _, u := range users {
		shown := strings.TrimSpace(u.Nickname)
		if shown == "" {
			continue
		}
		display[strings.ToLower(u.Username)] = escapeMarkdownText(shown)
	}
	if len(display) == 0 {
		return body
	}
	matches := mentionPattern.FindAllStringSubmatchIndex(body, -1)
	if len(matches) == 0 {
		return body
	}
	code := fencedCodeRanges(body)
	inCode := func(pos int) bool {
		for _, r := range code {
			if pos >= r[0] && pos < r[1] {
				return true
			}
		}
		return false
	}
	var out strings.Builder
	out.Grow(len(body) + len(matches)*4)
	last := 0
	for _, m := range matches {
		start, end := m[4], m[5]
		if inCode(start) {
			continue
		}
		runes := []rune(strings.ToLower(body[start:end]))
		shown, used := "", 0
		for i := len(runes); i >= 2; i-- {
			if v, found := display[string(runes[:i])]; found {
				shown, used = v, i
				break
			}
		}
		if shown == "" {
			continue
		}
		nameBytes := len(string(runes[:used]))
		out.WriteString(body[last:start])
		out.WriteString(shown)
		out.WriteString(body[start+nameBytes : end])
		last = end
	}
	if last == 0 {
		return body
	}
	out.WriteString(body[last:])
	return out.String()
}
