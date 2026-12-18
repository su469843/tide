var BASE = "https://api.hk0.cc/api/music"
var QISHUI_SEARCH = "https://api.hk0.cc/api/qssearch"
var NETEASE_SEARCH = "https://api.hk0.cc/api/wyysvip"
var PLATFORMS = {
  qq: "QQ音乐",
  netease: "网易云音乐",
  kuwo: "酷我音乐",
  kugou: "酷狗音乐",
  migu: "咪咕音乐",
  qishui: "汽水音乐",
}
var ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/

function respond(status, payload) {
  return { status: status, body: JSON.stringify(payload) }
}
function ok(data) { return respond(200, { ok: true, data: data }) }
function fail(status, message) { return respond(status, { ok: false, error: message }) }

function parseQuery(raw) {
  var out = {}
  if (!raw) return out
  var parts = String(raw).split("&")
  for (var i = 0; i < parts.length; i++) {
    if (!parts[i]) continue
    var index = parts[i].indexOf("=")
    var key = index < 0 ? parts[i] : parts[i].slice(0, index)
    var value = index < 0 ? "" : parts[i].slice(index + 1)
    try { out[decodeURIComponent(key)] = decodeURIComponent(value.replace(/\+/g, " ")) } catch (e) { out[key] = value }
  }
  return out
}

function platformOf(raw) {
  var value = String(raw || "").toLowerCase()
  return PLATFORMS[value] ? value : "all"
}

function intOf(raw, fallback, min, max) {
  var value = parseInt(raw, 10)
  if (!isFinite(value)) value = fallback
  if (value < min) value = min
  if (value > max) value = max
  return value
}

function upstream(values) {
  var search = values.type === "search"
  var platform = values.platform
  var query = "type=" + encodeURIComponent(values.type) + "&platform=" + encodeURIComponent(platform)
  if (values.keyword != null) query += "&keyword=" + encodeURIComponent(values.keyword)
  if (values.id != null) query += "&id=" + encodeURIComponent(values.id)
  if (values.page != null) query += "&page=" + values.page
  if (values.limit != null) query += "&limit=" + values.limit
  if (values.quality != null) query += "&quality=" + values.quality
  var response
  try {
    response = JSON.parse(tide.http.request("GET", BASE + "?" + query, '{"Accept":"application/json"}', ""))
  } catch (e) {
    throw new Error("音乐服务暂时不可用")
  }
  if (response.status !== 200) throw new Error("音乐服务响应异常")
  var payload
  try { payload = JSON.parse(response.body) } catch (e) { throw new Error("音乐服务响应异常") }
  if (payload.code !== 200) throw new Error(payload.msg || "音乐服务返回错误")
  return payload.data
}

function fetchApi(url) {
  var response
  try {
    response = JSON.parse(tide.http.request("GET", url, '{"Accept":"application/json"}', ""))
  } catch (e) {
    throw new Error("音乐服务暂时不可用")
  }
  if (response.status !== 200) throw new Error("音乐服务响应异常")
  var payload
  try { payload = JSON.parse(response.body) } catch (e) { throw new Error("音乐服务响应异常") }
  if (payload.code !== 200) throw new Error(payload.msg || "音乐服务返回错误")
  return payload.data || {}
}

function qishuiSearch(keyword, limit) {
  var data = fetchApi(QISHUI_SEARCH + "?keyword=" + encodeURIComponent(keyword) + "&limit=" + limit)
  var list = data.list || []
  var out = []
  for (var i = 0; i < list.length; i++) {
    var it = list[i] || {}
    var duration = Number(it.duration || 0)
    if (duration > 10000) duration = Math.round(duration / 1000)
    out.push({
      platform: "qishui",
      id: String(it.id || ""),
      name: String(it.name || ""),
      artist: String(it.artist || ""),
      album: String(it.album || ""),
      cover: String(it.cover || ""),
      duration: duration,
      playable: true,
      webUrl: "https://music.douyin.com/qishui/share/track?track_id=" + String(it.id || ""),
    })
  }
  return out
}

function neteaseSearch(keyword, limit) {
  var data = fetchApi(NETEASE_SEARCH + "?keyword=" + encodeURIComponent(keyword) + "&n=" + limit)
  var item = null
  if (Array.isArray(data)) item = data[0] || null
  else if (data && typeof data === "object") item = data.item || data
  if (!item || !item.id) return []
  return [{
    platform: "netease",
    id: String(item.id),
    name: String(item.name || ""),
    artist: String(item.artist || ""),
    album: String(item.album || ""),
    cover: String(item.cover || ""),
    duration: Number(item.duration || 0),
    playable: !!(item.url || item.playUrl || item.playable),
    webUrl: "https://music.163.com/song?id=" + String(item.id),
  }]
}

