window.SHIN_UI = (function () {
  let swReg = null;

  // 根治 iOS Safari 點按鈕需要點好幾次的問題：統一使用防連擊快觸綁定
  function onTap(el, fn) {
    if (!el || !fn) return;
    let lastFire = 0;
    const fire = (ev) => {
      const now = Date.now();
      if (now - lastFire < 260) return;
      lastFire = now;
      fn(ev);
    };
    el.addEventListener("pointerup", (ev) => {
      if (ev.pointerType === "touch" || ev.pointerType === "pen") {
        ev.preventDefault();
        fire(ev);
      }
    }, { passive: false });
    el.addEventListener("click", (ev) => fire(ev));
  }

  function openModal(title, html, onBind) {
    document.getElementById("modalTitle").textContent = title;
    const body = document.getElementById("modalBody");
    body.innerHTML = html;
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

  // 保留標準 Chrome 原生安裝能力（不攔截 beforeinstallprompt，讓瀏覽器自動出現原生下載／安裝圖示）+ 自動檢查更新
  function initPwaAndAutoUpdate() {
    window.addEventListener("appinstalled", () => {
      toast("✅ 已安裝《真•犬國無雙》到桌面！");
    });

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("./sw.js").then((reg) => {
        swReg = reg;
        reg.addEventListener("updatefound", () => {
          const nw = reg.installing;
          if (!nw) return;
          nw.addEventListener("statechange", () => {
            if (nw.state === "installed" && navigator.serviceWorker.controller) {
              showUpdateBanner("🆕 發現新版本核心，點立即套用！");
            }
          });
        });
      }).catch(() => {});
    }

    onTap(document.getElementById("btnApplyUpdate"), async () => {
      try {
        if (swReg && swReg.waiting) swReg.waiting.postMessage({ type: "SKIP_WAITING" });
        if ("caches" in window) {
          const ks = await caches.keys();
          await Promise.all(ks.map(k => caches.delete(k)));
        }
      } catch (e) {}
      location.reload();
    });

    checkVersionOnline(true);
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) checkVersionOnline(true);
    });
  }

  function showUpdateBanner(msg) {
    document.getElementById("updateBannerTxt").textContent = msg;
    document.getElementById("updateBanner").classList.remove("hidden");
  }

  async function checkVersionOnline(silent) {
    try {
      const res = await fetch(`./version.json?t=${Date.now()}`, { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      const cur = window.SHIN_DATA.version;
      if (data && data.version && data.version !== cur) {
        showUpdateBanner(`🆕 發現新版本 ${data.version}（目前 ${cur}）`);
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

  return { onTap, openModal, closeModal, toast, showPopoverAt, hidePopover, playStory, initPwaAndAutoUpdate, checkVersionOnline, startTitleParticles };
})();
