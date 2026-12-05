package moderation

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/sha1"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"sort"
	"strconv"
	"strings"
	"time"
)

type Options struct {
	Enabled    bool
	Provider   string
	Keywords   []string
	FailOpen   bool
	Tencent    TencentOptions
	Aliyun     AliyunOptions
	HK0        HK0Options
	HTTPClient *http.Client
}

type TencentOptions struct {
	SecretID  string
	SecretKey string
	Region    string
	Endpoint  string
	Service   string
}

type HK0Options struct {
	Endpoint   string
	Scene      string
	Mode       string
	Categories []string
	Detail     bool
}

type AliyunOptions struct {
	AccessKeyID     string
	AccessKeySecret string
	Region          string
	Endpoint        string
}

type Result struct {
	Blocked  bool
	Review   bool
	LLMPass  bool
	Provider string
	Reason   string
}

func (o Options) client() *http.Client {
	if o.HTTPClient != nil {
		return o.HTTPClient
	}
	return &http.Client{Timeout: 6 * time.Second}
}

func NormalizeProvider(v string) string {
	switch strings.ToLower(strings.TrimSpace(v)) {
	case "tencent":
		return "tencent"
	case "aliyun":
		return "aliyun"
	case "hk0", "imgmod":
		return "hk0"
	default:
		return "local"
	}
}

// Check runs local keyword interception first, then the configured cloud
// provider. Cloud failures return an error; callers decide fail-open policy.
func Check(ctx context.Context, o Options, text string) (Result, error) {
	text = strings.TrimSpace(text)
	if text == "" {
		return Result{}, nil
	}
	lower := strings.ToLower(text)
	compact := strings.NewReplacer(" ", "", "\t", "", "\n", "", "\r", "", "·", "", ".", "", "-", "", "_", "").Replace(lower)
	for _, raw := range o.Keywords {
		kw := strings.ToLower(strings.TrimSpace(raw))
		if kw == "" {
			continue
		}
		if strings.Contains(lower, kw) || strings.Contains(compact, kw) {
			return Result{Blocked: true, Provider: "local", Reason: "包含违禁词「" + raw + "」"}, nil
		}
	}
	if !o.Enabled {
		return Result{}, nil
	}
	switch NormalizeProvider(o.Provider) {
	case "tencent":
		return checkTencent(ctx, o, text)
	case "aliyun":
		return checkAliyun(ctx, o, text)
	case "hk0":
		return checkHK0(ctx, o, text)
	default:
		return Result{}, nil
	}
}

