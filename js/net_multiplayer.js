window.SHIN_NET = (function () {
  const ROOM_PREFIX = "shindog-v45-room-";
  const ALLOWED_TYPES = new Set(["hello", "snap", "wave_start", "pvp_monster", "coop_gold", "emote", "defeat", "victory", "ping", "pong", "bye"]);

  let peer = null;
  let conn = null;
  let bc = null;
  let selfTabId = "tab_" + Math.random().toString(36).slice(2, 9);
  let hbTimer = null;
  let lastRxTs = 0;
  let lastActionRxTs = { pvp_monster: 0, coop_gold: 0 };

  let state = {
    connected: false,
    transport: "none", // "webrtc" | "local" | "none"
    isHost: false,
    roomCode: "",
    mode: "solo",
    peerName: "",
    peerFaction: "shu",
    peerStageIdx: 0,
    peerDiffId: "novice",
    peerDrums: null,
    rttMs: 0,
    loadingSdk: false
  };
  let metrics = { txCount: 0, rxCount: 0, droppedCount: 0, lastErr: "" };
  let handlers = {
    onStatus: null,
    onConnected: null,
    onMessage: null,
    onDisconnect: null,
    onPing: null
  };

  function setHandlers(h) {
    handlers = Object.assign(handlers, h || {});
  }

  function loadPeerJsSdk() {
    if (window.Peer) return Promise.resolve(window.Peer);
    if (state.loadingSdk && loadPeerJsSdk._p) return loadPeerJsSdk._p;
    state.loadingSdk = true;
    loadPeerJsSdk._p = new Promise((resolve, reject) => {
      const urls = [
        "https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js",
        "https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js"
      ];
      let idx = 0;
      function tryNext() {
        if (idx >= urls.length) {
          state.loadingSdk = false;
          reject(new Error("無法載入連線模組（請確認手機網路連線）"));
          return;
        }
        const s = document.createElement("script");
        s.src = urls[idx++];
        s.async = true;
        s.onload = () => { state.loadingSdk = false; if (window.Peer) resolve(window.Peer); else tryNext(); };
        s.onerror = () => { s.remove(); tryNext(); };
        document.head.appendChild(s);
      }
      tryNext();
    });
    return loadPeerJsSdk._p;
  }

  function peerConfig() {
    return {
      debug: 0,
      config: {
        iceServers: [
          { urls: "stun:stun.l.google.com:19302" },
          { urls: "stun:stun1.l.google.com:19302" },
          { urls: "stun:stun.cloudflare.com:3478" },
          { urls: "stun:stun.stunprotocol.org:3478" }
        ]
      }
    };
  }

  function emitStatus(msg, isErr) {
    if (isErr) metrics.lastErr = msg;
    if (typeof handlers.onStatus === "function") handlers.onStatus(msg, !!isErr);
  }

  // 嚴格封包驗證與限流：防止惡意改包、洗錢、W0 偷襲或連點洪水！
  function validateIncomingMsg(msg, nowMs) {
    if (!msg || typeof msg !== "object" || !ALLOWED_TYPES.has(msg.type)) {
      metrics.droppedCount++;
      return null;
    }
    const now = nowMs != null ? nowMs : Date.now();
    if (msg.type === "coop_gold") {
      const rawAmt = Number(msg.amt);
      if (!Number.isFinite(rawAmt) || rawAmt <= 0) { metrics.droppedCount++; return null; }
      if (now - lastActionRxTs.coop_gold < 1800) { metrics.droppedCount++; return null; }
      lastActionRxTs.coop_gold = now;
      return { type: "coop_gold", amt: Math.max(10, Math.min(50, Math.round(rawAmt))) };
    }
    if (msg.type === "pvp_monster") {
      if (now - lastActionRxTs.pvp_monster < 1800) { metrics.droppedCount++; return null; }
      lastActionRxTs.pvp_monster = now;
      const validElems = ["fire", "ice", "wind", "earth", "thunder"];
      const elem = validElems.includes(msg.elem) ? msg.elem : "earth";
      return { type: "pvp_monster", elem, wave: Math.max(1, Math.min(20, Number(msg.wave) || 1)) };
    }
    if (msg.type === "wave_start") {
      const w = Number(msg.wave);
      if (!Number.isInteger(w) || w < 1 || w > 20) { metrics.droppedCount++; return null; }
      return { type: "wave_start", wave: w };
    }
    if (msg.type === "emote") {
      return { type: "emote", text: String(msg.text || "衝啊！").slice(0, 36) };
    }
    return msg;
  }

  function stopHeartbeat() {
    if (hbTimer) { clearInterval(hbTimer); hbTimer = null; }
  }

  function startHeartbeat() {
    stopHeartbeat();
    lastRxTs = Date.now();
    hbTimer = setInterval(() => {
      if (!state.connected) { stopHeartbeat(); return; }
      const silence = Date.now() - lastRxTs;
      if (silence > 11000) {
        disconnect(false, "偵測到對方連線逾時（已自動切回 AI 接管）");
        return;
      }
      send({ type: "ping", ts: Date.now() });
    }, 2500);
  }

  function disconnect(silent, customReason) {
    stopHeartbeat();
    const wasConn = state.connected;
    if (wasConn && !silent) {
      try { send({ type: "bye" }); } catch (e) {}
    }
    try { if (conn) conn.close(); } catch (e) {}
    try { if (peer) peer.destroy(); } catch (e) {}
    try { if (bc) bc.close(); } catch (e) {}
    conn = null; peer = null; bc = null;
    state.connected = false; state.transport = "none";
    state.isHost = false; state.roomCode = "";
    state.peerName = ""; state.rttMs = 0; state.peerDrums = null;
    lastActionRxTs.pvp_monster = 0; lastActionRxTs.coop_gold = 0;
    if (!silent && wasConn && typeof handlers.onDisconnect === "function") {
      handlers.onDisconnect(customReason || "已中斷好友連線（切回 AI 接管）");
    }
  }

  function handleIncomingPayload(raw, myInfo) {
    lastRxTs = Date.now();
    metrics.rxCount++;
    const msg = validateIncomingMsg(raw);
    if (!msg) return;

    if (msg.type === "ping") {
      send({ type: "pong", ts: msg.ts });
      return;
    }
    if (msg.type === "pong") {
      state.rttMs = Math.max(1, Math.min(9999, Date.now() - (Number(msg.ts) || Date.now())));
      if (typeof handlers.onPing === "function") handlers.onPing(state.rttMs, state.transport);
      return;
    }
    if (msg.type === "bye") {
      disconnect(false, "好友已主動離開房間（已自動切回 AI 接管）");
      return;
    }
    if (msg.type === "hello") {
      state.peerName = String(msg.name || "好友主公").slice(0, 16);
      state.peerFaction = msg.faction || "shu";
      state.peerStageIdx = Number(msg.stageIdx) || 0;
      state.peerDiffId = msg.diffId || "novice";
      state.peerDrums = Array.isArray(msg.drumTiles) ? msg.drumTiles : null;
      if (typeof handlers.onConnected === "function") {
        handlers.onConnected({
          peerName: state.peerName,
          peerFaction: state.peerFaction,
          mode: state.isHost ? state.mode : (msg.mode || state.mode),
          stageIdx: state.isHost ? (myInfo.stageIdx || 0) : state.peerStageIdx,
          diffId: state.isHost ? (myInfo.diffId || "novice") : state.peerDiffId,
          drumTiles: state.isHost ? (myInfo.drumTiles || null) : state.peerDrums,
          isHost: state.isHost,
          transport: state.transport
        });
      }
      return;
    }
    if (typeof handlers.onMessage === "function") handlers.onMessage(msg);
  }

  function sendHello(myInfo) {
    send({
      type: "hello",
      name: myInfo.name || "主公",
      faction: myInfo.faction || "shu",
      mode: state.mode,
      stageIdx: myInfo.stageIdx || 0,
      diffId: myInfo.diffId || "novice",
      drumTiles: Array.isArray(myInfo.drumTiles) ? myInfo.drumTiles : null,
      isHost: state.isHost
    });
  }

  function wireConn(c, myInfo) {
    conn = c;
    c.on("open", () => {
      state.connected = true;
      state.transport = "webrtc";
      startHeartbeat();
      sendHello(myInfo);
      emitStatus("✅ 跨機連線建立成功！正在同步章節與戰場...");
    });
    c.on("data", (msg) => handleIncomingPayload(msg, myInfo));
    c.on("close", () => {
      if (state.connected) disconnect(false, "好友已離開房間（已自動切回 AI 接管）");
    });
    c.on("error", () => {
      emitStatus("⚠️ 連線通道發生錯誤", true);
    });
  }

  async function hostRoom(mode, myInfo) {
    disconnect(true);
    state.mode = mode;
    state.isHost = true;
    emitStatus("🌐 正在連線配對伺服器並建立房間...");
    const PeerCtor = await loadPeerJsSdk();
    const code = String(Math.floor(1000 + Math.random() * 9000));
    state.roomCode = code;
    return new Promise((resolve, reject) => {
      let settled = false;
      const p = new PeerCtor(ROOM_PREFIX + code, peerConfig());
      peer = p;
      const timer = setTimeout(() => {
        if (!settled) { settled = true; disconnect(true); reject(new Error("建立房間逾時，請稍後再試")); }
      }, 12000);
      p.on("open", () => {
        clearTimeout(timer);
        if (!settled) {
          settled = true;
          emitStatus(`🏠 跨機房間 #${code} 已開啟！等待好友加入...`);
          resolve(code);
        }
      });
      p.on("connection", (incoming) => {
        if (conn && state.connected) { incoming.close(); return; }
        wireConn(incoming, myInfo);
      });
      p.on("error", (err) => {
        clearTimeout(timer);
        const msg = (err && err.type === "unavailable-id") ? "房號剛好衝突，請再點一次建立" : ("連線失敗：" + (err && err.message ? err.message : "網路受限"));
        emitStatus("⚠️ " + msg, true);
        if (!settled) { settled = true; reject(new Error(msg)); }
      });
    });
  }

  async function joinRoom(rawCode, mode, myInfo) {
    const code = String(rawCode || "").replace(/\D/g, "").slice(0, 6);
    if (code.length < 4) throw new Error("請輸入 4 碼數字房號！");
    disconnect(true);
    state.mode = mode;
    state.isHost = false;
    state.roomCode = code;
    emitStatus(`🔗 正在連線至房間 #${code}...`);
    const PeerCtor = await loadPeerJsSdk();
    return new Promise((resolve, reject) => {
      let settled = false;
      const guestId = ROOM_PREFIX + "g-" + Math.random().toString(36).slice(2, 9);
      const p = new PeerCtor(guestId, peerConfig());
      peer = p;
      const timer = setTimeout(() => {
        if (!settled) { settled = true; disconnect(true); reject(new Error("找不到該房號或房主尚未開房（連線逾時）")); }
      }, 13000);
      p.on("open", () => {
        const c = p.connect(ROOM_PREFIX + code, { reliable: true });
        wireConn(c, myInfo);
        c.on("open", () => {
          clearTimeout(timer);
          if (!settled) { settled = true; resolve(code); }
        });
        c.on("error", () => {
          clearTimeout(timer);
          if (!settled) { settled = true; reject(new Error("無法連接房主（可能被公司防火牆或對稱型 NAT 阻擋）")); }
        });
      });
      p.on("error", (err) => {
        clearTimeout(timer);
        const msg = (err && err.type === "peer-unavailable") ? `找不到房間 #${code}，請確認房號是否正確` : ("連線錯誤：" + (err && err.message ? err.message : "網路異常"));
        emitStatus("⚠️ " + msg, true);
        if (!settled) { settled = true; reject(new Error(msg)); }
      });
    });
  }

  // 🖥️ 同機雙開極速測試通道（BroadcastChannel：開兩個分頁 0ms 零延遲互測 Co-op / PK！）
  function hostLocalTab(mode, myInfo) {
    if (typeof BroadcastChannel === "undefined") throw new Error("此瀏覽器不支援同機分頁通道，請使用跨機 4 碼連線");
    disconnect(true);
    state.mode = mode;
    state.isHost = true;
    state.transport = "local";
    const code = "LOCAL";
    state.roomCode = code;
    bc = new BroadcastChannel("shindog_local_" + mode);
    bc.onmessage = (ev) => {
      const d = ev && ev.data;
      if (!d || d._from === selfTabId) return;
      if (d._joinReq) {
        state.connected = true;
        startHeartbeat();
        sendHello(myInfo);
        return;
      }
      handleIncomingPayload(d.payload, myInfo);
    };
    emitStatus(`🖥️ 同機雙開房已開啟！請再多開一個遊戲分頁點「加入同機雙開」即刻對戰！`);
    return code;
  }

  function joinLocalTab(mode, myInfo) {
    if (typeof BroadcastChannel === "undefined") throw new Error("此瀏覽器不支援同機分頁通道");
    disconnect(true);
    state.mode = mode;
    state.isHost = false;
    state.transport = "local";
    state.roomCode = "LOCAL";
    bc = new BroadcastChannel("shindog_local_" + mode);
    let gotHello = false;
    bc.onmessage = (ev) => {
      const d = ev && ev.data;
      if (!d || d._from === selfTabId) return;
      if (d.payload && d.payload.type === "hello") {
        gotHello = true;
        state.connected = true;
        startHeartbeat();
        sendHello(myInfo);
      }
      handleIncomingPayload(d.payload, myInfo);
    };
    bc.postMessage({ _from: selfTabId, _joinReq: true });
    emitStatus("🖥️ 正在搜尋同瀏覽器的另一個分頁房主...");
    setTimeout(() => {
      if (!gotHello && state.transport === "local" && !state.connected) {
        emitStatus("⚠️ 找不到同機房主分頁：請先在另一個分頁點「建立同機雙開房」", true);
      }
    }, 2500);
    return "LOCAL";
  }

  function send(payload) {
    if (!payload || typeof payload !== "object") return false;
    if (state.transport === "local" && bc) {
      try { bc.postMessage({ _from: selfTabId, payload }); metrics.txCount++; return true; } catch (e) { return false; }
    }
    if (conn && state.connected) {
      try { conn.send(payload); metrics.txCount++; return true; } catch (e) { return false; }
    }
    return false;
  }

  function getState() { return { ...state }; }
  function getMetrics() { return { ...metrics, rttMs: state.rttMs, transport: state.transport, connected: state.connected }; }
  function isOnline() { return !!(state.connected && (conn || bc)); }

  function parseInviteFromUrl(testSearch) {
    try {
      const qs = new URLSearchParams(testSearch != null ? testSearch : location.search);
      const room = (qs.get("room") || "").replace(/\D/g, "");
      const mode = qs.get("mode") === "pvp" ? "pvp" : (qs.get("mode") === "coop" ? "coop" : "");
      if (room.length >= 4 && mode) return { room, mode };
    } catch (e) {}
    return null;
  }

  function buildInviteUrl(code, mode) {
    try {
      const base = location.origin + location.pathname;
      return `${base}?room=${encodeURIComponent(code)}&mode=${encodeURIComponent(mode)}`;
    } catch (e) {
      return code;
    }
  }

  return {
    setHandlers, hostRoom, joinRoom, hostLocalTab, joinLocalTab,
    send, disconnect, getState, getMetrics, isOnline,
    parseInviteFromUrl, buildInviteUrl, validateIncomingMsg
  };
})();
