import { drawHighlightColors, matchesHighlight } from './canvas_overlays.js';
import {
  MEP_TYPES, getWallSpansForMep, resolveMepSpan, resolveMepWorldPos,
  mepHorizSymbol, mepVertSymbol, getSocketHeights, addSocketHeight, removeSocketHeight, placeMepOnSide
} from '../logic/mep_geom.js';

export {
  MEP_TYPES, getWallSpansForMep, resolveMepSpan, resolveMepWorldPos,
  mepHorizSymbol, mepVertSymbol, getSocketHeights, addSocketHeight, removeSocketHeight, placeMepOnSide
};

function drawMepSymbol(ctx, type, x, y, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  if (type === 'socket') {
    ctx.beginPath(); ctx.roundRect(-10, -8, 20, 16, 3); ctx.fill(); ctx.stroke();
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(-4, 0, 2, 0, Math.PI * 2); ctx.arc(4, 0, 2, 0, Math.PI * 2); ctx.fill();
  } else if (type === 'switch') {
    ctx.beginPath(); ctx.arc(0, 0, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-4, 4); ctx.lineTo(5, -5); ctx.moveTo(5, -5); ctx.lineTo(1, -5); ctx.moveTo(5, -5); ctx.lineTo(5, -1); ctx.stroke();
  } else if (type === 'plumbing') {
    ctx.beginPath(); ctx.arc(0, 0, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, 4, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill();
  } else if (type === 'ac_unit') {
    ctx.beginPath(); ctx.roundRect(-16, -7, 32, 14, 3); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-11, 2); ctx.lineTo(11, 2); ctx.stroke();
  }
  ctx.restore();
}

function drawPill(ctx, cx, cy, w, h, text, color, hl) {
  if (hl) {
    const c = drawHighlightColors(hl.is_invalid);
    ctx.fillStyle = c.bg; ctx.strokeStyle = c.border; ctx.lineWidth = 2.2;
  } else {
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = color; ctx.lineWidth = 1.3;
  }
  ctx.beginPath(); ctx.roundRect(cx - w / 2, cy - h / 2, w, h, 5); ctx.fill(); ctx.stroke();
  ctx.fillStyle = hl ? drawHighlightColors(hl.is_invalid).text : color;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, cx, cy + 0.5);
}

/**
 * Registers every MEP device (on BOTH horizontal & vertical walls) into global LabelSolver2D
 * as a clean non-overlapping composite card, plus draws viewport-culled symbols on the wall.
 */
