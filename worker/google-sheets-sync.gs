// StudyTube sync storage. Deploy as a Web app (Execute as: Me, Access: Anyone).
var SHEET_NAME = "StudyTubeSync";
var CHUNK = 40000;               // a Sheets cell holds at most 50,000 characters
var MAX_CHARS = 2 * 1024 * 1024;
var ID_RE = /^[a-f0-9]{32}$/;
var DATA_RE = /^[\w.\-]+$/;

function sheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(SHEET_NAME);
    sh.getRange(1, 1, 1, 4).setValues([["id", "rev", "updated", "encrypted data (split across columns)"]]);
  }
  return sh;
}
function findRow_(sh, id) {
  var last = sh.getLastRow();
  if (last < 2) return 0;
  var ids = sh.getRange(2, 1, last - 1, 1).getValues();
  for (var i = 0; i < ids.length; i++) if (String(ids[i][0]) === id) return i + 2;
  return 0;
}
function read_(sh, row) {
  if (!row) return { rev: 0, data: null };
  var vals = sh.getRange(row, 1, 1, sh.getLastColumn()).getValues()[0];
  var data = vals.slice(3).join("");
  return { rev: Number(vals[1]) || 0, data: data || null, updated: Number(vals[2]) || 0 };
}
function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  var id = (e && e.parameter && e.parameter.id) || "";
  if (!ID_RE.test(id)) return json_({ error: "bad-id" });
  var sh = sheet_();
  var cur = read_(sh, findRow_(sh, id));
  cur.ok = true;
  return json_(cur);
}

function doPost(e) {
  var body;
  try { body = JSON.parse(e.postData.contents); } catch (err) { return json_({ error: "bad-json" }); }
  if (!body || !ID_RE.test(body.id || "")) return json_({ error: "bad-id" });
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var sh = sheet_();
    var row = findRow_(sh, body.id);
    if (body.action === "delete") {
      if (row) sh.deleteRow(row);
      return json_({ ok: true });
    }
    if (body.action !== "put") return json_({ error: "bad-action" });
    var data = body.data;
    if (typeof data !== "string" || !DATA_RE.test(data)) return json_({ error: "bad-data" });
    if (data.length > MAX_CHARS) return json_({ error: "too-big" });
    var cur = read_(sh, row);
    // Compare-and-swap: if another device wrote first, return its copy so the app can merge again.
    if ((Number(body.rev) | 0) !== cur.rev) return json_({ error: "conflict", rev: cur.rev, data: cur.data });
    var chunks = [];
    for (var i = 0; i < data.length; i += CHUNK) chunks.push(data.substr(i, CHUNK));
    var rev = cur.rev + 1;
    if (!row) row = Math.max(sh.getLastRow(), 1) + 1;
    var width = Math.max(sh.getLastColumn(), 3 + chunks.length);
    if (width > sh.getMaxColumns()) sh.insertColumnsAfter(sh.getMaxColumns(), width - sh.getMaxColumns());
    while (chunks.length < width - 3) chunks.push("");
    var range = sh.getRange(row, 1, 1, width);
    range.setNumberFormat("@");               // keep everything as plain text so Sheets never turns it into numbers
    range.setValues([[body.id, rev, Date.now()].concat(chunks)]);
    return json_({ ok: true, rev: rev });
  } finally {
    try { SpreadsheetApp.flush(); } finally { lock.releaseLock(); }
  }
}