function dedupeList(list) {
  var seen = {}
  var out = []
  for (var i = 0; i < list.length; i++) {
    var item = list[i]
    if (!item) continue
    var key = String(item.platform || "") + ":" + String(item.id || "")
    if (seen[key]) continue
    seen[key] = true
    out.push(item)
  }
  return out
}

function karaokeToLRC(raw) {
  if (!raw) return ""
  var lines = String(raw).replace(/\r\n/g, "\n").split("\n")
  var out = []
  for (var i = 0; i < lines.length; i++) {
    var line = lines[i].replace(/^\s+|\s+$/g, "")
    if (!line) continue
    var match = /^\[(\d+),\d+\](.*)$/.exec(line)
    if (!match) { out.push(line); continue }
    var start = parseInt(match[1], 10)
    var text = match[2].replace(/<[^>]*>/g, "").replace(/^\s+|\s+$/g, "")
    if (!text) continue
    var minutes = Math.floor(start / 60000)
    var seconds = Math.floor((start % 60000) / 1000)
    var centis = Math.floor((start % 1000) / 10)
    out.push("[" + minutes + ":" + (seconds < 10 ? "0" : "") + seconds + "." + (centis < 10 ? "0" : "") + centis + "]" + text)
  }
  return out.join("\n")
}

function target(query) {
  var platform = platformOf(query.platform)
  var id = String(query.id || "").replace(/^\s+|\s+$/g, "")
  if (!PLATFORMS[platform] || platform === "all") throw new Error("不支持的平台")
  if (!ID_PATTERN.test(id)) throw new Error("歌曲编号无效")
  return { platform: platform, id: id }
}

function byID(query, type) {
  var item = target(query)
  return upstream({ type: type, platform: item.platform, id: item.id })
}

function handle(req) {
  if (req.method !== "GET") return fail(405, "仅支持 GET 请求")
  var path = req.path || ""
  var query = parseQuery(req.query)
  try {
    if (path === "/platforms") {
      var items = []
      for (var key in PLATFORMS) items.push({ id: key, name: PLATFORMS[key] })
      return ok({ items: items })
    }
    if (path === "/search") {
      var keyword = String(query.keyword || "").replace(/^\s+|\s+$/g, "")
      if (!keyword) return fail(400, "请输入搜索关键词")
      if (keyword.length > 100) return fail(400, "搜索关键词过长")
      var platform = platformOf(query.platform)
      var page = intOf(query.page, 1, 1, 100)
      var limit = intOf(query.limit, 10, 1, 30)
      if (platform === "qishui") {
        var qsList = qishuiSearch(keyword, limit)
        return ok({ platform: "qishui", keyword: keyword, page: page, limit: limit, list: qsList, total: qsList.length })
      }
      if (platform === "netease") {
        var wyList = neteaseSearch(keyword, limit)
        return ok({ platform: "netease", keyword: keyword, page: page, limit: limit, list: wyList, total: wyList.length })
      }
      var data = upstream({ type: "search", keyword: keyword, platform: platform, page: page, limit: limit })
      if (platform === "all" && page === 1) {
        var list = (data.list || []).slice()
        try { list = list.concat(qishuiSearch(keyword, limit)) } catch (e) {}
        try { list = list.concat(neteaseSearch(keyword, 1)) } catch (e) {}
        list = dedupeList(list)
        data.list = list
        data.total = Math.max(Number(data.total || 0), list.length)
      }
      return ok(data)
    }
    if (path === "/song") return ok(byID(query, "song"))
    if (path === "/url") {
      var track = byID(query, "url")
      return ok(track)
    }
    if (path === "/cover") {
      var coverTrack = target(query)
      var coverSong = upstream({ type: "song", platform: coverTrack.platform, id: coverTrack.id })
      if (!coverSong || !coverSong.cover) return fail(404, "暂无封面")
      return { proxy: coverSong.cover }
    }
    if (path === "/lyric") {
      var item = target(query)
      var lyric = upstream({ type: "lyric", platform: item.platform, id: item.id })
      if (lyric && typeof lyric.lrc === "string" && item.platform === "qishui") {
        lyric.lrc = karaokeToLRC(lyric.lrc)
      }
      return ok(lyric)
    }
    if (path === "/stream") {
      var song = target(query)
      var source = upstream({ type: "url", platform: song.platform, id: song.id, quality: query.quality || "standard" })
      if ((!source || !source.url) && song.platform === "netease") {
        try {
          var alt = fetchApi(NETEASE_SEARCH + "?ids=" + encodeURIComponent(song.id) + "&type=json")
          if (alt && (alt.url || alt.playUrl)) source = { url: alt.url || alt.playUrl }
        } catch (e) {}
      }
      if (!source || !source.url) return fail(502, "暂时无法获取播放地址")
      return { proxy: source.url }
    }
  } catch (e) {
    return fail(502, e.message || "音乐服务暂时不可用")
  }
  return fail(404, "接口不存在")
}
