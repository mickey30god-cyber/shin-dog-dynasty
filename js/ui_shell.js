window.SHIN_UI = (function () {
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
    toast._t = setTimeout(() => el.classList.add("hidden"), 2100);
  }
  function hidePopover() { const p = document.getElementById("gridPopover"); if (p) p.classList.add("hidden"); }
  function showPopoverAt(stageEl, px, py, html, onBind) {
    const pop = document.getElementById("gridPopover");
    pop.innerHTML = html; pop.classList.remove("hidden");
    const sw = stageEl.clientWidth, sh = stageEl.clientHeight;
    const pw = pop.offsetWidth || 290, ph = pop.offsetHeight || 200;
    const left = Math.max(6, Math.min(sw - pw - 6, px - pw / 2));
    let top = py - ph - 10;
    if (top < 36) top = Math.min(sh - ph - 6, py + 16);
    pop.style.left = left + "px"; pop.style.top = Math.max(36, top) + "px";
    if (typeof onBind === "function") onBind(pop);
  }

  // 劇情過場（導向開戰或回村）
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

  function startTitleParticles(isPausedFn) {
    const cv = document.getElementById("titleBgCanvas");
    if (!cv) return;
    const ctx = cv.getContext("2d");
    const petals = Array.from({ length: 22 }, () => ({
      x: Math.random(), y: Math.random(),
      vx: (Math.random() - 0.35) * 0.0004, vy: 0.0005 + Math.random() * 0.0008,
      r: 3 + Math.random() * 4, a: 0.25 + Math.random() * 0.4, rot: Math.random() * 6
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

  return { openModal, closeModal, toast, showPopoverAt, hidePopover, playStory, startTitleParticles };
})();
