window.SHIN_AUDIO = (function () {
  const PREF_KEY = "shinDog_v1_audio";
  let ctx = null;
  let prefs = { bgmOn: true, sfxOn: true, bgmVol: 0.45, sfxVol: 0.65 };
  let bgmAudio = null;
  let curBgmKey = "";

  try {
    const raw = localStorage.getItem(PREF_KEY);
    if (raw) prefs = Object.assign(prefs, JSON.parse(raw));
  } catch (e) {}

  function savePrefs() {
    try { localStorage.setItem(PREF_KEY, JSON.stringify(prefs)); } catch (e) {}
  }
  function unlock() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) ctx = new AC();
    }
    if (ctx && ctx.state === "suspended") ctx.resume().catch(() => {});
  }
  function applyBgmVol() {
    if (!bgmAudio) return;
    bgmAudio.volume = prefs.bgmOn ? prefs.bgmVol : 0;
    if (!prefs.bgmOn) bgmAudio.pause();
    else if (curBgmKey) bgmAudio.play().catch(() => {});
  }
  function playBgm(key) {
    if (curBgmKey === key && bgmAudio && !bgmAudio.paused) return;
    curBgmKey = key;
    if (!prefs.bgmOn) return;
    if (!bgmAudio) { bgmAudio = new Audio(); bgmAudio.loop = true; }
    bgmAudio.volume = prefs.bgmVol;
    bgmAudio.src = `assets/audio/bgm_${key}.mp3`;
    bgmAudio.onerror = () => {};
    bgmAudio.play().catch(() => {});
  }
  function playSfx(kind) {
    if (!prefs.sfxOn || prefs.sfxVol <= 0.01) return;
    unlock();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.connect(g); g.connect(ctx.destination);
    const v = 0.14 * prefs.sfxVol;
    if (kind === "forge") {
      osc.type = "triangle"; osc.frequency.setValueAtTime(740, t); osc.frequency.exponentialRampToValueAtTime(320, t + 0.18);
      g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
      osc.start(t); osc.stop(t + 0.2);
    } else if (kind === "crit") {
      osc.type = "sawtooth"; osc.frequency.setValueAtTime(520, t); osc.frequency.exponentialRampToValueAtTime(170, t + 0.12);
      g.gain.setValueAtTime(v * 0.8, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
      osc.start(t); osc.stop(t + 0.13);
    } else if (kind === "demon") {
      osc.type = "sawtooth"; osc.frequency.setValueAtTime(160, t); osc.frequency.exponentialRampToValueAtTime(540, t + 0.22);
      g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      osc.start(t); osc.stop(t + 0.24);
    } else {
      osc.type = "sine"; osc.frequency.setValueAtTime(520, t); osc.frequency.exponentialRampToValueAtTime(760, t + 0.09);
      g.gain.setValueAtTime(v * 0.7, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
      osc.start(t); osc.stop(t + 0.1);
    }
  }
  function setPrefs(patch) {
    Object.assign(prefs, patch);
    savePrefs();
    applyBgmVol();
  }
  function pauseAll() { if (bgmAudio) bgmAudio.pause(); }
  function resumeAll() { if (prefs.bgmOn && bgmAudio && curBgmKey) bgmAudio.play().catch(() => {}); }

  return { getPrefs: () => ({ ...prefs }), setPrefs, unlock, playBgm, playSfx, pauseAll, resumeAll };
})();
