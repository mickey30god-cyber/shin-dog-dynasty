window.SHIN_CLOUD = (function () {
  const DEFAULT_URL = "https://script.google.com/macros/s/AKfycbykMWWNVxH34YAAXMQRb_uc3TcvCT-2ufSDWRxqJ2MEsYakLtleC8Yi9YGVfIrQPxTi/exec";
  const URL_KEY = "shinDog_cloud_gas_url";
  let statusInfo = { tested: false, adminReady: false, lastErr: "" };

  function getUrl() {
    try {
      const saved = (localStorage.getItem(URL_KEY) || "").trim();
      return saved || DEFAULT_URL;
    } catch (e) { return DEFAULT_URL; }
  }

  function setUrl(u) {
    try {
      const v = String(u || "").trim();
      if (v) localStorage.setItem(URL_KEY, v);
      else localStorage.removeItem(URL_KEY);
    } catch (e) {}
  }

  async function reqGet(params) {
    const qs = new URLSearchParams(params).toString();
    const res = await fetch(`${getUrl()}?${qs}`, { method: "GET", cache: "no-store", redirect: "follow" });
    const txt = await res.text();
    return JSON.parse(txt);
  }

  async function reqPost(payload) {
    const res = await fetch(getUrl(), {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(payload),
      redirect: "follow"
    });
    const txt = await res.text();
    return JSON.parse(txt);
  }

  async function pingAdmin() {
    try {
      const data = await reqGet({ action: "pingAdmin", t: Date.now() });
      statusInfo.tested = true;
      statusInfo.adminReady = !!(data && data.ok && data.adminReady);
      statusInfo.lastErr = statusInfo.adminReady ? "" : "試算表端點為舊版（僅支援排行榜，請貼上新版 Apps Script 啟用跨裝置全清/賜寶）";
      return statusInfo;
    } catch (e) {
      statusInfo.tested = true;
      statusInfo.adminReady = false;
      statusInfo.lastErr = "無法連線至雲端試算表（請檢查網路或網址）";
      return statusInfo;
    }
  }

  async function pollCommands(lordName, afterId) {
    try {
      const data = await reqGet({
        action: "pollAdmin",
        lord: (lordName || "").trim(),
        afterId: Number(afterId || 0),
        t: Date.now()
      });
      if (data && data.ok && data.adminReady && Array.isArray(data.cmds)) {
        statusInfo.tested = true;
        statusInfo.adminReady = true;
        statusInfo.lastErr = "";
        return data.cmds;
      }
      statusInfo.tested = true;
      statusInfo.adminReady = false;
      return [];
    } catch (e) {
      return [];
    }
  }

  async function pushAdminCmd(type, targetLord, payload, fromLord) {
    const data = await reqPost({
      action: "pushAdminCmd",
      pwd: "888",
      type,
      target: (targetLord || "ALL").trim() || "ALL",
      payload: payload || {},
      from: (fromLord || "開發者主公").trim()
    });
    if (!data || !data.ok || !data.adminReady) {
      throw new Error((data && data.error) || "試算表後端尚未更新為 v0.3.5 Apps Script（請點下方「複製後端腳本」貼入試算表部署新版本）");
    }
    statusInfo.tested = true;
    statusInfo.adminReady = true;
    statusInfo.lastErr = "";
    return data;
  }

  async function saveCloud(lord, pin, appVer, saveObj) {
    return await reqPost({
      action: "saveCloud",
      lord: (lord || "").trim(),
      pin: (pin || "").trim(),
      appVer: appVer || "",
      jsonData: JSON.stringify(saveObj)
    });
  }

  async function loadCloud(lord, pin) {
    return await reqGet({
      action: "loadSave",
      lord: (lord || "").trim(),
      pin: (pin || "").trim(),
      t: Date.now()
    });
  }

  async function deleteCloudSave(lord, pin) {
    return await reqPost({
      action: "deleteCloudSave",
      lord: (lord || "").trim(),
      pin: (pin || "").trim()
    });
  }

  function getStatus() { return { ...statusInfo, url: getUrl() }; }

  function resetState() {
    try { localStorage.removeItem(URL_KEY); } catch (e) {}
    statusInfo = { tested: false, adminReady: false, lastErr: "" };
  }

  function getGasScriptCode() {
    return "// 《真•犬國無雙》Google 試算表後端（支援排行榜 + Saves 雲端存檔 + AdminQueue 跨裝置全清/賜寶）\n// 部署步驟：在試算表點「擴充功能 → Apps Script」貼上覆蓋 → 點右上「部署 → 管理部署作業 → 編輯(鉛筆) → 版本選『建立新版本』 → 部署」即可！\n\nfunction _json(obj) {\n  return ContentService.createTextOutput(JSON.stringify(obj))\n    .setMimeType(ContentService.MimeType.JSON);\n}\n\nfunction _getOrCreateSheet(ss, name, headers) {\n  var sh = ss.getSheetByName(name);\n  if (!sh) {\n    sh = ss.insertSheet(name);\n    if (headers && headers.length) sh.appendRow(headers);\n  }\n  return sh;\n}\n\nfunction doGet(e) {\n  var p = (e && e.parameter) || {};\n  var action = String(p.action || \"\");\n  var ss = SpreadsheetApp.getActiveSpreadsheet();\n\n  if (action === \"pingAdmin\") {\n    _getOrCreateSheet(ss, \"AdminQueue\", [\"id\", \"ts\", \"target\", \"type\", \"payload\", \"from\"]);\n    return _json({ ok: true, adminReady: true, ver: \"v0.3.5\" });\n  }\n\n  if (action === \"pollAdmin\") {\n    var lord = String(p.lord || \"\").trim();\n    var afterId = Number(p.afterId || 0);\n    var sh = _getOrCreateSheet(ss, \"AdminQueue\", [\"id\", \"ts\", \"target\", \"type\", \"payload\", \"from\"]);\n    var vals = sh.getDataRange().getValues();\n    var cmds = [];\n    for (var i = 1; i < vals.length; i++) {\n      var id = Number(vals[i][0] || 0);\n      var target = String(vals[i][2] || \"\").trim();\n      if (id <= afterId) continue;\n      if (target === \"ALL\" || (lord && target === lord)) {\n        var payloadObj = {};\n        try { payloadObj = JSON.parse(String(vals[i][4] || \"{}\")); } catch (err) {}\n        cmds.push({\n          id: id,\n          ts: Number(vals[i][1] || 0),\n          target: target,\n          type: String(vals[i][3] || \"\"),\n          payload: payloadObj,\n          from: String(vals[i][5] || \"開發者\")\n        });\n      }\n    }\n    return _json({ ok: true, adminReady: true, cmds: cmds });\n  }\n\n  if (action === \"loadSave\") {\n    var lordName = String(p.lord || \"\").trim();\n    var pin = String(p.pin || \"\").trim();\n    var shS = _getOrCreateSheet(ss, \"Saves\", [\"lord\", \"pin\", \"updatedAt\", \"appVer\", \"jsonData\"]);\n    var rows = shS.getDataRange().getValues();\n    for (var r = 1; r < rows.length; r++) {\n      if (String(rows[r][0]).trim() === lordName && String(rows[r][1]).trim() === pin) {\n        return _json({ ok: true, updatedAt: rows[r][2], appVer: rows[r][3], jsonData: String(rows[r][4] || \"\") });\n      }\n    }\n    return _json({ ok: false, error: \"找不到對應主公名號或 PIN 碼錯誤\" });\n  }\n\n  // 預設相容原本排行榜讀取（工作表1）\n  var lb = ss.getSheets()[0];\n  var data = lb.getDataRange().getValues();\n  var list = [];\n  for (var k = 1; k < data.length; k++) {\n    list.push({\n      nick: data[k][0], stageName: data[k][1], score: data[k][2],\n      wave: data[k][3], endless: data[k][4], heroes: data[k][5],\n      grade: data[k][6], date: data[k][7]\n    });\n  }\n  return _json({ ok: true, leaderboard: list });\n}\n\nfunction doPost(e) {\n  var body = {};\n  try {\n    body = JSON.parse((e && e.postData && e.postData.contents) ? e.postData.contents : \"{}\");\n  } catch (err) {\n    return _json({ ok: false, error: \"JSON 格式錯誤\" });\n  }\n  var action = String(body.action || \"\");\n  var ss = SpreadsheetApp.getActiveSpreadsheet();\n\n  if (action === \"pushAdminCmd\") {\n    if (String(body.pwd || \"\") !== \"888\") {\n      return _json({ ok: false, error: \"開發者驗證失敗\" });\n    }\n    var sh = _getOrCreateSheet(ss, \"AdminQueue\", [\"id\", \"ts\", \"target\", \"type\", \"payload\", \"from\"]);\n    var nextId = Date.now();\n    var target = String(body.target || \"ALL\").trim() || \"ALL\";\n    sh.appendRow([\n      nextId,\n      nextId,\n      target,\n      String(body.type || \"\"),\n      JSON.stringify(body.payload || {}),\n      String(body.from || \"開發者\")\n    ]);\n    // 保留最近 120 筆指令避免試算表過大\n    if (sh.getLastRow() > 140) sh.deleteRows(2, sh.getLastRow() - 120);\n    return _json({ ok: true, adminReady: true, id: nextId, target: target });\n  }\n\n  if (action === \"saveCloud\") {\n    var lord = String(body.lord || \"\").trim();\n    var pin = String(body.pin || \"\").trim();\n    if (!lord || !pin) return _json({ ok: false, error: \"缺少主公名號或 PIN\" });\n    var shS = _getOrCreateSheet(ss, \"Saves\", [\"lord\", \"pin\", \"updatedAt\", \"appVer\", \"jsonData\"]);\n    var rows = shS.getDataRange().getValues();\n    var nowStr = new Date().toISOString();\n    for (var i = 1; i < rows.length; i++) {\n      if (String(rows[i][0]).trim() === lord) {\n        if (String(rows[i][1]).trim() !== pin) return _json({ ok: false, error: \"PIN 碼不符，無法覆寫他人的雲端存檔\" });\n        shS.getRange(i + 1, 3, 1, 3).setValues([[nowStr, String(body.appVer || \"\"), String(body.jsonData || \"\")]]);\n        return _json({ ok: true, updatedAt: nowStr });\n      }\n    }\n    shS.appendRow([lord, pin, nowStr, String(body.appVer || \"\"), String(body.jsonData || \"\")]);\n    return _json({ ok: true, updatedAt: nowStr });\n  }\n\n  if (action === \"deleteCloudSave\") {\n    var dlord = String(body.lord || \"\").trim();\n    var dpin = String(body.pin || \"\").trim();\n    var shD = ss.getSheetByName(\"Saves\");\n    if (shD) {\n      var drows = shD.getDataRange().getValues();\n      for (var j = drows.length - 1; j >= 1; j--) {\n        if (String(drows[j][0]).trim() === dlord && (!dpin || String(drows[j][1]).trim() === dpin)) {\n          shD.deleteRow(j + 1);\n        }\n      }\n    }\n    return _json({ ok: true });\n  }\n\n  // 預設相容原本排行榜寫入（工作表1）\n  var lb = ss.getSheets()[0];\n  lb.appendRow([\n    body.nick || \"\", body.stageName || \"\", body.score || 0,\n    body.wave || 0, body.endless || 0, body.heroes || \"\",\n    body.grade || \"\", new Date().toLocaleString(\"zh-TW\")\n  ]);\n  return _json({ ok: true });\n}\n";
  }

  return { getUrl, setUrl, pingAdmin, pollCommands, pushAdminCmd, saveCloud, loadCloud, deleteCloudSave, getStatus, resetState, getGasScriptCode };
})();
