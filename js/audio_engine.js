window.SHIN_AUDIO = (function () {
  const PREF_KEY = "shinDog_v1_audio";
  let ctx = null;
  let masterComp = null;
  let noiseBuf = null;
  let prefs = { bgmOn: true, sfxOn: true, bgmVol: 0.44, sfxVol: 0.65 };

  // 雙軌無縫淡接 BGM 狀態
  let activeDeck = null;
  let curBgmKey = "";
  let fadeTimer = null;
  let fadingDecks = [];

  // 音效節流表（防止多武將同時普攻造成爆音或電子蜂鳴）
  const lastSfxAt = Object.create(null);

  try {
    const raw = localStorage.getItem(PREF_KEY);
    if (raw) prefs = Object.assign(prefs, JSON.parse(raw));
  } catch (e) {}

  function savePrefs() {
    try { localStorage.setItem(PREF_KEY, JSON.stringify(prefs)); } catch (e) {}
  }

  function ensureCtx() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      masterComp = ctx.createDynamicsCompressor();
      masterComp.threshold.value = -14;
      masterComp.knee.value = 18;
      masterComp.ratio.value = 4;
      masterComp.attack.value = 0.005;
      masterComp.release.value = 0.14;
      masterComp.connect(ctx.destination);

      // 預生成 1.5 秒自然粉紅/白噪聲緩衝（供揮刀、火焰、鼓皮、宣紙等有機音效使用）
      const len = Math.floor(ctx.sampleRate * 1.5);
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + w * 0.029;
        b1 = 0.985 * b1 + w * 0.032;
        b2 = 0.950 * b2 + w * 0.048;
        data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + w * 0.18) * 1.4));
      }
    }
    if (ctx && ctx.state === "suspended") ctx.resume().catch(() => {});
    return ctx;
  }

  function unlock() {
    ensureCtx();
    if (prefs.bgmOn && curBgmKey && (!activeDeck || activeDeck.paused)) {
      startDeck(curBgmKey, false);
    }
  }

  function stopFadingDecks() {
    if (fadeTimer) { clearInterval(fadeTimer); fadeTimer = null; }
    for (const d of fadingDecks) {
      try { d.pause(); d.src = ""; } catch (e) {}
    }
    fadingDecks = [];
  }

  function startDeck(key, crossfade) {
    const targetVol = prefs.bgmOn ? Math.max(0, Math.min(1, prefs.bgmVol)) : 0;
    const oldDeck = activeDeck;
    const nextDeck = new Audio();
    nextDeck.loop = true;
    nextDeck.preload = "auto";
    nextDeck.src = `assets/audio/bgm_${key}.mp3`;
    nextDeck.onerror = () => {};
    nextDeck.volume = crossfade && oldDeck ? 0.001 : targetVol;
    activeDeck = nextDeck;

    const p = nextDeck.play();
    if (p && p.catch) p.catch(() => {});

    if (oldDeck && oldDeck !== nextDeck) {
      if (!crossfade) {
        try { oldDeck.pause(); oldDeck.src = ""; } catch (e) {}
      } else {
        fadingDecks.push(oldDeck);
        const startOldVol = oldDeck.volume;
        const steps = 28; // ~1.4 秒柔順無縫淡接
        let step = 0;
        if (fadeTimer) clearInterval(fadeTimer);
        fadeTimer = setInterval(() => {
          step++;
          const k = Math.min(1, step / steps);
          const easeIn = Math.sin(k * Math.PI * 0.5);
          const easeOut = Math.cos(k * Math.PI * 0.5);
          const curTarget = prefs.bgmOn ? Math.max(0, Math.min(1, prefs.bgmVol)) : 0;
          try {
            if (activeDeck === nextDeck) nextDeck.volume = Math.max(0, Math.min(1, curTarget * easeIn));
            oldDeck.volume = Math.max(0, Math.min(1, startOldVol * easeOut));
          } catch (e) {}
          if (step >= steps) {
            clearInterval(fadeTimer);
            fadeTimer = null;
            for (const d of fadingDecks) {
              if (d !== activeDeck) {
                try { d.pause(); d.src = ""; } catch (e) {}
              }
            }
            fadingDecks = [];
            try { if (activeDeck === nextDeck) nextDeck.volume = curTarget; } catch (e) {}
          }
        }, 50);
      }
    }
  }

  function applyBgmVol() {
    if (!prefs.bgmOn) {
      stopFadingDecks();
      if (activeDeck) {
        activeDeck.volume = 0;
        activeDeck.pause();
      }
      return;
    }
    if (activeDeck) {
      activeDeck.volume = Math.max(0, Math.min(1, prefs.bgmVol));
      if (curBgmKey && activeDeck.paused) activeDeck.play().catch(() => {});
    } else if (curBgmKey) {
      startDeck(curBgmKey, false);
    }
  }

  function playBgm(key) {
    if (!key) return;
    if (curBgmKey === key && activeDeck && !activeDeck.paused) return;
    const shouldFade = !!(activeDeck && !activeDeck.paused && curBgmKey && curBgmKey !== key);
    curBgmKey = key;
    if (!prefs.bgmOn) return;
    startDeck(key, shouldFade);
  }

  // ==================== 有機非機械化音效引擎（實體共鳴／濾波噪聲／自然音高微調） ====================
  function jitter(base, pct) {
    return base * (1 + (Math.random() * 2 - 1) * (pct || 0.06));
  }

  function addNoise(t, dur, filterType, freqStart, freqEnd, q, gainPeak, atk) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const flt = ctx.createBiquadFilter();
    flt.type = filterType;
    flt.Q.value = q || 1.2;
    flt.frequency.setValueAtTime(Math.max(40, freqStart), t);
    if (freqEnd && freqEnd !== freqStart) {
      flt.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t + dur);
    }
    const g = ctx.createGain();
    const a = atk || 0.008;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(Math.max(0.0002, gainPeak), t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(flt);
    flt.connect(g);
    g.connect(masterComp);
    src.start(t, Math.random() * 0.4, dur + 0.02);
  }

  function addTone(t, dur, type, fStart, fEnd, gainPeak, atk, lpFreq) {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(24, fStart), t);
    if (fEnd && fEnd !== fStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(24, fEnd), t + dur);
    }
    const g = ctx.createGain();
    const a = atk || 0.006;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(Math.max(0.0002, gainPeak), t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    if (lpFreq) {
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = lpFreq;
      osc.connect(lp);
      lp.connect(g);
    } else {
      osc.connect(g);
    }
    g.connect(masterComp);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  const SFX_COOLDOWNS = {
    slash: 55, bow: 55, fire: 70, ice: 70, wind: 70, earth: 75, thunder: 80,
    crit: 65, shatter: 90, cleave: 80, execute: 100, coin: 45, ui_click: 30, paper: 60
  };

  function playSfx(kind) {
    if (!prefs.sfxOn || prefs.sfxVol <= 0.01) return;
    const nowMs = performance.now();
    const cd = SFX_COOLDOWNS[kind] || 40;
    if (lastSfxAt[kind] && nowMs - lastSfxAt[kind] < cd) return;
    lastSfxAt[kind] = nowMs;

    if (!ensureCtx() || !ctx) return;
    const t = ctx.currentTime;
    const v = 0.20 * prefs.sfxVol * jitter(1, 0.08);

    switch (kind) {
      case "slash":
        // 刀鋒破空 + 清脆鋼鳴
        addNoise(t, 0.11, "bandpass", jitter(2400, 0.1), jitter(680, 0.1), 1.8, v * 0.65, 0.008);
        addTone(t, 0.08, "triangle", jitter(980, 0.08), jitter(420, 0.08), v * 0.28, 0.003, 2400);
        break;

      case "bow":
        // 弓弦輕彈 + 箭矢破風
        addTone(t, 0.09, "triangle", jitter(290, 0.07), jitter(155, 0.07), v * 0.42, 0.003, 1200);
        addNoise(t + 0.01, 0.085, "bandpass", jitter(3200, 0.08), jitter(1400, 0.08), 2.4, v * 0.36, 0.006);
        break;

      case "fire":
        // 烈焰轟燃（低通氣流 + 火星爆音）
        addNoise(t, 0.22, "lowpass", jitter(1100, 0.1), 240, 1.1, v * 0.85, 0.018);
        addTone(t, 0.14, "sine", jitter(150, 0.08), 62, v * 0.45, 0.008);
        break;

      case "ice":
        // 冰晶清響（雙泛音風鈴 + 霜氣）
        addTone(t, 0.19, "sine", jitter(1760, 0.06), jitter(1560, 0.06), v * 0.34, 0.004);
        addTone(t + 0.02, 0.16, "sine", jitter(2637, 0.06), jitter(2340, 0.06), v * 0.22, 0.004);
        addNoise(t, 0.14, "highpass", 4200, 2600, 1.0, v * 0.24, 0.01);
        break;

      case "wind":
        // 疾風拂葉（共振氣流掃頻）
        addNoise(t, 0.19, "bandpass", jitter(780, 0.1), jitter(2200, 0.1), 3.0, v * 0.55, 0.025);
        break;

      case "earth":
        // 岩崩沉擊（重低音石擊 + 碎石聲）
        addTone(t, 0.18, "sine", jitter(128, 0.06), 44, v * 0.85, 0.004);
        addNoise(t, 0.16, "lowpass", 620, 140, 0.9, v * 0.65, 0.006);
        break;

      case "thunder":
        // 雷電瞬擊（高頻火花 + 雷鳴底音）
        addNoise(t, 0.14, "bandpass", 3600, 900, 1.4, v * 0.72, 0.003);
        addTone(t, 0.20, "triangle", jitter(210, 0.08), 54, v * 0.65, 0.004, 720);
        break;

      case "crit":
        // 暴擊重斬（低頻打擊感 + 金鐵餘韻）
        addTone(t, 0.11, "sine", jitter(180, 0.06), 58, v * 0.78, 0.003);
        addTone(t, 0.16, "triangle", jitter(1174, 0.05), jitter(880, 0.05), v * 0.36, 0.003, 2800);
        addNoise(t, 0.10, "bandpass", 2800, 950, 1.6, v * 0.45, 0.004);
        break;

      case "shatter":
        // 碎盾／碎冰震爆（晶體崩裂三泛音 + 震波）
        addTone(t, 0.22, "sine", jitter(1568, 0.05), 620, v * 0.45, 0.003);
        addTone(t + 0.025, 0.20, "sine", jitter(2349, 0.05), 1174, v * 0.34, 0.003);
        addTone(t, 0.16, "sine", 145, 48, v * 0.75, 0.004);
        addNoise(t, 0.19, "highpass", 2800, 1200, 1.2, v * 0.52, 0.005);
        break;

      case "cleave":
        // 橫掃旋風（寬刃呼嘯 + 厚實共鳴）
        addNoise(t, 0.20, "bandpass", 1600, 420, 1.6, v * 0.78, 0.015);
        addTone(t, 0.16, "triangle", 260, 88, v * 0.55, 0.006, 900);
        break;

      case "execute":
        // 殘血斬殺（利刃收鞘清吟 + 沉擊）
        addTone(t, 0.18, "sine", 1480, 1975, v * 0.36, 0.004);
        addTone(t + 0.03, 0.14, "sine", 160, 52, v * 0.72, 0.004);
        addNoise(t, 0.12, "bandpass", 3400, 1400, 2.0, v * 0.42, 0.004);
        break;

      case "war_drum":
      case "wave_drum":
        // 真實國風戰鼓（大太鼓鼓皮下潛 + 敲擊鼓點 + 堂鼓餘韻）
        addTone(t, 0.46, "sine", jitter(138, 0.04), 46, v * 1.25, 0.004);
        addTone(t, 0.28, "triangle", jitter(212, 0.04), 78, v * 0.62, 0.003, 460);
        addNoise(t, 0.08, "bandpass", 920, 260, 1.3, v * 0.85, 0.002);
        break;

      case "boss_gong":
        // 魔王駕臨青銅大鑼（非諧波銅鑼泛音群 + 沉重鼓底）
        [196, 289, 415, 578, 812].forEach((f, i) => {
          addTone(t, 1.15 - i * 0.12, "sine", jitter(f, 0.015), f * 0.97, v * (0.44 - i * 0.06), 0.008);
        });
        addTone(t, 0.65, "sine", 110, 42, v * 0.95, 0.006);
        addNoise(t, 0.35, "bandpass", 1800, 620, 1.1, v * 0.45, 0.012);
        break;

      case "boss_rage":
        // 魔王蓄力號角（低音濾波銅管共鳴，非刺耳鋸齒波）
        addTone(t, 0.55, "triangle", 118, 92, v * 0.88, 0.04, 480);
        addTone(t + 0.02, 0.52, "sine", 177, 138, v * 0.55, 0.05);
        addNoise(t, 0.45, "lowpass", 420, 180, 1.4, v * 0.48, 0.04);
        break;

      case "demon":
        // 全軍魔化 / 勢力絕技：古箏五聲刮奏 (D4-E4-F#4-A4-B4-D5-F#5) + 戰鼓重擊
        [293.66, 329.63, 369.99, 440, 493.88, 587.33, 739.99].forEach((f, i) => {
          addTone(t + i * 0.036, 0.36, "triangle", f, f * 0.996, v * 0.36, 0.004, 2400);
          addTone(t + i * 0.036, 0.24, "sine", f * 2, f * 1.99, v * 0.14, 0.004);
        });
        addTone(t, 0.42, "sine", 132, 48, v * 0.95, 0.005);
        break;

      case "ascend":
      case "victory":
        // 勝捷 / 突破：編鐘五聲和弦上揚 (D5-F#5-A5-D6)
        [587.33, 739.99, 880, 1174.66].forEach((f, i) => {
          addTone(t + i * 0.075, 0.55, "sine", f, f, v * 0.42, 0.006);
          addTone(t + i * 0.075, 0.32, "triangle", f * 2, f * 2, v * 0.14, 0.006, 3600);
        });
        break;

      case "defeat":
        // 敗北：低沉編鐘下行 (A4-F#4-E4-D4)
        [440, 369.99, 329.63, 293.66].forEach((f, i) => {
          addTone(t + i * 0.13, 0.52, "sine", f, f * 0.99, v * 0.42, 0.01);
        });
        break;

      case "forge":
        // 鍛造打鐵：鐵砧敲擊金屬泛音
        addTone(t, 0.30, "sine", jitter(1046, 0.04), jitter(1020, 0.04), v * 0.46, 0.002);
        addTone(t, 0.24, "triangle", jitter(2180, 0.04), jitter(2090, 0.04), v * 0.32, 0.002, 4200);
        addNoise(t, 0.07, "bandpass", 3600, 1800, 2.2, v * 0.45, 0.002);
        break;

      case "coin":
        // 銅錢／賞金清脆雙音
        addTone(t, 0.11, "sine", jitter(1318.5, 0.03), 1318.5, v * 0.30, 0.003);
        addTone(t + 0.045, 0.15, "sine", jitter(1760, 0.03), 1760, v * 0.34, 0.003);
        break;

      case "paper":
        // 宣紙／書卷翻頁聲
        addNoise(t, 0.11, "bandpass", 2600, 1300, 1.4, v * 0.34, 0.015);
        break;

      case "talent":
        // 天賦點亮／玉磬清音
        addTone(t, 0.38, "sine", 880, 880, v * 0.38, 0.004);
        addTone(t + 0.05, 0.42, "sine", 1318.5, 1318.5, v * 0.32, 0.004);
        break;

      case "ui_click":
      default:
        // 核桃木／溫潤木鐸輕敲（取代刺耳嗶聲！）
        addTone(t, 0.055, "sine", jitter(420, 0.05), jitter(260, 0.05), v * 0.42, 0.002);
        addNoise(t, 0.025, "bandpass", 1450, 750, 2.2, v * 0.24, 0.002);
        break;
    }
  }

  function setPrefs(patch) {
    Object.assign(prefs, patch);
    savePrefs();
    applyBgmVol();
  }

  function resetPrefs() {
    prefs = { bgmOn: true, sfxOn: true, bgmVol: 0.44, sfxVol: 0.65 };
    stopFadingDecks();
    if (activeDeck) {
      try { activeDeck.pause(); activeDeck.src = ""; } catch (e) {}
      activeDeck = null;
    }
    curBgmKey = "";
    Object.keys(lastSfxAt).forEach(k => delete lastSfxAt[k]);
    try { localStorage.removeItem(PREF_KEY); } catch (e) {}
  }

  function pauseAll() {
    stopFadingDecks();
    if (activeDeck) activeDeck.pause();
  }

  function resumeAll() {
    if (prefs.bgmOn && activeDeck && curBgmKey) activeDeck.play().catch(() => {});
  }

  return {
    getPrefs: () => ({ ...prefs }),
    setPrefs,
    resetPrefs,
    unlock,
    playBgm,
    playSfx,
    pauseAll,
    resumeAll
  };
})();
