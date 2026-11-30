package captcha

import (
	"strings"
)

// 风险决策结果，与 model.CaptchaResult* 对齐但保持本包不反向依赖 model。
const (
	RiskDecisionPass      = "pass"
	RiskDecisionChallenge = "challenge"
	RiskDecisionBlock     = "block"
)

// RiskSignals 是打分所需的原始信号。
// IPTotal/IPFails 来自同一 IP 的近期事件；SceneFailRate 来自场景整体；
// Burst 是同一 IP 在窗口内的请求量；UA 用于识别空 UA 与脚本特征。
type RiskSignals struct {
	IPTotal       int
	IPFails       int
	Burst         int
	UserAgent     string
	SceneFailRate float64
	RiskLevel     string
}

// 空 UA 与常见脚本 UA 是自动化请求的强信号，其余组合权重低于单点阈值，
// 避免误伤移动端内置浏览器等冷门 UA。
var scriptUAMarkers = []string{
	"curl/", "wget/", "python-requests", "python-urllib", "go-http-client",
	"okhttp/", "axios/", "java/", "httpclient", "headlesschrome", "phantomjs",
	"selenium", "puppeteer", "playwright", "scrapy", "libwww-perl",
}

// Score 计算 0-100 的风险分并返回命中的因子，因子用于自测与排障展示。
func Score(sig RiskSignals) (int, []string) {
	score := 10
	factors := []string{}

	if sig.IPFails > 0 {
		add := sig.IPFails * 6
		if add > 30 {
			add = 30
		}
		score += add
		factors = append(factors, "近期失败次数")
	}
	if sig.Burst > 0 {
		switch {
		case sig.Burst >= 80:
			score += 25
			factors = append(factors, "请求突发")
		case sig.Burst >= 30:
			score += 15
			factors = append(factors, "请求偏密")
		}
	}
	if sig.SceneFailRate > 0 {
		add := int(sig.SceneFailRate * 20)
		if add > 20 {
			add = 20
		}
		score += add
		factors = append(factors, "场景失败率")
	}

	ua := strings.TrimSpace(sig.UserAgent)
	if ua == "" {
		score += 20
		factors = append(factors, "缺少 UA")
	} else {
		low := strings.ToLower(ua)
		for _, m := range scriptUAMarkers {
			if strings.Contains(low, m) {
				score += 15
				factors = append(factors, "脚本 UA")
				break
			}
		}
	}

	switch strings.ToLower(strings.TrimSpace(sig.RiskLevel)) {
	case "strict":
		score += 10
		factors = append(factors, "严格策略")
	case "loose":
		score -= 10
		factors = append(factors, "宽松策略")
	}

	if score < 0 {
		score = 0
	}
	if score > 100 {
		score = 100
	}
	return score, factors
}

// Decide 按阈值给出放行、挑战或拒绝。
func Decide(score, passScore, blockScore int) string {
	if blockScore > 0 && score >= blockScore {
		return RiskDecisionBlock
	}
	if passScore > 0 && score < passScore {
		return RiskDecisionPass
	}
	return RiskDecisionChallenge
}
