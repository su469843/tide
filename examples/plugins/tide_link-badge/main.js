// 外链域名角标：演示 content.link_actions 钩子。
//
// 宿主在正文渲染后、外链改写前调用 onHook，载荷为 { html, host }：
//   html —— 已经过 Markdown 渲染与 XSS 过滤的正文 HTML
//   host —— 当前站点域名（用于区分站内链接）
// 返回 { html: "..." } 替换正文；返回空字符串或 null 表示不改动。
//
// 注意：钩子可能对同一段 HTML 多次触发，实现必须幂等——这里见到已有角标就直接放行。
var MARKER = "tide-link-badge";

function onHook(name, payloadJSON) {
  if (name !== "content.link_actions") return null;

  var payload = JSON.parse(payloadJSON || "{}");
  var html = String(payload.html || "");
  var siteHost = String(payload.host || "").toLowerCase();
  if (html.indexOf(MARKER) >= 0) return null;

  var changed = false;
  // 只处理 href 为 http(s) 的 <a>，站内相对链接与锚点天然不会被匹配。
  var pattern = /<a\b[^>]*href="(https?:\/\/[^"]+)"[^>]*>[\s\S]*?<\/a>/gi;
  var out = html.replace(pattern, function (anchor, href) {
    var match = /^https?:\/\/([^\/?#]+)/i.exec(href);
    if (!match) return anchor;
    var host = match[1].toLowerCase();
    if (siteHost && host === siteHost) return anchor;

    changed = true;
    return anchor + '<sup class="' + MARKER + '" title="外部链接">' + host + "</sup>";
  });

  if (!changed) return null;
  return { html: out };
}
