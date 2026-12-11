package main

import (
	"os"
	"strings"
	"testing"
)

// TestEmbeddedVersionMatchesFile 守住版本号的唯一来源：
// 编译期嵌入的 VERSION 必须与仓库根目录的 VERSION 文件完全一致，
// 从而保证关于页、后台系统版本与更新检查显示的版本始终等于发版时的 VERSION，
// 不会再出现「改了 VERSION 却漏改硬编码常量」导致线上版本落后的情况。
func TestEmbeddedVersionMatchesFile(t *testing.T) {
	body, err := os.ReadFile("VERSION")
	if err != nil {
		t.Fatalf("read VERSION: %v", err)
	}
	embedded := strings.TrimSpace(versionFile)
	onDisk := strings.TrimSpace(string(body))
	if embedded != onDisk {
		t.Fatalf("embedded VERSION = %q, file VERSION = %q", embedded, onDisk)
	}
	if embedded == "" {
		t.Fatal("VERSION 不能为空")
	}
}
