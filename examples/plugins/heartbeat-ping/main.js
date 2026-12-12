// 定时心跳推送：演示 onHook("schedule") 的标准写法。
//
// 宿主每分钟给一次节拍，但只有到点（manifest.schedule.everyMinutes）才会真正调用
// 这个函数。所以这里可以放心做重一点的事，但务必在 limits.timeoutMs 内返回。
//
// 配置（后台插件设置里填 JSON）：
//   { "webhookUrl": "https://example.com/hook", "siteName": "潮汐 Tide" }
function onHook(name, payloadJSON) {
  if (name !== "schedule") return null;

  var payload = JSON.parse(payloadJSON || "{}");
  var cfg = {};
  try {
    cfg = JSON.parse(tide.config.get() || "{}");
  } catch (e) {
    cfg = {};
  }

  var url = String(cfg.webhookUrl || "").trim();
  if (!url) {
    // 没配置也返回成功，避免每分钟刷一条错误日志。
    return { skipped: true, reason: "webhookUrl 未配置" };
  }

  var body = JSON.stringify({
    site: String(cfg.siteName || "Tide"),
    version: tide.hostVersion,
    at: payload.at || "",
    intervalMinutes: payload.intervalMinutes || 0,
  });

  var res = JSON.parse(
    tide.http.request("POST", url, JSON.stringify({ "Content-Type": "application/json" }), body)
  );

  if (res.status >= 400) {
    throw new Error("webhook 返回 " + res.status);
  }
  return { status: res.status };
}
