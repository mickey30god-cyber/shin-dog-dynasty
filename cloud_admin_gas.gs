// 《真•犬國無雙》Google 試算表後端（支援排行榜 + Saves 雲端存檔 + AdminQueue 跨裝置全清/賜寶）
// 部署步驟：在試算表點「擴充功能 → Apps Script」貼上覆蓋 → 點右上「部署 → 管理部署作業 → 編輯(鉛筆) → 版本選『建立新版本』 → 部署」即可！

function _json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function _getOrCreateSheet(ss, name, headers) {
  var sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    if (headers && headers.length) sh.appendRow(headers);
  }
  return sh;
}

function doGet(e) {
  var p = (e && e.parameter) || {};
  var action = String(p.action || "");
  var ss = SpreadsheetApp.getActiveSpreadsheet();

  if (action === "pingAdmin") {
    _getOrCreateSheet(ss, "AdminQueue", ["id", "ts", "target", "type", "payload", "from"]);
    return _json({ ok: true, adminReady: true, ver: "v0.3.5" });
  }

  if (action === "pollAdmin") {
    var lord = String(p.lord || "").trim();
    var afterId = Number(p.afterId || 0);
    var sh = _getOrCreateSheet(ss, "AdminQueue", ["id", "ts", "target", "type", "payload", "from"]);
    var vals = sh.getDataRange().getValues();
    var cmds = [];
    for (var i = 1; i < vals.length; i++) {
      var id = Number(vals[i][0] || 0);
      var target = String(vals[i][2] || "").trim();
      if (id <= afterId) continue;
      if (target === "ALL" || (lord && target === lord)) {
        var payloadObj = {};
        try { payloadObj = JSON.parse(String(vals[i][4] || "{}")); } catch (err) {}
        cmds.push({
          id: id,
          ts: Number(vals[i][1] || 0),
          target: target,
          type: String(vals[i][3] || ""),
          payload: payloadObj,
          from: String(vals[i][5] || "開發者")
        });
      }
    }
    return _json({ ok: true, adminReady: true, cmds: cmds });
  }

  if (action === "loadSave") {
    var lordName = String(p.lord || "").trim();
    var pin = String(p.pin || "").trim();
    var shS = _getOrCreateSheet(ss, "Saves", ["lord", "pin", "updatedAt", "appVer", "jsonData"]);
    var rows = shS.getDataRange().getValues();
    for (var r = 1; r < rows.length; r++) {
      if (String(rows[r][0]).trim() === lordName && String(rows[r][1]).trim() === pin) {
        return _json({ ok: true, updatedAt: rows[r][2], appVer: rows[r][3], jsonData: String(rows[r][4] || "") });
      }
    }
    return _json({ ok: false, error: "找不到對應主公名號或 PIN 碼錯誤" });
  }

  // 預設相容原本排行榜讀取（工作表1）
  var lb = ss.getSheets()[0];
  var data = lb.getDataRange().getValues();
  var list = [];
  for (var k = 1; k < data.length; k++) {
    list.push({
      nick: data[k][0], stageName: data[k][1], score: data[k][2],
      wave: data[k][3], endless: data[k][4], heroes: data[k][5],
      grade: data[k][6], date: data[k][7]
    });
  }
  return _json({ ok: true, leaderboard: list });
}

function doPost(e) {
  var body = {};
  try {
    body = JSON.parse((e && e.postData && e.postData.contents) ? e.postData.contents : "{}");
  } catch (err) {
    return _json({ ok: false, error: "JSON 格式錯誤" });
  }
  var action = String(body.action || "");
  var ss = SpreadsheetApp.getActiveSpreadsheet();

  if (action === "pushAdminCmd") {
    if (String(body.pwd || "") !== "888") {
      return _json({ ok: false, error: "開發者驗證失敗" });
    }
    var sh = _getOrCreateSheet(ss, "AdminQueue", ["id", "ts", "target", "type", "payload", "from"]);
    var nextId = Date.now();
    var target = String(body.target || "ALL").trim() || "ALL";
    sh.appendRow([
      nextId,
      nextId,
      target,
      String(body.type || ""),
      JSON.stringify(body.payload || {}),
      String(body.from || "開發者")
    ]);
    // 保留最近 120 筆指令避免試算表過大
    if (sh.getLastRow() > 140) sh.deleteRows(2, sh.getLastRow() - 120);
    return _json({ ok: true, adminReady: true, id: nextId, target: target });
  }

  if (action === "saveCloud") {
    var lord = String(body.lord || "").trim();
    var pin = String(body.pin || "").trim();
    if (!lord || !pin) return _json({ ok: false, error: "缺少主公名號或 PIN" });
    var shS = _getOrCreateSheet(ss, "Saves", ["lord", "pin", "updatedAt", "appVer", "jsonData"]);
    var rows = shS.getDataRange().getValues();
    var nowStr = new Date().toISOString();
    for (var i = 1; i < rows.length; i++) {
      if (String(rows[i][0]).trim() === lord) {
        if (String(rows[i][1]).trim() !== pin) return _json({ ok: false, error: "PIN 碼不符，無法覆寫他人的雲端存檔" });
        shS.getRange(i + 1, 3, 1, 3).setValues([[nowStr, String(body.appVer || ""), String(body.jsonData || "")]]);
        return _json({ ok: true, updatedAt: nowStr });
      }
    }
    shS.appendRow([lord, pin, nowStr, String(body.appVer || ""), String(body.jsonData || "")]);
    return _json({ ok: true, updatedAt: nowStr });
  }

  if (action === "deleteCloudSave") {
    var dlord = String(body.lord || "").trim();
    var dpin = String(body.pin || "").trim();
    var shD = ss.getSheetByName("Saves");
    if (shD) {
      var drows = shD.getDataRange().getValues();
      for (var j = drows.length - 1; j >= 1; j--) {
        if (String(drows[j][0]).trim() === dlord && (!dpin || String(drows[j][1]).trim() === dpin)) {
          shD.deleteRow(j + 1);
        }
      }
    }
    return _json({ ok: true });
  }

  // 預設相容原本排行榜寫入（工作表1）
  var lb = ss.getSheets()[0];
  lb.appendRow([
    body.nick || "", body.stageName || "", body.score || 0,
    body.wave || 0, body.endless || 0, body.heroes || "",
    body.grade || "", new Date().toLocaleString("zh-TW")
  ]);
  return _json({ ok: true });
}
