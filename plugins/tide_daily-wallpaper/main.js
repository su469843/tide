/*
 * 每日壁纸（tide_daily-wallpaper）
 *
 * 数据源是站点自己的壁纸 API：{apiBase}/api/topics?categories=…&sort=latest&size=50
 * 每天按日期哈希挑一条，把封面 URL 存进插件 KV；/img 只从 KV 取 URL 交给宿主的
 * {proxy:url} 代理，永远不接受客户端传入的 URL。
 *
 * 路由（相对 /api/plugins/tide_daily-wallpaper）：
 *   GET  /page            页面容器数据（声明式白名单块）
 *   GET  /today           今日壁纸元数据
 *   GET  /img             壁纸本体（宿主代理，透传上游类型/长度/Range）
 *   GET  /history?days=7  历史归档
 *   GET  /status          自检与诊断
 *   GET  /profile         「我的」面板
 *   GET  /admin/settings  读配置（管理员）
 *   PUT  /admin/settings  写配置（管理员，apps.manage）
 *   POST /admin/refresh   立即拉取一次（管理员）
 *
 * 钩子：schedule（每 60 分钟一拍，跨天才真正出网）
 */

var PLUGIN_ID = "tide_daily-wallpaper";
var DEFAULT_TZ = "Asia/Shanghai";

var DEFAULTS = {
  apiBase: "",
  categories: "wallpaper-phone,wallpaper-desktop",
  timezone: "Asia/Shanghai",
  fallbackUrl: "",
  size: 50,
  sort: "latest",
  topicPath: "/t/",
  keepDays: 14,
  count: true
};

// 固定偏移表。宿主只给 goja（没有 Intl），所以用整数偏移近似时区；
// 带夏令时的地区按标准时偏移计算，README 里写明，/status 会回显实际偏移。
var TZ_OFFSETS = {
  UTC: 0, "Etc/UTC": 0, GMT: 0,
  "Asia/Shanghai": 480, "Asia/Chongqing": 480, "Asia/Harbin": 480,
  "Asia/Hong_Kong": 480, "Asia/Macau": 480, "Asia/Taipei": 480, "Asia/Singapore": 480,
  "Asia/Tokyo": 540, "Asia/Seoul": 540, "Asia/Bangkok": 420, "Asia/Kolkata": 330,
  "Asia/Dubai": 240, "Asia/Karachi": 300, "Asia/Jakarta": 420,
  "Europe/Moscow": 180, "Europe/Berlin": 120, "Europe/Paris": 120, "Europe/Madrid": 120,
  "Europe/London": 60, "Europe/Amsterdam": 120, "Europe/Warsaw": 120,
  "America/New_York": -240, "America/Chicago": -300, "America/Denver": -360,
  "America/Los_Angeles": -420, "America/Sao_Paulo": -180, "America/Toronto": -240,
  "Australia/Sydney": 660, "Australia/Melbourne": 660, "Pacific/Auckland": 720,
  "Africa/Cairo": 120, "Africa/Johannesburg": 120
};

// ---------------------------------------------------------------- 基础工具

function respond(status, payload) {
  return { status: status, body: JSON.stringify(payload) };
}
function ok(data) { return respond(200, { ok: true, data: data }); }
function fail(status, message) { return respond(status, { ok: false, error: message }); }

function parseQuery(raw) {
  var out = {};
  if (!raw) return out;
  var parts = String(raw).split("&");
  for (var i = 0; i < parts.length; i++) {
    if (!parts[i]) continue;
    var eq = parts[i].indexOf("=");
    var key = eq < 0 ? parts[i] : parts[i].slice(0, eq);
    var val = eq < 0 ? "" : parts[i].slice(eq + 1);
    try {
      out[decodeURIComponent(key)] = decodeURIComponent(val.replace(/\+/g, " "));
    } catch (e) {
      out[key] = val;
    }
  }
  return out;
}

function trimStr(v) { return String(v === null || v === undefined ? "" : v).replace(/^\s+|\s+$/g, ""); }

