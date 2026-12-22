window.SHIN_VILLAGE = (function () {
  const DAY_SEC = 360;
  const cam = { x: 0, y: 0, zoom: 1.0, dragging: false, lx: 0, ly: 0 };

  function getDayPhase(daySec) {
    const p = (daySec % DAY_SEC) / DAY_SEC;
    const dayNum = Math.floor(daySec / DAY_SEC) + 1;
    if (p < 0.17) return { dayNum, label: `🌅 清晨 · 第${dayNum}天`, tint: "rgba(255, 214, 145, 0.10)", isNight: false };
    if (p < 0.58) return { dayNum, label: `☀️ 白天 · 第${dayNum}天`, tint: "rgba(0,0,0,0)", isNight: false };
    if (p < 0.75) return { dayNum, label: `🌇 黃昏開飯 · 第${dayNum}天`, tint: "rgba(255, 118, 52, 0.18)", isNight: false };
    return { dayNum, label: `🌙 深夜 · 第${dayNum}天`, tint: "rgba(12, 22, 58, 0.44)", isNight: true };
  }

  function bindCanvasDrag(canvas) {
    canvas.addEventListener("pointerdown", (e) => {
      cam.dragging = true; cam.lx = e.clientX; cam.ly = e.clientY;
    });
    window.addEventListener("pointermove", (e) => {
      if (!cam.dragging) return;
      cam.x = Math.max(-280, Math.min(280, cam.x + (e.clientX - cam.lx)));
      cam.y = Math.max(-240, Math.min(240, cam.y + (e.clientY - cam.ly)));
      cam.lx = e.clientX; cam.ly = e.clientY;
    });
    window.addEventListener("pointerup", () => { cam.dragging = false; });
  }

  function cycleZoom() {
    cam.zoom = cam.zoom < 1.15 ? 1.35 : (cam.zoom < 1.5 ? 0.85 : 1.0);
    return cam.zoom;
  }

  function render(canvas, state, timeSec) {
    const D = window.SHIN_DATA;
    const GFX = window.SHIN_BOARD_GFX;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const cw = Math.max(260, Math.floor(rect.width));
    const ch = Math.max(220, Math.floor(rect.height));
    if (canvas.width !== Math.floor(cw * dpr) || canvas.height !== Math.floor(ch * dpr)) {
      canvas.width = Math.floor(cw * dpr);
      canvas.height = Math.floor(ch * dpr);
    }

    const ctx = canvas.getContext("2d");
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.fillStyle = "#121a14";
    ctx.fillRect(0, 0, cw, ch);

    const tile = Math.round(Math.min(cw, ch) / 11.2 * cam.zoom);
    const mapPx = tile * 20;
    const ox = Math.floor((cw - mapPx) / 2 + cam.x);
    const oy = Math.floor((ch - mapPx) / 2 + cam.y);
    const phase = getDayPhase(state.daySec);

    // 1. 20×20 水墨拼磚地景（中央 10×10 開放建村，外圈竹林迷霧待拓荒）
    for (let y = 0; y < 20; y++) {
      for (let x = 0; x < 20; x++) {
        const px = ox + x * tile, py = oy + y * tile;
        if (px + tile < 0 || py + tile < 0 || px > cw || py > ch) continue;
        const unlocked = x >= 5 && x < 15 && y >= 5 && y < 15;
        const isRoad = unlocked && (x === 10 || y === 11);
        if (!unlocked) {
          ctx.fillStyle = (x + y) % 2 === 0 ? "#162119" : "#1a261e";
          ctx.fillRect(px, py, tile, tile);
          if ((x * 7 + y * 13) % 5 === 0) {
            ctx.fillStyle = "rgba(62, 118, 78, 0.35)";
            ctx.beginPath(); ctx.arc(px + tile * 0.5, py + tile * 0.5, tile * 0.34, 0, Math.PI * 2); ctx.fill();
          }
        } else if (isRoad) {
          ctx.fillStyle = (x + y) % 2 === 0 ? "#4e463a" : "#564e41";
          ctx.fillRect(px, py, tile, tile);
          ctx.strokeStyle = "rgba(255, 240, 210, 0.12)";
          ctx.strokeRect(px + 1, py + 1, tile - 2, tile - 2);
        } else {
          ctx.fillStyle = (x + y) % 2 === 0 ? "#35523a" : "#3c5c42";
          ctx.fillRect(px, py, tile, tile);
          ctx.strokeStyle = "rgba(0,0,0,0.12)";
          ctx.strokeRect(px, py, tile, tile);
        }
      }
    }

    // 開放地界金邊
    ctx.strokeStyle = "rgba(234, 185, 85, 0.45)";
    ctx.lineWidth = 2;
    ctx.strokeRect(ox + 5 * tile, oy + 5 * tile, 10 * tile, 10 * tile);

    // 2. 立體建築（固定佔格，升級不膨脹擠到鄰居）
    for (const b of state.buildings) {
      const def = D.buildings.find(x => x.id === b.id);
      if (!def) continue;
      const bx = ox + b.x * tile + 3, by = oy + b.y * tile + 3;
      const bw = def.w * tile - 6, bh = def.h * tile - 6;

      // 投影與石基台
      ctx.fillStyle = "rgba(0,0,0,0.45)";
      ctx.fillRect(bx + 3, by + 6, bw, bh);
      ctx.fillStyle = "#2b251c";
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle = "#eab955"; ctx.lineWidth = 1.8;
      ctx.strokeRect(bx, by, bw, bh);

      const bImg = GFX.getImg(def.img);
      if (bImg) {
        ctx.drawImage(bImg, bx - 4, by - 10, bw + 8, bh + 10);
      } else {
        // 立體屋頂繪製
        ctx.fillStyle = def.color;
        ctx.fillRect(bx + 4, by + 6, bw - 8, bh * 0.48);
        ctx.fillStyle = "rgba(255,255,255,0.18)";
        ctx.fillRect(bx + 4, by + 6, bw - 8, 5);
        ctx.font = `${Math.max(18, Math.round(tile * 0.72))}px sans-serif`;
        ctx.textAlign = "center";
        ctx.fillText(def.ico, bx + bw / 2, by + bh * 0.62);
      }

      // 建築名牌＋待收菜提示氣泡
      ctx.fillStyle = "rgba(15, 13, 10, 0.85)";
      ctx.fillRect(bx + 2, by + bh - 17, bw - 4, 15);
      ctx.fillStyle = "#fff2cc"; ctx.font = "900 10px sans-serif"; ctx.textAlign = "center";
      ctx.fillText(`${def.name} Lv.${b.lv}`, bx + bw / 2, by + bh - 6);

      if (b.pending >= 2) {
        const pyBob = Math.sin(timeSec * 4) * 3;
        ctx.fillStyle = "#ffdf78";
        ctx.beginPath(); ctx.arc(bx + bw - 10, by + 8 + pyBob, 9, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#261605"; ctx.font = "900 9px sans-serif";
        ctx.fillText("+" + Math.floor(b.pending), bx + bw - 10, by + 11 + pyBob);
      }
    }

    // 3. 便服犬武將（散步、打架白煙球、魔化餘韻紫圈）
    for (const dog of state.dogsVillage) {
      const h = D.heroes.find(x => x.id === dog.heroId);
      if (!h) continue;
      const dx = ox + dog.x * tile + tile * 0.5;
      const dy = oy + dog.y * tile + tile * 0.5;
      const bob = Math.abs(Math.sin(timeSec * 6 + dog.x)) * 3;

      ctx.save();
      if (dog.fightTimer > 0) {
        // 漫畫打架白煙球
        const r = tile * (0.48 + Math.sin(timeSec * 22) * 0.08);
        ctx.fillStyle = "rgba(255, 248, 232, 0.9)";
        ctx.beginPath(); ctx.arc(dx, dy, r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#d9342b"; ctx.font = "900 13px sans-serif"; ctx.textAlign = "center";
        ctx.fillText("💢💥", dx, dy + 4);
      } else {
        const cImg = GFX.getImg(h.imgCasual);
        if (cImg) {
          ctx.drawImage(cImg, dx - tile * 0.45, dy - tile * 0.55 - bob, tile * 0.9, tile * 0.9);
        } else {
          ctx.fillStyle = "rgba(0,0,0,0.45)";
          ctx.beginPath(); ctx.ellipse(dx, dy + tile * 0.25, tile * 0.28, tile * 0.12, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = dog.demonAfterglow > 0 ? "#9c42cf" : h.color;
          ctx.beginPath(); ctx.arc(dx, dy - bob, tile * 0.28, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = "#fff5dc"; ctx.lineWidth = 1.6; ctx.stroke();
        }
        ctx.fillStyle = "#fff"; ctx.font = "900 10px sans-serif"; ctx.textAlign = "center";
        ctx.strokeStyle = "rgba(0,0,0,0.8)"; ctx.lineWidth = 2.5;
        const lbl = phase.isNight && !dog.demonAfterglow ? `${h.name} Zzz` : h.name;
        ctx.strokeText(lbl, dx, dy - tile * 0.36 - bob);
        ctx.fillText(lbl, dx, dy - tile * 0.36 - bob);
      }
      ctx.restore();
    }

    // 4. 日夜光影濾鏡
    if (phase.tint !== "rgba(0,0,0,0)") {
      ctx.fillStyle = phase.tint;
      ctx.fillRect(0, 0, cw, ch);
    }
    ctx.restore();
    return phase;
  }

  return { render, getDayPhase, bindCanvasDrag, cycleZoom };
})();
