// 会员等级增强：演示 tide.members 只读能力。
//
// 等级 = 积分 + 主题数×10 + 回复数×3 + 签到次数×5，按阈值映射到称号。
// 阈值与称号都在插件配置里改，不用改代码：
//   { "thresholds": "0,100,500,1500,4000,10000",
//     "titles": "新芽,涟漪,潮汐,深流,远洋,灯塔" }
//
// 接口：
//   GET /level          当前登录用户的等级
//   GET /level/{id}     指定用户的等级
//   GET /top?limit=10   成员榜（按积分，返回等级与称号）

var FALLBACK_THRESHOLDS = [0, 100, 500, 1500, 4000, 10000];
var FALLBACK_TITLES = ["新芽", "涟漪", "潮汐", "深流", "远洋", "灯塔"];

function config() {
  try {
    return JSON.parse(tide.config.get() || "{}");
  } catch (e) {
    return {};
  }
}

function parseList(raw, fallback) {
  if (Array.isArray(raw) && raw.length > 0) return raw;
  if (typeof raw === "string" && raw.trim() !== "") {
    var parts = raw.split(",");
    var out = [];
    for (var i = 0; i < parts.length; i++) {
      var item = parts[i].trim();
      if (item !== "") out.push(item);
    }
    if (out.length > 0) return out;
  }
  return fallback;
}

function thresholds(cfg) {
  cfg = cfg || {};
  var raw = parseList(cfg.thresholds, null);
  if (raw === null) return FALLBACK_THRESHOLDS;
  var list = [];
  for (var i = 0; i < raw.length; i++) {
    var n = Number(raw[i]);
    list.push(isNaN(n) ? 0 : n);
  }
  // 保证单调递增，配置写乱了也不会出现负进度。
  for (var j = 1; j < list.length; j++) {
    if (list[j] < list[j - 1]) list[j] = list[j - 1];
  }
  return list.length > 0 ? list : FALLBACK_THRESHOLDS;
}

function titles(cfg, count) {
  cfg = cfg || {};
  var raw = parseList(cfg.titles, null) || FALLBACK_TITLES;
  var out = [];
  for (var i = 0; i < count; i++) {
    out.push(raw[i] || ("Lv" + (i + 1)));
  }
  return out;
}

function score(member) {
  return (
    Number(member.points || 0) +
    Number(member.topics || 0) * 10 +
    Number(member.posts || 0) * 3 +
    Number(member.checkins || 0) * 5
  );
}

function levelInfo(member, cfg) {
  var steps = thresholds(cfg);
  var names = titles(cfg, steps.length);
  var total = score(member);
  var index = 0;
  for (var i = 0; i < steps.length; i++) {
    if (total >= steps[i]) index = i;
  }
  var next = index + 1 < steps.length ? steps[index + 1] : null;
  var base = steps[index];
  var progress = 100;
  if (next !== null && next > base) {
    progress = Math.floor(((total - base) * 100) / (next - base));
    if (progress < 0) progress = 0;
    if (progress > 100) progress = 100;
  }
  return {
    member: member.name,
    level: index + 1,
    title: names[index],
    score: total,
    nextTitle: next === null ? null : names[index + 1],
    nextNeed: next === null ? 0 : next - total,
    progress: progress,
    stats: {
      points: Number(member.points || 0),
      topics: Number(member.topics || 0),
      posts: Number(member.posts || 0),
      checkins: Number(member.checkins || 0),
      joinedDays: Number(member.joinedDays || 0),
    },
  };
}

function queryParam(raw, key) {
  var parts = String(raw || "").split("&");
  for (var i = 0; i < parts.length; i++) {
    var kv = parts[i].split("=");
    if (decodeURIComponent(kv[0] || "") === key) {
      return decodeURIComponent(kv[1] || "");
    }
  }
  return "";
}

function ok(data) {
  return { status: 200, body: JSON.stringify({ ok: true, data: data }) };
}

function fail(status, message) {
  return { status: status, body: JSON.stringify({ ok: false, error: message }) };
}

function handle(req) {
  var cfg = config();
  var path = String(req.path || "/");
  if (req.method !== "GET") return fail(405, "只支持 GET");

  if (path === "/level" || path === "/") {
    if (!tide.user()) return fail(401, "未登录");
    return ok(levelInfo(JSON.parse(tide.members.get(0)), cfg));
  }

  var match = /^\/level\/(\d+)$/.exec(path);
  if (match) {
    return ok(levelInfo(JSON.parse(tide.members.get(Number(match[1]))), cfg));
  }

  if (path === "/top") {
    var limit = Number(queryParam(req.query, "limit") || 10);
    if (limit <= 0) limit = 10;
    if (limit > 50) limit = 50;
    // 先取一个较大的候选池，再按综合分排序，避免只按积分排导致同分不同级乱序。
    var members = JSON.parse(tide.members.top(50));
    var infos = [];
    for (var i = 0; i < members.length; i++) infos.push(levelInfo(members[i], cfg));
    infos.sort(function (a, b) {
      return b.score - a.score;
    });
    var out = [];
    for (var j = 0; j < infos.length && out.length < limit; j++) {
      out.push({
        rank: out.length + 1,
        member: infos[j].member,
        level: infos[j].level,
        title: infos[j].title,
        score: infos[j].score,
        points: infos[j].stats.points,
      });
    }
    return ok(out);
  }

  return fail(404, "未知路由");
}

// 可选：每天定时把等级榜记一条日志，方便运营观察成长曲线。
function onHook(name, payloadJSON) {
  if (name !== "schedule") return null;
  try {
    var top = JSON.parse(tide.members.top(3));
    var cfg = config();
    var parts = [];
    for (var i = 0; i < top.length; i++) {
      var info = levelInfo(top[i], cfg);
      parts.push(info.member + " " + info.title + "(" + info.score + ")");
    }
    tide.log("会员等级榜：" + parts.join(" / "));
    return { ranked: top.length };
  } catch (e) {
    // 定时任务失败不抛出，避免每次节拍都写错误日志。
    return null;
  }
}
