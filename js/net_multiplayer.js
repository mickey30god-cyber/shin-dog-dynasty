window.SHIN_NET = (function () {
  const ROOM_PREFIX = "shindog-v33-room-";
  let peer = null;
  let conn = null;
  let state = {
    connected: false,
    isHost: false,
    roomCode: "",
    mode: "solo",
    peerName: "",
    peerFaction: "shu",
    peerStageIdx: 0,
    peerDiffId: "novice",
    loadingSdk: false
  };
  let handlers = {
    onStatus: null,
    onConnected: null,
    onMessage: null,
    onDisconnect: null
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
          { urls: "stun:stun.cloudflare.com:3478" }
        ]
      }
    };
  }

  function emitStatus(msg, isErr) {
    if (typeof handlers.onStatus === "function") handlers.onStatus(msg, !!isErr);
  }

  function disconnect(silent) {
    try { if (conn) conn.close(); } catch (e) {}
    try { if (peer) peer.destroy(); } catch (e) {}
    const wasConn = state.connected;
    conn = null; peer = null;
    state.connected = false; state.isHost = false; state.roomCode = "";
    state.peerName = "";
    if (!silent && wasConn && typeof handlers.onDisconnect === "function") {
      handlers.onDisconnect("已中斷好友連線");
    }
  }

  function wireConn(c, myInfo) {
    conn = c;
    c.on("open", () => {
      state.connected = true;
      send({
        type: "hello",
        name: myInfo.name || "主公",
        faction: myInfo.faction || "shu",
        mode: state.mode,
        stageIdx: myInfo.stageIdx || 0,
        diffId: myInfo.diffId || "novice",
        isHost: state.isHost
      });
      emitStatus("✅ 連線建立成功！正在同步戰場...");
    });
    c.on("data", (msg) => {
      if (!msg || typeof msg !== "object") return;
      if (msg.type === "hello") {
        state.peerName = msg.name || "好友主公";
        state.peerFaction = msg.faction || "shu";
        state.peerStageIdx = msg.stageIdx || 0;
        state.peerDiffId = msg.diffId || "novice";
        if (typeof handlers.onConnected === "function") {
          handlers.onConnected({
            peerName: state.peerName,
            peerFaction: state.peerFaction,
            mode: state.isHost ? state.mode : (msg.mode || state.mode),
            stageIdx: state.isHost ? (myInfo.stageIdx || 0) : state.peerStageIdx,
            diffId: state.isHost ? (myInfo.diffId || "novice") : state.peerDiffId,
            isHost: state.isHost
          });
        }
        return;
      }
      if (typeof handlers.onMessage === "function") handlers.onMessage(msg);
    });
    c.on("close", () => {
      const was = state.connected;
      state.connected = false;
      conn = null;
      if (was && typeof handlers.onDisconnect === "function") {
        handlers.onDisconnect("好友已離開房間（已自動切回 AI 接管）");
      }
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
          emitStatus(`🏠 房間 #${code} 已開啟！等待好友加入...`);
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
          if (!settled) { settled = true; reject(new Error("無法連接房主（可能被防火牆阻擋）")); }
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

  function send(payload) {
    if (conn && state.connected) {
      try { conn.send(payload); return true; } catch (e) { return false; }
    }
    return false;
  }

  function getState() { return { ...state }; }
  function isOnline() { return !!(conn && state.connected); }

  function parseInviteFromUrl() {
    try {
      const qs = new URLSearchParams(location.search);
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

  return { setHandlers, hostRoom, joinRoom, send, disconnect, getState, isOnline, parseInviteFromUrl, buildInviteUrl };
})();
