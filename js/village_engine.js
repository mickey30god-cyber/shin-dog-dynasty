window.SHIN_VILLAGE = (function () {
  const MAP_N = 32;
  const DAY_SEC = 360;
  const cam = { x: 0, y: 0, zoom: 1.0, dragging: false, moved: false, lx: 0, ly: 0 };
  let lastRenderMeta = null;

  function getDayPhase(daySec) {
    const p = (daySec % DAY_SEC) / DAY_SEC;
    const dayNum = Math.floor(daySec / DAY_SEC) + 1;
    if (p < 0.17) return { dayNum, label: `🌅清晨 D${dayNum}`, tint: "rgba(255,214,145,0.10)", isNight: false };
    if (p < 0.58) return { dayNum, label: `☀️白天 D${dayNum}`, tint: "rgba(0,0,0,0)", isNight: false };
    if (p < 0.75) return { dayNum, label: `🌇開飯 D${dayNum}`, tint: "rgba(255,118,52,0.18)", isNight: false };
    return { dayNum, label: `🌙深夜 D${dayNum}`, tint: "rgba(12,22,58,0.42)", isNight: true };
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

  function bindInteractions(canvas, onTapTile) {
    canvas.addEventListener("pointerdown", (e) => {
      cam.dragging = true; cam.moved = false; cam.lx = e.clientX; cam.ly = e.clientY;
    });
    window.addEventListener("pointermove", (e) => {
      if (!cam.dragging) return;
      const dx = e.clientX - cam.lx, dy = e.clientY - cam.ly;
      if (Math.hypot(dx, dy) > 6) cam.moved = true;
      cam.x = Math.max(-560, Math.min(560, cam.x + dx));
      cam.y = Math.max(-560, Math.min(560, cam.y + dy));
      cam.lx = e.clientX; cam.ly = e.clientY;
    });
    window.addEventListener("pointerup", (e) => {
      const wasClick = cam.dragging && !cam.moved;
      cam.dragging = false;
      if (wasClick && lastRenderMeta && onTapTile) {
        const rect = canvas.getBoundingClientRect();
        const mx = e.clientX - rect.left, my = e.clientY - rect.top;
        const gx = Math.floor((mx - lastRenderMeta.ox) / lastRenderMeta.tile);
        const gy = Math.floor((my - lastRenderMeta.oy) / lastRenderMeta.tile);
        onTapTile(gx, gy);
      }
    });
  }

  function cycleZoom() {
    cam.zoom = cam.zoom < 1.15 ? 1.35 : (cam.zoom < 1.5 ? 0.72 : 1.0);
    return cam.zoom;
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
    ctx.fillStyle = "#101812"; ctx.fillRect(0, 0, cw, ch);

    const tile = Math.max(24, Math.round(Math.min(cw, ch) / 11.5 * cam.zoom));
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

    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const px = ox + x * tile, py = oy + y * tile;
        const unlocked = x >= tier.min && x < tier.max && y >= tier.min && y < tier.max;
        const isRoad = unlocked && (x === 15 || y === 16);
        if (!unlocked) {
          ctx.fillStyle = (x + y) % 2 === 0 ? "#141f17" : "#18241c";
          ctx.fillRect(px, py, tile, tile);
          if ((x * 7 + y * 13) % 5 === 0) {
            ctx.fillStyle = "rgba(56, 110, 72, 0.34)";
            ctx.beginPath(); ctx.arc(px + tile * 0.5, py + tile * 0.5, tile * 0.32, 0, Math.PI * 2); ctx.fill();
          }
        } else if (isRoad) {
          ctx.fillStyle = (x + y) % 2 === 0 ? "#4d4539" : "#554d40";
          ctx.fillRect(px, py, tile, tile);
        } else {
          ctx.fillStyle = (x + y) % 2 === 0 ? "#345239" : "#3b5b41";
          ctx.fillRect(px, py, tile, tile);
          if (opts && opts.placeMode) {
            ctx.strokeStyle = "rgba(180,255,210,0.16)";
            ctx.strokeRect(px, py, tile, tile);
          }
        }
      }
    }

    ctx.strokeStyle = "rgba(234, 185, 85, 0.5)"; ctx.lineWidth = 2;
    ctx.strokeRect(ox + tier.min * tile, oy + tier.min * tile, tier.size * tile, tier.size * tile);

    // 建築物
    for (const b of state.buildings) {
      const def = D.buildings.find(x => x.id === b.id);
      if (!def) continue;
      const isMovingThis = opts && opts.placeMode && opts.placeMode.moveUid === b.uid;
      const bx = ox + b.x * tile + 2, by = oy + b.y * tile + 2;
      const bw = def.w * tile - 4, bh = def.h * tile - 4;
      if (bx + bw < 0 || by + bh < 0 || bx > cw || by > ch) continue;

      ctx.save();
      if (isMovingThis) ctx.globalAlpha = 0.38;
      ctx.fillStyle = "rgba(0,0,0,0.45)"; ctx.fillRect(bx + 3, by + 5, bw, bh);
      ctx.fillStyle = "#2b241c"; ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle = "#eab955"; ctx.lineWidth = 1.6; ctx.strokeRect(bx, by, bw, bh);

      const bImg = GFX.getImg(def.img);
      if (bImg) ctx.drawImage(bImg, bx - 4, by - 8, bw + 8, bh + 8);
      else {
        ctx.fillStyle = def.color; ctx.fillRect(bx + 4, by + 5, bw - 8, bh * 0.48);
        ctx.font = `${Math.max(16, Math.round(tile * 0.68))}px sans-serif`; ctx.textAlign = "center";
        ctx.fillText(def.ico, bx + bw / 2, by + bh * 0.58);
      }

      ctx.fillStyle = "rgba(14, 12, 10, 0.88)";
      ctx.fillRect(bx + 2, by + bh - 16, bw - 4, 14);
      ctx.fillStyle = "#fff2cc"; ctx.font = "900 9.5px sans-serif"; ctx.textAlign = "center";
      ctx.fillText(`${def.name}·${def.actionLabel}`, bx + bw / 2, by + bh - 5.5);

      if (b.pending >= 2) {
        const bob = Math.sin(timeSec * 4) * 2.5;
        ctx.fillStyle = "#ffe07d"; ctx.beginPath(); ctx.arc(bx + bw - 9, by + 9 + bob, 8.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#261605"; ctx.font = "900 8.5px sans-serif";
        ctx.fillText("+" + Math.floor(b.pending), bx + bw - 9, by + 12 + bob);
      }
      ctx.restore();
    }

    // 自由建設／搬家預覽框（綠色合法 / 紅色重疊或未拓荒）
    if (opts && opts.placeMode && opts.placeMode.gx != null) {
      const pm = opts.placeMode;
      const def = D.buildings.find(x => x.id === pm.bId);
      if (def) {
        const ok = canPlaceBuilding(state, def, pm.gx, pm.gy, pm.moveUid);
        const px = ox + pm.gx * tile, py = oy + pm.gy * tile;
        const pw = def.w * tile, ph = def.h * tile;
        ctx.fillStyle = ok ? "rgba(75, 224, 155, 0.35)" : "rgba(235, 68, 58, 0.42)";
        ctx.fillRect(px, py, pw, ph);
        ctx.strokeStyle = ok ? "#80ffbe" : "#ff8a80";
        ctx.lineWidth = 2.5;
        ctx.strokeRect(px + 1, py + 1, pw - 2, ph - 2);
        ctx.fillStyle = "#fff"; ctx.font = "900 12px sans-serif"; ctx.textAlign = "center";
        ctx.fillText(ok ? `${def.ico} 可放此處` : "🚫 空間不足/重疊", px + pw / 2, py + ph / 2 + 4);
      }
    }

    // 便服犬武將
    for (const dog of state.dogsVillage) {
      const h = D.heroes.find(x => x.id === dog.heroId);
      if (!h) continue;
      const dx = ox + dog.x * tile + tile * 0.5, dy = oy + dog.y * tile + tile * 0.5;
      if (dx < -40 || dy < -40 || dx > cw + 40 || dy > ch + 40) continue;
      const bob = Math.abs(Math.sin(timeSec * 6 + dog.x)) * 2.5;
      if (dog.fightTimer > 0) {
        ctx.fillStyle = "rgba(255, 248, 232, 0.92)";
        ctx.beginPath(); ctx.arc(dx, dy, tile * 0.45, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#d9342b"; ctx.font = "900 12px sans-serif"; ctx.textAlign = "center";
        ctx.fillText("💢💥", dx, dy + 4);
      } else {
        const cImg = GFX.getImg(h.imgCasual);
        if (cImg) ctx.drawImage(cImg, dx - tile * 0.44, dy - tile * 0.54 - bob, tile * 0.88, tile * 0.88);
        else {
          ctx.fillStyle = dog.demonAfterglow > 0 ? "#9c42cf" : h.color;
          ctx.beginPath(); ctx.arc(dx, dy - bob, tile * 0.26, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = "#fff5dc"; ctx.lineWidth = 1.4; ctx.stroke();
        }
        ctx.fillStyle = "#fff"; ctx.font = "900 9.5px sans-serif"; ctx.textAlign = "center";
        ctx.strokeStyle = "rgba(0,0,0,0.85)"; ctx.lineWidth = 2.4;
        const lbl = phase.isNight && !dog.demonAfterglow ? `${h.name} Zzz` : h.name;
        ctx.strokeText(lbl, dx, dy - tile * 0.34 - bob); ctx.fillText(lbl, dx, dy - tile * 0.34 - bob);
      }
    }

    if (phase.tint !== "rgba(0,0,0,0)") { ctx.fillStyle = phase.tint; ctx.fillRect(0, 0, cw, ch); }
    ctx.restore();
    return phase;
  }

  return { render, getDayPhase, canPlaceBuilding, bindInteractions, cycleZoom };
})();