function parseJSON(raw) {
  if (!raw) return null;
  try { return JSON.parse(raw); } catch (e) { return null; }
}

function pad2(n) { return n < 10 ? "0" + n : "" + n; }

function has(obj, key) { return Object.prototype.hasOwnProperty.call(obj, key); }

function intIn(raw, fallback, min, max) {
  var v = parseInt(raw, 10);
  if (!isFinite(v)) v = fallback;
  if (v < min) v = min;
  if (v > max) v = max;
  return v;
}

// ---------------------------------------------------------------- 配置

function config() {
  return normalizeConfig(parseJSON(tide.config.get() || "{}") || {});
}

// 把「任意来源的对象」规整成一份可直接用的配置。宿主每个请求只加载一次配置，
// 所以写完配置的同一个请求里必须用保存的入参重新规整，而不是再读一次 tide.config。
function normalizeConfig(stored) {
  var out = {};
  for (var k in DEFAULTS) {
    if (has(DEFAULTS, k)) out[k] = has(stored, k) && stored[k] !== null ? stored[k] : DEFAULTS[k];
  }
  out.apiBase = normalizeBase(out.apiBase);
  out.categories = normalizeCategories(out.categories);
  out.timezone = trimStr(out.timezone) || DEFAULT_TZ;
  out.fallbackUrl = trimStr(out.fallbackUrl);
  out.size = intIn(out.size, DEFAULTS.size, 1, 50);
  out.sort = /^(latest|new|hot)$/.test(trimStr(out.sort)) ? trimStr(out.sort) : DEFAULTS.sort;
  out.topicPath = normalizeTopicPath(out.topicPath);
  out.keepDays = intIn(out.keepDays, DEFAULTS.keepDays, 1, 30);
  out.count = out.count !== false && out.count !== "false";
  return out;
}

function normalizeBase(raw) {
  var v = trimStr(raw);
  while (v.length > 1 && v.charAt(v.length - 1) === "/") v = v.slice(0, -1);
  return v;
}

function normalizeTopicPath(raw) {
  var v = trimStr(raw) || DEFAULTS.topicPath;
  if (v.charAt(0) !== "/") v = "/" + v;
  if (v.charAt(v.length - 1) !== "/") v = v + "/";
  return v;
}

function normalizeCategories(raw) {
  var parts = String(raw === null || raw === undefined ? "" : raw).split(",");
  var out = [];
  for (var i = 0; i < parts.length && out.length < 8; i++) {
    var slug = trimStr(parts[i]).toLowerCase();
    if (/^[a-z0-9][a-z0-9-]{0,63}$/.test(slug)) out.push(slug);
  }
  return out.length > 0 ? out.join(",") : DEFAULTS.categories;
}

function tzMinutes(cfg) {
  var raw = trimStr(cfg.timezone) || DEFAULT_TZ;
  if (has(TZ_OFFSETS, raw)) return { minutes: TZ_OFFSETS[raw], known: true };
  var m = /^([+-])(\d{1,2}):?(\d{2})$/.exec(raw);
  if (m) {
    var v = parseInt(m[2], 10) * 60 + parseInt(m[3], 10);
    if (v > 14 * 60) v = 14 * 60;
    return { minutes: m[1] === "-" ? -v : v, known: true };
  }
  return { minutes: TZ_OFFSETS[DEFAULT_TZ], known: false };
}

// ---------------------------------------------------------------- 日期

function nowMs() { return new Date().getTime(); }

function dayKeyAt(ms, offsetMinutes) {
  var d = new Date(ms + offsetMinutes * 60000);
  return d.getUTCFullYear() + "-" + pad2(d.getUTCMonth() + 1) + "-" + pad2(d.getUTCDate());
}

function todayKey(cfg) { return dayKeyAt(nowMs(), tzMinutes(cfg).minutes); }

function isValidDay(key) {
  var v = trimStr(key);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  var p = v.split("-");
  var y = parseInt(p[0], 10), m = parseInt(p[1], 10), d = parseInt(p[2], 10);
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  // 再用日历回环校验一次，挡掉 2026-02-30 这种「格式对、日期不存在」的输入。
  var t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}

