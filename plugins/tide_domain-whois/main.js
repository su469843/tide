var ICON = '<svg class="tide-whois-icon" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>'

function respond(status, payload) {
  return { status: status, body: JSON.stringify(payload) }
}
function ok(data) { return respond(200, { ok: true, data: data }) }
function fail(status, message) { return respond(status, { ok: false, error: message }) }
function admin() { return tide.auth.can("settings.manage") }

function readConfig() {
  try {
    var parsed = JSON.parse(tide.config.get() || "{}")
    return { enabled: parsed.enabled === true }
  } catch (e) {
    return { enabled: false }
  }
}

function handle(req) {
  if ((req.path || "") !== "/admin/settings") return fail(404, "接口不存在")
  if (!admin()) return fail(403, "缺少设置管理权限")
  if (req.method === "GET") return ok(readConfig())
  if (req.method === "PUT") {
    var input
    try { input = JSON.parse(req.body || "{}") } catch (e) { return fail(400, "请求格式错误") }
    var cfg = { enabled: input.enabled === true }
    tide.config.save(JSON.stringify(cfg))
    return ok(cfg)
  }
  return fail(404, "接口不存在")
}

function onHook(name, payloadJSON) {
  if (name !== "content.link_actions") return null
  var cfg = readConfig()
  if (!cfg.enabled) return null
  var payload = JSON.parse(payloadJSON)
  if (!payload.html) return null
  var html = tide.whois.decorate(payload.html, payload.host || "", JSON.stringify({
    buttonClass: "tide-whois-btn",
    titlePrefix: "查询 ",
    icon: ICON,
  }))
  return { html: html }
}
