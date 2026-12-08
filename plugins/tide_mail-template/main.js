var KINDS = ["welcome", "verify", "password-reset", "notification", "test"]
var VARS = {
  welcome: ["siteName", "nickname", "username", "url"],
  verify: ["siteName", "nickname", "code", "url"],
  "password-reset": ["siteName", "nickname", "url"],
  notification: ["siteName", "nickname", "topicTitle", "url"],
  test: ["siteName", "url"],
}
var DEFAULT_SUBJECTS = {
  welcome: "欢迎加入 {{.siteName}}",
  verify: "验证你在 {{.siteName}} 的邮箱",
  "password-reset": "重置你在 {{.siteName}} 的密码",
  notification: "{{.siteName}} 新消息：{{.topicTitle}}",
  test: "{{.siteName}} SMTP 测试邮件",
}
var DEFAULT_BODIES = {
  welcome: '<div style="font-family:-apple-system,BlinkMacSystemFont,\'Segoe UI\',sans-serif;line-height:1.7;color:#111"><h2 style="margin:0 0 12px">欢迎加入 {{.siteName}}</h2><p>{{.nickname}}，你的账号 <strong>{{.username}}</strong> 已创建成功。</p><p><a href="{{.url}}" style="color:#111">{{.url}}</a></p><p style="color:#888;font-size:12px">如果这不是你的操作，请忽略此邮件。</p></div>',
  verify: '<div style="font-family:-apple-system,BlinkMacSystemFont,\'Segoe UI\',sans-serif;line-height:1.7;color:#111"><p>{{.nickname}}，请点击下方链接验证邮箱。</p><p><a href="{{.url}}" style="color:#111">验证邮箱</a></p><p style="color:#888;font-size:12px">链接 24 小时内有效，请勿转发。</p></div>',
  "password-reset": '<div style="font-family:-apple-system,BlinkMacSystemFont,\'Segoe UI\',sans-serif;line-height:1.7;color:#111"><p>{{.nickname}}，请点击下方链接设置新密码。</p><p><a href="{{.url}}" style="color:#111">重置密码</a></p><p style="color:#888;font-size:12px">链接 1 小时内有效。若非本人操作，请忽略此邮件。</p></div>',
  notification: '<div style="font-family:-apple-system,BlinkMacSystemFont,\'Segoe UI\',sans-serif;line-height:1.7;color:#111"><p>{{.nickname}}，你关注的「{{.topicTitle}}」有新动态。</p><p><a href="{{.url}}" style="color:#111">前往查看</a></p></div>',
  test: '<div style="font-family:sans-serif;line-height:1.7"><p>这是一封来自 <strong>{{.siteName}}</strong> 的测试邮件，说明 SMTP 配置可用。</p></div>',
}

function respond(status, payload) {
  return { status: status, body: JSON.stringify(payload) }
}
function ok(data) { return respond(200, { ok: true, data: data }) }
function fail(status, message) { return respond(status, { ok: false, error: message }) }
function admin() { return tide.auth.can("settings.manage") }

function readConfig() {
  var parsed = {}
  try { parsed = JSON.parse(tide.config.get() || "{}") } catch (e) { parsed = {} }
  return {
    enabled: parsed.enabled === true,
    subjects: Object.assign({}, DEFAULT_SUBJECTS, parsed.subjects || {}),
    bodies: Object.assign({}, DEFAULT_BODIES, parsed.bodies || {}),
  }
}

function escapeHTML(value) {
  return String(value == null ? "" : value)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;")
}

function render(template, vars, html) {
  return String(template || "").replace(/\{\{\s*\.([A-Za-z0-9_]+)\s*\}\}/g, function (_, key) {
    var value = vars[key] == null ? "" : String(vars[key])
    return html ? escapeHTML(value) : value
  })
}

function handle(req) {
  var path = req.path || ""
  if (path === "/admin/settings") {
    if (!admin()) return fail(403, "缺少设置管理权限")
    if (req.method === "GET") return ok(readConfig())
    if (req.method === "PUT") {
      var input
      try { input = JSON.parse(req.body || "{}") } catch (e) { return fail(400, "请求格式错误") }
      var current = readConfig()
      var subjects = Object.assign({}, DEFAULT_SUBJECTS, input.subjects || {})
      var bodies = Object.assign({}, DEFAULT_BODIES, input.bodies || {})
      for (var i = 0; i < KINDS.length; i++) {
        if (typeof subjects[KINDS[i]] !== "string" || subjects[KINDS[i]].length > 200) return fail(400, "邮件主题格式无效")
        if (typeof bodies[KINDS[i]] !== "string" || bodies[KINDS[i]].length > 20000) return fail(400, "邮件正文格式无效")
      }
      var cfg = { enabled: input.enabled === true, subjects: subjects, bodies: bodies }
      tide.config.save(JSON.stringify(cfg))
      return ok(cfg)
    }
  }
  if (path === "/admin/preview" && req.method === "POST") {
    if (!admin()) return fail(403, "缺少设置管理权限")
    var body
    try { body = JSON.parse(req.body || "{}") } catch (e) { return fail(400, "请求格式错误") }
    var kind = String(body.kind || "").toLowerCase()
    if (KINDS.indexOf(kind) < 0) return fail(400, "邮件类型无效")
    var cfg = readConfig()
    var vars = {}
    var allowed = VARS[kind] || []
    var inputVars = body.vars || {}
    for (var j = 0; j < allowed.length; j++) vars[allowed[j]] = inputVars[allowed[j]] == null ? "" : String(inputVars[allowed[j]])
    return ok({ subject: render(cfg.subjects[kind], vars, false), html: render(cfg.bodies[kind], vars, true) })
  }
  return fail(404, "接口不存在")
}

function onHook(name, payloadJSON) {
  if (name !== "mail.render") return null
  var cfg = readConfig()
  if (!cfg.enabled) return null
  var payload = JSON.parse(payloadJSON)
  var kind = String(payload.kind || "")
  if (KINDS.indexOf(kind) < 0) return null
  var vars = payload.vars || {}
  return {
    subject: render(cfg.subjects[kind], vars, false),
    html: render(cfg.bodies[kind], vars, true),
  }
}
