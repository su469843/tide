/* 每日壁纸（Bing 图源）
 * 路由：GET /page /today /img /history /status /profile；GET|PUT /admin/settings
 * 钩子：schedule（每 60 分钟一拍，跨天才真正出网）
 * 图片只从插件 KV 取，/img 永不接受客户端传入的 URL。
 */
var PLUGIN_ID = "tide_daily-wallpaper";
var BING = "https://www.bing.com";
var DEFAULT_TZ = "Asia/Shanghai";

var DEFAULTS = {
  mkt: "zh-CN",
  idx: 0,
  n: 8,
  timezone: DEFAULT_TZ,
  fallbackUrl: "",
  keepDays: 14,
  count: true
};

var TZ_OFFSETS = {
  UTC: 0, "Etc/UTC": 0, GMT: 0,
  "Asia/Shanghai": 480, "Asia/Hong_Kong": 480, "Asia/Taipei": 480, "Asia/Singapore": 480,
  "Asia/Tokyo": 540, "Asia/Seoul": 540, "Asia/Bangkok": 420, "Asia/Kolkata": 330,
  "Asia/Dubai": 240, "Asia/Karachi": 300, "Asia/Jakarta": 420,
  "Europe/Moscow": 180, "Europe/Berlin": 120, "Europe/Paris": 120, "Europe/Madrid": 120,
  "Europe/London": 60, "Europe/Amsterdam": 120, "Europe/Warsaw": 120,
  "America/New_York": -240, "America/Chicago": -300, "America/Denver": -360,
  "America/Los_Angeles": -420, "America/Sao_Paulo": -180, "America/Toronto": -240,
  "Australia/Sydney": 660, "Australia/Melbourne": 660, "Pacific/Auckland": 720,
  "Africa/Cairo": 120, "Africa/Johannesburg": 120
};

function respond(status, payload) { return { status: status, body: JSON.stringify(payload) }; }
function ok(data) { return respond(200, { ok: true, data: data }); }
function fail(status, message) { return respond(status, { ok: false, error: message }); }

function trimStr(v) { return String(v === null || v === undefined ? "" : v).replace(/^\s+|\s+$/g, ""); }
function parseJSON(raw) { if (!raw) return null; try { return JSON.parse(raw); } catch (e) { return null; } }
function has(obj, key) { return Object.prototype.hasOwnProperty.call(obj, key); }
function pad2(n) { return n < 10 ? "0" + n : "" + n; }
function intIn(raw, fallback, min, max) {
  var v = parseInt(raw, 10);
  if (!isFinite(v)) v = fallback;
  if (v < min) v = min;
  if (v > max) v = max;
  return v;
}
function nowMs() { return Date.now(); }

function config() { return normalizeConfig(parseJSON(tide.config.get() || "{}") || {}); }

function normalizeConfig(stored) {
  var out = {};
  for (var k in DEFAULTS) {
    if (has(DEFAULTS, k)) out[k] = has(stored, k) && stored[k] !== null ? stored[k] : DEFAULTS[k];
  }
  out.mkt = trimStr(out.mkt) || DEFAULTS.mkt;
  out.idx = intIn(out.idx, DEFAULTS.idx, 0, 7);
  out.n = intIn(out.n, DEFAULTS.n, 1, 8);
  out.timezone = trimStr(out.timezone) || DEFAULT_TZ;
  out.fallbackUrl = trimStr(out.fallbackUrl);
  out.keepDays = intIn(out.keepDays, DEFAULTS.keepDays, 1, 30);
  out.count = out.count !== false && out.count !== "false";
  return out;
}

function tzMinutes(cfg) {
  var key = trimStr(cfg.timezone) || DEFAULT_TZ;
  if (has(TZ_OFFSETS, key)) return { minutes: TZ_OFFSETS[key], known: true };
  return { minutes: TZ_OFFSETS[DEFAULT_TZ], known: false };
}
function dayKeyAt(ms, offsetMinutes) {
  var d = new Date(ms + offsetMinutes * 60000);
  return d.getUTCFullYear() + "-" + pad2(d.getUTCMonth() + 1) + "-" + pad2(d.getUTCDate());
}
function todayKey(cfg) { return dayKeyAt(nowMs(), tzMinutes(cfg).minutes); }

