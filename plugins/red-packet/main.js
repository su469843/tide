// 红包插件：一个文件就是一个插件。
// 宿主已提供原子化的金币操作，插件只负责路由与响应包装。
// 权限见 manifest.json：redpacket.read / redpacket.fund / redpacket.claim。

function reply(status, obj) {
  return { status: status, body: JSON.stringify(obj) };
}

function ok(data) {
  return reply(200, { ok: true, data: data });
}

function parse(raw) {
  try {
    return JSON.parse(raw || "{}");
  } catch (e) {
    return {};
  }
}

function idBefore(path, suffix) {
  var rest = path.slice(0, path.length - suffix.length);
  var parts = rest.split("/").filter(function (x) { return x.length > 0; });
  var n = parseInt(parts[parts.length - 1], 10);
  return isNaN(n) ? 0 : n;
}

function handle(req) {
  try {
    var path = (req.path || "").replace(/\/+$/, "");
    var method = (req.method || "GET").toUpperCase();

    if (method === "GET" && path === "/redpackets") {
      return ok(JSON.parse(tide.redpacket.active()));
    }
    if (method === "GET" && /\/redpackets$/.test(path)) {
      return ok(JSON.parse(tide.redpacket.list(idBefore(path, "/redpackets"))));
    }
    if (method === "POST" && /\/redpackets$/.test(path)) {
      var body = parse(req.body);
      var packet = JSON.parse(tide.redpacket.fund(
        idBefore(path, "/redpackets"),
        body.coins | 0,
        body.count | 0,
        body.message || "",
        !!body.replyRequired
      ));
      return ok({ packet: packet });
    }
    if (method === "POST" && /\/claim$/.test(path)) {
      return ok(JSON.parse(tide.redpacket.claim(idBefore(path, "/claim"))));
    }
    return reply(404, { ok: false, error: "未知路由" });
  } catch (e) {
    var msg = (e && e.message) ? e.message : String(e);
    var status = /不存在/.test(msg) ? 404 : 400;
    return reply(status, { ok: false, error: msg });
  }
}
