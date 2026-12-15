// 文档中心：把 Markdown 文档存进插件 KV，提供文档区页面与 JSON 接口。
//
// 路由：
//   GET /page            文档首页（目录 + 最近文档）
//   GET /doc?slug=xxx    单篇文档页
//   GET /list            文档目录 JSON
//   GET /doc?slug=xxx&format=json  单篇文档 JSON
//   PUT /admin/settings  管理员整体替换文档（数组或按 slug 的文档对象）
//   GET /admin/settings  读取当前文档与默认值
// 权限：config.read/write、kv、user.read。

var PLUGIN_ID = "tide_docs";
var INDEX_KEY = "docs:index";
var DOC_PREFIX = "doc:";

function respond(status, payload) {
  return { status: status, body: JSON.stringify(payload) };
}
function ok(data) { return respond(200, { ok: true, data: data }); }
function fail(status, message) { return respond(status, { ok: false, error: message }); }

function parseJSON(raw) {
  if (!raw) return null;
  try { return JSON.parse(raw); } catch (e) { return null; }
}
function trimStr(v) { return String(v === null || v === undefined ? "" : v).replace(/^\s+|\s+$/g, ""); }

function kvGetJSON(key) {
  // 宿主返回 {value, found} 包装，真正内容在 value 里。
  var wrapper = parseJSON(tide.kv.get(key) || "");
  if (!wrapper || !wrapper.found) return null;
  return parseJSON(wrapper.value || "");
}
function kvSet(key, value) { tide.kv.set(key, String(value)); }

function isAdmin() {
  try { return tide.auth.can("apps.manage") === true; } catch (e) { return false; }
}

function readIndex() {
  var list = kvGetJSON(INDEX_KEY);
  return list && list.length ? list : [];
}
function readDoc(slug) {
  return kvGetJSON(DOC_PREFIX + slug);
}

function slugify(raw) {
  var s = trimStr(raw).toLowerCase().replace(/[^a-z0-9\u4e00-\u9fa5_-]+/g, "-").replace(/^-+|-+$/g, "");
  return s || ("doc-" + Date.now());
}

function sortedDocs() {
  var index = readIndex();
  var docs = [];
  for (var i = 0; i < index.length; i++) {
    var d = readDoc(index[i].slug);
    if (d) docs.push(d);
  }
  docs.sort(function (a, b) {
    var ga = String(a.group || "").localeCompare(String(b.group || ""), "zh-CN");
    if (ga !== 0) return ga;
    return Number(a.order || 0) - Number(b.order || 0);
  });
  return docs;
}

function docList(docs) {
  var out = [];
  for (var i = 0; i < docs.length; i++) {
    out.push({
      title: docs[i].title,
      subtitle: docs[i].summary || docs[i].group || "",
      value: docs[i].group || "",
      href: "/p/" + PLUGIN_ID + "?slug=" + encodeURIComponent(docs[i].slug)
    });
  }
  return out;
}

function saveDocs(input) {
  var docs = input && input.docs ? input.docs : input;
  if (!Array.isArray(docs)) return { error: "docs 需要是数组" };
  var index = [];
  var accepted = 0;
  for (var i = 0; i < docs.length; i++) {
    var doc = docs[i] || {};
    var title = trimStr(doc.title);
    var body = String(doc.body === undefined ? "" : doc.body);
    if (!title || !body) continue;
    var slug = slugify(doc.slug || title);
    var record = {
      slug: slug,
      title: title.slice(0, 120),
      summary: trimStr(doc.summary).slice(0, 200),
      group: trimStr(doc.group || "文档").slice(0, 40),
      order: Number(doc.order) || 0,
      body: body.slice(0, 50000),
      updatedAt: new Date().toISOString()
    };
    kvSet(DOC_PREFIX + slug, JSON.stringify(record));
    index.push({ slug: slug, title: record.title, group: record.group });
    accepted++;
  }
  kvSet(INDEX_KEY, JSON.stringify(index));
  return { accepted: accepted };
}

