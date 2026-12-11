package moderation

import (
	"context"
	"encoding/hex"
	"testing"
)

func TestNormalizeProvider(t *testing.T) {
	cases := map[string]string{
		"":         "local",
		"  ":       "local",
		"tencent":  "tencent",
		"Tencent ": "tencent",
		"aliyun":   "aliyun",
		"hk0":      "hk0",
		"imgmod":   "hk0",
		"unknown":  "local",
	}
	for in, want := range cases {
		if got := NormalizeProvider(in); got != want {
			t.Fatalf("NormalizeProvider(%q) = %q, 期望 %q", in, got, want)
		}
	}
}

func TestCheckBlocksLocalKeywords(t *testing.T) {
	opts := Options{Keywords: []string{"违禁"}}

	res, err := Check(context.Background(), opts, "这里包含违禁内容")
	if err != nil {
		t.Fatalf("Check 返回错误: %v", err)
	}
	if !res.Blocked || res.Provider != "local" {
		t.Fatalf("结果 = %+v, 期望本地拦截", res)
	}

	// 中间插入空格应被 compact 归一化后命中
	res, err = Check(context.Background(), opts, "这里包含违 禁内容")
	if err != nil {
		t.Fatalf("Check 返回错误: %v", err)
	}
	if !res.Blocked {
		t.Fatalf("带空格变体未被拦截: %+v", res)
	}

	// 无关键词的正常内容不应拦截
	res, err = Check(context.Background(), opts, "这是一段正常讨论")
	if err != nil {
		t.Fatalf("Check 返回错误: %v", err)
	}
	if res.Blocked {
		t.Fatalf("正常内容被误拦截: %+v", res)
	}
}

func TestCheckEmptyTextAndDisabled(t *testing.T) {
	res, err := Check(context.Background(), Options{Keywords: []string{"违禁"}}, "   ")
	if err != nil {
		t.Fatalf("空文本不应报错: %v", err)
	}
	if res.Blocked {
		t.Fatalf("空文本被拦截: %+v", res)
	}

	res, err = Check(context.Background(), Options{Enabled: false}, "正常内容")
	if err != nil {
		t.Fatalf("未启用时不应报错: %v", err)
	}
	if res.Blocked {
		t.Fatalf("未启用时发生拦截: %+v", res)
	}
}

func TestPercentEncode(t *testing.T) {
	cases := map[string]string{
		"a b": "a%20b",
		"a*b": "a%2Ab",
		"a~b": "a~b",
		"a+b": "a%2Bb",
		"中文":  "%E4%B8%AD%E6%96%87",
		"a/b": "a%2Fb",
	}
	for in, want := range cases {
		if got := percentEncode(in); got != want {
			t.Fatalf("percentEncode(%q) = %q, 期望 %q", in, got, want)
		}
	}
}

func TestCanonicalQuerySortsAndEncodes(t *testing.T) {
	params := map[string]string{"b": "2", "a": "1", "c": "x y"}
	want := "a=1&b=2&c=x%20y"
	if got := canonicalQuery(params); got != want {
		t.Fatalf("canonicalQuery = %q, 期望 %q", got, want)
	}
}

func TestSHA256HexKnownVector(t *testing.T) {
	// echo -n abc | sha256sum
	want := "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
	if got := sha256Hex([]byte("abc")); got != want {
		t.Fatalf("sha256Hex(abc) = %s, 期望 %s", got, want)
	}
}

func TestHMACSHA256KnownVector(t *testing.T) {
	// RFC 4231 Test Case 1 的简化核对：key=key, data=The quick brown fox jumps over the lazy dog
	got := hex.EncodeToString(hmacSHA256([]byte("key"), "The quick brown fox jumps over the lazy dog"))
	want := "f7bc83f430538424b13298e6aa6fb143ef4d59a14946175997479dbc2d1a3cd8"
	if got != want {
		t.Fatalf("hmacSHA256 = %s, 期望 %s", got, want)
	}
}

func TestHK0LLMPass(t *testing.T) {
	cases := []struct {
		name string
		raw  string
		want bool
	}{
		{"空字符串", "", false},
		{"非法 JSON", "not-json", false},
		{"未使用 LLM", `{"llm":{"used":false,"level":"pass"}}`, false},
		{"LLM 报错", `{"llm":{"used":true,"error":"timeout","level":"pass"}}`, false},
		{"级别非 pass", `{"llm":{"used":true,"level":"review"}}`, false},
		{"正常通过", `{"llm":{"used":true,"level":"pass"}}`, true},
		{"大小写与空格", `{"llm":{"used":true,"level":" PASS "}}`, true},
	}
	for _, c := range cases {
		if got := hk0LLMPass(c.raw); got != c.want {
			t.Fatalf("%s: hk0LLMPass(%q) = %v, 期望 %v", c.name, c.raw, got, c.want)
		}
	}
}
