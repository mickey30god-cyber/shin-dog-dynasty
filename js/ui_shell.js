window.SHIN_UI = (function () {
  let swReg = null;
  let updatingNow = false;

  // 跨平台穩定點擊綁定（Android Chrome / iOS Safari / 桌機）
  // 配合 CSS touch-action: manipulation，徹底根治滑動彈窗內 pointerup 吃點擊與輸入框失焦問題！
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

  function openModal(title, html, onBind) {
    document.getElementById("modalTitle").textContent = title;
    const body = document.getElementById("modalBody");
    body.innerHTML = html;
    body.scrollTop = 0;
    if (typeof onBind === "function") onBind(body);
    document.getElementById("modalOverlay").classList.remove("hidden");
  }
  function closeModal() { document.getElementById("modalOverlay").classList.add("hidden"); }

  function toast(msg) {
    const el = document.getElementById("toast");
    el.textContent = msg; el.classList.remove("hidden");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.add("hidden"), 2200);
  }
  function hidePopover() { const p = document.getElementById("gridPopover"); if (p) p.classList.add("hidden"); }
  function showPopoverAt(stageEl, px, py, html, onBind) {
    const pop = document.getElementById("gridPopover");
    pop.innerHTML = html; pop.classList.remove("hidden");
    const sw = stageEl.clientWidth, sh = stageEl.clientHeight;
    const pw = pop.offsetWidth || 300, ph = pop.offsetHeight || 220;
    const left = Math.max(6, Math.min(sw - pw - 6, px - pw / 2));
    let top = py - ph - 10;
    if (top < 6) top = Math.min(sh - ph - 6, py + 16);
    pop.style.left = left + "px"; pop.style.top = Math.max(6, top) + "px";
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

  // 主畫面武將舞台：關羽固定居正中主角位，其餘 4 位隨機挑選、錯落散布不站一排！
  function renderTitleHeroStage() {
    const stage = document.getElementById("titleHeroStage");
    if (!stage || !window.SHIN_DATA) return;
    const D = window.SHIN_DATA;
    const guanyu = D.heroes.find(h => h.id === "guanyu") || D.heroes[0];
    const others = D.heroes.filter(h => h.id !== guanyu.id);
    // 隨機洗牌挑 4 位陪襯武將
    for (let i = others.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [others[i], others[j]] = [others[j], others[i]];
    }
    const picked = others.slice(0, 4);

    stage.innerHTML = `<div class="titleHeroGlow"></div>`;

    function makeHeroNode(h, posClass, isCenter) {
      const wrap = document.createElement("div");
      wrap.className = `tHeroSlot ${posClass}` + (isCenter ? " isCenter" : "");
      const elDef = D.ELEMENTS[h.elem] || D.ELEMENTS.wind;

      // 依序嘗試戰甲 → 便服 → 魔化 → (關羽保底用Q版犬關羽圖示，其他用精緻犬將徽章)
      const srcs = [h.imgBattle, h.imgCasual, h.imgDemon].filter(Boolean);
      if (isCenter) srcs.push("icons/icon-192.png");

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
        const s = srcs[tryIdx++];
        if (s === "icons/icon-192.png") img.classList.add("roundFallback");
        img.src = s;
      };
      img.onerror = tryNext;
      wrap.appendChild(img);
      tryNext();
      return wrap;
    }

    picked.forEach((h, idx) => stage.appendChild(makeHeroNode(h, `pos-${idx}`, false)));
    stage.appendChild(makeHeroNode(guanyu, "pos-center", true));
  }

  // 全自動熱更新（偵測到新版本直接清快取並重整，完全免手動按確認！）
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
    window.addEventListener("appinstalled", () => {
      toast("✅ 已安裝《真•犬國無雙》到桌面！");
    });

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("./sw.js").then((reg) => {
        swReg = reg;
        if (reg.waiting && navigator.serviceWorker.controller) {
          performAutoUpdate("sw-" + Date.now());
        }
        reg.addEventListener("updatefound", () => {
          const nw = reg.installing;
          if (!nw) return;
          nw.addEventListener("statechange", () => {
            if (nw.state === "installed" && navigator.serviceWorker.controller) {
              performAutoUpdate("sw-new");
            }
          });
        });
      }).catch(() => {});
    }

    checkVersionOnline(true);
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) checkVersionOnline(true);
    });
  }

  async function checkVersionOnline(silent) {
    try {
      const res = await fetch(`./version.json?t=${Date.now()}`, { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      const cur = window.SHIN_DATA.version;
      if (data && data.version && data.version !== cur) {
        performAutoUpdate(data.version);
      } else if (!silent) {
        toast(`✅ 目前已是最新版本 ${cur}`);
      }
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

  return { onTap, openModal, closeModal, toast, showPopoverAt, hidePopover, playStory, renderTitleHeroStage, initPwaAndAutoUpdate, checkVersionOnline, startTitleParticles };
})();
