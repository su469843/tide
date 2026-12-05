#!/usr/bin/env python3
"""Build the official plugin source packages distributed by the app center."""

from __future__ import annotations

import hashlib
import json
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "internal" / "plugin" / "official"
OUTPUT = ROOT / "dist" / "official-plugins"
VERSION = "0.1.0"
STAMP = (2026, 12, 4, 0, 0, 0)

PACKAGES = [
    {
        "slug": "image-optimizer",
        "name": "图片压缩",
        "summary": "上传前压缩 JPEG/PNG，处理 EXIF 方向并限制解码像素与并发。",
        "description": "官方图片处理插件。启用后在图片入库前按最大边长与质量压缩 JPEG/PNG，自动纠正 EXIF 方向，限制 2400 万解码像素与 2 个并发处理槽。配置项：enabled、maxWidth、maxHeight、quality。",
        "hooks": ["image.before_publish"],
        "files": ["image.go"],
        "defaults": {"enabled": False, "maxWidth": 1920, "maxHeight": 1920, "quality": 82},
    },
    {
        "slug": "mail-template",
        "name": "邮件发信模板",
        "summary": "覆盖欢迎、验证、通知与测试邮件模板，提供变量校验与 HTML 转义。",
        "description": "官方邮件模板插件。启用后接管欢迎、验证、通知与测试邮件的主题和正文，变量按类型白名单注入并使用 html/template 自动转义。设置接口：GET/PUT /api/plugins/mail-template/admin/settings；预览接口：POST /api/plugins/mail-template/admin/preview；均需 settings 权限。",
        "hooks": ["mail.render"],
        "files": ["mail.go"],
        "defaults": {"enabled": False},
    },
    {
        "slug": "domain-whois",
        "name": "域名 WHOIS",
        "summary": "在正文可注册域名旁增加 WHOIS 快捷按钮，跳转 hu.is 查询。",
        "description": "官方正文链接插件。启用后解析正文外链，对可注册域名（排除 IP、站内域名与公共后缀本身）追加 WHOIS 快捷按钮，跳转 https://hu.is/whois/{domain}。按钮使用 noopener noreferrer nofollow，不改写原链接。配置项：enabled。",
        "hooks": ["content.link_actions"],
        "files": ["whois.go"],
        "defaults": {"enabled": False},
    },
    {
        "slug": "music-search",
        "name": "音乐搜索",
        "summary": "聚合多平台音乐搜索、播放直链与同步歌词，帖子内嵌播放器。",
        "description": "官方音乐插件。聚合 QQ、网易云、酷我、酷狗、咪咕、汽水音乐，提供搜索、歌曲详情、播放直链与歌词接口：GET /api/plugins/music-search/{search,song,url,lyric,platforms}。服务端带短期缓存与限速，帖子通过 [music](平台:歌曲ID) 渲染播放器并随进度高亮滚动歌词。启用后路由才可访问。",
        "hooks": [],
        "files": ["music.go"],
        "defaults": {},
    },
]


def readme(pkg: dict) -> str:
    files = "\n".join(f"- `{name}`" for name in pkg["files"])
    return f"""# {pkg["name"]}

插件 ID：`{pkg["slug"]}`  
版本：`{VERSION}`  
构建标签：`official`

{pkg["description"]}

## 文件

{files}

## 安装

1. 将源码放入 Tide 仓库的 `internal/plugin/official/`。
2. 确认 `register_official.go` 已注册对应的构造函数。
3. 使用 `go build -tags official -trimpath -o tide .` 构建。
4. 启动后在「应用中心 → 内置扩展」启用插件。

## 说明

插件随二进制编译，不在运行时下载或执行远程代码。应用包仅用于源码审阅与手动安装。
"""


def main() -> None:
    OUTPUT.mkdir(parents=True, exist_ok=True)
    for pkg in PACKAGES:
        archive = OUTPUT / f'{pkg["slug"]}-{VERSION}.zip'
        manifest = {
            "id": pkg["slug"],
            "name": pkg["name"],
            "version": VERSION,
            "vendor": "Tide",
            "official": True,
            "buildTag": "official",
            "hooks": pkg["hooks"],
            "files": pkg["files"],
            "defaults": pkg["defaults"],
        }
        with zipfile.ZipFile(archive, "w", compression=zipfile.ZIP_DEFLATED) as zf:
            entries = [
                (f'{pkg["slug"]}/manifest.json', json.dumps(manifest, ensure_ascii=False, indent=2) + "\n"),
                (f'{pkg["slug"]}/README.md', readme(pkg)),
            ]
            for name in pkg["files"]:
                entries.append((f'{pkg["slug"]}/{name}', (SOURCE / name).read_text(encoding="utf-8")))
            for path, content in entries:
                info = zipfile.ZipInfo(path, date_time=STAMP)
                info.compress_type = zipfile.ZIP_DEFLATED
                info.external_attr = 0o644 << 16
                zf.writestr(info, content)
        digest = hashlib.sha256(archive.read_bytes()).hexdigest()
        print(f"{archive.relative_to(ROOT)}  {digest}")


if __name__ == "__main__":
    main()