// 以「日期字符串」为单位的加减，不涉及时区，纯日历运算。
function shiftDay(key, delta) {
  var p = String(key).split("-");
  var t = Date.UTC(parseInt(p[0], 10), parseInt(p[1], 10) - 1, parseInt(p[2], 10)) + delta * 86400000;
  var d = new Date(t);
  return d.getUTCFullYear() + "-" + pad2(d.getUTCMonth() + 1) + "-" + pad2(d.getUTCDate());
}

// FNV-1a 32bit：同一个日期永远挑同一条，重启/多实例结果一致。
function hashIndex(str, n) {
  if (!n || n < 1) return 0;
  var h = 2166136261;
  for (var i = 0; i < str.length; i++) {
    h = h ^ str.charCodeAt(i);
    h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0;
  }
  return h % n;
}

// ---------------------------------------------------------------- KV 包装

function kvGetRaw(key) {
  try {
    var res = parseJSON(tide.kv.get(key) || "{}");
    if (res && res.found && typeof res.value === "string") return res.value;
    return null;
  } catch (e) {
    return null;
  }
}

function kvGetJSON(key) { return parseJSON(kvGetRaw(key)); }

function kvSet(key, value) {
  try {
    tide.kv.set(key, String(value));
    return true;
  } catch (e) {
    return false;
  }
}

function kvDel(key) {
  try { tide.kv.del(key); return true; } catch (e) { return false; }
}

function readRecord(day) { return kvGetJSON("day:" + day); }

function readArchiveIndex() {
  var raw = kvGetJSON("hist:index");
  if (!raw || !raw.days || !raw.days.length) return [];
  var out = [];
  for (var i = 0; i < raw.days.length; i++) {
    if (isValidDay(raw.days[i])) out.push(raw.days[i]);
  }
  return out;
}

function writeArchiveIndex(days) {
  kvSet("hist:index", JSON.stringify({ days: days }));
}

function pushArchive(day, keepDays) {
  var days = readArchiveIndex();
  var out = [day];
  for (var i = 0; i < days.length && out.length < keepDays; i++) {
    if (days[i] !== day) out.push(days[i]);
  }
  writeArchiveIndex(out);
  return out;
}

// ---------------------------------------------------------------- 计数（非原子，仅指标）

function readCounter(scope) {
  var c = kvGetJSON(scope) || {};
  return { img: Number(c.img) || 0, page: Number(c.page) || 0, profile: Number(c.profile) || 0 };
}

function bump(kind, day, cfg) {
  if (!cfg.count) return;
  try {
    var dayKey = "count:day:" + day;
    var dayCount = readCounter(dayKey);
    dayCount[kind] = (dayCount[kind] || 0) + 1;
    kvSet(dayKey, JSON.stringify(dayCount));
    var total = readCounter("count:total");
    total[kind] = (total[kind] || 0) + 1;
    kvSet("count:total", JSON.stringify(total));
  } catch (e) {
    // 计数失败绝不能影响主流程
  }
}

// ---------------------------------------------------------------- 上游

function originOf(base) {
  var m = /^(https?:\/\/[^\/]+)/i.exec(trimStr(base));
  return m ? m[1] : "";
}

function absoluteCover(raw, base) {
  var v = trimStr(raw);
  if (!v) return "";
  if (/^https:\/\/[^\s]+$/i.test(v)) return v;
  if (/^http:\/\/[^\s]+$/i.test(v)) return v;
  if (v.indexOf("//") === 0) return "https:" + v;
  if (v.charAt(0) === "/") {
    var origin = originOf(base);
    return origin ? origin + v : "";
  }
  return "";
}

function firstImageOf(text) {
  var re = /!\[[^\]]*\]\(\s*<?([^)\s>]+)>?/;
  var m = re.exec(String(text || ""));
  return m ? m[1] : "";
}