func checkTencent(ctx context.Context, o Options, text string) (Result, error) {
	cfg := o.Tencent
	endpoint := strings.TrimSpace(cfg.Endpoint)
	if endpoint == "" {
		endpoint = "https://tms.tencentcloudapi.com"
	}
	u, err := url.Parse(endpoint)
	if err != nil || u.Scheme == "" || u.Host == "" {
		return Result{}, fmt.Errorf("腾讯云审核地址无效")
	}
	if u.Path == "" {
		u.Path = "/"
	}
	service := strings.TrimSpace(cfg.Service)
	if service == "" {
		service = "tms"
	}
	region := strings.TrimSpace(cfg.Region)
	if region == "" {
		region = "ap-guangzhou"
	}
	payload, _ := json.Marshal(map[string]any{"Content": text})
	now := time.Now().UTC()
	timestamp := strconv.FormatInt(now.Unix(), 10)
	date := now.Format("2006-01-02")

	contentType := "application/json; charset=utf-8"
	canonicalHeaders := "content-type:" + contentType + "\nhost:" + u.Host + "\n"
	signedHeaders := "content-type;host"
	hashedPayload := sha256Hex(payload)
	canonicalRequest := strings.Join([]string{
		http.MethodPost, u.Path, u.RawQuery, canonicalHeaders, signedHeaders, hashedPayload,
	}, "\n")
	scope := date + "/" + service + "/tc3_request"
	stringToSign := strings.Join([]string{"TC3-HMAC-SHA256", timestamp, scope, sha256Hex([]byte(canonicalRequest))}, "\n")
	secretDate := hmacSHA256([]byte("TC3"+cfg.SecretKey), date)
	secretService := hmacSHA256(secretDate, service)
	secretSigning := hmacSHA256(secretService, "tc3_request")
	signature := hex.EncodeToString(hmacSHA256(secretSigning, stringToSign))
	auth := fmt.Sprintf("TC3-HMAC-SHA256 Credential=%s/%s, SignedHeaders=%s, Signature=%s", cfg.SecretID, scope, signedHeaders, signature)

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, u.String(), bytes.NewReader(payload))
	if err != nil {
		return Result{}, err
	}
	req.Header.Set("Content-Type", contentType)
	req.Header.Set("Authorization", auth)
	req.Header.Set("X-TC-Action", "TextModeration")
	req.Header.Set("X-TC-Version", "2020-12-29")
	req.Header.Set("X-TC-Timestamp", timestamp)
	req.Header.Set("X-TC-Region", region)
	resp, err := o.client().Do(req)
	if err != nil {
		return Result{}, err
	}
	defer resp.Body.Close()
	body, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	var out struct {
		Response struct {
			Suggestion string `json:"Suggestion"`
			Label      string `json:"Label"`
			Error      *struct {
				Code    string `json:"Code"`
				Message string `json:"Message"`
			} `json:"Error"`
		} `json:"Response"`
	}
	if err := json.Unmarshal(body, &out); err != nil {
		return Result{}, fmt.Errorf("腾讯云审核返回异常")
	}
	if out.Response.Error != nil {
		return Result{}, fmt.Errorf("腾讯云审核：%s", out.Response.Error.Message)
	}
	if resp.StatusCode >= 300 {
		return Result{}, fmt.Errorf("腾讯云审核请求失败（%d）", resp.StatusCode)
	}
	switch strings.ToLower(out.Response.Suggestion) {
	case "pass":
		return Result{}, nil
	case "block":
		reason := strings.TrimSpace(out.Response.Label)
		if reason == "" {
			reason = "疑似违规内容"
		}
		return Result{Blocked: true, Provider: "tencent", Reason: reason}, nil
	case "review":
		reason := strings.TrimSpace(out.Response.Label)
		if reason == "" {
			reason = "疑似违规内容"
		}
		return Result{Review: true, Provider: "tencent", Reason: reason}, nil
	default:
		return Result{}, nil
	}
}

func hk0Endpoint(o Options) string {
	endpoint := strings.TrimRight(strings.TrimSpace(o.HK0.Endpoint), "/")
	if endpoint == "" {
		endpoint = "https://api.hk0.cc"
	}
	return endpoint
}

func checkHK0(ctx context.Context, o Options, text string) (Result, error) {
	scene := strings.TrimSpace(o.HK0.Scene)
	if scene == "" {
		scene = "comment"
	}
	mode := strings.TrimSpace(o.HK0.Mode)
	if mode == "" {
		mode = "normal"
	}
	q := url.Values{}
	q.Set("text", text)
	q.Set("engine", "hybrid")
	q.Set("scene", scene)
	q.Set("mode", mode)
	q.Set("BizType", "moderation")
	if len(o.HK0.Categories) > 0 {
		q.Set("categories", strings.Join(o.HK0.Categories, ","))
	}
	if o.HK0.Detail {
		q.Set("detail", "1")
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, hk0Endpoint(o)+"/api/moderation?"+q.Encode(), nil)
	if err != nil {
		return Result{}, err
	}
	resp, err := o.client().Do(req)
	if err != nil {
		return Result{}, err
	}
	defer resp.Body.Close()
	body, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	var out struct {
		Response struct {
			Suggestion string   `json:"Suggestion"`
			Label      string   `json:"Label"`
			Keywords   []string `json:"Keywords"`
			Extra      string   `json:"Extra"`
			Error      *struct {
				Code    string `json:"Code"`
				Message string `json:"Message"`
			} `json:"Error"`
		} `json:"Response"`
	}
	if err := json.Unmarshal(body, &out); err != nil {
		return Result{}, fmt.Errorf("内容审核服务返回异常")
	}
	if out.Response.Error != nil {
		return Result{}, fmt.Errorf("内容审核：%s", out.Response.Error.Message)
	}
	if resp.StatusCode >= 300 {
		return Result{}, fmt.Errorf("内容审核请求失败（%d）", resp.StatusCode)
	}
	llmPass := hk0LLMPass(out.Response.Extra)
	suggestion := strings.ToLower(out.Response.Suggestion)
	if suggestion == "pass" {
		return Result{LLMPass: llmPass}, nil
	}
	reason := strings.TrimSpace(out.Response.Label)
	if len(out.Response.Keywords) > 0 {
		reason = strings.Join(out.Response.Keywords, "、")
	}
	if reason == "" {
		reason = "疑似违规内容"
	}
	switch suggestion {
	case "block":
		return Result{Blocked: true, LLMPass: llmPass, Provider: "hk0", Reason: reason}, nil
	case "review":
		return Result{Review: true, LLMPass: llmPass, Provider: "hk0", Reason: reason}, nil
	default:
		return Result{LLMPass: llmPass}, nil
	}
}

