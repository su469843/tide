var DEFAULTS = { enabled: false, maxWidth: 1920, maxHeight: 1920, quality: 82 }
var MIN_SIDE = 320
var MAX_SIDE = 4096

function respond(status, payload) {
  return { status: status, body: JSON.stringify(payload) }
}

function ok(data) {
  return respond(200, { ok: true, data: data })
}

function fail(status, message) {
  return respond(status, { ok: false, error: message })
}

function admin() {
  return tide.auth.can("settings.manage")
}

function readConfig() {
  var raw = tide.config.get()
  var parsed = raw ? JSON.parse(raw) : {}
  var cfg = {
    enabled: parsed.enabled === true,
    maxWidth: DEFAULTS.maxWidth,
    maxHeight: DEFAULTS.maxHeight,
    quality: DEFAULTS.quality,
  }
  if (Number(parsed.maxWidth) >= MIN_SIDE && Number(parsed.maxWidth) <= MAX_SIDE) cfg.maxWidth = Number(parsed.maxWidth)
  if (Number(parsed.maxHeight) >= MIN_SIDE && Number(parsed.maxHeight) <= MAX_SIDE) cfg.maxHeight = Number(parsed.maxHeight)
  if (Number(parsed.quality) >= 40 && Number(parsed.quality) <= 95) cfg.quality = Number(parsed.quality)
  return cfg
}

function validate(input) {
  var cfg = {
    enabled: input.enabled === true,
    maxWidth: Number(input.maxWidth),
    maxHeight: Number(input.maxHeight),
    quality: Number(input.quality),
  }
  if (!(cfg.maxWidth >= MIN_SIDE && cfg.maxWidth <= MAX_SIDE)) return null
  if (!(cfg.maxHeight >= MIN_SIDE && cfg.maxHeight <= MAX_SIDE)) return null
  if (!(cfg.quality >= 40 && cfg.quality <= 95)) return null
  return cfg
}

function handle(req) {
  var path = req.path || ""
  if (path === "/admin/settings") {
    if (!admin()) return fail(403, "缺少设置管理权限")
    if (req.method === "GET") {
      return ok({ settings: readConfig(), defaults: DEFAULTS, limits: { minSide: MIN_SIDE, maxSide: MAX_SIDE, minQuality: 40, maxQuality: 95 } })
    }
    if (req.method === "PUT") {
      var input
      try { input = JSON.parse(req.body || "{}") } catch (e) { return fail(400, "请求格式错误") }
      var cfg = validate(input)
      if (!cfg) return fail(400, "边长需为 320-4096，质量需为 40-95")
      tide.config.save(JSON.stringify(cfg))
      return ok({ settings: cfg })
    }
  }
  return fail(404, "接口不存在")
}

function onHook(name, payloadJSON) {
  if (name !== "image.before_publish") return null
  var payload = JSON.parse(payloadJSON)
  var cfg = readConfig()
  if (!cfg.enabled || !payload.data) return {}
  var out = JSON.parse(tide.image.optimize(payload.data, JSON.stringify({ maxWidth: cfg.maxWidth, maxHeight: cfg.maxHeight, quality: cfg.quality })))
  if (out.blocked) {
    return { blocked: true, provider: "tide_image-optimizer", reason: out.reason || "图片不符合要求" }
  }
  if (out.data) {
    return { provider: "tide_image-optimizer", data: out.data, extension: out.extension }
  }
  return {}
}
