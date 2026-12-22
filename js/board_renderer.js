window.SHIN_BOARD_GFX = (function () {
  const imgCache = new Map();
  function getImg(src) {
    if (!src) return null;
    if (imgCache.has(src)) {
      const rec = imgCache.get(src);
      return rec.ok ? rec.img : null;
    }
    const img = new Image();
    const rec = { img, ok: false };
    img.onload = () => { rec.ok = true; };
    img.onerror = () => { rec.ok = false; };
    img.src = src;
    imgCache.set(src, rec);
    return null;
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function computeLayout(canvas, cols, rows) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const cw = Math.max(240, Math.floor(rect.width));
    const ch = Math.max(180, Math.floor(rect.height));
    if (canvas.width !== Math.floor(cw * dpr) || canvas.height !== Math.floor(ch * dpr)) {
      canvas.width = Math.floor(cw * dpr);
      canvas.height = Math.floor(ch * dpr);
    }
    const padX = 12, padTop = 26, padBot = 24;
    const cell = Math.floor(Math.min((cw - padX * 2) / cols, (ch - padTop - padBot) / rows));
    const bw = cell * cols;
    const bh = cell * rows;
    const ox = Math.floor((cw - bw) / 2);
    const oy = Math.floor((ch - bh) / 2) + 2;
    return { dpr, cw, ch, cell, bw, bh, ox, oy };
  }

  function drawHpBar3D(ctx, x, y, w, hp, maxHp, ghostHp, healFlash, shield, maxShield) {
    const h = 6;
    const ratio = Math.max(0, Math.min(1, hp / Math.max(1, maxHp)));
    const gRatio = Math.max(0, Math.min(1, ghostHp / Math.max(1, maxHp)));
    ctx.save();
    roundRectPath(ctx, x - 1, y - 1, w + 2, h + 2, 3);
    ctx.fillStyle = "rgba(10, 8, 7, 0.88)";
    ctx.fill();

    // 亮橘延遲殘影條（扣越痛殘影越長！）
    if (gRatio > ratio) {
      ctx.fillStyle = "#ff9d3b";
      ctx.fillRect(x, y, w * gRatio, h);
    }
    // 本體血條（補血亮翠綠湧升）
    const grad = ctx.createLinearGradient(x, y, x, y + h);
    if (healFlash > 0) {
      grad.addColorStop(0, "#7dffbd"); grad.addColorStop(1, "#22b86a");
    } else {
      grad.addColorStop(0, "#ff685e"); grad.addColorStop(1, "#b5201a");
    }
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w * ratio, h);

    // 高光線
    ctx.fillStyle = "rgba(255,255,255,0.28)";
    ctx.fillRect(x, y, w * ratio, 1.5);

    // 刻度線（辨識厚度）
    if (maxHp >= 600) {
      ctx.fillStyle = "rgba(0,0,0,0.45)";
      const segs = Math.min(6, Math.floor(maxHp / 250));
      for (let i = 1; i < segs; i++) ctx.fillRect(x + (w / segs) * i, y, 1, h);
    }
    // 水藍能量盾外框
    if (shield > 0) {
      const sRat = Math.max(0.12, Math.min(1, shield / Math.max(1, maxShield || shield)));
      ctx.strokeStyle = "#6ef0ff";
      ctx.lineWidth = 1.8;
      ctx.strokeRect(x - 1.5, y - 1.5, w * sRat + 3, h + 3);
    }
    ctx.restore();
  }

  function renderBoard(canvas, board, stage, timeSec, opts) {
    const D = window.SHIN_DATA;
    const lay = computeLayout(canvas, stage.cols, stage.rows);
    const ctx = canvas.getContext("2d");
    ctx.save();
    ctx.scale(lay.dpr, lay.dpr);

    // 1. 背景水墨氛圍與微光
    const bgG = ctx.createRadialGradient(lay.cw * 0.5, lay.ch * 0.45, 20, lay.cw * 0.5, lay.ch * 0.5, Math.max(lay.cw, lay.ch) * 0.72);
    bgG.addColorStop(0, opts && opts.isPvpEnemy ? "#2b1d1c" : "#223026");
    bgG.addColorStop(1, "#0d110e");
    ctx.fillStyle = bgG;
    ctx.fillRect(0, 0, lay.cw, lay.ch);

    // 棋盤底座立體陰影框架
    const framePad = 6;
    roundRectPath(ctx, lay.ox - framePad, lay.oy - framePad, lay.bw + framePad * 2, lay.bh + framePad * 2 + 8, 12);
    ctx.fillStyle = "#0a0d0b";
    ctx.fill();
    roundRectPath(ctx, lay.ox - framePad, lay.oy - framePad, lay.bw + framePad * 2, lay.bh + framePad * 2, 12);
    ctx.fillStyle = "#2b251d";
    ctx.fill();
    ctx.strokeStyle = "rgba(234, 185, 85, 0.48)";
    ctx.lineWidth = 1.8;
    ctx.stroke();

    const pathSet = new Set(stage.path.map(([c, r]) => `${c},${r}`));
    const depth = Math.max(4, Math.round(lay.cell * 0.13));

    // 2. 逐列繪製 2.5D 立體格子（下凹青石路 vs 隆起翡翠青石高台）
    for (let r = 0; r < stage.rows; r++) {
      for (let c = 0; c < stage.cols; c++) {
        const x = lay.ox + c * lay.cell;
        const y = lay.oy + r * lay.cell;
        const s = lay.cell;
        const isPath = pathSet.has(`${c},${r}`);
        const isSel = opts && opts.selCell && opts.selCell.c === c && opts.selCell.r === r;

        if (isPath) {
          // 下凹石板道路（內陰影＋磚縫＋微光）
          ctx.fillStyle = (r + c) % 2 === 0 ? "#24211c" : "#292520";
          ctx.fillRect(x, y, s, s);
          // 頂側深陰影創造「高台往下凹」立體感
          const topWall = !pathSet.has(`${c},${r - 1}`);
          if (topWall) {
            const sh = ctx.createLinearGradient(x, y, x, y + depth + 4);
            sh.addColorStop(0, "rgba(0,0,0,0.62)");
            sh.addColorStop(1, "rgba(0,0,0,0)");
            ctx.fillStyle = sh;
            ctx.fillRect(x, y, s, depth + 4);
          }
          // 細石磚紋
          ctx.strokeStyle = "rgba(255, 232, 185, 0.08)";
          ctx.lineWidth = 1;
          ctx.strokeRect(x + 2, y + 2, s - 4, s - 4);
        } else {
          // 隆起 2.5D 厚石高台（先畫下方厚度側壁，再畫斜光頂面）
          const pad = 2;
          const bx = x + pad, by = y + pad, bw = s - pad * 2, bh = s - pad * 2;
          // 底部立體厚度側面
          roundRectPath(ctx, bx, by + 2, bw, bh, 6);
          ctx.fillStyle = "#14221a";
          ctx.fill();
          // 高台頂面（往上抬起 depth*0.45）
          const topY = by - Math.round(depth * 0.45);
          roundRectPath(ctx, bx, topY, bw, bh - Math.round(depth * 0.3), 6);
          const tg = ctx.createLinearGradient(bx, topY, bx, topY + bh);
          if (isSel) {
            tg.addColorStop(0, "#5c7548"); tg.addColorStop(1, "#354b2c");
          } else if ((r + c) % 2 === 0) {
            tg.addColorStop(0, "#385241"); tg.addColorStop(1, "#25392c");
          } else {
            tg.addColorStop(0, "#3f5b48"); tg.addColorStop(1, "#2b4133");
          }
          ctx.fillStyle = tg;
          ctx.fill();

          // 頂邊亮斜光＋石塊刻紋
          ctx.strokeStyle = isSel ? "#ffe57f" : "rgba(182, 238, 198, 0.25)";
          ctx.lineWidth = isSel ? 2 : 1;
          ctx.stroke();

          // 空高台中央淡雅點將星芒印記
          const hasUnit = board.units.some(u => !u.isSupport && u.c === c && u.r === r);
          if (!hasUnit && !opts.isPartner) {
            ctx.fillStyle = isSel ? "rgba(255, 229, 127, 0.65)" : "rgba(210, 245, 218, 0.16)";
            ctx.beginPath();
            ctx.arc(bx + bw / 2, topY + (bh - depth * 0.3) / 2, Math.max(2.5, s * 0.08), 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    }

    // 3. 路面流動行軍虛線箭頭
    ctx.save();
    ctx.strokeStyle = "rgba(234, 185, 85, 0.26)";
    ctx.lineWidth = Math.max(2, lay.cell * 0.06);
    ctx.setLineDash([6, 8]);
    ctx.lineDashOffset = -timeSec * 24;
    ctx.beginPath();
    stage.path.forEach(([c, r], idx) => {
      const px = lay.ox + (c + 0.5) * lay.cell;
      const py = lay.oy + (r + 0.5) * lay.cell;
      if (idx === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke();
    ctx.restore();

    // 4. 敵門（頂端紅瓦牌樓）＆ 我方武聖祭壇（底端翡翠光陣）
    const [sc0, sr0] = stage.path[0];
    const [scE, srE] = stage.path[stage.path.length - 1];
    const gx0 = lay.ox + (sc0 + 0.5) * lay.cell, gy0 = lay.oy + (sr0 + 0.5) * lay.cell;
    const gxE = lay.ox + (scE + 0.5) * lay.cell, gyE = lay.oy + (srE + 0.5) * lay.cell;

    // 敵門光環
    ctx.save();
    ctx.fillStyle = "rgba(205, 52, 42, 0.28)";
    ctx.beginPath(); ctx.arc(gx0, gy0, lay.cell * 0.44, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#7a1d18";
    roundRectPath(ctx, gx0 - lay.cell * 0.38, gy0 - lay.cell * 0.36, lay.cell * 0.76, lay.cell * 0.26, 4);
    ctx.fill();
    ctx.fillStyle = "#ffe6b3"; ctx.font = `900 ${Math.max(9, Math.round(lay.cell * 0.22))}px sans-serif`;
    ctx.textAlign = "center"; ctx.fillText("敵門", gx0, gy0 + 4);

    // 我方大門光陣
    const pulse = 0.85 + Math.sin(timeSec * 3.5) * 0.15;
    ctx.strokeStyle = `rgba(98, 245, 174, ${0.55 * pulse})`;
    ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.arc(gxE, gyE, lay.cell * 0.42 * pulse, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = "#b8ffdc";
    ctx.fillText("帥門", gxE, gyE + 4);
    ctx.restore();

    // 5. 若正在選取高台武將，高亮「棋盤攻擊範圍格」
    if (opts && opts.selUnit && !opts.selUnit.isSupport) {
      const su = opts.selUnit;
      const sh = D.heroes.find(x => x.id === su.heroId);
      if (sh) {
        ctx.save();
        for (let r = 0; r < stage.rows; r++) {
          for (let c = 0; c < stage.cols; c++) {
            if (Math.hypot(c - su.c, r - su.r) <= sh.range + 0.25) {
              ctx.fillStyle = "rgba(255, 224, 102, 0.14)";
              ctx.fillRect(lay.ox + c * lay.cell + 2, lay.oy + r * lay.cell + 2, lay.cell - 4, lay.cell - 4);
            }
          }
        }
        ctx.restore();
      }
    }

    // 6. 路面犬兵與後勤巡邏犬
    for (const u of board.units) {
      const s = u.soldier;
      if (!s || !s.active) continue;
      const pIdx = Math.max(0, Math.min(stage.path.length - 1, s.pathIdx));
      const i0 = Math.floor(pIdx), i1 = Math.min(stage.path.length - 1, i0 + 1), f = pIdx - i0;
      const cx = (stage.path[i0][0] * (1 - f) + stage.path[i1][0] * f + 0.5) * lay.cell + lay.ox;
      const cy = (stage.path[i0][1] * (1 - f) + stage.path[i1][1] * f + 0.5) * lay.cell + lay.oy;
      const r = lay.cell * 0.24;

      ctx.save();
      ctx.fillStyle = "rgba(0,0,0,0.45)";
      ctx.beginPath(); ctx.ellipse(cx, cy + r * 0.85, r * 0.95, r * 0.42, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = u.isSupport ? "#f0c243" : (s.returning ? "#8b98a8" : "#3a8bd4");
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#fff4d2"; ctx.lineWidth = 1.6; ctx.stroke();
      ctx.fillStyle = u.isSupport ? "#1f1505" : "#fff";
      ctx.font = `900 ${Math.max(8, Math.round(lay.cell * 0.2))}px sans-serif`;
      ctx.textAlign = "center";
      ctx.fillText(s.returning ? "下班" : (u.isSupport ? "後勤" : "兵"), cx, cy + 3);
      ctx.restore();
    }

    // 7. 敵軍（插值平滑移動＋投影＋3D 血條殘影）
    for (const e of board.enemies) {
      const pIdx = Math.max(0, Math.min(stage.path.length - 1, e.pathIdx));
      const i0 = Math.floor(pIdx), i1 = Math.min(stage.path.length - 1, i0 + 1), f = pIdx - i0;
      const ex = (stage.path[i0][0] * (1 - f) + stage.path[i1][0] * f + 0.5) * lay.cell + lay.ox;
      const ey = (stage.path[i0][1] * (1 - f) + stage.path[i1][1] * f + 0.5) * lay.cell + lay.oy;
      const bob = Math.abs(Math.sin(timeSec * 8 + e.id)) * 3;
      const rad = lay.cell * (e.isBoss ? 0.36 : 0.25);
      const shakeX = e.hitShake > 0 ? (Math.random() - 0.5) * 5 : 0;

      ctx.save();
      ctx.fillStyle = "rgba(0,0,0,0.5)";
      ctx.beginPath(); ctx.ellipse(ex, ey + rad * 0.82, rad * 0.9, rad * 0.4, 0, 0, Math.PI * 2); ctx.fill();

      const eg = ctx.createRadialGradient(ex - rad * 0.3, ey - bob - rad * 0.3, 2, ex, ey - bob, rad);
      if (e.isBoss) { eg.addColorStop(0, "#ff6859"); eg.addColorStop(1, "#701414"); }
      else if (e.isPvpSent) { eg.addColorStop(0, "#d46bff"); eg.addColorStop(1, "#4c146e"); }
      else if (e.shield > 0) { eg.addColorStop(0, "#6ad7f5"); eg.addColorStop(1, "#1e5c78"); }
      else { eg.addColorStop(0, "#b88a62"); eg.addColorStop(1, "#543723"); }

      ctx.fillStyle = eg;
      ctx.beginPath(); ctx.arc(ex + shakeX, ey - bob, rad, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = e.hitFlash > 0 ? "#ffffff" : "rgba(255,240,210,0.55)";
      ctx.lineWidth = e.hitFlash > 0 ? 2.5 : 1.4;
      ctx.stroke();

      ctx.fillStyle = "#fff"; ctx.font = `900 ${Math.max(9, Math.round(lay.cell * 0.21))}px sans-serif`;
      ctx.textAlign = "center";
      ctx.fillText(e.isBoss ? "王" : (e.isPvpSent ? "魔" : (e.shield > 0 ? "盾" : "鼠")), ex + shakeX, ey - bob + 4);

      drawHpBar3D(ctx, ex - rad * 1.15, ey - rad - 10, rad * 2.3, e.hp, e.maxHp, e.ghostHp, 0, e.shield, e.maxShield);
      ctx.restore();
    }

    // 8. 高台犬武將（立體底座光環＋等級星標＋魔化紅黑焰＋攻擊呼吸感＋支援圖檔自動切換）
    for (const u of board.units) {
      if (u.isSupport) continue;
      const h = D.heroes.find(x => x.id === u.heroId);
      if (!h) continue;
      const ux = lay.ox + (u.c + 0.5) * lay.cell;
      const uy = lay.oy + (u.r + 0.5) * lay.cell - Math.round(depth * 0.35);
      const rad = lay.cell * 0.36;
      const recoil = u.atkAnim > 0 ? Math.sin(u.atkAnim * Math.PI * 5) * 4 : 0;

      ctx.save();
      // 魔化外圈黑紅波動
      if (u.demon) {
        const dp = 1 + Math.sin(timeSec * 8) * 0.08;
        ctx.fillStyle = "rgba(235, 42, 82, 0.26)";
        ctx.beginPath(); ctx.arc(ux, uy, rad * 1.24 * dp, 0, Math.PI * 2); ctx.fill();
      }
      // 腳底投影
      ctx.fillStyle = "rgba(0,0,0,0.55)";
      ctx.beginPath(); ctx.ellipse(ux, uy + rad * 0.78, rad * 0.9, rad * 0.38, 0, 0, Math.PI * 2); ctx.fill();

      const img = getImg(u.demon ? h.imgDemon : h.imgBattle);
      if (img) {
        ctx.drawImage(img, ux - rad * 1.2, uy - rad * 1.35 - recoil, rad * 2.4, rad * 2.4);
      } else {
        // 高質感 2.5D 犬將立體徽章（尚未補齊圖片時一樣超好看）
        const cg = ctx.createRadialGradient(ux - rad * 0.3, uy - rad * 0.35 - recoil, 2, ux, uy - recoil, rad);
        cg.addColorStop(0, u.demon ? "#ff4c6d" : h.color);
        cg.addColorStop(1, u.demon ? "#3b0a18" : "#16211c");
        ctx.fillStyle = cg;
        ctx.beginPath(); ctx.arc(ux, uy - recoil, rad, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = u.demon ? "#ff829b" : "#ffe082";
        ctx.lineWidth = 2.2;
        ctx.stroke();

        // 小狗耳朵剪影
        ctx.fillStyle = u.demon ? "#520d1f" : h.color;
        ctx.beginPath(); ctx.arc(ux - rad * 0.72, uy - rad * 0.58 - recoil, rad * 0.28, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(ux + rad * 0.72, uy - rad * 0.58 - recoil, rad * 0.28, 0, Math.PI * 2); ctx.fill();

        ctx.fillStyle = "#fff9eb";
        ctx.font = `900 ${Math.max(10, Math.round(lay.cell * 0.24))}px sans-serif`;
        ctx.textAlign = "center";
        ctx.fillText(h.name, ux, uy + 4 - recoil);
      }

      // 等級徽章（右下角）與魔化標記（左上角）
      const lvStr = `Lv.${u.lv || 1}`;
      ctx.fillStyle = "rgba(15, 13, 10, 0.88)";
      roundRectPath(ctx, ux - rad, uy + rad * 0.45, rad * 2, 13, 6);
      ctx.fill();
      ctx.strokeStyle = u.demon ? "#ff5c7c" : "rgba(234, 185, 85, 0.7)";
      ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = u.demon ? "#ff9fb2" : "#ffe699";
      ctx.font = "900 9.5px sans-serif"; ctx.textAlign = "center";
      ctx.fillText((u.demon ? "🩸" : "") + lvStr, ux, uy + rad * 0.45 + 10);

      if (u.healFlash > 0) {
        drawHpBar3D(ctx, ux - rad, uy - rad - 8, rad * 2, u.hp, u.maxHp, u.ghostHp, u.healFlash, 0, 0);
      }
      ctx.restore();
    }

    // 9. 攻擊刀光／雷弧／火彈特效
    for (const b of board.beams) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, b.life / b.maxLife);
      ctx.strokeStyle = b.color;
      ctx.lineWidth = b.width || 3;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(lay.ox + (b.c1 + 0.5) * lay.cell, lay.oy + (b.r1 + 0.5) * lay.cell);
      ctx.lineTo(lay.ox + (b.c2 + 0.5) * lay.cell, lay.oy + (b.r2 + 0.5) * lay.cell);
      ctx.stroke();
      ctx.restore();
    }

    // 10. 戰鬥跳字（暴擊粗金震動 vs 刮痧小灰字 vs 補血垂直上浮）
    for (const f of board.fxTexts) {
      const fx = lay.ox + (f.cx + 0.5) * lay.cell + f.ox;
      const fy = lay.oy + (f.cy + 0.5) * lay.cell + f.oy;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, f.life * 2));
      ctx.font = f.big ? "900 15px sans-serif" : "800 11px sans-serif";
      ctx.textAlign = "center";
      ctx.strokeStyle = "rgba(0,0,0,0.85)"; ctx.lineWidth = 3;
      ctx.strokeText(f.text, fx, fy);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, fx, fy);
      ctx.restore();
    }

    ctx.restore();
    return lay;
  }

  return { renderBoard, computeLayout, getImg };
})();
