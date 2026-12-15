// Hello 示例插件：最小可运行骨架。
//
// 权限：config.read（读配置）、kv（插件私有键值）、user.read（判断当前用户）。
// 路由：/api/plugins/tide_hello/{ping,count,page}
// 钩子：schedule 定时累计访问次数。

function config() {
  try {
    return JSON.parse(tide.config.get() || "{}") || {};
  } catch (e) {
    return {};
  }
}

// 宿主返回 {value, found} 包装，真正内容在 value 里。
function kvGet(key) {
  try {
    var wrapper = JSON.parse(tide.kv.get(key) || "{}");
    return wrapper && wrapper.found ? wrapper.value : "";
  } catch (e) {
    return "";
  }
}

function handle(req) {
  var path = req.path || "/";

  if (req.method === "GET" && path === "/ping") {
    var user = null;
    try {
      user = tide.user();
    } catch (e) {
      user = null;
    }
    return json(200, {
      ok: true,
      data: {
        pong: true,
        hostVersion: tide.hostVersion,
        loggedIn: !!user,
        greeting: String(config().greeting || "你好，潮汐"),
      },
    });
  }

  if (req.method === "GET" && path === "/count") {
    var count = Number(kvGet("count") || 0);
    return json(200, { ok: true, data: { count: count } });
  }

  if (req.method === "GET" && path === "/page") {
    var total = Number(kvGet("count") || 0);
    return json(200, {
      ok: true,
      data: {
        title: "Hello 示例",
        description: "这是插件页面容器，由宿主渲染，不依赖具体主题。",
        blocks: [
          { type: "heading", text: String(config().greeting || "你好，潮汐") },
          {
            type: "text",
            text: "这个页面来自 examples/plugins/tide_hello，演示页面块、KV 计数与权限声明。",
          },
          {
            type: "stats",
            items: [
              { label: "累计定时次数", value: total },
              { label: "宿主版本", value: tide.hostVersion },
            ],
          },
          {
            type: "actions",
            items: [
              { label: "JSON 接口", href: "/api/plugins/tide_hello/ping" },
              { label: "访问计数", href: "/api/plugins/tide_hello/count", variant: "outline" },
            ],
          },
        ],
      },
    });
  }

  return json(404, { ok: false, error: "未知路由" });
}

function onHook(name, payloadJSON) {
  if (name !== "schedule") return null;
  var count = Number(kvGet("count") || 0) + 1;
  tide.kv.set("count", String(count));
  return { count: count };
}

function json(status, payload) {
  return { status: status, body: JSON.stringify(payload) };
}
