import { modRealLen } from '../logic/compiler.js';
import { OVERLAY_TYPES } from '../data/catalog.js';
import { buildCadDimensions } from '../logic/cad_dim.js';
import { drawHighlightColors, drawTick45, matchesHighlight } from './canvas_overlays.js';

export function traceWorldPoly(ctx, pts, w2s) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => {
    const [sx, sy] = w2s(x, y);
    if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
  });
  ctx.closePath();
}

export function drawHatch45(ctx, pts, w2s) {
  ctx.save();
  traceWorldPoly(ctx, pts, w2s);
  ctx.clip();
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [x, y] of pts) {
    const [sx, sy] = w2s(x, y);
    if (sx < minX) minX = sx; if (sy < minY) minY = sy;
    if (sx > maxX) maxX = sx; if (sy > maxY) maxY = sy;
  }
  ctx.strokeStyle = '#475569'; ctx.lineWidth = 0.85;
  ctx.beginPath();
  const h = maxY - minY;
  for (let x = minX - h; x <= maxX + h; x += 6) { ctx.moveTo(x, minY); ctx.lineTo(x + h, maxY); }
  ctx.stroke();
  ctx.restore();
}

export function drawTag(ctx, x, y, text, font, fg, bg, border, hl = null) {
  ctx.font = font;
  const tw = ctx.measureText(text).width;
  const w = tw + 12, h = 21;
  if (hl) {
    const c = drawHighlightColors(hl.is_invalid);
    ctx.save(); ctx.shadowColor = c.glow; ctx.shadowBlur = 12;
    ctx.fillStyle = c.bg; ctx.strokeStyle = c.border; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.roundRect(x - w / 2, y - h / 2, w, h, 5); ctx.fill(); ctx.stroke();
    ctx.restore();
    ctx.fillStyle = c.text;
  } else {
    ctx.fillStyle = bg; ctx.strokeStyle = border; ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.roundRect(x - w / 2, y - h / 2, w, h, 5); ctx.fill(); ctx.stroke();
    ctx.fillStyle = fg;
  }
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y + 0.5);
  return { cx: x, cy: y, half_w: Math.max(26, w / 2 + 5), half_h: Math.max(26, h / 2 + 5) };
}

export function drawCosSymbol(ctx, cx, cy, r = 7, color = '#0f172a', fill = '#ffffff') {
  ctx.fillStyle = fill;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, r, -Math.PI / 2, 0); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, r, Math.PI / 2, Math.PI); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = color; ctx.lineWidth = 1.3;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
}

export function longestSolidMidOffset(side) {
  let cursor = 0, bestLen = -1, bestMid = 0;
  for (const m of side.modules || []) {
    if (OVERLAY_TYPES.has(m.type)) continue;
    const ml = modRealLen(m);
    if (m.type === 'wall' && ml > bestLen) { bestLen = ml; bestMid = cursor + ml / 2; }
    cursor += ml;
  }
  return bestLen >= 400 ? bestMid : -1;
}

/** Draws CAD dimensions layer and returns tappable hitTargets. */
export function drawCadDimensionsLayer(ctx, topo, w2s, camScale, opts) {
  const { activeModId, errSides, isMobile, hoverId, activeHighlight, pendingDims, confirmedDims, dimQueue } = opts;
  const hitTargets = [];
  const cad = buildCadDimensions(topo, w2s, camScale, { activeModId, errorSides: errSides, isMobile });
  ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 0.9;
  ctx.beginPath();
  for (const el of cad.extLines) { ctx.moveTo(el.x1, el.y1); ctx.lineTo(el.x2, el.y2); }
  ctx.stroke();

  for (const d of cad.items) {
    const isHover = hoverId === d.id;
    const isHl = matchesHighlight(activeHighlight, d.highlight_key);
    const pendingEntry = pendingDims?.get?.(d.highlight_key);
    const unmeasured = Boolean(confirmedDims && d.highlight_key && !confirmedDims[d.highlight_key]);
    const displayText = pendingEntry ? `${pendingEntry.value}*` : (unmeasured ? '___' : d.text);
    const hlCol = isHl ? drawHighlightColors(activeHighlight.is_invalid) : null;
    const col = isHl ? hlCol.border : pendingEntry ? '#b45309' : d.is_error ? '#dc2626' : unmeasured ? '#64748b' : d.is_active || isHover ? '#2563eb' : d.tier === 2 ? '#0f766e' : '#334155';
    ctx.strokeStyle = col; ctx.lineWidth = isHl ? 2.4 : (d.tier === 2 ? 1.4 : 1.1);
    ctx.beginPath(); ctx.moveTo(d.p1.x, d.p1.y); ctx.lineTo(d.p2.x, d.p2.y); ctx.stroke();
    drawTick45(ctx, d.p1.x, d.p1.y, d.tick_len, col);
    drawTick45(ctx, d.p2.x, d.p2.y, d.tick_len, col);

    ctx.save(); ctx.translate(d.text_pos.x, d.text_pos.y); ctx.rotate(d.rotation_rad);
    ctx.font = d.font;
    const tw = ctx.measureText(displayText).width;
    if (isHl) {
      ctx.shadowColor = hlCol.glow; ctx.shadowBlur = 12;
      ctx.fillStyle = hlCol.bg; ctx.strokeStyle = hlCol.border; ctx.lineWidth = 2.5;
    } else if (pendingEntry) {
      ctx.fillStyle = '#fef3c7'; ctx.strokeStyle = '#d97706'; ctx.lineWidth = 1.8;
    } else {
      ctx.fillStyle = isHover ? 'rgba(37, 99, 235, 0.14)' : 'rgba(255, 255, 255, 0.94)';
      ctx.strokeStyle = isHover ? '#2563eb' : (d.editable_ref ? '#cbd5e1' : 'transparent');
      ctx.lineWidth = 1;
    }
    ctx.beginPath(); ctx.roundRect(-tw / 2 - 7, -12, tw + 14, 24, 5); ctx.fill(); ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = isHl ? hlCol.text : col; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(displayText, 0, 0.5);
    ctx.restore();

    if (d.editable_ref?.kind === 'total_diff') {
      hitTargets.push({ kind: 'total_diff', id: d.id, sideId: d.editable_ref.sideId, sideName: d.editable_ref.sideName, totalMm: d.editable_ref.totalMm, targetMm: d.editable_ref.targetMm, hit: d.hit_box_screen, cursor: 'pointer', priority: 1 });
    } else if (d.editable_ref?.kind === 'col_free') {
      hitTargets.push({ kind: 'column', id: d.editable_ref.colId, colKind: 'corner', initialFocusField: d.editable_ref.field, sideId: d.editable_ref.sideId, sideName: d.editable_ref.sideName, hit: d.hit_box_screen, cursor: 'pointer', priority: 1 });
    } else {
      const qIdx = d.editable_ref ? dimQueue.findIndex((q) => q.sideId === d.editable_ref.sideId && q.modId === d.editable_ref.modId && q.field === d.editable_ref.field) : -1;
      if (qIdx >= 0) hitTargets.push({ kind: 'dim', id: d.id, hit: d.hit_box_screen, qIdx, worldMid: d.world_mid, sideName: d.side_name, cursor: 'pointer', priority: 1 });
    }
  }
  return hitTargets;
}
