/* 真•犬國無雙 v0.1.1 — 跨平台 UI 介面與主畫面管理模組 */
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
  function enterGame(viewName) {
    document.getElementById("titleScreen").classList.add("hidden");
    document.getElementById("gameShell").classList.remove("hidden");
    switchView(viewName || "march");
  }
  function backToTitle() {
    document.getElementById("gameShell").classList.add("hidden");
    document.getElementById("titleScreen").classList.remove("hidden");
  }
  function switchView(viewName) {
    document.querySelectorAll(".tabBtn, .mNavBtn").forEach(b => {
      b.classList.toggle("active", b.dataset.view === viewName);
    });
    document.querySelectorAll(".viewPanel").forEach(p => {
      p.classList.toggle("active", p.id === "view" + viewName[0].toUpperCase() + viewName.slice(1));
    });
    if (typeof window.SHIN_ON_VIEW_CHANGE === "function") window.SHIN_ON_VIEW_CHANGE(viewName);
  }
  function bindShell() {
    document.getElementById("btnTitleMarch").onclick = () => enterGame("march");
    document.getElementById("btnTitleVillage").onclick = () => enterGame("village");
    document.getElementById("btnBackTitle").onclick = backToTitle;
    document.getElementById("btnCloseModal").onclick = closeModal;
    document.getElementById("modalOverlay").onclick = (e) => {
      if (e.target.id === "modalOverlay") closeModal();
    };
    document.querySelectorAll("[data-open-view]").forEach(btn => {
      btn.onclick = () => enterGame(btn.dataset.openView);
    });
    document.querySelectorAll(".tabBtn, .mNavBtn").forEach(btn => {
      btn.onclick = () => switchView(btn.dataset.view);
    });
    const mTog = document.getElementById("btnToggleDrawerMarch");
    if (mTog) mTog.onclick = () => document.getElementById("marchSide").classList.toggle("collapsed");
    const vTog = document.getElementById("btnToggleDrawerVillage");
    if (vTog) vTog.onclick = () => document.getElementById("villageSide").classList.toggle("collapsed");
  }
  return { openModal, closeModal, enterGame, backToTitle, switchView, bindShell };
})();