function topicsURL(cfg) {
  return cfg.apiBase + "/api/topics?categories=" + encodeURIComponent(cfg.categories) +
    "&sort=" + encodeURIComponent(cfg.sort) + "&size=" + cfg.size;
}

function fetchTopics(cfg) {
  var url = topicsURL(cfg);
  // 宿主把结果序列化成 JSON 字符串返回，必须自己 JSON.parse。
  var raw = tide.http.request("GET", url, JSON.stringify({ Accept: "application/json" }), "");
  var res = parseJSON(raw || "");
  if (!res || typeof res !== "object") throw new Error("上游响应无法解析");
  if (res.status && res.status >= 400) throw new Error("上游返回 HTTP " + res.status);
  var parsed = parseJSON(res.body || "");
  if (!parsed) throw new Error("上游返回的不是 JSON（HTTP " + (res.status || "?") + "）");
  if (parsed.ok === false) throw new Error("上游报错：" + (parsed.error || "unknown"));
  var data = parsed.data || parsed;
  var items = data && data.items ? data.items : [];
  if (!items || !items.length) throw new Error("上游没有返回任何主题");
  return { url: url, status: res.status || 0, items: items };
}

function buildRecord(item, day, cfg) {
  var cover = absoluteCover(item.cover, cfg.apiBase);
  if (!cover) cover = absoluteCover(firstImageOf(item.rawBody), cfg.apiBase);
  if (!cover) return null;
  var origin = originOf(cfg.apiBase);
  var id = Number(item.id) || 0;
  return {
    date: day,
    title: trimStr(item.title) || ("壁纸 #" + id),
    topicId: id,
    cover: cover,
    link: id > 0 ? origin + cfg.topicPath + id : origin,
    source: "site",
    fetchedAt: new Date().toISOString()
  };
}

function pickForDay(items, day, cfg) {
  var pool = [];
  var seen = {};
  for (var i = 0; i < items.length; i++) {
    var rec = buildRecord(items[i], day, cfg);
    if (!rec) continue;
    if (seen[rec.cover]) continue;
    seen[rec.cover] = true;
    pool.push(rec);
  }
  if (!pool.length) return null;
  var start = hashIndex(day, pool.length);
  var main = pool[start];
  var alts = [];
  for (var j = 1; j < pool.length && alts.length < 2; j++) {
    alts.push(pool[(start + j) % pool.length].cover);
  }
  main.alts = alts;
  return main;
}

// ---------------------------------------------------------------- 刷新

function readState() {
  var s = kvGetJSON("state:last");
  return s || null;
}

