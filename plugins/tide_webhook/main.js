// 事件推送：把论坛事件 POST 到外部 Webhook。
//
// 钩子：topic.after_create / post.after_create / user.registered / checkin.after
// 路由：GET /page /status、GET|PUT /admin/settings、POST /admin/test
// 权限：config.read、config.write、http.request、kv、user.read
//
// 设计要点：
// - 钩子在发帖/注册/签到链路里同步执行，失败只记日志，不阻断主流程。
// - 只允许 HTTPS 地址；宿主 http.request 还会在拨号前拦截内网地址。
// - 最近一次投递结果写 KV，供后台状态页查看。

var PLUGIN_ID = "tide_webhook";
var DEFAULTS = {
  enabled: false,
  url: "",
  format: "generic",
  chatId: "",
  siteUrl: "",
  events: { topic: true, post: true, user: true, checkin: true }
};
var FORMATS = ["generic", "telegram", "discord", "wecom", "dingtalk", "feishu"];
var FORMAT_LABELS = {
  generic: "通用 JSON",
  telegram: "Telegram",
  discord: "Discord",
  wecom: "企业微信",
  dingtalk: "钉钉",
  feishu: "飞书"
};

function respond(status, payload) { return { status: status, body: JSON.stringify(payload) }; }
function ok(data) { return respond(200, { ok: true, data: data }); }
function fail(status, message) { return respond(status, { ok: false, error: message }); }
function parseJSON(raw) { if (!raw) return null; try { return JSON.parse(raw); } catch (e) { return null; } }
function trimStr(v) { return String(v === null || v === undefined ? "" : v).replace(/^\s+|\s+$/g, ""); }
function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }

function isAdmin() {
  try { return tide.auth.can("apps.manage") === true; } catch (e) { return false; }
}

function normalizeConfig(stored) {
  var raw = stored && typeof stored === "object" ? stored : {};
  var eventsRaw = raw.events && typeof raw.events === "object" ? raw.events : {};
  var ev = DEFAULTS.events;
  return {
    enabled: raw.enabled === true || raw.enabled === "true",
    url: trimStr(raw.url),
    format: FORMATS.indexOf(trimStr(raw.format)) >= 0 ? trimStr(raw.format) : "generic",
    chatId: trimStr(raw.chatId),
    siteUrl: trimStr(raw.siteUrl).replace(/\/+$/, ""),
    events: {
      topic: has(eventsRaw, "topic") ? eventsRaw.topic !== false && eventsRaw.topic !== "false" : ev.topic,
      post: has(eventsRaw, "post") ? eventsRaw.post !== false && eventsRaw.post !== "false" : ev.post,
      user: has(eventsRaw, "user") ? eventsRaw.user !== false && eventsRaw.user !== "false" : ev.user,
      checkin: has(eventsRaw, "checkin") ? eventsRaw.checkin !== false && eventsRaw.checkin !== "false" : ev.checkin
    }
  };
}

function config() {
  var raw = "";
  try { raw = tide.config.get(); } catch (e) { raw = ""; }
  return normalizeConfig(parseJSON(raw || "") || {});
}

function kvGetJSON(key) {
  try {
    var wrapper = parseJSON(tide.kv.get(key) || "");
    if (!wrapper || !wrapper.found) return null;
    return parseJSON(wrapper.value || "");
  } catch (e) { return null; }
}
function kvSetJSON(key, value) {
  try { tide.kv.set(key, JSON.stringify(value)); } catch (e) { /* 状态写入失败不影响推送 */ }
}

function isHTTPS(url) { return /^https:\/\/[^\s]+$/i.test(url); }

function validateSettings(input) {
  var next = normalizeConfig(input);
  var errors = [];
  if (next.enabled && !next.url) errors.push("启用推送前请填写 Webhook 地址");
  if (next.url && !isHTTPS(next.url)) errors.push("Webhook 地址必须是 https:// 开头");
  if (next.format === "telegram" && next.enabled && !next.chatId) errors.push("Telegram 需要填写 chat_id");
  if (next.siteUrl && !isHTTPS(next.siteUrl)) errors.push("站点地址必须是 https:// 开头");
  if (next.siteUrl && /\/$/.test(next.siteUrl)) next.siteUrl = next.siteUrl.replace(/\/+$/, "");
  return { errors: errors, value: next };
}

function settingsData(cfg) {
  return { settings: cfg, defaults: DEFAULTS, formats: FORMATS, formatLabels: FORMAT_LABELS, admin: true };
}

function saveSettings(req) {
  if (!isAdmin()) return fail(403, "需要管理员权限（apps.manage）");
  var input = parseJSON(req.body || "{}") || {};
  var checked = validateSettings(input);
  if (checked.errors.length) return fail(400, checked.errors.join("；"));
  tide.config.save(JSON.stringify(checked.value));
  return ok({ saved: true, settings: checked.value });
}

function recordLast(event, result) {
  kvSetJSON("last", {
    at: new Date().toISOString(),
    event: event,
    ok: !!result.ok,
    status: Number(result.status) || 0,
    error: result.error || ""
  });
}

function requestBody(cfg, event, text, data) {
  if (cfg.format === "telegram") {
    return { chat_id: cfg.chatId, text: text, disable_web_page_preview: true };
  }
  if (cfg.format === "discord") return { content: text };
  if (cfg.format === "wecom" || cfg.format === "dingtalk") {
    return { msgtype: "text", text: { content: text } };
  }
  if (cfg.format === "feishu") {
    return { msg_type: "text", content: { text: text } };
  }
  return { event: event, text: text, data: data || {}, at: new Date().toISOString() };
}

