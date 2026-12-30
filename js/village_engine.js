window.SHIN_VILLAGE = (function () {
  const MAP_N = 32;
  const DAY_SEC = 360;
  const cam = { x: 0, y: 0, zoom: 1.0, dragging: false, moved: false, lx: 0, ly: 0 };
  const pointers = new Map();
  let pinchDist0 = 0;
  let pinchZoom0 = 1.0;
  let lastRenderMeta = null;
  const upgradeFx = [];

  function triggerUpgradeFx(gx, gy, w, h, isEvolve) {
    upgradeFx.push({ gx, gy, w, h, life: 1.0, maxLife: 1.0, isEvolve: !!isEvolve });
  }

  function getDayPhase(daySec) {
    const p = (daySec % DAY_SEC) / DAY_SEC;
    const dayNum = Math.floor(daySec / DAY_SEC) + 1;
    if (p < 0.17) return { dayNum, label: `🌅清晨 D${dayNum}`, tint: "rgba(255,214,145,0.10)", isNight: false };
    if (p < 0.58) return { dayNum, label: `☀️白天 D${dayNum}`, tint: "rgba(0,0,0,0)", isNight: false };
    if (p < 0.75) return { dayNum, label: `🌇開飯 D${dayNum}`, tint: "rgba(255,118,52,0.18)", isNight: false };
    return { dayNum, label: `🌙深夜 D${dayNum}`, tint: "rgba(12,22,58,0.42)", isNight: true };
  }

  function clampZoom(z) { return Math.max(0.50, Math.min(2.05, Number(z.toFixed(2)))); }
  function clampCam() {
    const lim = Math.round(580 * Math.max(0.7, cam.zoom));
    cam.x = Math.max(-lim, Math.min(lim, cam.x));
    cam.y = Math.max(-lim, Math.min(lim, cam.y));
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

  function focusOnTile(gx, gy) {
    if (!lastRenderMeta) { resetCam(); return; }
    const tile = lastRenderMeta.tile || 36;
    cam.x = Math.round((MAP_N / 2 - gx) * tile);
    cam.y = Math.round((MAP_N / 2 - gy) * tile);
    clampCam();
  }

  function setZoom(z) { cam.zoom = clampZoom(z); clampCam(); return cam.zoom; }
  function zoomBy(delta) { return setZoom(cam.zoom + delta); }
  function getZoom() { return cam.zoom; }
  function resetCam() { cam.x = 0; cam.y = 0; cam.zoom = 1.0; return cam.zoom; }
  function cycleZoom() {
    cam.zoom = cam.zoom < 0.85 ? 1.0 : (cam.zoom < 1.3 ? 1.45 : 0.65);
    clampCam();
    return cam.zoom;
  }

  function canPlaceBuilding(save, bDef, gx, gy, ignoreUid) {
    const D = window.SHIN_DATA;
    const tier = D.LAND_TIERS[Math.min(D.LAND_TIERS.length - 1, save.landTier || 0)];
    if (gx < tier.min || gy < tier.min || gx + bDef.w > tier.max || gy + bDef.h > tier.max) return false;
    for (const b of save.buildings) {
      if (ignoreUid && b.uid === ignoreUid) continue;
      const d = D.buildings.find(x => x.id === b.id);
      if (!d) continue;
      const overlap = !(gx + bDef.w <= b.x || gx >= b.x + d.w || gy + bDef.h <= b.y || gy >= b.y + d.h);
      if (overlap) return false;
    }
    return true;
  }


  function getTileType(state, x, y) {
    const customTiles = (state && state.villageTiles) || {};
    const key = `${x},${y}`;
    if (customTiles[key]) return customTiles[key];
    const inLake = (x >= 18 && x <= 20 && y >= 17 && y <= 19) || (x === 19 && y === 20);
    const inShore = !inLake && (x >= 17 && x <= 21 && y >= 16 && y <= 21);
    const inPlaza = (x >= 14 && x <= 16 && y >= 14 && y <= 15);
    if (x === 18 && y === 17) return "wood";
    if (inLake) return "pond";
    if (inShore) return "sand";
    if (inPlaza) return "plaza";
    if (x === 15 && y >= 14 && y <= 18) return "path";
    if (y === 16 && x >= 12 && x <= 17) return "path";
    if ((x * 3 + y * 5) % 4 === 0) return "petal";
    return "grass";
  }

  function isWalkable(state, gx, gy) {
    const D = window.SHIN_DATA;
    const tier = D.LAND_TIERS[Math.min(D.LAND_TIERS.length - 1, (state && state.landTier) || 0)];
    if (gx < tier.min || gx >= tier.max || gy < tier.min || gy >= tier.max) return false;
    if (getTileType(state, gx, gy) === "pond") return false;
    for (const b of ((state && state.buildings) || [])) {
      const d = D.buildings.find(x => x.id === b.id);
      if (!d) continue;
      if (gx >= b.x && gx < b.x + d.w && gy >= b.y && gy < b.y + d.h) return false;
    }
    return true;
  }

  function bindInteractions(canvas, onTapTile) {
    canvas.style.touchAction = "none";
    canvas.addEventListener("pointerdown", (e) => {
      try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 1) {
        cam.dragging = true; cam.moved = false; cam.lx = e.clientX; cam.ly = e.clientY;
      } else if (pointers.size === 2) {
        cam.dragging = false; cam.moved = true;
        const pts = [...pointers.values()];
        pinchDist0 = Math.max(10, Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y));
        pinchZoom0 = cam.zoom;
      }
    });

    canvas.addEventListener("pointermove", (e) => {
      if (!pointers.has(e.pointerId)) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 2 && pinchDist0 > 0) {
        const pts = [...pointers.values()];
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        setZoom(pinchZoom0 * (dist / pinchDist0));
        return;
      }
      if (!cam.dragging || pointers.size !== 1) return;
      const dx = e.clientX - cam.lx, dy = e.clientY - cam.ly;
      if (Math.hypot(dx, dy) > 6) cam.moved = true;
      cam.x += dx; cam.y += dy;
      clampCam();
      cam.lx = e.clientX; cam.ly = e.clientY;
    });

    const endPtr = (e) => {
      const wasClick = cam.dragging && !cam.moved && pointers.size === 1;
      pointers.delete(e.pointerId);
      if (pointers.size === 0) cam.dragging = false;
      if (wasClick && lastRenderMeta && onTapTile) {
        const rect = canvas.getBoundingClientRect();
        const mx = e.clientX - rect.left, my = e.clientY - rect.top;
        const fx = (mx - lastRenderMeta.ox) / lastRenderMeta.tile;
        const fy = (my - lastRenderMeta.oy) / lastRenderMeta.tile;
        onTapTile(Math.floor(fx), Math.floor(fy), fx, fy);
      }
    };
    canvas.addEventListener("pointerup", endPtr);
    canvas.addEventListener("pointercancel", endPtr);

    canvas.addEventListener("wheel", (e) => {
      e.preventDefault();
      zoomBy(e.deltaY < 0 ? 0.14 : -0.14);
    }, { passive: false });
  }

  function render(canvas, state, timeSec, opts) {
    const D = window.SHIN_DATA;
    const GFX = window.SHIN_BOARD_GFX;
    const dpr = (opts && opts.powerSaver) ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const cw = Math.max(240, Math.floor(rect.width)), ch = Math.max(200, Math.floor(rect.height));
    if (canvas.width !== Math.floor(cw * dpr) || canvas.height !== Math.floor(ch * dpr)) {
      canvas.width = Math.floor(cw * dpr); canvas.height = Math.floor(ch * dpr);
    }

    const ctx = canvas.getContext("2d");
    ctx.save(); ctx.scale(dpr, dpr);
    // 告別死黑邊框：改用柔和青黛山水霧氣底色
    const vBg = ctx.createRadialGradient(cw * 0.5, ch * 0.45, 40, cw * 0.5, ch * 0.5, Math.max(cw, ch) * 0.85);
    vBg.addColorStop(0, "#5c755e");
    vBg.addColorStop(1, "#384f3f");
    ctx.fillStyle = vBg; ctx.fillRect(0, 0, cw, ch);

    const tile = Math.max(18, Math.round(Math.min(cw, ch) / 11.2 * cam.zoom));
    const mapPx = tile * MAP_N;
    const ox = Math.floor((cw - mapPx) / 2 + cam.x);
    const oy = Math.floor((ch - mapPx) / 2 + cam.y);
    lastRenderMeta = { ox, oy, tile };

    const tier = D.LAND_TIERS[Math.min(D.LAND_TIERS.length - 1, state.landTier || 0)];
    const phase = getDayPhase(state.daySec);

    const minX = Math.max(0, Math.floor(-ox / tile) - 1);
    const maxX = Math.min(MAP_N - 1, Math.ceil((cw - ox) / tile) + 1);
    const minY = Math.max(0, Math.floor(-oy / tile) - 1);
    const maxY = Math.min(MAP_N - 1, Math.ceil((ch - oy) / tile) + 1);

    const tileImgs = {
      grass:  GFX.getImg("assets/village/tiles/tile_village_grass.jpg"),
      path:   GFX.getImg("assets/village/tiles/tile_village_path.jpg"),
      plaza:  GFX.getImg("assets/village/tiles/tile_village_plaza.jpg"),
      pond:   GFX.getImg("assets/village/tiles/tile_village_pond.jpg"),
      petal:  GFX.getImg("assets/village/tiles/tile_village_petal.jpg"),
      wood:   GFX.getImg("assets/village/tiles/tile_village_wood.jpg"),
      cobble: GFX.getImg("assets/village/tiles/tile_village_cobble.jpg"),
      sand:   GFX.getImg("assets/village/tiles/tile_village_sand.jpg")
    };
    const propImgs = {
      forest:  GFX.getImg("assets/village/tiles/prop_fog_forest.png"),
      peach:   GFX.getImg("assets/village/tiles/prop_peach_tree.png"),
      bamboo:  GFX.getImg("assets/village/tiles/prop_bamboo.png"),
      pine:    GFX.getImg("assets/village/tiles/prop_pine_tree.png"),
      lantern: GFX.getImg("assets/village/tiles/prop_stone_lantern.png")
    };

    const customTiles = state.villageTiles || {};
    const customProps = state.villageProps || {};

    // 建立已佔用建築格查詢表
    const occSet = new Set();
    for (const b of state.buildings) {
      const def = D.buildings.find(d => d.id === b.id);
      if (!def) continue;
      for (let yy = b.y; yy < b.y + def.h; yy++) for (let xx = b.x; xx < b.x + def.w; xx++) occSet.add(`${xx},${yy}`);
    }

    const forestSpots = [];
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const px = ox + x * tile, py = oy + y * tile;
        const unlocked = x >= tier.min && x < tier.max && y >= tier.min && y < tier.max;
        const key = `${x},${y}`;
        if (!unlocked) {
          if (tileImgs.grass) {
            ctx.drawImage(tileImgs.grass, px, py, tile + 0.5, tile + 0.5);
            ctx.fillStyle = (x + y) % 2 === 0 ? "rgba(38, 76, 54, 0.42)" : "rgba(44, 86, 62, 0.36)";
            ctx.fillRect(px, py, tile + 0.5, tile + 0.5);
          } else {
            ctx.fillStyle = (x + y) % 2 === 0 ? "#465e4c" : "#4e6754";
            ctx.fillRect(px, py, tile, tile);
          }
          if ((x * 7 + y * 13) % 4 === 0) forestSpots.push([px, py]);
        } else {
          const tType = getTileType(state, x, y);
          const gImg = tileImgs[tType] || tileImgs.grass;
          if (gImg) {
            // 3A 2×2 巨幅子區無縫取樣（徹底消滅方格重複感！）
            if (tType === "grass" || tType === "petal" || tType === "sand" || tType === "pond") {
              const hw = gImg.width / 2, hh = gImg.height / 2;
              const sx = (x & 1) * hw, sy = (y & 1) * hh;
              ctx.drawImage(gImg, sx, sy, hw, hh, px, py, tile + 0.6, tile + 0.6);
            } else {
              ctx.drawImage(gImg, px, py, tile + 0.6, tile + 0.6);
            }

            // 自然地形融合過渡：湖岸柔白水波與沙岸漸層、沙地與草地柔和交界
            if (tType === "pond") {
              const shimmer = 0.07 + Math.sin(timeSec * 2.8 + x * 1.7 + y * 1.1) * 0.045;
              ctx.fillStyle = `rgba(155, 252, 244, ${shimmer})`;
              ctx.fillRect(px, py, tile + 0.6, tile + 0.6);
              // 柔化湖水邊岸（凡鄰格非池塘則繪製自然岸線浪花！）
              const nTop = getTileType(state, x, y - 1) !== "pond";
              const nBot = getTileType(state, x, y + 1) !== "pond";
              const nLft = getTileType(state, x - 1, y) !== "pond";
              const nRgt = getTileType(state, x + 1, y) !== "pond";
              const waveOff = Math.sin(timeSec * 2.4 + x + y) * 1.4;
              ctx.fillStyle = "rgba(232, 252, 248, 0.34)";
              if (nTop) ctx.fillRect(px, py, tile + 0.6, 3.2 + waveOff * 0.5);
              if (nBot) ctx.fillRect(px, py + tile - 3.2 - waveOff * 0.5, tile + 0.6, 3.4);
              if (nLft) ctx.fillRect(px, py, 3.2 + waveOff * 0.5, tile + 0.6);
              if (nRgt) ctx.fillRect(px + tile - 3.2 - waveOff * 0.5, py, 3.4, tile + 0.6);
              // 池中悠游小金鯉動態剪影
              if (!(opts && opts.powerSaver) && ((x + y) % 2 === 0)) {
                const kAng = timeSec * 0.9 + x * 2.1 + y;
                const kx = px + tile * (0.5 + Math.cos(kAng) * 0.24);
                const ky = py + tile * (0.5 + Math.sin(kAng * 1.3) * 0.20);
                ctx.save();
                ctx.translate(kx, ky);
                ctx.rotate(Math.atan2(Math.cos(kAng * 1.3) * 1.3, -Math.sin(kAng)));
                ctx.fillStyle = "rgba(255, 168, 72, 0.55)";
                ctx.beginPath(); ctx.ellipse(0, 0, 4.5, 2.0, 0, 0, Math.PI * 2); ctx.fill();
                ctx.restore();
              }
            } else if (tType === "sand") {
              // 沙灘接草地柔邊過渡
              const gTop = getTileType(state, x, y - 1) === "grass" || getTileType(state, x, y - 1) === "petal";
              const gBot = getTileType(state, x, y + 1) === "grass" || getTileType(state, x, y + 1) === "petal";
              const gLft = getTileType(state, x - 1, y) === "grass" || getTileType(state, x - 1, y) === "petal";
              const gRgt = getTileType(state, x + 1, y) === "grass" || getTileType(state, x + 1, y) === "petal";
              ctx.fillStyle = "rgba(116, 152, 92, 0.28)";
              if (gTop) ctx.fillRect(px, py, tile + 0.6, 4);
              if (gBot) ctx.fillRect(px, py + tile - 4, tile + 0.6, 4);
              if (gLft) ctx.fillRect(px, py, 4, tile + 0.6);
              if (gRgt) ctx.fillRect(px + tile - 4, py, 4, tile + 0.6);
            } else if (tType === "path") {
              // 石板路細緻淡褐邊緣陰影
              ctx.strokeStyle = "rgba(56, 42, 26, 0.20)"; ctx.lineWidth = 1;
              ctx.strokeRect(px + 0.5, py + 0.5, tile - 1, tile - 1);
            }
          } else {
            ctx.fillStyle = (x + y) % 2 === 0 ? "#4d7849" : "#558250";
            ctx.fillRect(px, py, tile, tile);
          }
          if (opts && (opts.placeMode || opts.brushMode)) {
            ctx.strokeStyle = opts.brushMode ? "rgba(255, 224, 118, 0.28)" : "rgba(180,255,210,0.22)";
            ctx.lineWidth = 1;
            ctx.strokeRect(px, py, tile, tile);
          }
        }
      }
    }

    // 未拓荒迷霧松竹林
    for (const [fx, fy] of forestSpots) {
      if (propImgs.forest) {
        const fSz = tile * 1.65;
        ctx.drawImage(propImgs.forest, fx - tile * 0.32, fy - tile * 0.55, fSz, fSz);
      } else {
        ctx.fillStyle = "rgba(56, 110, 72, 0.34)";
        ctx.beginPath(); ctx.arc(fx + tile * 0.5, fy + tile * 0.5, tile * 0.32, 0, Math.PI * 2); ctx.fill();
      }
    }

    // 柔和封地金竹邊界（圓角虛線＋淡霧氣，告別生硬方框！）
    ctx.save();
    rrect(ctx, ox + tier.min * tile - 2, oy + tier.min * tile - 2, tier.size * tile + 4, tier.size * tile + 4, 14);
    ctx.strokeStyle = "rgba(244, 206, 118, 0.56)";
    ctx.lineWidth = 2.2;
    ctx.setLineDash([8, 6]);
    ctx.stroke();
    ctx.restore();

    // 玩家種植的樹木與燈籠造景（遇到建築自動避讓，按 Y 排序自然透視；夜晚石燈籠發暖光！）
    const propEntries = Object.entries(customProps).map(([k, kind]) => {
      const [x, y] = k.split(",").map(Number);
      return { x, y, kind };
    }).sort((a, b) => a.y - b.y);
    for (const dp of propEntries) {
      if (!dp.kind || dp.x < tier.min || dp.x >= tier.max || dp.y < tier.min || dp.y >= tier.max) continue;
      if (occSet.has(`${dp.x},${dp.y}`)) continue;
      const dpx = ox + dp.x * tile, dpy = oy + dp.y * tile;
      if (dpx + tile * 2 < 0 || dpy + tile * 2 < 0 || dpx - tile > cw || dpy - tile > ch) continue;
      const pImg = propImgs[dp.kind];
      if (!pImg) continue;
      if (dp.kind === "lantern") {
        if (phase.isNight) {
          const lg = ctx.createRadialGradient(dpx + tile * 0.5, dpy + tile * 0.1, 2, dpx + tile * 0.5, dpy + tile * 0.25, tile * 1.6);
          lg.addColorStop(0, "rgba(255, 224, 130, 0.42)");
          lg.addColorStop(1, "rgba(255, 175, 65, 0)");
          ctx.fillStyle = lg;
          ctx.beginPath(); ctx.arc(dpx + tile * 0.5, dpy + tile * 0.2, tile * 1.6, 0, Math.PI * 2); ctx.fill();
        }
        ctx.drawImage(pImg, dpx + tile * 0.06, dpy - tile * 0.35, tile * 0.88, tile * 1.18);
      } else {
        ctx.drawImage(pImg, dpx - tile * 0.34, dpy - tile * 0.66, tile * 1.68, tile * 1.68);
      }
    }

    // 建築物按 Y 軸排序（後排先畫、前排屋頂自然遮擋，立體感拉滿！）
    const sortedBldgs = [...state.buildings].sort((a, b) => {
      const da = D.buildings.find(x => x.id === a.id), db = D.buildings.find(x => x.id === b.id);
      return (a.y + (da ? da.h : 2)) - (b.y + (db ? db.h : 2));
    });
    const RES_ICONS = { wood: "🪵", meat: "🍖", iron: "🔩", fur: "🐾" };

    for (const b of sortedBldgs) {
      const def = D.buildings.find(x => x.id === b.id);
      if (!def) continue;
      const isMovingThis = opts && opts.placeMode && opts.placeMode.moveUid === b.uid;
      const bx = ox + b.x * tile + 2, by = oy + b.y * tile + 2;
      const bw = def.w * tile - 4, bh = def.h * tile - 4;
      if (bx + bw < -20 || by + bh < -20 || bx > cw + 20 || by > ch + 20) continue;

      ctx.save();
      if (isMovingThis) ctx.globalAlpha = 0.38;
      const lv = b.lv || 1;
      const isSlacking = b.workerId && b.workerState === "slacking";
      const isBoosted = (b.boostTimer || 0) > 0 || (state.villageOnsenBoost || 0) > 0;

      // 柔邊落地影＋狀態光環（爆幹勁暖金焰／偷懶柔橘提醒／進階綠金環）
      ctx.fillStyle = "rgba(14, 18, 12, 0.34)";
      ctx.beginPath();
      ctx.ellipse(bx + bw * 0.5, by + bh * 0.88, bw * 0.48, bh * 0.21, 0, 0, Math.PI * 2);
      ctx.fill();
      if (lv >= 2 || isSlacking || isBoosted) {
        const glowA = 0.36 + Math.sin(timeSec * (isBoosted ? 6 : (isSlacking ? 5 : 3)) + b.x) * 0.16;
        ctx.strokeStyle = isBoosted
          ? `rgba(255, 198, 72, ${glowA + 0.28})`
          : (isSlacking
            ? `rgba(255, 146, 84, ${glowA + 0.18})`
            : (lv >= 3 ? `rgba(255, 224, 108, ${glowA})` : `rgba(110, 245, 180, ${glowA})`));
        ctx.lineWidth = (isBoosted || lv >= 3) ? 2.8 : 2;
        ctx.beginPath();
        ctx.ellipse(bx + bw * 0.5, by + bh * 0.86, bw * 0.50, bh * 0.22, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      const bImg = (lv >= 3 && def.imgLv3 ? GFX.getImg(def.imgLv3) : null) || GFX.getImg(def.img);
      if (bImg) {
        const imgPad = lv >= 3 ? 8 : 5;
        ctx.drawImage(bImg, bx - imgPad, by - imgPad * 2.1, bw + imgPad * 2, bh + imgPad * 2.1);
      } else {
        rrect(ctx, bx + 4, by + 5, bw - 8, bh * 0.55, 10);
        ctx.fillStyle = def.color; ctx.fill();
        ctx.font = `${Math.max(16, Math.round(tile * 0.68))}px sans-serif`; ctx.textAlign = "center";
        ctx.fillText(def.ico, bx + bw / 2, by + bh * 0.58);
      }

      // 底部精緻圓角木金名牌膠囊（置中自適應寬度，絕不壓死畫面！）
      const lvTag = lv >= 3 ? `👑${lv}` : `Lv.${lv}`;
      const labelStr = `${def.name} ${lvTag}`;
      const fSize = Math.max(9, Math.min(11, Math.round(tile * 0.28)));
      ctx.font = `900 ${fSize}px sans-serif`;
      const pillW = Math.min(bw + 12, Math.max(54, ctx.measureText(labelStr).width + 14));
      const pillH = 16;
      const pillX = bx + (bw - pillW) / 2;
      const pillY = by + bh - 14;
      rrect(ctx, pillX, pillY, pillW, pillH, 8);
      ctx.fillStyle = isBoosted
        ? "rgba(82, 46, 12, 0.94)"
        : (isSlacking ? "rgba(102, 40, 20, 0.92)" : (lv >= 3 ? "rgba(64, 44, 16, 0.92)" : "rgba(32, 24, 16, 0.88)"));
      ctx.fill();
      ctx.strokeStyle = isBoosted ? "#ffd966" : (isSlacking ? "#ffaa78" : "rgba(232, 190, 104, 0.72)");
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.fillStyle = isBoosted ? "#ffe88c" : (isSlacking ? "#ffd9c2" : "#fff6de");
      ctx.textAlign = "center";
      ctx.fillText(labelStr, bx + bw / 2, pillY + 11.5);

      // 👷 左上角精簡圓徽章（緊貼建築，絕不再伸出醜長條擋到旁邊建築！）
      if (def.canGarrison && b.workerId) {
        const wh = D.heroes.find(x => x.id === b.workerId);
        if (wh) {
          const avR = Math.max(10, Math.min(14, tile * 0.34));
          const ax = bx + avR + 2, ay = by + avR + 2;
          ctx.save();
          ctx.fillStyle = isSlacking ? "rgba(116, 36, 18, 0.92)" : "rgba(18, 46, 32, 0.92)";
          ctx.beginPath(); ctx.arc(ax, ay, avR, 0, Math.PI * 2); ctx.fill();
          const wImg = GFX.getImg(wh.imgCasual) || GFX.getImg(wh.imgBattle);
          if (wImg) {
            ctx.save();
            ctx.beginPath(); ctx.arc(ax, ay, avR - 1.5, 0, Math.PI * 2); ctx.clip();
            if (isSlacking) ctx.globalAlpha = 0.45;
            ctx.drawImage(wImg, ax - avR, ay - avR * 0.92, avR * 2, avR * 2);
            ctx.restore();
          }
          ctx.strokeStyle = isBoosted ? "#ffd858" : (isSlacking ? "#ff925c" : "#6effb8");
          ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(ax, ay, avR, 0, Math.PI * 2); ctx.stroke();

          // 徽章右下小圓點狀態（🔥爆幹勁 / 🐟摸魚 / 🟢開工）
          ctx.fillStyle = isBoosted ? "#ff9c2a" : (isSlacking ? "#ff6844" : "#3be898");
          ctx.beginPath(); ctx.arc(ax + avR * 0.72, ay + avR * 0.72, 4.2, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = "#181410"; ctx.lineWidth = 1.2; ctx.stroke();
          ctx.restore();
        }
      }

      // 右上角浮動收成氣泡（帶真實資源圖示，如 🍖+8）
      if (b.pending >= 1) {
        const bob = Math.sin(timeSec * 3.8 + b.x) * 2.5;
        const rIco = RES_ICONS[def.resKey] || "🎁";
        const pTxt = `${rIco}+${Math.floor(b.pending)}`;
        ctx.font = "900 9.5px sans-serif";
        const pW = Math.max(30, ctx.measureText(pTxt).width + 10);
        const pxB = bx + bw - pW + 2, pyB = by - 2 + bob;
        rrect(ctx, pxB, pyB, pW, 16, 8);
        ctx.fillStyle = "rgba(255, 226, 118, 0.96)";
        ctx.fill();
        ctx.strokeStyle = "#5c390a"; ctx.lineWidth = 1.2; ctx.stroke();
        ctx.fillStyle = "#261605"; ctx.textAlign = "center";
        ctx.fillText(pTxt, pxB + pW / 2, pyB + 11.5);
      }
      ctx.restore();
    }

    // 自由建設／搬家預覽框
    if (opts && opts.placeMode && opts.placeMode.gx != null) {
      const pm = opts.placeMode;
      const def = D.buildings.find(x => x.id === pm.bId);
      if (def) {
        const ok = canPlaceBuilding(state, def, pm.gx, pm.gy, pm.moveUid);
        const px = ox + pm.gx * tile, py = oy + pm.gy * tile;
        const pw = def.w * tile, ph = def.h * tile;
        rrect(ctx, px + 1, py + 1, pw - 2, ph - 2, 10);
        ctx.fillStyle = ok ? "rgba(75, 224, 155, 0.35)" : "rgba(235, 68, 58, 0.42)";
        ctx.fill();
        ctx.strokeStyle = ok ? "#80ffbe" : "#ff8a80";
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.fillStyle = "#fff"; ctx.font = "900 12px sans-serif"; ctx.textAlign = "center";
        ctx.fillText(ok ? `${def.ico} 可放此處` : "🚫 空間不足/重疊", px + pw / 2, py + ph / 2 + 4);
      }
    }

    const workingInside = new Set();
    const slackingMap = new Map();
    for (const b of state.buildings) {
      if (!b.workerId) continue;
      if (b.workerState === "slacking") slackingMap.set(b.workerId, b);
      else workingInside.add(b.workerId);
    }

    // 精控散步犬將密度（優先顯示摸魚中，最多同時顯示 8 隻漫步武將，畫面清爽不擠一團！）
    const visibleDogs = [];
    for (const dog of state.dogsVillage) {
      if (workingInside.has(dog.heroId)) continue;
      if (slackingMap.has(dog.heroId)) visibleDogs.unshift(dog);
      else if (visibleDogs.length < 8) visibleDogs.push(dog);
    }
    visibleDogs.sort((a, b) => a.y - b.y);

    for (const dog of visibleDogs) {
      const h = D.heroes.find(x => x.id === dog.heroId);
      if (!h) continue;
      const dx = ox + dog.x * tile + tile * 0.5, dy = oy + dog.y * tile + tile * 0.5;
      if (dx < -54 || dy < -54 || dx > cw + 54 || dy > ch + 54) continue;
      const isDoingAct = dog.actState === "idle";
      const walkStep = isDoingAct ? Math.sin(timeSec * 3.2 + dog.x) * 0.25 : Math.sin(timeSec * 8 + dog.x * 2.5);
      const bob = isDoingAct ? Math.abs(Math.sin(timeSec * 2.8 + dog.y)) * 1.4 : Math.abs(walkStep) * 3.6;
      const slackB = slackingMap.get(dog.heroId);

      if (dog.fightTimer > 0) {
        ctx.save();
        ctx.translate(dx, dy - bob * 0.5);
        const sR = tile * (0.58 + Math.sin(timeSec * 28) * 0.12);
        ctx.strokeStyle = "#ffe57f"; ctx.lineWidth = 3.2; ctx.lineCap = "round";
        ctx.beginPath(); ctx.moveTo(-sR, -sR * 0.6); ctx.lineTo(sR, sR * 0.6); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(sR, -sR * 0.6); ctx.lineTo(-sR, sR * 0.6); ctx.stroke();
        ctx.fillStyle = "#ff7847"; ctx.font = "900 14px sans-serif"; ctx.textAlign = "center";
        ctx.fillText("⚔️", Math.sin(timeSec * 32) * 3, 5);
        ctx.restore();
      } else {
        if (!(opts && opts.powerSaver) && Math.abs(walkStep) > 0.85) {
          ctx.fillStyle = "rgba(235, 224, 200, 0.36)";
          ctx.beginPath(); ctx.arc(dx - (dog.vx >= 0 ? 6 : -6), dy + tile * 0.28, 2.8, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = "rgba(10, 14, 10, 0.36)";
        ctx.beginPath(); ctx.ellipse(dx, dy + tile * 0.3, tile * 0.33, tile * 0.12, 0, 0, Math.PI * 2); ctx.fill();

        if (slackB) {
          ctx.strokeStyle = "rgba(255, 196, 86, 0.92)"; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.ellipse(dx, dy + tile * 0.3, tile * 0.44, tile * 0.17, 0, 0, Math.PI * 2); ctx.stroke();
        }

        const cImg = GFX.getImg(h.imgCasual) || GFX.getImg(h.imgBattle);
        if (cImg) {
          ctx.save();
          ctx.translate(dx, dy - bob);
          ctx.rotate(walkStep * 0.055);
          ctx.scale(dog.vx < 0 ? -1 : 1, 1);
          ctx.drawImage(cImg, -tile * 0.56, -tile * 0.76, tile * 1.12, tile * 1.12);
          ctx.restore();
        } else {
          ctx.fillStyle = dog.demonAfterglow > 0 ? "#9c42cf" : h.color;
          ctx.beginPath(); ctx.arc(dx, dy - bob, tile * 0.26, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = "#fff5dc"; ctx.lineWidth = 1.4; ctx.stroke();
        }

        // 柔和圓角名牌膠囊（腳底正下方）
        const lbl = h.name;
        ctx.font = "900 9px sans-serif";
        const pillW = Math.max(30, ctx.measureText(lbl).width + 12);
        const pyLbl = dy + tile * 0.36;
        rrect(ctx, dx - pillW / 2, pyLbl, pillW, 13.5, 6.5);
        ctx.fillStyle = slackB ? "rgba(136, 44, 18, 0.92)" : "rgba(44, 32, 20, 0.84)";
        ctx.fill();
        ctx.strokeStyle = slackB ? "rgba(255, 212, 108, 0.8)" : "rgba(234, 185, 85, 0.48)";
        ctx.lineWidth = 0.9;
        ctx.stroke();
        ctx.fillStyle = slackB ? "#ffe68a" : "#fff6de";
        ctx.textAlign = "center";
        ctx.fillText(lbl, dx, pyLbl + 10);

        if (slackB) {
          const floatY = dy - tile * 0.88 - Math.sin(timeSec * 5) * 2.5;
          rrect(ctx, dx - 34, floatY - 12, 68, 15, 7.5);
          ctx.fillStyle = "rgba(150, 48, 16, 0.95)"; ctx.fill();
          ctx.strokeStyle = "#ffe078"; ctx.lineWidth = 1.1; ctx.stroke();
          ctx.fillStyle = "#fff5cc"; ctx.font = "900 8.8px sans-serif"; ctx.textAlign = "center";
          ctx.fillText("🦴餵食爆幹勁!", dx, floatY - 1.5);
        } else if (dog.actState === "idle" && dog.actLabel) {
          const floatY = dy - tile * 0.84 - Math.sin(timeSec * 3.2 + dog.x) * 1.8;
          ctx.font = "800 8.5px sans-serif";
          const aW = Math.max(40, ctx.measureText(dog.actLabel).width + 12);
          rrect(ctx, dx - aW / 2, floatY - 12, aW, 14, 7);
          ctx.fillStyle = "rgba(38, 28, 19, 0.86)"; ctx.fill();
          ctx.strokeStyle = "rgba(218, 178, 98, 0.62)"; ctx.lineWidth = 0.9; ctx.stroke();
          ctx.fillStyle = "#fff4d4"; ctx.textAlign = "center";
          ctx.fillText(dog.actLabel, dx, floatY - 2);
        } else if (phase.isNight && !dog.demonAfterglow) {
          ctx.fillStyle = "#b8e4ff"; ctx.font = "900 10px sans-serif"; ctx.textAlign = "left";
          ctx.fillText("💤", dx + tile * 0.32, dy - tile * 0.56 - bob);
        }
      }
    }

    for (let i = upgradeFx.length - 1; i >= 0; i--) {
      const fx = upgradeFx[i];
      fx.life -= 0.025;
      if (fx.life <= 0) { upgradeFx.splice(i, 1); continue; }
      const p = 1 - fx.life / fx.maxLife;
      const cx = ox + (fx.gx + fx.w / 2) * tile, cy = oy + (fx.gy + fx.h / 2) * tile;
      const rr = (Math.max(fx.w, fx.h) * 0.45 + p * 0.9) * tile;
      ctx.save();
      ctx.globalAlpha = Math.max(0, fx.life);
      ctx.strokeStyle = fx.isEvolve ? "#ffe46b" : "#80f5be";
      ctx.lineWidth = fx.isEvolve ? 5 * fx.life : 3 * fx.life;
      ctx.beginPath(); ctx.ellipse(cx, cy, rr, rr * 0.65, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.font = "900 13px sans-serif"; ctx.textAlign = "center";
      ctx.fillStyle = "#fff5c2";
      ctx.fillText(fx.isEvolve ? "✨ 建築進階！" : "⬆️ 升等完成！", cx, cy - tile * 0.6 - p * 24);
      ctx.restore();
    }

    if (!(opts && opts.powerSaver)) {
      ctx.save();
      for (let i = 0; i < 9; i++) {
        const pxP = ((i * 173 + timeSec * (phase.isNight ? 8 : 14 + (i % 3) * 4)) % (cw + 20)) - 10;
        const pyP = ((i * 97 + timeSec * (phase.isNight ? 5 : 10 + (i % 2) * 5) + Math.sin(timeSec * 1.4 + i) * 14) % (ch + 20)) - 10;
        if (phase.isNight) {
          const fl = 0.35 + 0.55 * Math.abs(Math.sin(timeSec * 2.6 + i * 1.7));
          ctx.fillStyle = `rgba(255, 238, 128, ${fl})`;
          ctx.beginPath(); ctx.arc(pxP, pyP, 2.4, 0, Math.PI * 2); ctx.fill();
        } else {
          ctx.fillStyle = "rgba(255, 206, 218, 0.58)";
          ctx.beginPath(); ctx.ellipse(pxP, pyP, 3.2, 1.8, timeSec * 1.1 + i, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.restore();
    }
    if (phase.tint !== "rgba(0,0,0,0)") { ctx.fillStyle = phase.tint; ctx.fillRect(0, 0, cw, ch); }
    ctx.restore();
    return phase;
  }

  return { render, getDayPhase, canPlaceBuilding, getTileType, isWalkable, bindInteractions, cycleZoom, zoomBy, setZoom, getZoom, resetCam, focusOnTile, triggerUpgradeFx };
})();
