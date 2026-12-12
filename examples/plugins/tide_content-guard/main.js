// 发布前内容守卫：演示 content.before_publish 钩子。
//
// 宿主在「主题/回复写入前」同步调用 onHook，钩子返回 { blocked: true, reason } 时
// 该次发布会被拒绝，reason 会原样展示给作者；返回 null 或 blocked:false 表示放行。
//
// 配置（后台插件设置里填 JSON）：
//   { "bannedWords": "外挂,代练", "minLength": 5 }
// bannedWords 支持中英文逗号、空格分隔；minLength 为 0 表示不检查长度。
function onHook(name, payloadJSON) {
  if (name !== "content.before_publish") return null;

  var payload = JSON.parse(payloadJSON || "{}");
  var text = String(payload.text || "");
  var kind = String(payload.kind || "topic");

  var cfg = {};
  try {
    cfg = JSON.parse(tide.config.get() || "{}");
  } catch (e) {
    cfg = {};
  }

  var minLength = Number(cfg.minLength || 0);
  if (minLength > 0 && text.length < minLength) {
    return {
      blocked: true,
      provider: "content-guard",
      reason: "内容太短，至少 " + minLength + " 个字（当前 " + text.length + " 个）",
    };
  }

  var words = String(cfg.bannedWords || "")
    .split(/[,，\s]+/)
    .filter(function (word) {
      return word.length > 0;
    });
  for (var i = 0; i < words.length; i++) {
    if (text.indexOf(words[i]) >= 0) {
      // 日志里只写命中的词和场景，不落用户正文。
      tide.log("content-guard 命中：" + words[i] + "（" + kind + "）");
      return {
        blocked: true,
        provider: "content-guard",
        reason: "内容包含不允许的词：" + words[i],
      };
    }
  }
  return { blocked: false };
}