function kvGetJSON(key) {
  // 宿主返回 {value, found} 包装，真正内容在 value 里。
  var wrapper = parseJSON(tide.kv.get(key) || "");
  if (!wrapper || !wrapper.found) return null;
  return parseJSON(wrapper.value || "");
}
function kvSet(key, value) { tide.kv.set(key, String(value)); }
function kvDel(key) { try { tide.kv.del(key); } catch (e) {} }

function readRecord(day) { return day ? kvGetJSON("day:" + day) : null; }
function readState() { return kvGetJSON("state:last") || null; }
function readArchiveIndex() {
  var list = kvGetJSON("hist:index");
  return list && list.length ? list : [];
}
function pushArchive(day, keepDays) {
  var list = readArchiveIndex();
  var next = [day];
  for (var i = 0; i < list.length; i++) if (list[i] !== day) next.push(list[i]);
  kvSet("hist:index", JSON.stringify(next.slice(0, keepDays)));
}

function readCounter(key) {
  var v = kvGetJSON(key);
  return { img: Number(v && v.img) || 0, page: Number(v && v.page) || 0 };
}
function bumpCounter(key, field) {
  var v = readCounter(key);
  v[field] = (v[field] || 0) + 1;
  kvSet(key, JSON.stringify(v));
}
function recordOpen(cfg, kind) {
  if (!cfg.count) return;
  var day = todayKey(cfg);
  bumpCounter("count:day:" + day, kind);
  bumpCounter("count:total", kind);
}

function hashIndex(text, size) {
  var h = 2166136261;
  for (var i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul ? Math.imul(h, 16777619) : (h * 16777619) | 0;
  }
  return Math.abs(h) % size;
}