export function collectMepWallLabels(ctx, side, seg, w2s, inNx, inNy, font, activeHighlight, viewW, viewH, labelCollector) {
  const items = (side.modules || []).filter((m) => MEP_TYPES.has(m.type));
  if (!items.length) return [];

  const symbolHits = [];
  const pillH = 22, rowGap = 5, colGap = 4;
  const iconW = 42, numW = 54, groupW = iconW + colGap + numW;

  for (const m of items) {
    const { wx, wy } = resolveMepWorldPos(seg, m, side);
    const [sx, sy] = w2s(wx, wy);
    if (sx < -100 || sx > viewW + 100 || sy < -100 || sy > viewH + 100) continue;

    const ox = sx + inNx * 16;
    const oy = sy + inNy * 16;
    const color = m.type === 'socket' ? '#5b21b6' : m.type === 'switch' ? '#92400e' : m.type === 'plumbing' ? '#1d4ed8' : '#0369a1';
    drawMepSymbol(ctx, m.type, ox, oy, color);

    const hSym = mepHorizSymbol(m);
    const offKey = m.type === 'ac_unit' ? 'r1_mm' : 'offset_mm';
    const offVal = Math.round(Number(m[offKey]) || 0);
    const zVal = Math.round(Number(m.z_mm) || 0);

    const rows = [{ field: offKey, axis: 'horiz', iconTxt: hSym, numTxt: String(offVal), hlKey: `${m.type}:${m.id}:offset_mm` }];
    if (m.type === 'socket') {
      for (const h of getSocketHeights(m)) {
        rows.push({
          field: h.key, axis: 'vert', refKey: h.refKey,
          iconTxt: `C${h.idx}${mepVertSymbol(h.refMode)}`,
          numTxt: h.mm > 0 ? String(h.mm) : '—',
          hlKey: `socket:${m.id}:${h.key}`
        });
      }
    } else {
      rows.push({ field: 'z_mm', axis: 'vert', refKey: 'z_ref_mode', iconTxt: mepVertSymbol(m.z_ref_mode), numTxt: String(zVal), hlKey: `${m.type}:${m.id}:z_mm` });
    }

    const footerH = 22;
    const totalH = rows.length * pillH + (rows.length - 1) * rowGap + rowGap + footerH;
    const prefCx = sx + inNx * (34 + groupW / 2);
    const prefCy = sy + inNy * (34 + totalH / 2);
    const isAnyHl = rows.some((r) => matchesHighlight(activeHighlight, r.hlKey));

    labelCollector.push({
      id: `MEP_CARD_${m.id}`,
      priority: isAnyHl ? 0 : 4,
      cx: prefCx,
      cy: prefCy,
      w: groupW + 4,
      h: totalH + 4,
      nx: inNx, ny: inNy, tx: seg.vx, ty: seg.vy,
      render: (rctx, rx, ry) => {
        const hits = [];
        if (Math.hypot(rx - ox, ry - oy) > 22) {
          rctx.save();
          rctx.strokeStyle = color; rctx.globalAlpha = 0.45; rctx.lineWidth = 1; rctx.setLineDash([3, 2]);
          rctx.beginPath(); rctx.moveTo(ox, oy); rctx.lineTo(rx, ry); rctx.stroke();
          rctx.restore();
        }
        rctx.save();
        rctx.font = font;
        const topY = ry - totalH / 2;
        const iconCx = rx - groupW / 2 + iconW / 2;
        const numCx = rx + groupW / 2 - numW / 2;
        rows.forEach((r, idx) => {
          const py = topY + pillH / 2 + idx * (pillH + rowGap);
          const hl = matchesHighlight(activeHighlight, r.hlKey) ? activeHighlight : null;
          drawPill(rctx, iconCx, py, iconW, pillH, r.iconTxt, color, null);
          drawPill(rctx, numCx, py, numW, pillH, r.numTxt, color, hl);
          hits.push({
            kind: 'overlay', id: `${m.id}_${r.field}_icon`, sideId: side.id, sideName: side.name, modId: m.id, modType: m.type,
            initialFocusField: r.field, mepPart: 'icon',
            hit: { cx: iconCx, cy: py, half_w: iconW / 2, half_h: pillH / 2 }, cursor: 'pointer', priority: 1
          });
          hits.push({
            kind: 'overlay', id: `${m.id}_${r.field}_num`, sideId: side.id, sideName: side.name, modId: m.id, modType: m.type,
            initialFocusField: r.field, mepPart: 'num',
            hit: { cx: numCx, cy: py, half_w: numW / 2, half_h: pillH / 2 }, cursor: 'pointer', priority: 1
          });
        });
        const footerY = topY + rows.length * (pillH + rowGap) + footerH / 2;
        if (m.type === 'socket') {
          drawPill(rctx, rx - 22, footerY, 34, footerH, '+', '#065f46', null);
          hits.push({
            kind: 'overlay', id: `${m.id}_add_c`, sideId: side.id, sideName: side.name, modId: m.id, modType: m.type,
            mepPart: 'add_c', hit: { cx: rx - 22, cy: footerY, half_w: 17, half_h: footerH / 2 }, cursor: 'pointer', priority: 1
          });
          drawPill(rctx, rx + 22, footerY, 34, footerH, '×', '#991b1b', null);
          hits.push({
            kind: 'overlay', id: `${m.id}_del_dev`, sideId: side.id, sideName: side.name, modId: m.id, modType: m.type,
            mepPart: 'del_dev', hit: { cx: rx + 22, cy: footerY, half_w: 17, half_h: footerH / 2 }, cursor: 'pointer', priority: 1
          });
        } else {
          drawPill(rctx, rx, footerY, 36, footerH, '×', '#991b1b', null);
          hits.push({
            kind: 'overlay', id: `${m.id}_del_dev`, sideId: side.id, sideName: side.name, modId: m.id, modType: m.type,
            mepPart: 'del_dev', hit: { cx: rx, cy: footerY, half_w: 18, half_h: footerH / 2 }, cursor: 'pointer', priority: 1
          });
        }
        rctx.restore();
        return hits;
      }
    });

    symbolHits.push({
      kind: 'overlay', id: m.id, sideId: side.id, sideName: side.name, modId: m.id, modType: m.type,
      initialFocusField: offKey, mepPart: 'icon',
      hit: { cx: ox, cy: oy, half_w: 13, half_h: 13 }, cursor: 'pointer', priority: 1
    });
  }
  return symbolHits;
}

export function drawMepWallItems(ctx, side, seg, w2s, inNx, inNy, font, activeHighlight) {
  const collected = [];
  const symHits = collectMepWallLabels(ctx, side, seg, w2s, inNx, inNy, font, activeHighlight, 4000, 4000, collected);
  for (const c of collected) symHits.push(...c.render(ctx, c.cx, c.cy));
  return symHits;
}
