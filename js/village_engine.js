window.SHIN_VILLAGE = (function () {
  const MAP_N = 32;
  const DAY_SEC = 360;
  const cam = { x: 0, y: 0, zoom: 1.0, dragging: false, moved: false, lx: 0, ly: 0 };
  let lastRenderMeta = null;
  const upgradeFx = [];
  function triggerUpgradeFx(gx, gy, w, h, isEvolve) { upgradeFx.push({ gx, gy, w, h, life: 1.0, maxLife: 1.0, isEvolve: !!isEvolve }); }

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

    const vGrass = GFX.getImg("assets/village/tiles/tile_village_grass.jpg");
    const vPath = GFX.getImg("assets/village/tiles/tile_village_path.jpg");
    const vForest = GFX.getImg("assets/village/tiles/prop_fog_forest.png");
    const vPeach = GFX.getImg("assets/village/tiles/prop_peach_tree.png");
    const vLantern = GFX.getImg("assets/village/tiles/prop_stone_lantern.png");
    const vPlaza = GFX.getImg("assets/village/tiles/tile_village_plaza.jpg");
    const vPond = GFX.getImg("assets/village/tiles/tile_village_pond.jpg");
    const vPetal = GFX.getImg("assets/village/tiles/tile_village_petal.jpg");
    const vWood = GFX.getImg("assets/village/tiles/tile_village_wood.jpg");
    const vCobble = GFX.getImg("assets/village/tiles/tile_village_cobble.jpg");

    // 建立已佔用建築格查詢表，讓桃花樹與石燈籠只長在沒被蓋房的空草地上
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
        const isRoad = unlocked && (x === 15 || y === 16);
        if (!unlocked) {
          if (vGrass) {
            ctx.drawImage(vGrass, px, py, tile + 0.5, tile + 0.5);
            ctx.fillStyle = (x + y) % 2 === 0 ? "rgba(10, 20, 14, 0.72)" : "rgba(14, 24, 18, 0.66)";
            ctx.fillRect(px, py, tile + 0.5, tile + 0.5);
          } else {
            ctx.fillStyle = (x + y) % 2 === 0 ? "#141f17" : "#18241c";
            ctx.fillRect(px, py, tile, tile);
          }
          if ((x * 7 + y * 13) % 4 === 0) forestSpots.push([px, py]);
        } else if (isRoad) {
          const rTile = ((x === 15 && y >= 13 && y <= 15) && vPlaza) ? vPlaza : ((x === 18 && y === 16 && vWood) ? vWood : ((x + y) % 3 === 0 && vCobble ? vCobble : vPath));
          if (rTile) {
            ctx.drawImage(rTile, px, py, tile + 0.5, tile + 0.5);
            ctx.fillStyle = "rgba(20, 18, 14, 0.12)";
            ctx.fillRect(px, py, tile + 0.5, tile + 0.5);
          } else {
            ctx.fillStyle = (x + y) % 2 === 0 ? "#4d4539" : "#554d40";
            ctx.fillRect(px, py, tile, tile);
          }
        } else {
          const isPondSpot = (x >= 18 && x <= 19 && y >= 18 && y <= 19);
          const isPlazaSpot = (x >= 13 && x <= 17 && y >= 11 && y <= 15);
          const gTile = (isPondSpot && vPond) ? vPond : ((isPlazaSpot && vPlaza) ? vPlaza : (((x * 3 + y * 5) % 4 === 0 && vPetal) ? vPetal : vGrass));
          if (gTile) {
            ctx.drawImage(gTile, px, py, tile + 0.5, tile + 0.5);
            ctx.fillStyle = isPondSpot ? "rgba(12, 34, 38, 0.12)" : ((x + y) % 2 === 0 ? "rgba(16, 30, 18, 0.18)" : "rgba(16, 30, 18, 0.10)");
            ctx.fillRect(px, py, tile + 0.5, tile + 0.5);
          } else {
            ctx.fillStyle = (x + y) % 2 === 0 ? "#345239" : "#3b5b41";
            ctx.fillRect(px, py, tile, tile);
          }
          if (opts && opts.placeMode) {
            ctx.strokeStyle = "rgba(180,255,210,0.22)";
            ctx.strokeRect(px, py, tile, tile);
          }
        }
      }
    }

    // 未拓荒迷霧松竹林（覆蓋在未開墾邊緣，充滿山林層次）
    for (const [fx, fy] of forestSpots) {
      if (vForest) {
        const fSz = tile * 1.65;
        ctx.drawImage(vForest, fx - tile * 0.32, fy - tile * 0.55, fSz, fSz);
      } else {
        ctx.fillStyle = "rgba(56, 110, 72, 0.34)";
        ctx.beginPath(); ctx.arc(fx + tile * 0.5, fy + tile * 0.5, tile * 0.32, 0, Math.PI * 2); ctx.fill();
      }
    }

    // 已開墾封地造景：古風桃花樹與苔蘚石燈籠（遇到建築自動讓位絕不重疊）
    const decorSpots = [
      { x: 10, y: 11, kind: "peach" }, { x: 20, y: 11, kind: "peach" },
      { x: 10, y: 20, kind: "peach" }, { x: 20, y: 19, kind: "peach" },
      { x: 8,  y: 14, kind: "peach" }, { x: 23, y: 15, kind: "peach" },
      { x: 14, y: 15, kind: "lantern" }, { x: 16, y: 15, kind: "lantern" },
      { x: 14, y: 17, kind: "lantern" }, { x: 16, y: 17, kind: "lantern" }
    ];
    for (const dp of decorSpots) {
      if (dp.x < tier.min || dp.x >= tier.max || dp.y < tier.min || dp.y >= tier.max) continue;
      if (occSet.has(`${dp.x},${dp.y}`)) continue;
      const dpx = ox + dp.x * tile, dpy = oy + dp.y * tile;
      if (dpx + tile * 2 < 0 || dpy + tile * 2 < 0 || dpx - tile > cw || dpy - tile > ch) continue;
      if (dp.kind === "peach" && vPeach) {
        ctx.drawImage(vPeach, dpx - tile * 0.35, dpy - tile * 0.65, tile * 1.7, tile * 1.7);
      } else if (dp.kind === "lantern" && vLantern) {
        ctx.drawImage(vLantern, dpx + tile * 0.05, dpy - tile * 0.35, tile * 0.9, tile * 1.2);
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
      const lv = b.lv || 1;
      // 去黑底立體化：移除死板黑方塊，改用柔邊落地橢圓陰影＋Lv.2/3 貼地金光呼吸環！
      ctx.fillStyle = "rgba(0, 0, 0, 0.36)";
      ctx.beginPath();
      ctx.ellipse(bx + bw * 0.5, by + bh * 0.86, bw * 0.48, bh * 0.22, 0, 0, Math.PI * 2);
      ctx.fill();
      if (lv >= 2) {
        const glowA = 0.28 + Math.sin(timeSec * 3.2 + b.x) * 0.10;
        ctx.strokeStyle = lv >= 3 ? `rgba(255, 218, 92, ${glowA})` : `rgba(110, 245, 180, ${glowA})`;
        ctx.lineWidth = lv >= 3 ? 3 : 2;
        ctx.beginPath();
        ctx.ellipse(bx + bw * 0.5, by + bh * 0.84, bw * 0.5, bh * 0.23, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      const bImg = (lv >= 3 && def.imgLv3 ? GFX.getImg(def.imgLv3) : null) || GFX.getImg(def.img);
      if (bImg) {
        // 建築物立繪略高於基台呈現2.5D屋脊立體層次（絕不超出格線寬度擠到鄰居）
        const imgPad = lv >= 3 ? 8 : 5;
        ctx.drawImage(bImg, bx - imgPad, by - imgPad * 2.1, bw + imgPad * 2, bh + imgPad * 2.1);
      } else {
        ctx.fillStyle = def.color; ctx.fillRect(bx + 4, by + 5, bw - 8, bh * 0.48);
        ctx.font = `${Math.max(16, Math.round(tile * 0.68))}px sans-serif`; ctx.textAlign = "center";
        ctx.fillText(def.ico, bx + bw / 2, by + bh * 0.58);
      }

      const lvTag = lv >= 3 ? `👑Lv.${lv}` : (lv === 2 ? `★Lv.${lv}` : `Lv.${lv}`);
      ctx.fillStyle = lv >= 3 ? "rgba(42, 28, 10, 0.92)" : "rgba(14, 12, 10, 0.88)";
      ctx.fillRect(bx + 2, by + bh - 16, bw - 4, 14);
      ctx.fillStyle = lv >= 3 ? "#ffe57f" : "#fff2cc"; ctx.font = "900 9.5px sans-serif"; ctx.textAlign = "center";
      ctx.fillText(`${def.name} ${lvTag}`, bx + bw / 2, by + bh - 5.5);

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

    // 犬村武將（自動讀取便服或戰甲真立繪＋走路彈跳＋左右轉向＋揚塵＋漫畫打架火星！）
    for (const dog of state.dogsVillage) {
      const h = D.heroes.find(x => x.id === dog.heroId);
      if (!h) continue;
      const dx = ox + dog.x * tile + tile * 0.5, dy = oy + dog.y * tile + tile * 0.5;
      if (dx < -48 || dy < -48 || dx > cw + 48 || dy > ch + 48) continue;
      const walkStep = Math.sin(timeSec * 8 + dog.x * 2.5);
      const bob = Math.abs(walkStep) * 3.8;
      if (dog.fightTimer > 0) {
        // 告別兩個圓圈互撞：改用金色十字劍氣閃＋動感水墨煙塵雲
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
          ctx.beginPath(); ctx.arc(dx - (dog.vx >= 0 ? 6 : -6), dy + tile * 0.28, 3, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = "rgba(0,0,0,0.42)";
        ctx.beginPath(); ctx.ellipse(dx, dy + tile * 0.3, tile * 0.32, tile * 0.13, 0, 0, Math.PI * 2); ctx.fill();
        const cImg = GFX.getImg(h.imgCasual) || GFX.getImg(h.imgBattle);
        if (cImg) {
          ctx.save();
          ctx.translate(dx, dy - bob);
          ctx.rotate(walkStep * 0.06);
          ctx.scale(dog.vx < 0 ? -1 : 1, 1);
          ctx.drawImage(cImg, -tile * 0.58, -tile * 0.78, tile * 1.16, tile * 1.16);
          ctx.restore();
        } else {
          ctx.fillStyle = dog.demonAfterglow > 0 ? "#9c42cf" : h.color;
          ctx.beginPath(); ctx.arc(dx, dy - bob, tile * 0.26, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = "#fff5dc"; ctx.lineWidth = 1.4; ctx.stroke();
        }
        ctx.fillStyle = "#fff"; ctx.font = "900 9.5px sans-serif"; ctx.textAlign = "center";
        ctx.strokeStyle = "rgba(0,0,0,0.88)"; ctx.lineWidth = 2.5;
        const lbl = phase.isNight && !dog.demonAfterglow ? `${h.name} Zzz` : h.name;
        ctx.strokeText(lbl, dx, dy - tile * 0.62 - bob); ctx.fillText(lbl, dx, dy - tile * 0.62 - bob);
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
    if (phase.tint !== "rgba(0,0,0,0)") { ctx.fillStyle = phase.tint; ctx.fillRect(0, 0, cw, ch); }
    ctx.restore();
    return phase;
  }

  return { render, getDayPhase, canPlaceBuilding, bindInteractions, cycleZoom, triggerUpgradeFx };
})();
