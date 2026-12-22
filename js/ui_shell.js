window.SHIN_UI = (function () {
  function openModal(title, html, onBind) {
    document.getElementById("modalTitle").textContent = title;
    const body = document.getElementById("modalBody");
    body.innerHTML = html;
    if (typeof onBind === "function") onBind(body);
    document.getElementById("modalOverlay").classList.remove("hidden");
  }
  function closeModal() {
    document.getElementById("modalOverlay").classList.add("hidden");
  }
  function toast(msg) {
    const el = document.getElementById("toast");
    el.textContent = msg;
    el.classList.remove("hidden");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.add("hidden"), 2000);
  }
  function hidePopover() {
    const p = document.getElementById("gridPopover");
    if (p) p.classList.add("hidden");
  }
  function showPopoverAt(stageEl, px, py, html, onBind) {
    const pop = document.getElementById("gridPopover");
    pop.innerHTML = html;
    pop.classList.remove("hidden");
    const sw = stageEl.clientWidth, sh = stageEl.clientHeight;
    const pw = pop.offsetWidth || 280, ph = pop.offsetHeight || 190;
    const left = Math.max(6, Math.min(sw - pw - 6, px - pw / 2));
    let top = py - ph - 12;
    if (top < 6) top = Math.min(sh - ph - 6, py + 18);
    pop.style.left = left + "px";
    pop.style.top = Math.max(6, top) + "px";
    if (typeof onBind === "function") onBind(pop);
  }

  // 主畫面微飄水墨桃花瓣動畫
  function startTitleParticles() {
    const cv = document.getElementById("titleBgCanvas");
    if (!cv) return;
    const ctx = cv.getContext("2d");
    const petals = Array.from({ length: 28 }, () => ({
      x: Math.random(), y: Math.random(),
      vx: (Math.random() - 0.35) * 0.0005, vy: 0.0006 + Math.random() * 0.0009,
      r: 3 + Math.random() * 4.5, a: 0.25 + Math.random() * 0.45, rot: Math.random() * 6
    }));
    function tick() {
      const ts = document.getElementById("titleScreen");
      if (!ts.classList.contains("hidden")) {
        const w = cv.width = ts.clientWidth || 400;
        const h = cv.height = ts.clientHeight || 700;
        const g = ctx.createLinearGradient(0, 0, w, h);
        g.addColorStop(0, "#121c17"); g.addColorStop(0.55, "#1f1b15"); g.addColorStop(1, "#12100e");
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
        for (const p of petals) {
          p.x = (p.x + p.vx + 1) % 1; p.y = (p.y + p.vy) % 1; p.rot += 0.02;
          ctx.save();
          ctx.translate(p.x * w, p.y * h); ctx.rotate(p.rot);
          ctx.fillStyle = `rgba(255, 196, 210, ${p.a})`;
          ctx.beginPath(); ctx.ellipse(0, 0, p.r * 1.6, p.r * 0.8, 0, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        }
      }
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  return { openModal, closeModal, toast, showPopoverAt, hidePopover, startTitleParticles };
})();
