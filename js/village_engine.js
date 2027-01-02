window.SHIN_VILLAGE = (function () {
  const D = window.SHIN_DATA;
  const WORLD_W = 1280;
  const WORLD_H = 960;
  const DAY_SEC = 360;

  const imgCache = {};
  const cam = { x: 0, y: 0, zoom: 1.0, inited: false };
  const upgradeFx = [];
  let lastView = { w: 1280, h: 800, scale: 1, ox: 0, oy: 0 };

  function loadImg(src) {
    if (!src || typeof Image === "undefined") return null;
    if (!imgCache[src]) {
      const im = new Image();
      im.src = src;
      imgCache[src] = im;
    }
    const im = imgCache[src];
    return (im && im.complete && im.naturalWidth > 0) ? im : null;
  }

  function getDayPhase(daySec) {
    const p = (daySec % DAY_SEC) / DAY_SEC;
    const dayNum = Math.floor(daySec / DAY_SEC) + 1;
    if (p < 0.17) return { dayNum, label: `🌅清晨 D${dayNum}`, tint: "rgba(255,222,165,0.08)", isNight: false };
    if (p < 0.58) return { dayNum, label: `☀️白天 D${dayNum}`, tint: "rgba(0,0,0,0)", isNight: false };
    if (p < 0.75) return { dayNum, label: `🌇黃昏 D${dayNum}`, tint: "rgba(245,130,62,0.14)", isNight: false };
    return { dayNum, label: `🌙月夜 D${dayNum}`, tint: "rgba(20,34,74,0.34)", isNight: true };
  }

  function rrect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function computeViewTransform(w, h) {
    // 讓 1280×960 手繪全景永遠完整鋪滿畫布（零黑邊！）並支援縮放與拖曳平移
    const coverScale = Math.max(w / WORLD_W, h / WORLD_H);
    const scale = coverScale * cam.zoom;
    const dispW = WORLD_W * scale;
    const dispH = WORLD_H * scale;
    // 預設視角略向下對焦山谷廣場與建築群（減少上方留白，展開建造抽屜時建築與犬將依然清晰可見！）
    const portraitBiasY = h > w ? -Math.min(dispH * 0.14, h * 0.16) : -Math.max(0, (dispH - h) * 0.32);
    const baseOx = (w - dispW) / 2;
    const baseOy = (h - dispH) / 2 + portraitBiasY;
    const minOx = w - dispW, maxOx = 0;
    const minOy = h - dispH, maxOy = 0;
    const ox = Math.max(minOx, Math.min(maxOx, baseOx + cam.x));
    const oy = Math.max(minOy, Math.min(maxOy, baseOy + cam.y));
    cam.x = ox - baseOx;
    cam.y = oy - baseOy;
    lastView = { w, h, scale, ox, oy };
    return lastView;
  }

  function clampZoom(z) { return Math.max(1.0, Math.min(2.1, Number(z.toFixed(2)))); }
  function zoomBy(delta) {
    if (window.SHIN_VILLAGE_3D && window.SHIN_VILLAGE_3D.isActive()) return window.SHIN_VILLAGE_3D.zoomBy(delta);
    cam.zoom = clampZoom(cam.zoom + delta); return cam.zoom;
  }
  function setZoom(z) { cam.zoom = clampZoom(z); return cam.zoom; }
  function getZoom() { return cam.zoom; }
  function cycleZoom() {
    cam.zoom = cam.zoom < 1.3 ? 1.45 : (cam.zoom < 1.75 ? 1.85 : 1.0);
    return cam.zoom;
  }
  function resetCam() {
    if (window.SHIN_VILLAGE_3D && window.SHIN_VILLAGE_3D.isActive()) return window.SHIN_VILLAGE_3D.resetCam();
    cam.zoom = 1.0;
    cam.x = 0;
    cam.y = 0;
    return cam.zoom;
  }

  function focusOnPlot(plotId) {
    if (window.SHIN_VILLAGE_3D && window.SHIN_VILLAGE_3D.isActive()) { window.SHIN_VILLAGE_3D.focusOnPlot(plotId); return; }
    const p = (D.VILLAGE_PLOTS || []).find(x => x.id === plotId);
    if (!p) return;
    cam.zoom = Math.max(cam.zoom, 1.32);
    const coverScale = Math.max((lastView.w || 390) / WORLD_W, (lastView.h || 600) / WORLD_H);
    const sc = coverScale * cam.zoom;
    cam.x = (0.5 - p.nx) * WORLD_W * sc;
    cam.y = (0.52 - p.ny) * WORLD_H * sc;
  }

  function focusOnTile(gx, gy) {
    if (typeof gx === "string") { focusOnPlot(gx); return; }
    resetCam();
  }

  function triggerUpgradeFx(plotIdOrX, y, w, h, isLv3) {
    if (window.SHIN_VILLAGE_3D && window.SHIN_VILLAGE_3D.isActive()) {
      window.SHIN_VILLAGE_3D.triggerUpgradeFx(plotIdOrX, isLv3);
    }
    let wx = WORLD_W * 0.5, wy = WORLD_H * 0.55;
    if (typeof plotIdOrX === "string") {
      const p = (D.VILLAGE_PLOTS || []).find(x => x.id === plotIdOrX);
      if (p) { wx = p.nx * WORLD_W; wy = p.ny * WORLD_H; }
    } else if (typeof plotIdOrX === "number" && plotIdOrX <= 1.05 && typeof y === "number" && y <= 1.05) {
      wx = plotIdOrX * WORLD_W; wy = y * WORLD_H;
    }
    const cnt = isLv3 ? 34 : 20;
    for (let i = 0; i < cnt; i++) {
      const ang = (Math.PI * 2 * i) / cnt + Math.random() * 0.3;
      const spd = 48 + Math.random() * (isLv3 ? 115 : 75);
      upgradeFx.push({
        wx, wy: wy - 20,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 52,
        life: 0.95 + Math.random() * 0.45,
        maxLife: 1.4,
        color: isLv3 ? (i % 2 ? "#ffe880" : "#5beea8") : "#f2c65e",
        r: isLv3 ? 5.2 : 3.6
      });
    }
  }

  // ==================== 相容介面（供 autotest_sim.js 與舊檢查使用） ====================
  function getPlotById(plotId) {
    return (D.VILLAGE_PLOTS || []).find(p => p.id === plotId) || null;
  }

  function canPlaceOnPlot(state, plotId, moveUid) {
    const p = getPlotById(plotId);
    if (!p) return false;
    if (p.tierNeed > (state.landTier || 0)) return false;
    const occupied = (state.buildings || []).some(b => b.plotId === plotId && b.uid !== moveUid);
    return !occupied;
  }

  // 保留 canPlaceBuilding / getTileType / isWalkable 確保自動化測試全數向後相容
  function canPlaceBuilding(state, def, gx, gy, ignoreUid) {
    if (typeof gx === "string") return canPlaceOnPlot(state, gx, ignoreUid);
    if (!def) return false;
    const tier = (D.LAND_TIERS || [])[Math.min((D.LAND_TIERS || []).length - 1, state.landTier || 0)] || { min: 10, max: 22 };
    if (gx < tier.min || gy < tier.min || gx + def.w > tier.max || gy + def.h > tier.max) return false;
    for (const b of (state.buildings || [])) {
      if (b.uid === ignoreUid) continue;
      const bd = D.buildings.find(x => x.id === b.id);
      if (!bd) continue;
      if (gx < b.x + bd.w && gx + def.w > b.x && gy < b.y + bd.h && gy + def.h > b.y) return false;
    }
    return true;
  }

  function getTileType(state, gx, gy) {
    const k = `${gx},${gy}`;
    if (state && state.villageTiles && state.villageTiles[k]) return state.villageTiles[k];
    if (gx >= 18 && gx <= 21 && gy >= 17 && gy <= 20) return "pond";
    return "grass";
  }

  function isWalkable(state, gx, gy) {
    if (gx <= 1.05 && gy <= 1.05 && gx >= 0 && gy >= 0) return true;
    const tt = getTileType(state, gx, gy);
    return tt !== "pond";
  }

  // ==================== 繪製景觀點綴升級（道路與林木分頁解鎖後直接呈現在全景畫布！） ====================
  function drawScenicDecors(ctx, state, timeSec, phase) {
    const decs = new Set(state.villageDecors || []);

    // 1. 溪水波光（常駐柔光）＋ 錦鯉荷塘升級（dec_bamboo）
    ctx.save();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.34)";
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 4; i++) {
      const sh = Math.sin(timeSec * 1.9 + i * 1.4) * 5;
      ctx.beginPath();
      ctx.moveTo(60 + i * 52 + sh, 792 + i * 24);
      ctx.quadraticCurveTo(80 + i * 52 + sh, 787 + i * 24, 100 + i * 52 + sh, 792 + i * 24);
      ctx.stroke();
    }
    if (decs.has("dec_bamboo")) {
      // 上游湖泊與左下溪畔荷葉＋悠游錦鯉
      const pads = [[605, 315], [648, 302], [582, 336], [285, 895], [326, 922], [75, 815]];
      for (const [lx, ly] of pads) {
        ctx.fillStyle = "rgba(62, 146, 98, 0.78)";
        ctx.beginPath(); ctx.ellipse(lx, ly, 12, 7.5, 0.2, 0.25, Math.PI * 2 - 0.25); ctx.lineTo(lx, ly); ctx.fill();
        ctx.fillStyle = "#f9b4c4";
        ctx.beginPath(); ctx.arc(lx + 3, ly - 2, 3.2, 0, Math.PI * 2); ctx.fill();
      }
      for (let k = 0; k < 3; k++) {
        const kx = 612 + Math.sin(timeSec * 0.9 + k * 2.2) * 26;
        const ky = 316 + Math.cos(timeSec * 0.7 + k * 2.2) * 11;
        ctx.fillStyle = k % 2 ? "#f26b38" : "#ffe6a6";
        ctx.beginPath(); ctx.ellipse(kx, ky, 5.5, 2.5, Math.cos(timeSec + k) * 0.6, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();

    // 2. 青石犬印步道（dec_pawpath）
    if (decs.has("dec_pawpath")) {
      ctx.save();
      const stones = [
        [295, 745], [365, 706], [442, 666], [520, 628], [575, 610],
        [492, 578], [412, 535], [352, 488], [675, 540], [728, 495],
        [670, 668], [768, 725], [872, 790], [952, 848]
      ];
      for (let i = 0; i < stones.length; i++) {
        const [sx, sy] = stones[i];
        ctx.fillStyle = "rgba(182, 174, 154, 0.56)";
        ctx.strokeStyle = "rgba(104, 88, 66, 0.42)";
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.ellipse(sx, sy, 13, 7, (i % 3 - 1) * 0.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        // 迷你犬掌印
        if (i % 2 === 0) {
          ctx.fillStyle = "rgba(116, 86, 56, 0.36)";
          ctx.beginPath(); ctx.arc(sx + 18, sy + 6, 3.2, 0, Math.PI * 2); ctx.fill();
          for (const [dx, dy] of [[-4,-4],[0,-5.5],[4,-4]]) {
            ctx.beginPath(); ctx.arc(sx + 18 + dx, sy + 6 + dy, 1.5, 0, Math.PI * 2); ctx.fill();
          }
        }
      }
      ctx.restore();
    }

    // 3. 古風石燈籠（dec_lanterns）
    if (decs.has("dec_lanterns")) {
      const lImg = loadImg("assets/village/tiles/prop_stone_lantern.png");
      const spots = [[265, 760], [510, 612], [656, 650], [435, 520], [748, 520]];
      for (const [lx, ly] of spots) {
        if (phase.isNight || (state.daySec % DAY_SEC) / DAY_SEC >= 0.58) {
          const rad = 52 + Math.sin(timeSec * 3.2 + lx) * 6;
          const g = ctx.createRadialGradient(lx, ly - 16, 3, lx, ly - 16, rad);
          g.addColorStop(0, "rgba(255, 224, 130, 0.58)");
          g.addColorStop(0.55, "rgba(255, 178, 72, 0.20)");
          g.addColorStop(1, "rgba(255, 160, 50, 0)");
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(lx, ly - 16, rad, 0, Math.PI * 2); ctx.fill();
        }
        if (lImg) {
          ctx.drawImage(lImg, lx - 18, ly - 40, 36, 44);
        } else {
          ctx.fillStyle = "#8a7f6c"; ctx.fillRect(lx - 5, ly - 24, 10, 22);
          ctx.fillStyle = "#ffe382"; ctx.fillRect(lx - 6, ly - 32, 12, 10);
        }
      }
    }

    // 4. 無雙將旗旌表（dec_banners）
    if (decs.has("dec_banners")) {
      const fMeta = (D.FACTIONS && D.FACTIONS[state.faction]) || { seal: "犬", color: "#2ab57b" };
      const flagPts = [[305, 725], [612, 656], [492, 560]];
      for (const [fx, fy] of flagPts) {
        const wave = Math.sin(timeSec * 3.6 + fx * 0.03) * 4;
        ctx.save();
        ctx.strokeStyle = "#5c3b1e"; ctx.lineWidth = 3.2;
        ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx, fy - 48); ctx.stroke();
        ctx.fillStyle = fMeta.color || "#2ab57b";
        ctx.strokeStyle = "#f2c65e"; ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(fx + 1, fy - 46);
        ctx.quadraticCurveTo(fx + 16, fy - 44 + wave, fx + 28, fy - 46 - wave * 0.6);
        ctx.lineTo(fx + 26, fy - 24 - wave * 0.5);
        ctx.quadraticCurveTo(fx + 14, fy - 22 + wave, fx + 1, fy - 24);
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#fff7df"; ctx.font = "900 11px sans-serif"; ctx.textAlign = "center";
        ctx.fillText(fMeta.seal || "犬", fx + 14, fy - 31);
        ctx.restore();
      }
    }

    // 5. 山門迎賓牌坊（dec_archway）
    if (decs.has("dec_archway")) {
      const ax = 300, ay = 742;
      ctx.save();
      ctx.fillStyle = "rgba(44, 30, 14, 0.24)";
      ctx.beginPath(); ctx.ellipse(ax, ay + 4, 54, 14, -0.3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#6e3e22";
      ctx.fillRect(ax - 38, ay - 62, 8, 62);
      ctx.fillRect(ax + 30, ay - 62, 8, 62);
      ctx.fillStyle = "#485952";
      ctx.strokeStyle = "#2b3733"; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(ax - 52, ay - 56); ctx.quadraticCurveTo(ax, ay - 82, ax + 52, ay - 56);
      ctx.lineTo(ax + 44, ay - 46); ctx.lineTo(ax - 44, ay - 46); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#f4dfaf"; ctx.strokeStyle = "#8a5a26"; ctx.lineWidth = 1.6;
      rrect(ctx, ax - 24, ay - 60, 48, 17, 4); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#3f2410"; ctx.font = "900 10.5px sans-serif"; ctx.textAlign = "center";
      ctx.fillText("犬山寨", ax, ay - 48);
      ctx.restore();
    }
  }

  // ==================== 繪製空地基 / 鎖定地基 ====================
  function drawEmptyOrLockedPlot(ctx, plot, locked, placeMode, timeSec) {
    const wx = plot.nx * WORLD_W;
    const wy = plot.ny * WORLD_H;
    const isHighlight = !locked && !!placeMode;
    const pulse = 0.5 + 0.5 * Math.sin(timeSec * 4.5);

    ctx.save();
    if (locked) {
      // 未拓荒地基：淡雅雲霧＋木牌
      const cg = ctx.createRadialGradient(wx, wy - 6, 8, wx, wy - 6, 66);
      cg.addColorStop(0, "rgba(250, 245, 232, 0.72)");
      cg.addColorStop(0.65, "rgba(235, 238, 228, 0.36)");
      cg.addColorStop(1, "rgba(235, 238, 228, 0)");
      ctx.fillStyle = cg;
      ctx.beginPath(); ctx.ellipse(wx, wy - 4, 68, 36, 0, 0, Math.PI * 2); ctx.fill();

      ctx.strokeStyle = "rgba(122, 96, 64, 0.38)";
      ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 5]);
      ctx.beginPath(); ctx.ellipse(wx, wy, 48, 24, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = "rgba(247, 237, 214, 0.88)";
      ctx.strokeStyle = "rgba(138, 102, 62, 0.7)";
      ctx.lineWidth = 1.4;
      rrect(ctx, wx - 46, wy - 13, 92, 24, 12); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#6c4c2a";
      ctx.font = "800 11.5px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(`🔒 拓荒開放`, wx, wy + 3);
      ctx.restore();
      return;
    }

    // 已解鎖空地基：如設計圖般溫潤的木柵欄黃土平坦地基
    ctx.fillStyle = isHighlight
      ? `rgba(74, 198, 138, ${0.26 + pulse * 0.16})`
      : "rgba(222, 198, 152, 0.56)";
    ctx.beginPath(); ctx.ellipse(wx, wy + 2, 56, 28, 0, 0, Math.PI * 2); ctx.fill();

    ctx.strokeStyle = isHighlight ? "#269e6a" : "rgba(126, 90, 50, 0.65)";
    ctx.lineWidth = isHighlight ? 2.8 : 1.8;
    ctx.setLineDash(isHighlight ? [] : [6, 4]);
    ctx.beginPath(); ctx.ellipse(wx, wy + 2, 56, 28, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);

    // 圍欄角柱點綴（營造設計圖的溫馨手作木柵感）
    const posts = [[-42, -6], [42, -6], [-34, 16], [34, 16]];
    for (const [px, py] of posts) {
      ctx.fillStyle = "#7d522c";
      ctx.fillRect(wx + px - 3, wy + py - 14, 6, 15);
      ctx.fillStyle = "#a87442";
      ctx.fillRect(wx + px - 4, wy + py - 16, 8, 3.5);
    }

    // 中央宣紙標籤（點空地即可建造／落成）
    const lbl = isHighlight ? "✨ 點此落成" : `🏗️ ${plot.label}`;
    ctx.font = "900 12px sans-serif";
    const tw = Math.max(82, ctx.measureText(lbl).width + 18);
    ctx.fillStyle = isHighlight ? "#227a52" : "rgba(253, 245, 224, 0.94)";
    ctx.strokeStyle = isHighlight ? "#f2d272" : "#8c5f2f";
    ctx.lineWidth = 1.6;
    rrect(ctx, wx - tw / 2, wy - 12, tw, 24, 12); ctx.fill(); ctx.stroke();
    ctx.fillStyle = isHighlight ? "#fff8e0" : "#4a2e14";
    ctx.textAlign = "center";
    ctx.fillText(lbl, wx, wy + 4);
    ctx.restore();
  }

  // ==================== 繪製已建好的建築（提亮融合山水＋宣紙名牌＋精簡徽章） ====================
  function drawBuiltStructure(ctx, state, b, plot, timeSec, phase) {
    const def = D.buildings.find(x => x.id === b.id);
    if (!def || !plot) return;
    const wx = plot.nx * WORLD_W;
    const wy = plot.ny * WORLD_H;
    const sc = plot.scale || 1.0;
    const drawW = Math.round(142 * sc);
    const drawH = Math.round(134 * sc);

    ctx.save();
    // 1. 柔和草地陰影
    ctx.fillStyle = "rgba(44, 34, 18, 0.28)";
    ctx.beginPath(); ctx.ellipse(wx, wy + 8, drawW * 0.44, drawH * 0.16, 0, 0, Math.PI * 2); ctx.fill();

    // 2. 夜間建築暖光燈暈
    if (phase.isNight) {
      const glow = ctx.createRadialGradient(wx, wy - drawH * 0.25, 10, wx, wy - drawH * 0.25, drawW * 0.72);
      glow.addColorStop(0, "rgba(255, 212, 118, 0.42)");
      glow.addColorStop(0.6, "rgba(255, 168, 66, 0.14)");
      glow.addColorStop(1, "rgba(255, 150, 40, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(wx, wy - drawH * 0.25, drawW * 0.72, 0, Math.PI * 2); ctx.fill();
    }

    // 3. 提亮水墨建築本體，讓它自然融入明亮暖宣紙山水畫！
    const useLv3 = (b.lv || 1) >= 3 && def.imgLv3;
    const bImg = loadImg(useLv3 ? def.imgLv3 : def.img) || loadImg(def.img);
    if (bImg) {
      ctx.save();
      try { ctx.filter = "brightness(1.16) saturate(1.14) contrast(1.03)"; } catch (e) {}
      ctx.drawImage(bImg, wx - drawW * 0.5, wy - drawH * 0.80, drawW, drawH);
      ctx.restore();
    } else {
      ctx.fillStyle = def.color || "#9b6b3b";
      rrect(ctx, wx - 42, wy - 56, 84, 56, 12); ctx.fill();
    }

    // 4. 宣紙胡桃木圓角名牌（設計圖同色系）
    const title = `${def.name} Lv.${b.lv || 1}`;
    ctx.font = "900 12px sans-serif";
    const pillW = Math.max(78, ctx.measureText(title).width + 18);
    const pillX = wx - pillW / 2;
    const pillY = wy + 6;
    ctx.fillStyle = "rgba(253, 244, 222, 0.94)";
    ctx.strokeStyle = useLv3 ? "#d99e26" : "#7c5329";
    ctx.lineWidth = useLv3 ? 2.0 : 1.5;
    rrect(ctx, pillX, pillY, pillW, 22, 11); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#3c2310";
    ctx.textAlign = "center";
    ctx.fillText(title, wx, pillY + 15);

    // 5. 左上精簡圓形駐守徽章（零突兀方塊！）
    if (def.canGarrison) {
      const gx = wx - drawW * 0.36;
      const gy = wy - drawH * 0.58;
      const rad = 16;
      const wh = b.workerId ? D.heroes.find(h => h.id === b.workerId) : null;
      const isSlack = !!(wh && b.workerState === "slacking");
      const isBoost = (b.boostTimer || 0) > 0;

      ctx.save();
      ctx.beginPath(); ctx.arc(gx, gy, rad, 0, Math.PI * 2);
      ctx.fillStyle = "#fdf4de"; ctx.fill();
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = !wh ? "#9c8d78" : (isSlack ? "#e05338" : (isBoost ? "#e09f1f" : "#279b65"));
      ctx.stroke();

      if (wh) {
        const wImg = loadImg(wh.imgCasual || wh.imgBattle);
        if (wImg) {
          ctx.save();
          ctx.beginPath(); ctx.arc(gx, gy, rad - 2, 0, Math.PI * 2); ctx.clip();
          ctx.drawImage(wImg, gx - rad, gy - rad, rad * 2, rad * 2);
          ctx.restore();
        }
      } else {
        ctx.fillStyle = "#8a7358"; ctx.font = "900 12px sans-serif"; ctx.textAlign = "center";
        ctx.fillText("空", gx, gy + 4);
      }
      // 狀態小圓點
      ctx.beginPath(); ctx.arc(gx + rad * 0.72, gy + rad * 0.72, 5.2, 0, Math.PI * 2);
      ctx.fillStyle = !wh ? "#a39581" : (isSlack ? "#f05a3e" : (isBoost ? "#f5b82e" : "#2db877"));
      ctx.fill();
      ctx.strokeStyle = "#fff8e8"; ctx.lineWidth = 1.6; ctx.stroke();
      ctx.restore();
    }

    // 6. 右上資源分類收菜徽章（🪵+N / 🍖+N / 🔩+N / 🐾+N）
    const pend = Math.floor(b.pending || 0);
    if (pend > 0) {
      const rm = (D.RESOURCE_META && D.RESOURCE_META[def.resKey]) || { ico: "📦" };
      const bob = Math.sin(timeSec * 4 + wx * 0.02) * 3.5;
      const rx = wx + drawW * 0.34;
      const ry = wy - drawH * 0.62 + bob;
      const rTxt = `${rm.ico}+${pend}`;
      ctx.font = "900 11.5px sans-serif";
      const rw = Math.max(46, ctx.measureText(rTxt).width + 14);
      ctx.fillStyle = "rgba(33, 126, 84, 0.94)";
      ctx.strokeStyle = "#f2d272";
      ctx.lineWidth = 1.5;
      rrect(ctx, rx - rw / 2, ry - 11, rw, 22, 11); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#fff9e6";
      ctx.textAlign = "center";
      ctx.fillText(rTxt, rx, ry + 4);
    }

    ctx.restore();
  }

  // ==================== 繪製漫步 Q 版名將犬 ====================
  function drawVillageDog(ctx, dog, slackBldg, timeSec) {
    const h = D.heroes.find(x => x.id === dog.heroId);
    if (!h) return;
    const wx = dog.x * WORLD_W;
    const wy = dog.y * WORLD_H;
    const isWalking = dog.actState === "walk" && !(dog.fightTimer > 0);
    const bob = isWalking ? Math.abs(Math.sin(timeSec * 8 + wx * 0.05)) * 5 : Math.sin(timeSec * 2.5 + wx * 0.03) * 1.5;
    const dSize = 62;

    ctx.save();
    // 柔圓落地陰影
    ctx.fillStyle = "rgba(44, 34, 18, 0.28)";
    ctx.beginPath(); ctx.ellipse(wx, wy + 2, 20, 8, 0, 0, Math.PI * 2); ctx.fill();

    // 畫 Q 版便服犬將
    const img = loadImg((dog.demonAfterglow > 0 ? h.imgDemon : null) || h.imgCasual || h.imgBattle);
    ctx.save();
    ctx.translate(wx, wy - bob);
    if (dog.vx < 0) ctx.scale(-1, 1);
    if (img) {
      ctx.drawImage(img, -dSize * 0.5, -dSize * 0.90, dSize, dSize);
    } else {
      ctx.fillStyle = h.color || "#c78b3b";
      ctx.beginPath(); ctx.arc(0, -24, 18, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();

    // 宣紙名牌
    ctx.font = "900 11px sans-serif";
    const nw = Math.max(40, ctx.measureText(h.name).width + 12);
    ctx.fillStyle = "rgba(255, 248, 232, 0.92)";
    ctx.strokeStyle = "#8a5f32";
    ctx.lineWidth = 1.2;
    rrect(ctx, wx - nw / 2, wy + 4, nw, 18, 9); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#3c2310";
    ctx.textAlign = "center";
    ctx.fillText(h.name, wx, wy + 17);

    // 頭頂氣泡（摸魚餵骨頭提示 / 開打 / 休閒活動）
    let bubble = "";
    let bubBg = "rgba(255, 248, 232, 0.94)";
    let bubStroke = "#8a5f32";
    let bubInk = "#432812";
    if (slackBldg) {
      bubble = "🦴餵骨頭爆幹勁!";
      bubBg = "#c94c2c"; bubStroke = "#ffe084"; bubInk = "#fff9e6";
    } else if (dog.fightTimer > 0) {
      bubble = "💥開打掉獸皮!";
      bubBg = "#b83b24"; bubStroke = "#ffd875"; bubInk = "#fff9e6";
    } else if (dog.actState === "idle" && dog.actLabel) {
      bubble = dog.actLabel;
    }
    if (bubble) {
      ctx.font = "800 10.5px sans-serif";
      const bw = Math.max(54, ctx.measureText(bubble).width + 14);
      const by = wy - dSize - bob - 14;
      ctx.fillStyle = bubBg;
      ctx.strokeStyle = bubStroke;
      ctx.lineWidth = 1.3;
      rrect(ctx, wx - bw / 2, by, bw, 20, 10); ctx.fill(); ctx.stroke();
      ctx.fillStyle = bubInk;
      ctx.textAlign = "center";
      ctx.fillText(bubble, wx, by + 14);
    }
    ctx.restore();
  }

  // ==================== 主渲染迴圈 ====================
  function render(canvas, state, timeSec, opts) {
    if (!canvas) return;
    if (window.SHIN_VILLAGE_3D && window.SHIN_VILLAGE_3D.render(canvas, state, timeSec, opts)) {
      return;
    }
    opts = opts || {};
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(300, Math.round(rect.width));
    const h = Math.max(260, Math.round(rect.height));
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const ctx = canvas.getContext("2d");
    ctx.save();
    ctx.scale(dpr, dpr);

    // 宣紙暖色背景防閃爍
    ctx.fillStyle = "#efe5cb";
    ctx.fillRect(0, 0, w, h);

    const view = computeViewTransform(w, h);
    const phase = getDayPhase(state.daySec || 70);

    ctx.save();
    ctx.translate(view.ox, view.oy);
    ctx.scale(view.scale, view.scale);

    // 1. 繪製高解析手繪山水犬村全景底圖
    const bgImg = loadImg("assets/village/bg_village_panoramic.jpg");
    if (bgImg) {
      ctx.drawImage(bgImg, 0, 0, WORLD_W, WORLD_H);
    } else {
      const grad = ctx.createLinearGradient(0, 0, 0, WORLD_H);
      grad.addColorStop(0, "#f2ead5");
      grad.addColorStop(0.32, "#cfd9b8");
      grad.addColorStop(1, "#a9c28c");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, WORLD_W, WORLD_H);
    }

    // 2. 景觀點綴（溪流波光／青石犬印／石燈籠／將旗／山門牌坊）
    drawScenicDecors(ctx, state, timeSec, phase);

    // 3. 建立繪製列表，並依地面 wy 進行 2.5D 景深排序！
    const plots = D.VILLAGE_PLOTS || [];
    const bldgByPlot = new Map();
    for (const b of (state.buildings || [])) {
      if (b.plotId) bldgByPlot.set(b.plotId, b);
    }

    // 先畫所有空地基與未拓荒地基（永遠在建築與犬隻底層）
    for (const p of plots) {
      if (bldgByPlot.has(p.id)) continue;
      const locked = p.tierNeed > (state.landTier || 0);
      drawEmptyOrLockedPlot(ctx, p, locked, opts.placeMode, timeSec);
    }

    // 蒐集已建建築＋需要顯示的漫步犬隻（控制同時上限 8 隻自由犬＋所有摸魚犬）
    const renderItems = [];
    const slackByHero = new Map();
    const workingHeroIds = new Set();
    for (const b of (state.buildings || [])) {
      if (b.workerId) {
        if (b.workerState === "slacking") slackByHero.set(b.workerId, b);
        else workingHeroIds.add(b.workerId);
      }
      const p = getPlotById(b.plotId);
      if (p) renderItems.push({ kind: "bldg", wy: p.ny * WORLD_H, b, plot: p });
    }

    let freeShown = 0;
    for (const dog of (state.dogsVillage || [])) {
      const slackB = slackByHero.get(dog.heroId) || null;
      if (!slackB && workingHeroIds.has(dog.heroId)) continue;
      if (!slackB) {
        if (freeShown >= 8) continue;
        freeShown++;
      }
      renderItems.push({ kind: "dog", wy: dog.y * WORLD_H, dog, slackB });
    }

    renderItems.sort((a, b) => a.wy - b.wy);
    for (const it of renderItems) {
      if (it.kind === "bldg") drawBuiltStructure(ctx, state, it.b, it.plot, timeSec, phase);
      else drawVillageDog(ctx, it.dog, it.slackB, timeSec);
    }

    // 4. 漂浮花瓣（白天／滿園桃花加倍）與夜間螢火蟲
    if (!opts.powerSaver) {
      const hasBlossom = (state.villageDecors || []).includes("dec_blossom");
      if (phase.isNight) {
        for (let i = 0; i < 16; i++) {
          const fx = ((i * 97 + timeSec * 14) % WORLD_W);
          const fy = 260 + ((i * 71 + Math.sin(timeSec * 1.4 + i) * 35) % 620);
          const a = 0.25 + 0.55 * Math.abs(Math.sin(timeSec * 2.6 + i));
          ctx.fillStyle = `rgba(218, 255, 148, ${a.toFixed(2)})`;
          ctx.beginPath(); ctx.arc(fx, fy, 2.8, 0, Math.PI * 2); ctx.fill();
        }
      } else {
        const petalCnt = hasBlossom ? 22 : 10;
        for (let i = 0; i < petalCnt; i++) {
          const px = ((i * 113 + timeSec * (20 + (i % 4) * 5)) % (WORLD_W + 60)) - 30;
          const py = ((i * 89 + timeSec * (12 + (i % 3) * 4)) % (WORLD_H - 120)) + 120;
          ctx.save();
          ctx.translate(px, py);
          ctx.rotate(timeSec * 1.3 + i);
          ctx.fillStyle = "rgba(255, 182, 198, 0.78)";
          ctx.beginPath(); ctx.ellipse(0, 0, 4.5, 2.4, 0, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        }
      }
    }

    // 5. 建造／升級金粉粒子特效
    for (let i = upgradeFx.length - 1; i >= 0; i--) {
      const f = upgradeFx[i];
      f.wx += f.vx * 0.016;
      f.wy += f.vy * 0.016;
      f.vy += 120 * 0.016;
      f.life -= 0.016;
      if (f.life <= 0) { upgradeFx.splice(i, 1); continue; }
      ctx.globalAlpha = Math.max(0, f.life / f.maxLife);
      ctx.fillStyle = f.color;
      ctx.beginPath(); ctx.arc(f.wx, f.wy, f.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.restore(); // end world transform

    // 6. 柔和日夜氛圍薄罩
    if (phase.tint !== "rgba(0,0,0,0)") {
      ctx.fillStyle = phase.tint;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.restore();
  }

  // ==================== 觸控／滑鼠拖曳平移、縮放與地基／建築／摸魚犬點選 ====================
  function bindInteractions(canvas, onTapWorld) {
    if (!canvas) return;
    if (window.SHIN_VILLAGE_3D && window.SHIN_VILLAGE_3D.isActive() && window.SHIN_VILLAGE_3D.bindInteractions(canvas, onTapWorld)) {
      return;
    }
    let dragging = false, moved = false;
    let sx = 0, sy = 0, scx = 0, scy = 0;
    let pinchDist = 0, pinchZoom = 1;
    const ptrs = new Map();

    const toWorldNorm = (clientX, clientY) => {
      const rect = canvas.getBoundingClientRect();
      const lx = clientX - rect.left;
      const ly = clientY - rect.top;
      const wx = (lx - lastView.ox) / (lastView.scale || 1);
      const wy = (ly - lastView.oy) / (lastView.scale || 1);
      return { nx: wx / WORLD_W, ny: wy / WORLD_H, wx, wy };
    };

    canvas.addEventListener("pointerdown", (e) => {
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (ptrs.size === 2) {
        const arr = [...ptrs.values()];
        pinchDist = Math.hypot(arr[0].x - arr[1].x, arr[0].y - arr[1].y);
        pinchZoom = cam.zoom;
        dragging = false;
        moved = true;
      } else {
        dragging = true;
        moved = false;
        sx = e.clientX; sy = e.clientY;
        scx = cam.x; scy = cam.y;
      }
      try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    });

    canvas.addEventListener("pointermove", (e) => {
      if (!ptrs.has(e.pointerId)) return;
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (ptrs.size === 2 && pinchDist > 10) {
        const arr = [...ptrs.values()];
        const nd = Math.hypot(arr[0].x - arr[1].x, arr[0].y - arr[1].y);
        cam.zoom = clampZoom(pinchZoom * (nd / pinchDist));
        moved = true;
        return;
      }
      if (!dragging) return;
      const dx = e.clientX - sx, dy = e.clientY - sy;
      if (Math.hypot(dx, dy) > 8) moved = true;
      if (moved) {
        cam.x = scx + dx;
        cam.y = scy + dy;
      }
    });

    const endPtr = (e) => {
      const wasTap = dragging && !moved && ptrs.size === 1;
      ptrs.delete(e.pointerId);
      if (ptrs.size < 2) pinchDist = 0;
      if (ptrs.size === 0) dragging = false;
      if (wasTap && typeof onTapWorld === "function") {
        const pt = toWorldNorm(e.clientX, e.clientY);
        onTapWorld(pt.nx, pt.ny, pt.wx, pt.wy);
      }
    };
    canvas.addEventListener("pointerup", endPtr);
    canvas.addEventListener("pointercancel", endPtr);

    canvas.addEventListener("wheel", (e) => {
      e.preventDefault();
      zoomBy(e.deltaY < 0 ? 0.14 : -0.14);
    }, { passive: false });
  }

  return {
    WORLD_W, WORLD_H,
    render, getDayPhase, getPlotById, canPlaceOnPlot, canPlaceBuilding, getTileType, isWalkable,
    bindInteractions, cycleZoom, zoomBy, setZoom, getZoom, resetCam, focusOnTile, focusOnPlot, triggerUpgradeFx
  };
})();
