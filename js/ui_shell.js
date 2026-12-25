window.SHIN_UI = (function () {
  let swReg = null;
  let updatingNow = false;

  function onTap(el, fn) {
    if (!el || !fn) return;
    let lastFire = 0;
    el.addEventListener("click", (ev) => {
      const now = Date.now();
      if (now - lastFire < 120) return;
      lastFire = now;
      fn(ev);
    });
  }

  function openModal(title, html, onBind, lockClose, preserveScroll) {
    document.getElementById("modalTitle").textContent = title;
    const body = document.getElementById("modalBody");
    const prevTop = preserveScroll ? body.scrollTop : 0;
    body.innerHTML = html;
    body.scrollTop = preserveScroll ? prevTop : 0;
    const ov = document.getElementById("modalOverlay");
    ov.dataset.locked = lockClose ? "1" : "0";
    document.getElementById("btnCloseModal").classList.toggle("hidden", !!lockClose);
    if (typeof onBind === "function") onBind(body);
    ov.classList.remove("hidden");
  }
  function closeModal(force) {
    const ov = document.getElementById("modalOverlay");
    if (!force && ov.dataset.locked === "1") return;
    ov.dataset.locked = "0";
    document.getElementById("btnCloseModal").classList.remove("hidden");
    ov.classList.add("hidden");
  }

  function toast(msg, durationMs) {
    const box = document.getElementById("toast");
    if (!box) return;
    box.classList.remove("hidden");
    const item = document.createElement("div");
    item.className = "toastItem";
    item.textContent = msg;
    item.onclick = () => item.remove();
    box.appendChild(item);
    while (box.children.length > 4) box.removeChild(box.firstChild);
    const stay = Math.max(3000, durationMs || 4200);
    setTimeout(() => {
      item.classList.add("fadeOut");
      setTimeout(() => {
        if (item.parentNode) item.parentNode.removeChild(item);
        if (!box.children.length) box.classList.add("hidden");
      }, 360);
    }, stay);
  }

  async function shareInvite(title, text, url, viaLine) {
    const fullMsg = url ? `${text}
${url}` : text;
    if (viaLine) {
      const lineUrl = "https://line.me/R/share?text=" + encodeURIComponent(fullMsg);
      window.open(lineUrl, "_blank", "noopener");
      toast("💬 已開啟 LINE 分享視窗！");
      return;
    }
    if (navigator.share) {
      try {
        await navigator.share(url ? { title, text, url } : { title, text });
        toast("📲 已開啟系統分享（可選藍牙／Quick Share／LINE）！");
        return;
      } catch (e) {
        if (e && e.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(fullMsg);
      toast("📋 瀏覽器不支援原生藍牙分享，已改為複製內容，直接貼上給朋友！");
    } catch (e) {
      toast("請手動複製房號或邀請連結分享給朋友！");
    }
  }
  function hidePopover() { const p = document.getElementById("gridPopover"); if (p) p.classList.add("hidden"); }

  // 智慧閃避定位：點棋盤上半部就停靠在下方、點下半部就停靠在上方，絕不蓋住你點的格子與怪物！
  function showPopoverSmart(stageEl, tapY, html, onBind) {
    const pop = document.getElementById("gridPopover");
    pop.innerHTML = html;
    pop.classList.remove("hidden");
    const sh = stageEl.clientHeight || 500;
    if (tapY < sh * 0.48) {
      pop.style.top = "auto";
      pop.style.bottom = "8px";
    } else {
      pop.style.bottom = "auto";
      pop.style.top = "8px";
    }
    if (typeof onBind === "function") onBind(pop);
  }

  function playStory(storyObj, onFinish) {
    if (!storyObj || !storyObj.lines || !storyObj.lines.length) { if (onFinish) onFinish(); return; }
    let idx = 0;
    const ov = document.getElementById("storyOverlay");
    const img = document.getElementById("storyImg");
    const fb = document.getElementById("storyVisualFallback");
    document.getElementById("storyChapterLabel").textContent = storyObj.title;
    img.style.display = "block"; fb.style.display = "none";
    img.onerror = () => { img.style.display = "none"; fb.style.display = "block"; };
    img.src = storyObj.img || "";

    function renderLine() {
      const l = storyObj.lines[idx];
      document.getElementById("storySpeaker").textContent = l.spk;
      document.getElementById("storyText").textContent = l.txt;
      document.getElementById("storyStepHint").textContent = `${idx + 1} / ${storyObj.lines.length}`;
      const isLast = idx >= storyObj.lines.length - 1;
      document.getElementById("btnStoryNext").textContent = isLast ? (storyObj.cta || "⚔️ 開始戰鬥！") : "下一句 ▶";
    }
    const finish = () => { ov.classList.add("hidden"); if (onFinish) onFinish(); };
    document.getElementById("btnStorySkip").onclick = finish;
    document.getElementById("btnStoryNext").onclick = () => {
      if (idx < storyObj.lines.length - 1) { idx++; renderLine(); } else finish();
    };
    renderLine();
    ov.classList.remove("hidden");
  }

  // 主畫面武將舞台：關羽固定居正中（強制使用一般比例戰甲立繪，絕不用Q版捷徑圖！），其餘 4 位隨機錯落陪襯
  function renderTitleHeroStage(factionId) {
    const stage = document.getElementById("titleHeroStage");
    if (!stage || !window.SHIN_DATA) return;
    const D = window.SHIN_DATA;
    const fac = (D.FACTIONS && factionId && D.FACTIONS[factionId]) ? D.FACTIONS[factionId] : (D.FACTIONS ? D.FACTIONS.shu : { id: "shu", name: "蜀漢", seal: "蜀", leader: "guanyu" });
    const centerHero = D.heroes.find(h => h.id === fac.leader) || D.heroes.find(h => h.id === "guanyu") || D.heroes[0];
    const sameFacPool = D.heroes.filter(h => h.id !== centerHero.id && h.hasArt && (h.faction === fac.id || h.faction === "neutral"));
    const others = sameFacPool.length >= 4 ? [...sameFacPool] : D.heroes.filter(h => h.id !== centerHero.id && h.hasArt);
    for (let i = others.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [others[i], others[j]] = [others[j], others[i]];
    }
    const picked = others.slice(0, 4);
    stage.innerHTML = `
      <div class="titleGodRays"></div>
      <div class="titleWatermarkSeal">${fac.seal || "犬"}</div>
      <div class="titleMoonAura"></div>
      <div class="titleHeroGlow"></div>
    `;

    function makeHeroNode(h, posClass, isCenter) {
      const wrap = document.createElement("div");
      wrap.className = `tHeroSlot ${posClass}` + (isCenter ? " isCenter" : "");
      const elDef = D.ELEMENTS[h.elem] || D.ELEMENTS.wind;
      const srcs = [h.imgBattle, h.imgCasual, h.imgDemon].filter(Boolean);
      const img = document.createElement("img");
      img.alt = h.fullName;
      let tryIdx = 0;

      const showMedalFallback = () => {
        wrap.innerHTML = `
          <div class="tHeroMedal" style="background:radial-gradient(circle at 35% 30%, ${h.color}, #181c19)">
            <span class="ear l" style="background:${h.color}"></span>
            <span class="ear r" style="background:${h.color}"></span>
            <span class="mIco">${elDef.ico}</span>
            <b>${h.name}</b>
          </div>
        `;
      };

      const tryNext = () => {
        if (tryIdx >= srcs.length) { showMedalFallback(); return; }
        img.src = srcs[tryIdx++];
      };
      img.onerror = tryNext;
      wrap.appendChild(img);
      tryNext();
      return wrap;
    }

    const slots = ["pos-0", "pos-1", "pos-2", "pos-3"];
    picked.forEach((h, idx) => stage.appendChild(makeHeroNode(h, slots[idx], false)));
    stage.appendChild(makeHeroNode(centerHero, "pos-center", true));
  }

  async function performAutoUpdate(targetVer) {
    if (updatingNow) return;
    const guardKey = "shindog_auto_upd_ver";
    try {
      if (targetVer && sessionStorage.getItem(guardKey) === targetVer) return;
      if (targetVer) sessionStorage.setItem(guardKey, targetVer);
    } catch (e) {}
    updatingNow = true;
    toast(`🆕 偵測到新版本 ${targetVer || ""}，自動更新中...`);
    try {
      if (swReg && swReg.waiting) swReg.waiting.postMessage({ type: "SKIP_WAITING" });
      if ("caches" in window) {
        const ks = await caches.keys();
        await Promise.all(ks.map(k => caches.delete(k)));
      }
    } catch (e) {}
    setTimeout(() => location.reload(), 450);
  }

  function initPwaAndAutoUpdate() {
    window.addEventListener("appinstalled", () => { toast("✅ 已安裝《真•犬國無雙》到桌面！"); });
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("./sw.js").then((reg) => {
        swReg = reg;
        if (reg.waiting && navigator.serviceWorker.controller) performAutoUpdate("sw-" + Date.now());
        reg.addEventListener("updatefound", () => {
          const nw = reg.installing;
          if (!nw) return;
          nw.addEventListener("statechange", () => {
            if (nw.state === "installed" && navigator.serviceWorker.controller) performAutoUpdate("sw-new");
          });
        });
      }).catch(() => {});
    }
    checkVersionOnline(true);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) checkVersionOnline(true); });
  }

  async function checkVersionOnline(silent) {
    try {
      const res = await fetch(`./version.json?t=${Date.now()}`, { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      const cur = window.SHIN_DATA.version;
      if (data && data.version && data.version !== cur) performAutoUpdate(data.version);
      else if (!silent) toast(`✅ 目前已是最新版本 ${cur}`);
      if (swReg) swReg.update().catch(() => {});
    } catch (e) {
      if (!silent) toast("目前為離線模式或本機預覽");
    }
  }

  function startTitleParticles(isPausedFn) {
    const cv = document.getElementById("titleBgCanvas");
    if (!cv) return;
    const ctx = cv.getContext("2d");
    const petals = Array.from({ length: 20 }, () => ({
      x: Math.random(), y: Math.random(),
      vx: (Math.random() - 0.35) * 0.0004, vy: 0.0005 + Math.random() * 0.0008,
      r: 3 + Math.random() * 4, a: 0.24 + Math.random() * 0.4, rot: Math.random() * 6
    }));
    function tick() {
      const ts = document.getElementById("titleScreen");
      if (!ts.classList.contains("hidden") && !(isPausedFn && isPausedFn())) {
        const w = cv.width = ts.clientWidth || 400, h = cv.height = ts.clientHeight || 700;
        const g = ctx.createLinearGradient(0, 0, w, h);
        g.addColorStop(0, "#121c17"); g.addColorStop(0.55, "#1f1b15"); g.addColorStop(1, "#12100e");
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
        for (const p of petals) {
          p.x = (p.x + p.vx + 1) % 1; p.y = (p.y + p.vy) % 1; p.rot += 0.02;
          ctx.save(); ctx.translate(p.x * w, p.y * h); ctx.rotate(p.rot);
          ctx.fillStyle = `rgba(255, 196, 210, ${p.a})`;
          ctx.beginPath(); ctx.ellipse(0, 0, p.r * 1.6, p.r * 0.8, 0, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        }
      }
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  return { onTap, openModal, closeModal, toast, shareInvite, showPopoverSmart, hidePopover, playStory, renderTitleHeroStage, initPwaAndAutoUpdate, checkVersionOnline, startTitleParticles };
})();
