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

function currentMember() {
  try {
    if (!tide.user()) return null;
    return JSON.parse(tide.members.get(0));
  } catch (e) {
    return null;
  }
}

function topList(cfg, limit) {
  var members = JSON.parse(tide.members.top(50));
  var infos = [];
  for (var i = 0; i < members.length; i++) {
    var info = levelInfo(members[i], cfg);
    info.id = Number(members[i].id || 0);
    infos.push(info);
  }
  infos.sort(function (a, b) {
    return b.score - a.score;
  });
  return infos.slice(0, limit);
}

// 插件页面容器：/api/plugins/<id>/page 返回声明式区块，前端只渲染白名单类型。
function pageData() {
  var cfg = config();
  var me = currentMember();
  var blocks = [];
  if (me) {
    var info = levelInfo(me, cfg);
    blocks.push({
      type: "stats",
      items: [
        { label: "当前等级", value: "Lv" + info.level },
        { label: "称号", value: info.title },
        { label: "综合分", value: info.score },
        { label: "加入天数", value: info.stats.joinedDays },
      ],
    });
    blocks.push({
      type: "progress",
      label: info.nextTitle ? "距离「" + info.nextTitle + "」" : "已达最高等级",
      value: info.nextTitle ? info.progress : 100,
      max: 100,
      caption: info.nextTitle ? "还差 " + info.nextNeed + " 分（主题×10、回复×3、签到×5）" : "继续保持活跃",
    });
  } else {
    blocks.push({ type: "notice", text: "登录后可查看自己的等级、进度与成员榜排名。", tone: "info" });
  }

  blocks.push({ type: "heading", text: "成员榜" });
  var top = topList(cfg, 5);
  var items = [];
  for (var i = 0; i < top.length; i++) {
    items.push({
      title: "No." + (i + 1) + " " + top[i].member,
      subtitle: "Lv" + top[i].level + " · " + top[i].title,
      value: top[i].score + " 分",
      href: top[i].id > 0 ? "/u/" + top[i].id : undefined,
    });
  }
  if (items.length === 0) {
    blocks.push({ type: "text", text: "还没有成员上榜，去发第一个主题吧。" });
  } else {
    blocks.push({ type: "list", items: items });
  }
  blocks.push({
    type: "actions",
    items: [
      { label: "返回首页", href: "/" },
      { label: me ? "我的资料" : "登录", href: me ? "/u/" + me.id : "/login", variant: "default" },
    ],
  });
  return { title: "会员中心", description: "等级由积分、主题、回复与签到共同决定。", blocks: blocks };
}

function handle(req) {
  var cfg = config();
  var path = String(req.path || "/");
  if (req.method !== "GET") return fail(405, "只支持 GET");

  if (path === "/page") return ok(pageData());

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