function menuBlocks(slug) {
  var docs = sortedDocs();
  var blocks = [];
  var groups = {};
  var order = [];
  for (var i = 0; i < docs.length; i++) {
    var g = docs[i].group || "文档";
    if (!groups[g]) { groups[g] = []; order.push(g); }
    groups[g].push(docs[i]);
  }
  for (var j = 0; j < order.length && j < 8; j++) {
    var items = [];
    var list = groups[order[j]];
    for (var k = 0; k < list.length && k < 30; k++) {
      items.push({
        title: list[k].title,
        subtitle: list[k].slug === slug ? "当前文档" : list[k].summary,
        href: "/p/" + PLUGIN_ID + "?slug=" + encodeURIComponent(list[k].slug)
      });
    }
    blocks.push({ type: "text", text: "分组：" + order[j] });
    blocks.push({ type: "list", items: items });
  }
  return blocks;
}

function docPage(slug) {
  var doc = slug ? readDoc(slug) : null;
  if (!doc) {
    var docs = sortedDocs();
    if (!docs.length) {
      return {
        title: "文档中心",
        description: "还没有发布任何文档。",
        blocks: [
          { type: "notice", tone: "info", text: "管理员可在 POST /api/plugins/tide_docs/admin/settings 写入文档数组：{docs:[{slug,title,group,summary,order,body}]}。" }
        ]
      };
    }
    return {
      title: "文档中心",
      description: "按分组浏览文档。",
      blocks: [{ type: "heading", text: "文档目录" }].concat(docList(docs).length ? [{ type: "list", items: docList(docs) }] : [])
    };
  }
  var blocks = [{ type: "heading", text: doc.title }];
  if (doc.summary) blocks.push({ type: "text", text: doc.summary });
  blocks.push({ type: "markdown", text: doc.body });
  var menus = menuBlocks(doc.slug);
  for (var i = 0; i < menus.length && blocks.length < 28; i++) blocks.push(menus[i]);
  return { title: doc.title, description: doc.summary || "", blocks: blocks.slice(0, 30) };
}

function handle(req) {
  var path = trimStr(req.path) || "/";
  var method = (req.method || "GET").toUpperCase();
  var query = parseQuery(req.query || "");

  if (method === "GET" && path === "/page") {
    return ok(docPage(trimStr(query.slug)));
  }
  if (method === "GET" && path === "/list") {
    return ok({ items: docList(sortedDocs()) });
  }
  if (method === "GET" && path === "/doc") {
    var slug = trimStr(query.slug);
    var doc = slug ? readDoc(slug) : null;
    if (!doc) return fail(404, "文档不存在");
    return ok(doc);
  }
  if (path === "/admin/settings" && method === "GET") {
    if (!isAdmin()) return fail(403, "需要管理员权限（apps.manage）");
    return ok({ docs: sortedDocs(), configured: readIndex().length > 0 });
  }
  if (path === "/admin/settings" && (method === "PUT" || method === "POST")) {
    if (!isAdmin()) return fail(403, "需要管理员权限（apps.manage）");
    var input = parseJSON(req.body || "{}") || {};
    var result = saveDocs(input);
    if (result.error) return fail(400, result.error);
    return ok({ saved: true, accepted: result.accepted });
  }
  return fail(404, "未知路由");
}

function parseQuery(raw) {
  var out = {};
  if (!raw) return out;
  var parts = String(raw).split("&");
  for (var i = 0; i < parts.length; i++) {
    if (!parts[i]) continue;
    var eq = parts[i].indexOf("=");
    var key = eq < 0 ? parts[i] : parts[i].slice(0, eq);
    var val = eq < 0 ? "" : parts[i].slice(eq + 1);
    try { out[decodeURIComponent(key)] = decodeURIComponent(val.replace(/\+/g, " ")); } catch (e) { out[key] = val; }
  }
  return out;
}

function onHook(name) {
  return null;
}