// hk0LLMPass reports whether the gateway's model stage evaluated the text and
// concluded it is clean. The keyword libraries alone produce false positives
// on benign terms (for example platform names), so callers can opt to prefer
// the model verdict when a block/review came only from keyword matching.
func hk0LLMPass(raw string) bool {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return false
	}
	var extra struct {
		LLM struct {
			Used  bool   `json:"used"`
			Level string `json:"level"`
			Error string `json:"error"`
		} `json:"llm"`
	}
	if err := json.Unmarshal([]byte(raw), &extra); err != nil {
		return false
	}
	if !extra.LLM.Used || strings.TrimSpace(extra.LLM.Error) != "" {
		return false
	}
	return strings.EqualFold(strings.TrimSpace(extra.LLM.Level), "pass")
}

type ImageResult struct {
	Blocked  bool
	Review   bool
	Provider string
	Reason   string
	Label    string
	Score    int
}

func CheckImage(ctx context.Context, o Options, data []byte) (ImageResult, error) {
	if !o.Enabled || NormalizeProvider(o.Provider) != "hk0" || len(data) == 0 {
		return ImageResult{}, nil
	}
	q := url.Values{}
	q.Set("engine", "hybrid")
	q.Set("scene", "comment")
	q.Set("detail", "1")
	q.Set("BizType", "image_moderation")
	payload, _ := json.Marshal(map[string]any{"image": base64.StdEncoding.EncodeToString(data)})
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, hk0Endpoint(o)+"/api/imgmod?"+q.Encode(), bytes.NewReader(payload))
	if err != nil {
		return ImageResult{}, err
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := o.client().Do(req)
	if err != nil {
		return ImageResult{}, err
	}
	defer resp.Body.Close()
	body, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	var out struct {
		Response struct {
			Suggestion string   `json:"Suggestion"`
			Label      string   `json:"Label"`
			Score      int      `json:"Score"`
			Keywords   []string `json:"Keywords"`
			Error      *struct {
				Code    string `json:"Code"`
				Message string `json:"Message"`
			} `json:"Error"`
		} `json:"Response"`
	}
	if err := json.Unmarshal(body, &out); err != nil {
		return ImageResult{}, fmt.Errorf("图片审核服务返回异常")
	}
	if out.Response.Error != nil {
		return ImageResult{}, fmt.Errorf("图片审核：%s", out.Response.Error.Message)
	}
	if resp.StatusCode >= 300 {
		return ImageResult{}, fmt.Errorf("图片审核请求失败（%d）", resp.StatusCode)
	}
	reason := strings.Join(out.Response.Keywords, "、")
	if reason == "" {
		reason = out.Response.Label
	}
	if reason == "" {
		reason = "疑似违规图片"
	}
	switch strings.ToLower(out.Response.Suggestion) {
	case "block":
		return ImageResult{Blocked: true, Provider: "hk0", Reason: reason, Label: out.Response.Label, Score: out.Response.Score}, nil
	case "review":
		return ImageResult{Review: true, Provider: "hk0", Reason: reason, Label: out.Response.Label, Score: out.Response.Score}, nil
	default:
		return ImageResult{Provider: "hk0", Label: out.Response.Label, Score: out.Response.Score}, nil
	}
}