function deliver(cfg, event, text, data) {
  var result = { ok: false, status: 0, error: "" };
  try {
    // 宿主的 tide.http.request 返回 JSON 字符串：{status, body}。
    var raw = tide.http.request(
      "POST",
      cfg.url,
      JSON.stringify({ "Content-Type": "application/json" }),
      JSON.stringify(requestBody(cfg, event, text, data || {}))
    );
    var resp = parseJSON(raw || "") || {};
    result.status = Number(resp.status) || 0;
    result.ok = result.status >= 200 && result.status < 300;
    if (!result.ok) result.error = "HTTP " + result.status;
  } catch (e) {
    result.error = String((e && e.message) || e);
  }
  recordLast(event, result);
  if (!result.ok) tide.log("webhook " + event + " 失败: " + (result.error || "未知错误"));
  return result;
}

function linkTo(cfg, path) {
  return cfg.siteUrl ? cfg.siteUrl + path : "";
}

function memberName(id) {
  try {
    var m = parseJSON(tide.members.get(Number(id)) || "{}") || {};
    return trimStr(m.name) || ("用户 #" + id);
  } catch (e) {
    return "用户 #" + id;
  }
}

function eventText(cfg, name, payload) {
  var p = payload || {};
  if (name === "topic.after_create") {
    if (!cfg.events.topic) return null;
    var title = trimStr(p.title) || ("主题 #" + (p.id || ""));
    var author = p.user ? (trimStr(p.user.nickname) || trimStr(p.user.username)) : "";
    var cat = p.category ? trimStr(p.category.name) : "";
    var lines = ["新主题：" + title];
    if (author) lines.push("作者：" + author);
    if (cat) lines.push("版块：" + cat);
    var url = linkTo(cfg, "/t/" + (p.id || ""));
    if (url) lines.push(url);
    return { event: "topic.create", text: lines.join("\n") };
  }
  if (name === "post.after_create") {
    if (!cfg.events.post) return null;
    var lines2 = ["新回复：主题 #" + (p.topicId || "") + " · 第 " + (p.floor || 0) + " 楼"];
    var who = p.userId ? memberName(p.userId) : "";
    if (who) lines2.push("回复者：" + who);
    var url2 = linkTo(cfg, "/t/" + (p.topicId || "") + (p.postId ? "#p" + p.postId : ""));
    if (url2) lines2.push(url2);
    return { event: "post.create", text: lines2.join("\n") };
  }
  if (name === "user.registered") {
    if (!cfg.events.user) return null;
    var name = trimStr(p.nickname) || trimStr(p.username) || ("用户 #" + (p.userId || ""));
    return { event: "user.register", text: "新成员：" + name + "（#" + (p.userId || "") + "）" };
  }
  if (name === "checkin.after") {
    if (!cfg.events.checkin) return null;
    var lines3 = ["签到：" + memberName(p.userId) + " 连续 " + Number(p.streak || 0) + " 天"];
    lines3.push("+" + Number(p.points || 0) + " 积分" + (p.day ? "（" + p.day + "）" : ""));
    return { event: "checkin", text: lines3.join("\n") };
  }
  return null;
}

function handle(req) {
  var cfg = config();
  var method = (req.method || "GET").toUpperCase();
  var path = trimStr(req.path) || "/";

  if (path === "/page" && method === "GET") {
    var last = kvGetJSON("last");
    var blocks = [
      { type: "heading", text: "事件推送" },
      {
        type: "text",
        text: cfg.enabled
          ? "已启用，当前格式：" + (FORMAT_LABELS[cfg.format] || cfg.format)
          : "尚未启用。管理员可在后台插件设置中配置 Webhook 地址与事件。"
      }
    ];
    if (last) {
      blocks.push({
        type: "stats",
        items: [
          { label: "最近事件", value: last.event || "-" },
          { label: "状态", value: last.ok ? "成功" : "失败（" + (last.error || last.status || "未知") + "）" },
          { label: "时间", value: last.at || "-" }
        ]
      });
    }
    blocks.push({
      type: "notice",
      tone: "info",
      text: "推送在事件产生时同步发送，超时或失败只记录插件日志，不会阻断发帖、注册与签到。"
    });
    return ok({ title: "事件推送", description: "论坛事件 Webhook 推送", blocks: blocks });
  }

  if (path === "/status" && method === "GET") {
    if (!isAdmin()) return fail(403, "需要管理员权限（apps.manage）");
    return ok({ enabled: cfg.enabled, format: cfg.format, last: kvGetJSON("last") });
  }

  if (path === "/admin/settings" && method === "GET") {
    if (!isAdmin()) return fail(403, "需要管理员权限（apps.manage）");
    return ok(settingsData(cfg));
  }
  if (path === "/admin/settings" && (method === "PUT" || method === "POST")) {
    return saveSettings(req);
  }
  if (path === "/admin/test" && method === "POST") {
    if (!isAdmin()) return fail(403, "需要管理员权限（apps.manage）");
    if (!cfg.url) return fail(400, "请先保存 Webhook 地址");
    var check = deliver(cfg, "test", "Tide 事件推送测试消息", { test: true });
    if (!check.ok) return fail(502, "测试推送失败：" + (check.error || "未知错误"));
    return ok({ sent: true, status: check.status });
  }
  return fail(404, "未知路由");
}

function onHook(name, payloadJSON) {
  try {
    var cfg = config();
    if (!cfg.enabled || !cfg.url) return null;
    var payload = parseJSON(payloadJSON || "{}") || {};
    var evt = eventText(cfg, name, payload);
    if (!evt) return null;
    deliver(cfg, evt.event, evt.text, payload);
  } catch (e) {
    tide.log("webhook 钩子异常: " + ((e && e.message) || "unknown"));
  }
  return null;
}
