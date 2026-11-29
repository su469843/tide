package api

import (
	"crypto/md5"
	"fmt"
	"hash/fnv"
	"net/url"
	"strings"
)

var cartoonAvatars = []string{
	"/avatars/01.svg", "/avatars/02.svg", "/avatars/03.svg", "/avatars/04.svg",
	"/avatars/05.svg", "/avatars/06.svg", "/avatars/07.svg", "/avatars/08.svg",
	"/avatars/09.svg", "/avatars/10.svg", "/avatars/11.svg", "/avatars/12.svg",
}

func cartoonAvatar(seed string) string {
	h := fnv.New32a()
	_, _ = h.Write([]byte(seed))
	return cartoonAvatars[int(h.Sum32())%len(cartoonAvatars)]
}

func validAvatarURL(raw string) bool {
	raw = strings.TrimSpace(raw)
	if raw == "" || len(raw) > 255 {
		return false
	}
	if strings.HasPrefix(raw, "/uploads/") || strings.HasPrefix(raw, "/avatars/") {
		return !strings.Contains(raw, "..") && !strings.ContainsAny(raw, "\r\n\"'<>\\")
	}
	u, err := url.Parse(raw)
	if err != nil || u.Host == "" {
		return false
	}
	return u.Scheme == "http" || u.Scheme == "https"
}

func resolveAvatar(mode, email, qq, custom, seed string) string {
	email = strings.ToLower(strings.TrimSpace(email))
	qq = strings.TrimSpace(qq)
	switch mode {
	case "custom":
		if validAvatarURL(custom) {
			return strings.TrimSpace(custom)
		}
	case "gravatar":
		if email != "" {
			sum := md5.Sum([]byte(email))
			return fmt.Sprintf("https://www.gravatar.com/avatar/%x?d=identicon&s=200", sum)
		}
	case "qq":
		if qq != "" {
			return "https://q1.qlogo.cn/g?b=qq&nk=" + url.QueryEscape(qq) + "&s=100"
		}
	}
	return cartoonAvatar(seed)
}