func checkAliyun(ctx context.Context, o Options, text string) (Result, error) {
	cfg := o.Aliyun
	endpoint := strings.TrimSpace(cfg.Endpoint)
	if endpoint == "" {
		endpoint = "https://green.cn-shanghai.aliyuncs.com"
	}
	u, err := url.Parse(endpoint)
	if err != nil || u.Scheme == "" || u.Host == "" {
		return Result{}, fmt.Errorf("阿里云审核地址无效")
	}
	region := strings.TrimSpace(cfg.Region)
	if region == "" {
		region = "cn-shanghai"
	}
	params := map[string]string{
		"AccessKeyId":      cfg.AccessKeyID,
		"Action":           "TextModeration",
		"Format":           "JSON",
		"RegionId":         region,
		"SignatureMethod":  "HMAC-SHA1",
		"SignatureNonce":   strconv.FormatInt(time.Now().UnixNano(), 10),
		"SignatureVersion": "1.0",
		"Timestamp":        time.Now().UTC().Format("2006-01-02T15:04:05Z"),
		"Version":          "2018-05-09",
		"Service":          "comment_detection",
		"ServiceParameters": mustJSON(map[string]string{
			"content": text,
		}),
	}
	canonical := canonicalQuery(params)
	stringToSign := "POST&" + percentEncode("/") + "&" + percentEncode(canonical)
	mac := hmac.New(sha1.New, []byte(cfg.AccessKeySecret+"&"))
	mac.Write([]byte(stringToSign))
	params["Signature"] = base64.StdEncoding.EncodeToString(mac.Sum(nil))
	form := url.Values{}
	for k, v := range params {
		form.Set(k, v)
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, u.String()+"/", strings.NewReader(form.Encode()))
	if err != nil {
		return Result{}, err
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	resp, err := o.client().Do(req)
	if err != nil {
		return Result{}, err
	}
	defer resp.Body.Close()
	body, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	var out struct {
		Code    string `json:"Code"`
		Message string `json:"Message"`
		Data    []struct {
			Results []struct {
				Suggestion string `json:"Suggestion"`
				Label      string `json:"Label"`
			} `json:"Results"`
		} `json:"Data"`
	}
	if err := json.Unmarshal(body, &out); err != nil {
		return Result{}, fmt.Errorf("阿里云审核返回异常")
	}
	if out.Code != "" && out.Code != "200" {
		return Result{}, fmt.Errorf("阿里云审核：%s", out.Message)
	}
	for _, d := range out.Data {
		for _, r := range d.Results {
			switch strings.ToLower(r.Suggestion) {
			case "block":
				reason := r.Label
				if reason == "" {
					reason = "疑似违规内容"
				}
				return Result{Blocked: true, Provider: "aliyun", Reason: reason}, nil
			case "review":
				return Result{Review: true, Provider: "aliyun", Reason: "内容需人工复核"}, nil
			}
		}
	}
	return Result{}, nil
}

func mustJSON(v any) string {
	b, _ := json.Marshal(v)
	return string(b)
}

func percentEncode(s string) string {
	return strings.ReplaceAll(strings.ReplaceAll(strings.ReplaceAll(url.QueryEscape(s), "+", "%20"), "*", "%2A"), "%7E", "~")
}

func canonicalQuery(params map[string]string) string {
	keys := make([]string, 0, len(params))
	for k := range params {
		keys = append(keys, k)
	}
	sort.Strings(keys)
	parts := make([]string, 0, len(keys))
	for _, k := range keys {
		parts = append(parts, percentEncode(k)+"="+percentEncode(params[k]))
	}
	return strings.Join(parts, "&")
}

func sha256Hex(b []byte) string {
	sum := sha256.Sum256(b)
	return hex.EncodeToString(sum[:])
}

func hmacSHA256(key []byte, data string) []byte {
	mac := hmac.New(sha256.New, key)
	mac.Write([]byte(data))
	return mac.Sum(nil)
}