function imageURL(image) {
  var url = trimStr(image && image.url);
  if (!url) return "";
  if (/^https?:\/\//i.test(url)) return url;
  return BING + (url.charAt(0) === "/" ? url : "/" + url);
}
function bingPageURL(image) {
  var base = trimStr(image && image.urlbase);
  if (!base) return BING;
  if (/^https?:\/\//i.test(base)) return base;
  return BING + (base.charAt(0) === "/" ? base : "/" + base);
}

function buildRecord(image, day) {
  var cover = imageURL(image);
  if (!cover) return null;
  var title = trimStr(image.copyright) || trimStr(image.title) || ("Bing 壁纸 " + day);
  return {
    date: day,
    title: title,
    topicId: 0,
    cover: cover,
    link: bingPageURL(image),
    source: "bing",
    startdate: trimStr(image.startdate),
    fetchedAt: new Date().toISOString()
  };
}

function fetchBing(cfg) {
  var url = BING + "/HPImageArchive.aspx?format=js&idx=" + cfg.idx + "&n=" + cfg.n + "&mkt=" + encodeURIComponent(cfg.mkt);
  var raw = tide.http.request("GET", url, JSON.stringify({ Accept: "application/json" }), "");
  var res = parseJSON(raw || "");
  if (!res || typeof res !== "object") throw new Error("Bing 响应无法解析");
  if (res.status && res.status >= 400) throw new Error("Bing 返回 HTTP " + res.status);
  var body = parseJSON(res.body || "");
  if (!body) throw new Error("Bing 返回的不是 JSON");
  var images = body.images || [];
  if (!images.length) throw new Error("Bing 没有返回图片");
  return { url: url, status: res.status || 0, images: images };
}

function pickForDay(images, day) {
  var compact = day.replace(/-/g, "");
  for (var i = 0; i < images.length; i++) {
    if (trimStr(images[i].startdate) === compact) return buildRecord(images[i], day);
  }
  return buildRecord(images[0], day);
}

function latestRecord(cfg) {
  var day = todayKey(cfg);
  var rec = readRecord(day);
  if (rec) return rec;
  rec = kvGetJSON("meta:last");
  if (rec) { rec.stale = true; return rec; }
  return null;
}

function fallbackRecord(cfg) {
  if (!cfg.fallbackUrl) return null;
  return { date: todayKey(cfg), title: "兜底壁纸", topicId: 0, cover: cfg.fallbackUrl, link: "", source: "fallback", stale: true };
}

function currentRecord(cfg) {
  return latestRecord(cfg) || fallbackRecord(cfg);
}

function refresh(cfg, force) {
  var tz = tzMinutes(cfg);
  var day = dayKeyAt(nowMs(), tz.minutes);
  var now = nowMs();
  var existing = readRecord(day);
  var state = readState();
  if (!force && existing && state && state.day === day && state.ok) return { skipped: "fresh", day: day };
  var lock = kvGetJSON("fetch:lock") || {};
  if (lock && lock.until && Number(lock.until) > now && !force) return { skipped: "locked", day: day };
  kvSet("fetch:lock", JSON.stringify({ at: now, until: now + 120000 }));

  var result = { day: day };
  try {
    var fetched = fetchBing(cfg);
    var record = pickForDay(fetched.images, day);
    if (!record) throw new Error("Bing 图片地址不可用");
    kvSet("day:" + day, JSON.stringify(record));
    kvSet("meta:last", JSON.stringify(record));
    pushArchive(day, cfg.keepDays);
    kvSet("state:last", JSON.stringify({
      day: day, ok: true, at: new Date().toISOString(),
      status: fetched.status, url: fetched.url, picked: record.title, items: fetched.images.length
    }));
    result.ok = true;
    result.picked = record.title;
    result.items = fetched.images.length;
  } catch (e) {
    var message = (e && e.message) ? e.message : "Bing 请求失败";
    kvSet("state:last", JSON.stringify({ day: day, ok: false, at: new Date().toISOString(), error: message }));
    tide.log("每日壁纸拉取失败: " + message);
    result.ok = false;
    result.error = message;
  } finally {
    kvDel("fetch:lock");
  }
  return result;
}

function validateDate(raw) {
  var v = trimStr(raw);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  var parts = v.split("-");
  var y = Number(parts[0]), m = Number(parts[1]), d = Number(parts[2]);
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  return dayKeyAt(Date.UTC(y, m - 1, d), 0) === v;
}

function todayData(cfg) {
  var tz = tzMinutes(cfg);
  var day = dayKeyAt(nowMs(), tz.minutes);
  var rec = latestRecord(cfg);
  if (!rec) {
    refresh(cfg, false);
    rec = latestRecord(cfg);
  }
  recordOpen(cfg, "page");
  if (!rec) rec = fallbackRecord(cfg);
  if (!rec) return { configured: true, available: false, date: day, hint: "今日壁纸尚未取到，稍后重试", image: "/api/plugins/" + PLUGIN_ID + "/img" };
  return {
    configured: true, available: true, date: day, recordDate: rec.date,
    title: rec.title, topicId: 0, link: rec.link || "",
    source: rec.source || "bing", stale: !!rec.stale, fetchedAt: rec.fetchedAt,
    image: "/api/plugins/" + PLUGIN_ID + "/img",
    imageByDate: "/api/plugins/" + PLUGIN_ID + "/img?d=" + encodeURIComponent(rec.date),
    counter: readCounter("count:day:" + day)
  };
}

function pageData(cfg) {
  var day = todayKey(cfg);
  var rec = latestRecord(cfg) || fallbackRecord(cfg);
  var archive = readArchiveIndex();
  var blocks = [];
  blocks.push({ type: "heading", text: "每日壁纸" });
  blocks.push({ type: "text", text: "图片来源：Bing 每日壁纸（" + cfg.mkt + "）。每天自动更新一张，按日期归档。" });
  blocks.push({ type: "stats", items: [
    { label: "今日日期", value: day },
    { label: "归档天数", value: archive.length },
    { label: "今日打开", value: readCounter("count:day:" + day).img },
    { label: "累计打开", value: readCounter("count:total").img }
  ] });
  if (rec) {
    blocks.push({ type: "image", src: "/api/plugins/" + PLUGIN_ID + "/img", alt: rec.title, caption: rec.title + (rec.stale ? "（缓存）" : "") });
    blocks.push({ type: "text", text: "今日壁纸：" + rec.title + (rec.stale ? "（缓存）" : "") });
    blocks.push({ type: "actions", items: [
      { label: "查看今日图片", href: "/api/plugins/" + PLUGIN_ID + "/img" },
      { label: "近 7 天归档", href: "/api/plugins/" + PLUGIN_ID + "/history?days=7", variant: "outline" }
    ] });
  } else {
    blocks.push({ type: "notice", tone: "warn", text: "今日壁纸还没取到；插件会在下一次定时任务或首次访问时重试。" });
  }
  if (archive.length > 0) {
    var items = [];
    for (var i = 0; i < archive.length && items.length < 10; i++) {
      var d = archive[i];
      var r = readRecord(d);
      items.push({
        title: d,
        subtitle: r ? r.title : "暂无记录",
        value: "打开 " + readCounter("count:day:" + d).img,
        href: "/api/plugins/" + PLUGIN_ID + "/img?d=" + encodeURIComponent(d)
      });
    }
    blocks.push({ type: "list", items: items });
  }
  return { title: "每日壁纸", description: "Bing 每日壁纸，同源代理与历史归档。", blocks: blocks.slice(0, 29) };
}

function profileData(cfg) {
  var day = todayKey(cfg);
  var rec = latestRecord(cfg) || fallbackRecord(cfg);
  var blocks = [];
  blocks.push({ type: "stats", items: [
    { label: "今日打开", value: readCounter("count:day:" + day).img },
    { label: "累计打开", value: readCounter("count:total").img },
    { label: "归档天数", value: readArchiveIndex().length }
  ] });
  if (rec) blocks.push({ type: "text", text: "今日壁纸：" + rec.title + (rec.stale ? "（缓存）" : "") });
  else blocks.push({ type: "notice", tone: "warn", text: "今日壁纸还没取到。" });
  blocks.push({ type: "actions", items: [{ label: "打开今日壁纸", href: "/api/plugins/" + PLUGIN_ID + "/img" }] });
  return { blocks: blocks };
}

function statusData(cfg) {
  var tz = tzMinutes(cfg);
  var day = dayKeyAt(nowMs(), tz.minutes);
  var state = readState();
  var rec = readRecord(day);
  return {
    plugin: PLUGIN_ID, hostVersion: tide.hostVersion, source: "bing",
    mkt: cfg.mkt, idx: cfg.idx, n: cfg.n, timezone: cfg.timezone,
    offsetMinutes: tz.minutes, timezoneKnown: tz.known,
    today: day, hasToday: !!rec, todayTitle: rec ? rec.title : "",
    archiveDays: readArchiveIndex().length, lastFetch: state,
    counters: { day: readCounter("count:day:" + day), total: readCounter("count:total") },
    keepDays: cfg.keepDays, countEnabled: cfg.count
  };
}

function isAdmin() {
  try { return tide.auth.can("apps.manage") === true; } catch (e) { return false; }
}

function settingsData(cfg) {
  return { settings: cfg, defaults: DEFAULTS, admin: true };
}

function validateSettings(next) {
  var errors = [];
  var mkt = trimStr(next.mkt);
  if (!/^[a-zA-Z-]{2,10}$/.test(mkt)) errors.push("mkt 形如 zh-CN");
  var idx = intIn(next.idx, DEFAULTS.idx, 0, 7);
  var n = intIn(next.n, DEFAULTS.n, 1, 8);
  var fallback = trimStr(next.fallbackUrl);
  if (fallback && !/^https:\/\/[^\s]+$/i.test(fallback)) errors.push("fallbackUrl 必须是 https 地址");
  var keep = intIn(next.keepDays, DEFAULTS.keepDays, 1, 30);
  return { errors: errors, value: { mkt: mkt, idx: idx, n: n, timezone: trimStr(next.timezone) || DEFAULT_TZ, fallbackUrl: fallback, keepDays: keep, count: next.count !== false && next.count !== "false" } };
}

function saveSettings(req, cfg) {
  if (!isAdmin()) return fail(403, "需要管理员权限（apps.manage）");
  var input = parseJSON(req.body || "{}") || {};
  var checked = validateSettings(input);
  if (checked.errors.length) return fail(400, checked.errors.join("；"));
  tide.config.save(JSON.stringify(checked.value));
  var next = normalizeConfig(checked.value);
  var refreshed = refresh(next, true);
  return ok({ saved: true, settings: next, refresh: refreshed });
}

function parseQuery(raw) {
  var out = {};
  if (!raw) return out;
  var parts = String(raw).split("&");
  for (var i = 0; i < parts.length; i++) {
    if (!parts[i]) continue;
    var eq = parts[i].indexOf("=");
    var key = eq < 0 ? parts[i] : parts[i].slice(0, eq);
    var val = eq < 0 ? "" : parts[i].slice(eq + 1);
    try { out[decodeURIComponent(key)] = decodeURIComponent(val.replace(/\+/g, " ")); } catch (e) { out[key] = val; }
  }
  return out;
}

function handle(req) {
  var cfg = config();
  var path = trimStr(req.path) || "/";
  var method = (req.method || "GET").toUpperCase();

  if (path === "/page" && method === "GET") return ok(pageData(cfg));
  if (path === "/today" && method === "GET") return ok(todayData(cfg));
  if (path === "/status" && method === "GET") return ok(statusData(cfg));
  if (path === "/profile" && method === "GET") return ok(profileData(cfg));

  if (path === "/history" && method === "GET") {
    var qs = parseQuery(req.query || "");
    var days = intIn(qs.days, 7, 1, 30);
    var archive = readArchiveIndex().slice(0, days);
    var items = [];
    for (var i = 0; i < archive.length; i++) {
      var r = readRecord(archive[i]);
      items.push({
        date: archive[i],
        title: r ? r.title : "",
        image: "/api/plugins/" + PLUGIN_ID + "/img?d=" + encodeURIComponent(archive[i]),
        count: readCounter("count:day:" + archive[i])
      });
    }
    return ok({ available: items.length, items: items });
  }

  if (path === "/img" && method === "GET") {
    var query = parseQuery(req.query || "");
    var day = trimStr(query.d);
    if (day && !validateDate(day)) return fail(400, "日期格式无效，应为 YYYY-MM-DD");
    var rec = day ? readRecord(day) : currentRecord(cfg);
    // 首次直接访问 /img 时可能还没有记录：当天允许主动拉一次再重试。
    if (!rec && (!day || day === todayKey(cfg))) {
      refresh(cfg, false);
      rec = day ? readRecord(day) : currentRecord(cfg);
    }
    if (!rec) return fail(day ? 404 : 502, day ? "该日期没有归档" : "今日壁纸尚未就绪");
    recordOpen(cfg, "img");
    return { proxy: rec.cover };
  }

  if (path === "/admin/settings" && method === "GET") {
    if (!isAdmin()) return fail(403, "需要管理员权限（apps.manage）");
    return ok(settingsData(cfg));
  }
  if (path === "/admin/settings" && (method === "PUT" || method === "POST")) return saveSettings(req, cfg);

  return fail(404, "未知路由");
}

function onHook(name, payloadJSON) {
  if (name !== "schedule") return null;
  try {
    var cfg = config();
    return refresh(cfg, false);
  } catch (e) {
    tide.log("schedule 钩子异常: " + ((e && e.message) || "unknown"));
    return null;
  }
}
