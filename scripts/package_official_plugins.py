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
        "version": "0.2.0",
        "summary": "在正文可注册域名旁增加 WHOIS 图标，点击在站内弹窗查询 RDAP 注册信息。",
        "changelog": "WHOIS 查询改为站内弹窗并接入 RDAP，展示注册商、注册人、注册/更新/到期时间、域名状态与 DNS 服务器，不再跳转第三方站点。需要 Tide 0.9.10 及以上版本。",
        "description": "官方正文链接插件。启用后解析正文外链，对可注册域名（排除 IP、站内域名与公共后缀本身）追加 WHOIS 图标。点击后通过站内 GET /api/tools/whois 查询 RDAP，展示注册商、注册人、注册/更新/到期时间、域名状态及 DNS 服务器；查询结果服务端缓存 10 分钟，接口每 IP 每分钟 30 次。需要 Tide 0.9.10 及以上核心。配置项：enabled。",
        "hooks": ["content.link_actions"],
        "files": ["whois.go"],
        "defaults": {"enabled": False},
    },
    {
        "slug": "music-search",
        "name": "音乐搜索",
        "version": "0.1.2",
        "changelog": "修复部分平台音频因第三方 CDN 校验 Referer 无法播放：播放地址改由服务端 /stream 中转并透传 Range，支持拖动播放。汽水音乐对接官方解析接口 https://api.hk0.cc/api/qsyy，按歌曲 ID 解析播放直链与歌词，并将逐字歌词转换为标准 LRC，恢复歌词逐行高亮。播放器进入可视区域时预取地址，首次播放后将音频缓存到用户浏览器本地，再次播放无需重新下载。歌词默认折叠为当前一句，点击歌词栏可展开完整歌词。",
        "description": "官方音乐插件。聚合 QQ、网易云、酷我、酷狗、咪咕、汽水音乐，提供搜索、歌曲详情、播放直链与歌词接口：GET /api/plugins/music-search/{search,song,url,lyric,platforms}。服务端带短期缓存与限速，帖子通过「平台:歌曲ID」音乐标记渲染播放器并随进度高亮滚动歌词。启用后路由才可访问。",
        "hooks": [],
        "files": ["music.go"],
        "defaults": {},
    },
]


def readme(pkg: dict) -> str:
    files = "\n".join(f"- `{name}`" for name in pkg["files"])
    changelog = f"\n## 更新说明\n\n{pkg['changelog']}\n" if pkg.get("changelog") else ""
    return f"""# {pkg["name"]}

插件 ID：`{pkg["slug"]}`  
版本：`{pkg.get("version", VERSION)}`  
构建标签：`official`

{pkg["description"]}
{changelog}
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
        version = pkg.get("version", VERSION)
        archive = OUTPUT / f'{pkg["slug"]}-{version}.zip'
        manifest = {
            "id": pkg["slug"],
            "name": pkg["name"],
            "version": version,
            "changelog": pkg.get("changelog", ""),
            "vendor": "Tide",
            "official": True,
            "buildTag": "official",
            "hooks": pkg["hooks"],
            "files": pkg["files"],
            "defaults": pkg["defaults"],
        }
        if not manifest["changelog"]:
            del manifest["changelog"]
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