function refresh(cfg, force) {
  if (!cfg.apiBase) return { skipped: "unconfigured" };
  if (!/^https:\/\//i.test(cfg.apiBase)) return { skipped: "insecure-api-base" };

  var tz = tzMinutes(cfg);
  var day = dayKeyAt(nowMs(), tz.minutes);
  var now = nowMs();
  if (!force) {
    var existing = readRecord(day);
    var state = readState();
    if (existing && !state) return { skipped: "fresh", day: day };
    if (state && state.day === day) {
      if (state.ok && existing) return { skipped: "fresh", day: day };
      // 失败也冷却 5 分钟：避免上游挂掉时每个访客都触发一次出网。
      var lastAt = Date.parse(state.at || "");
      if (isFinite(lastAt) && now - lastAt < 300000) return { skipped: "cooldown", day: day };
    }
  }

  var lock = kvGetJSON("fetch:lock") || {};
  if (lock && lock.until && Number(lock.until) > now && !force) {
    return { skipped: "locked", day: day };
  }
  kvSet("fetch:lock", JSON.stringify({ at: now, until: now + 120000 }));

  var result = { day: day };
  try {
    var fetched = fetchTopics(cfg);
    var record = pickForDay(fetched.items, day, cfg);
    if (!record) throw new Error("上游主题都没有可用封面");
    kvSet("day:" + day, JSON.stringify(record));
    kvSet("meta:last", JSON.stringify(record));
    pushArchive(day, cfg.keepDays);
    kvSet("state:last", JSON.stringify({
      day: day, ok: true, at: new Date().toISOString(),
      status: fetched.status, url: fetched.url, picked: record.topicId, items: fetched.items.length
    }));
    result.ok = true;
    result.picked = { topicId: record.topicId, title: record.title };
    result.items = fetched.items.length;
  } catch (e) {
    var message = (e && e.message) ? e.message : "上游请求失败";
    kvSet("state:last", JSON.stringify({
      day: day, ok: false, at: new Date().toISOString(), error: message
    }));
    tide.log("每日壁纸拉取失败: " + message);
    result.ok = false;
    result.error = message;
  } finally {
    kvDel("fetch:lock");
  }
  return result;
}

// ---------------------------------------------------------------- 记录解析

function latestRecord(cfg) {
  var day = todayKey(cfg);
  var rec = readRecord(day);
  if (rec) return rec;
  rec = kvGetJSON("meta:last");
  if (rec) { rec.stale = true; return rec; }
  if (cfg.fallbackUrl) {
    return { date: day, title: "站点兜底壁纸", topicId: 0, cover: cfg.fallbackUrl, link: "", source: "fallback", stale: true };
  }
  return null;
}

// ---------------------------------------------------------------- 路由数据

function pageData(cfg) {
  var tz = tzMinutes(cfg);
  var day = dayKeyAt(nowMs(), tz.minutes);
  var blocks = [];
  var title = "每日壁纸";

  if (!cfg.apiBase) {
    blocks.push({ type: "heading", text: "每日壁纸" });
    blocks.push({
      type: "notice",
      tone: "warn",
      text: "插件尚未配置数据源。请管理员设置 apiBase（站点自己的 https 地址），例如 https://your-domain.example。"
    });
    blocks.push({
      type: "text",
      text: "配置方式（二选一）：\n1) 管理员 PUT /api/plugins/" + PLUGIN_ID + "/admin/settings\n   请求体 {\"apiBase\":\"https://your-domain.example\"}\n2) 直接设置插件配置项 apiBase。\n\n配置后本页显示今日壁纸来源主题、打开次数与历史归档。"
    });
    blocks.push({ type: "actions", items: [{ label: "返回首页", href: "/" }] });
    return { title: title, description: "按站点自己的壁纸库每日精选一张。", blocks: blocks };
  }

  var rec = latestRecord(cfg);
  var dayCount = readCounter("count:day:" + day);
  var totalCount = readCounter("count:total");
  var archive = readArchiveIndex();

  if (!rec) {
    blocks.push({ type: "heading", text: "每日壁纸" });
    blocks.push({
      type: "notice",
      tone: "warn",
      text: "今日壁纸尚未就绪：上游暂时没有返回可用封面，或第一次拉取还没完成。稍后刷新即可，主题侧的图片会自动回退。"
    });
    blocks.push({
      type: "text",
      text: "接口：" + cfg.apiBase + "/api/topics?categories=" + cfg.categories + "&sort=" + cfg.sort + "&size=" + cfg.size
    });
    blocks.push({ type: "actions", items: [{ label: "返回首页", href: "/" }] });
    return { title: title, description: "按站点自己的壁纸库每日精选一张。", blocks: blocks };
  }

  var stats = [
    { label: "日期", value: rec.date || day },
    { label: "来源主题", value: rec.topicId ? "#" + rec.topicId : "兜底图" },
    { label: "今日打开", value: dayCount.img + (rec.stale ? "（累计 " + totalCount.img + "）" : "") },
    { label: "归档天数", value: String(archive.length) },
    { label: "时区", value: cfg.timezone + (tz.known ? "" : "（未识别，按 UTC+8）") }
  ];
  blocks.push({ type: "heading", text: rec.title });
  if (rec.stale) {
    blocks.push({
      type: "notice",
      tone: "warn",
      text: "上游暂不可用，正在展示最近一次成功取到的壁纸（" + (rec.date || day) + "）。"
    });
  }

  blocks.push({ type: "stats", items: stats });
  blocks.push({
    type: "text",
    text: "主题直接引用这张图（同源、走宿主代理）：\nbackground-image: url(/api/plugins/" + PLUGIN_ID + "/img);"
  });

  var actions = [];
  if (rec.link) actions.push({ label: "查看原帖", href: cfg.topicPath + rec.topicId, variant: "default" });
  actions.push({ label: "返回首页", href: "/" });
  blocks.push({ type: "actions", items: actions });

  if (archive.length > 0) {
    var items = [];
    for (var i = 0; i < archive.length && items.length < 30; i++) {
      var d = archive[i];
      var r = readRecord(d);
      var c = readCounter("count:day:" + d);
      var entry = { title: d + " · " + (r ? r.title : "（记录缺失）"), value: "打开 " + c.img };
      if (r && r.topicId) entry.href = cfg.topicPath + r.topicId;
      if (r && r.topicId) entry.subtitle = "原帖 #" + r.topicId;
      items.push(entry);
    }
    blocks.push({ type: "heading", text: "历史归档" });
    blocks.push({ type: "list", items: items });
  }

  return { title: title, description: "按站点自己的壁纸库每日精选一张。", blocks: blocks };
}

function profileData(cfg) {
  var blocks = [];
  var day = todayKey(cfg);
  var dayCount = readCounter("count:day:" + day);
  var totalCount = readCounter("count:total");
  var archive = readArchiveIndex();

  if (!cfg.apiBase) {
    blocks.push({ type: "notice", tone: "info", text: "每日壁纸插件已启用，等管理员配置 apiBase 后这里会显示今日壁纸。" });
    return { blocks: blocks };
  }

  blocks.push({ type: "stats", items: [
    { label: "今日打开", value: dayCount.img },
    { label: "累计打开", value: totalCount.img },
    { label: "归档天数", value: archive.length },
    { label: "今日日期", value: day }
  ] });

  var rec = latestRecord(cfg);
  if (rec) {
    blocks.push({ type: "text", text: "今日壁纸：" + rec.title + (rec.stale ? "（缓存）" : "") });
  } else {
    blocks.push({ type: "notice", tone: "warn", text: "今日壁纸还没取到，稍后再看看。" });
  }

  if (archive.length > 0) {
    var items = [];
    for (var i = 0; i < archive.length && items.length < 3; i++) {
      var d = archive[i];
      var r = readRecord(d);
      var entry = { title: d, subtitle: r ? r.title : "", value: "打开 " + readCounter("count:day:" + d).img };
      if (r && r.topicId) entry.href = cfg.topicPath + r.topicId;
      items.push(entry);
    }
    blocks.push({ type: "list", items: items });
  }
  return { blocks: blocks };
}

function statusData(cfg) {
  var tz = tzMinutes(cfg);
  var day = dayKeyAt(nowMs(), tz.minutes);
  var state = readState();
  var lock = kvGetJSON("fetch:lock") || null;
  var archive = readArchiveIndex();
  var rec = readRecord(day);
  return {
    plugin: PLUGIN_ID,
    hostVersion: tide.hostVersion,
    configured: !!cfg.apiBase,
    apiHost: cfg.apiBase ? originOf(cfg.apiBase) : "",
    apiBaseScheme: cfg.apiBase ? (/^https:\/\//i.test(cfg.apiBase) ? "https" : "not-https") : "",
    query: cfg.apiBase ? topicsURL(cfg) : "",
    categories: cfg.categories,
    timezone: cfg.timezone,
    offsetMinutes: tz.minutes,
    timezoneKnown: tz.known,
    today: day,
    hasToday: !!rec,
    todayTitle: rec ? rec.title : "",
    archiveDays: archive.length,
    lastFetch: state,
    fetchLocked: !!(lock && lock.until && Number(lock.until) > nowMs()),
    counters: { day: readCounter("count:day:" + day), total: readCounter("count:total") },
    keepDays: cfg.keepDays,
    countEnabled: cfg.count
  };
}

// ---------------------------------------------------------------- 管理接口

function isAdmin() {
  try {
    return tide.auth.can("apps.manage") === true;
  } catch (e) {
    return false;
  }
}

function settingsData(cfg) {
  var stored = parseJSON(tide.config.get() || "{}") || {};
  return {
    settings: cfg,
    defaults: DEFAULTS,
    stored: stored,
    configured: !!cfg.apiBase,
    admin: true
  };
}

function validateSettings(next) {
  var errors = [];
  var base = trimStr(next.apiBase);
  if (base) {
    if (!/^https:\/\/[^\s]+$/i.test(base)) errors.push("apiBase 必须以 https:// 开头（插件出网只走 https）");
    else if (/[?#]/.test(base)) errors.push("apiBase 不要带查询串或锚点");
  }
  var cats = trimStr(next.categories);
  if (cats) {
    var parts = cats.split(",");
    for (var i = 0; i < parts.length; i++) {
      var slug = trimStr(parts[i]);
      if (slug && !/^[a-z0-9][a-z0-9-]{0,63}$/.test(slug)) errors.push("版块别名不合法：" + slug);
    }
    if (parts.length > 8) errors.push("版块最多 8 个");
  }
  var fb = trimStr(next.fallbackUrl);
  if (fb && !/^https:\/\/[^\s]+$/i.test(fb)) errors.push("fallbackUrl 必须是 https 图片地址");
  if (errors.length > 0) return errors;
  return null;
}

function saveSettings(req, cfg) {
  if (!isAdmin()) return fail(403, "需要管理员权限（apps.manage）");
  var input = parseJSON(req.body || "");
  if (!input || typeof input !== "object") return fail(400, "请求体必须是 JSON 对象");
  var next = {};
  for (var k in DEFAULTS) {
    if (!has(DEFAULTS, k)) continue;
    next[k] = has(input, k) ? input[k] : cfg[k];
  }
  var errors = validateSettings(next);
  if (errors) return respond(400, { ok: false, error: errors.join("；"), errors: errors });
  next.apiBase = normalizeBase(next.apiBase);
  next.categories = normalizeCategories(next.categories);
  next.timezone = trimStr(next.timezone) || DEFAULT_TZ;
  next.fallbackUrl = trimStr(next.fallbackUrl);
  next.size = intIn(next.size, DEFAULTS.size, 1, 50);
  next.sort = /^(latest|new|hot)$/.test(trimStr(next.sort)) ? trimStr(next.sort) : DEFAULTS.sort;
  next.topicPath = normalizeTopicPath(next.topicPath);
  next.keepDays = intIn(next.keepDays, DEFAULTS.keepDays, 1, 30);
  next.count = next.count !== false && next.count !== "false";
  try {
    tide.config.save(JSON.stringify(next));
  } catch (e) {
    return fail(500, "保存配置失败：" + ((e && e.message) || "unknown"));
  }
  tide.log("配置已更新 apiBase=" + next.apiBase + " categories=" + next.categories);
  var saved = normalizeConfig(next);
  return ok({ saved: true, settings: saved, refresh: refresh(saved, true) });
}

function manualRefresh(cfg) {
  if (!isAdmin()) return fail(403, "需要管理员权限（apps.manage）");
  if (!cfg.apiBase) return fail(400, "还没配置 apiBase");
  return ok(refresh(cfg, true));
}

// ---------------------------------------------------------------- 路由入口

function todayData(cfg) {
  if (!cfg.apiBase) {
    return {
      configured: false,
      available: false,
      hint: "管理员尚未配置 apiBase",
      timezone: cfg.timezone,
      image: "/api/plugins/" + PLUGIN_ID + "/img"
    };
  }
  var day = todayKey(cfg);
  if (!readRecord(day)) refresh(cfg, false);
  var rec = latestRecord(cfg);
  var dayCount = readCounter("count:day:" + day);
  var tz = tzMinutes(cfg);
  if (!rec) {
    return {
      configured: true,
      available: false,
      date: day,
      hint: "上游暂未返回可用壁纸",
      timezone: cfg.timezone,
      offsetMinutes: tz.minutes,
      image: "/api/plugins/" + PLUGIN_ID + "/img"
    };
  }
  return {
    configured: true,
    available: true,
    date: day,
    recordDate: rec.date || "",
    title: rec.title || "",
    topicId: rec.topicId || 0,
    link: rec.link || "",
    source: rec.source || "site",
    stale: !!rec.stale,
    fetchedAt: rec.fetchedAt || "",
    alts: rec.alts ? rec.alts.length : 0,
    image: "/api/plugins/" + PLUGIN_ID + "/img",
    imageByDate: "/api/plugins/" + PLUGIN_ID + "/img?d=" + (rec.date || day),
    counter: dayCount,
    timezone: cfg.timezone,
    offsetMinutes: tz.minutes
  };
}

function historyData(cfg, query) {
  var days = intIn(query.days, 7, 1, cfg.keepDays);
  var archive = readArchiveIndex();
  var items = [];
  for (var i = 0; i < archive.length && items.length < days; i++) {
    var d = archive[i];
    var rec = readRecord(d);
    items.push({
      date: d,
      title: rec ? rec.title : "",
      topicId: rec ? rec.topicId : 0,
      link: rec ? rec.link : "",
      stale: !rec,
      image: "/api/plugins/" + PLUGIN_ID + "/img?d=" + d,
      counter: readCounter("count:day:" + d)
    });
  }
  return { requested: days, available: archive.length, keepDays: cfg.keepDays, items: items };
}

function imgRoute(req, cfg, query) {
  var day = trimStr(query.d);
  if (day && !isValidDay(day)) return fail(400, "日期参数无效，格式 YYYY-MM-DD");
  var url = "";
  var record = day ? readRecord(day) : latestRecord(cfg);
  if (record && record.cover) {
    var alt = query.i === undefined ? 0 : intIn(query.i, 0, 0, 2);
    url = alt > 0 && record.alts && record.alts[alt - 1] ? record.alts[alt - 1] : record.cover;
  }
  if (!url && cfg.fallbackUrl) url = cfg.fallbackUrl;
  if (!url) return fail(502, "今日壁纸尚未就绪");
  if (req.method === "GET") bump("img", day || todayKey(cfg), cfg);
  return { proxy: url };
}

function handle(req) {
  try {
    var cfg = config();
    var q = parseQuery(req.query);
    var path = trimStr(req.path);
    var method = trimStr(req.method).toUpperCase();

    if (method === "GET" && path === "/page") {
      bump("page", todayKey(cfg), cfg);
      return ok(pageData(cfg));
    }
    if (method === "GET" && path === "/today") return ok(todayData(cfg));
    if ((method === "GET" || method === "HEAD") && path === "/img") return imgRoute(req, cfg, q);
    if (method === "GET" && path === "/history") return ok(historyData(cfg, q));
    if (method === "GET" && path === "/status") return ok(statusData(cfg));
    if (method === "GET" && path === "/profile") {
      bump("profile", todayKey(cfg), cfg);
      return ok(profileData(cfg));
    }
    if (path === "/admin/settings" && method === "GET") {
      if (!isAdmin()) return fail(403, "需要管理员权限（apps.manage）");
      return ok(settingsData(cfg));
    }
    if (path === "/admin/settings" && (method === "PUT" || method === "POST")) return saveSettings(req, cfg);
    if (path === "/admin/refresh" && method === "POST") return manualRefresh(cfg);
    return fail(404, "接口不存在");
  } catch (e) {
    return fail(500, "插件执行失败：" + ((e && e.message) || "unknown"));
  }
}

function onHook(name, payloadJSON) {
  if (name !== "schedule") return null;
  try {
    var cfg = config();
    if (!cfg.apiBase) return { skipped: "unconfigured" };
    var result = refresh(cfg, false);
    if (result.skipped) return { skipped: result.skipped, day: result.day };
    return { day: result.day, ok: !!result.ok, picked: result.picked || null, error: result.error || "" };
  } catch (e) {
    tide.log("schedule 钩子异常: " + ((e && e.message) || "unknown"));
    return { ok: false };
  }
}
