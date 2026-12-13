// 新人礼包：演示三个事件钩子与受控发币。
//
// 配置（后台插件设置 JSON）：
//   { "registerCoins": 50, "firstPostCoins": 20, "checkinBonus": 5, "checkinEvery": 7 }
// 宿主对 tide.grantCoins 有硬上限：单次 1000、每个插件每天 5000，并写审计日志。

function config() {
  var raw = "";
  try {
    raw = tide.config.get();
  } catch (e) {
    return {};
  }
  if (!raw) return {};
  try {
    var cfg = JSON.parse(raw);
    // 宿主可能把配置对象直接返回；JSON.parse 在这种情况下不保证抛错。
    return cfg && typeof cfg === "object" ? cfg : {};
  } catch (e) {
    return {};
  }
}

function grant(userId, coins, memo, cfg) {
  var amount = Number(coins || 0);
  if (!userId || amount <= 0) return null;
  try {
    return JSON.parse(tide.grantCoins(Number(userId), amount, String(memo || "")));
  } catch (e) {
    // 额度用完或用户不可用时只记日志，不影响注册/发帖/签到本身。
    tide.log("新人礼包发放失败：" + (e && e.message ? e.message : e));
    return null;
  }
}

function onHook(name, payloadJSON) {
  var payload = JSON.parse(payloadJSON || "{}");
  var cfg = config();

  if (name === "user.registered") {
    grant(payload.userId, Number(cfg.registerCoins ?? 50), "注册礼包", cfg);
    return { granted: true };
  }

  if (name === "post.after_create") {
    // 只奖励第一条回复：members.get 返回的是落库后的计数。
    var member = JSON.parse(tide.members.get(Number(payload.userId)));
    if (Number(member.posts) !== 1) return null;
    grant(payload.userId, Number(cfg.firstPostCoins ?? 20), "首帖奖励", cfg);
    return { firstPost: true };
  }

  if (name === "checkin.after") {
    var every = Number(cfg.checkinEvery ?? 7);
    var streak = Number(payload.streak || 0);
    if (every <= 0 || streak <= 0 || streak % every !== 0) return null;
    grant(payload.userId, Number(cfg.checkinBonus ?? 5), "连续签到 " + streak + " 天奖励", cfg);
    return { milestone: streak };
  }

  return null;
}
