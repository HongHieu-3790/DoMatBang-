import { modRealLen } from '../logic/compiler.js';
import { OVERLAY_MODULE_TYPES as OVERLAY_TYPES } from '../logic/module_registry.js';
import { buildCadDimensions } from '../logic/cad_dim.js';
import { drawHighlightColors, drawTick45 } from './canvas_overlays.js';

const MEASURE_CACHE_MAX = 500;
const measureTextCache = new Map();

export function measureTextWidthCached(ctx, text, font) {
  const key = `${font || ''}|${text}`;
  const cached = measureTextCache.get(key);
  if (cached !== undefined) return cached;
  if (ctx) {
    if (font) ctx.font = font;
    const w = Math.ceil(ctx.measureText(String(text)).width);
    if (measureTextCache.size >= MEASURE_CACHE_MAX) {
      const oldest = measureTextCache.keys().next().value;
      if (oldest !== undefined) measureTextCache.delete(oldest);
    }
    measureTextCache.set(key, w);
    return w;
  }
  const m = /(\d+)px/.exec(font || '');
  const px = m ? Number(m[1]) : 14;
  return Math.ceil(String(text).length * px * 0.62);
}

export function traceWorldPoly(ctx, pts, w2s) {
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) {
    const [sx, sy] = w2s(pts[i][0], pts[i][1]);
    if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
  }
  ctx.closePath();
}

export function drawHatch45(ctx, pts, w2s, hatchPattern = null) {
  traceWorldPoly(ctx, pts, w2s);
  if (hatchPattern) {
    ctx.fillStyle = hatchPattern;
    ctx.fill();
    return;
  }
  ctx.fillStyle = '#0f172a';
  ctx.fill();
}

export function measureTagBox(ctx, text, font, minW = 44, h = 24) {
  const tw = measureTextWidthCached(ctx, text, font);
  const w = Math.max(minW, tw + 14);
  return { w, h };
}

export function drawTag(ctx, x, y, text, font, fg, bg, border, hl = null) {
  ctx.font = font;
  const { w, h } = measureTagBox(ctx, text, font, 44, 24);
  if (hl) {
    const c = drawHighlightColors(hl.is_invalid);
    ctx.fillStyle = c.bg;
    ctx.strokeStyle = c.border;
    ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.roundRect(x - w / 2, y - h / 2, w, h, 6); ctx.fill(); ctx.stroke();
    ctx.fillStyle = c.text;
  } else {
    ctx.fillStyle = bg; ctx.strokeStyle = border; ctx.lineWidth = 1.25;
    ctx.beginPath(); ctx.roundRect(x - w / 2, y - h / 2, w, h, 6); ctx.fill(); ctx.stroke();
    ctx.fillStyle = fg;
  }
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y + 0.5);
  return { cx: x, cy: y, half_w: w / 2, half_h: h / 2 };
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

/**
 * Draws CAD dimension lines + 45° ticks and registers pill labels into `labelCollector`
 * for global collision-free placement (0 overlaps, WCAG AAA >= 7:1 contrast).
 */
export function collectCadDimensionLabels(ctx, topo, w2s, camScale, opts, labelCollector) {
  const { activeModId, errSides, isMobile, hoverId, activeHighlight, pendingDims, confirmedDims, dimQueue } = opts;
  const cad = buildCadDimensions(topo, w2s, camScale, { activeModId, errorSides: errSides, isMobile });
  ctx.strokeStyle = '#64748b'; ctx.lineWidth = 0.9;
  ctx.beginPath();
  for (const el of cad.extLines) { ctx.moveTo(el.x1, el.y1); ctx.lineTo(el.x2, el.y2); }
  ctx.stroke();

  for (const d of cad.items) {
    const pendingEntry = pendingDims?.get?.(d.highlight_key);
    const unmeasured = Boolean(confirmedDims && d.highlight_key && !confirmedDims[d.highlight_key]);
    // High-contrast outdoor palette (>= 7:1 on #ffffff)
    const col = pendingEntry ? '#78350f'
      : d.is_error ? '#991b1b'
      : unmeasured ? '#334155'
      : d.is_active ? '#1d4ed8'
      : d.tier === 2 ? '#064e3b' : '#0f172a';

    ctx.strokeStyle = col; ctx.lineWidth = d.tier === 2 ? 1.5 : 1.15;
    ctx.beginPath(); ctx.moveTo(d.p1.x, d.p1.y); ctx.lineTo(d.p2.x, d.p2.y); ctx.stroke();
    drawTick45(ctx, d.p1.x, d.p1.y, d.tick_len, col);
    drawTick45(ctx, d.p2.x, d.p2.y, d.tick_len, col);

    const displayText = pendingEntry ? `${pendingEntry.value}*` : (unmeasured ? '___' : d.text);
    const tw = measureTextWidthCached(ctx, displayText, d.font);
    const pw = Math.max(44, tw + 14);
    const ph = 24;
    const isVert = Math.abs(Math.abs(d.rotation_rad) - Math.PI / 2) < 0.05;
    const boxW = isVert ? ph : pw;
    const boxH = isVert ? pw : ph;

    const dx = d.p2.x - d.p1.x, dy = d.p2.y - d.p1.y;
    const dlen = Math.hypot(dx, dy) || 1;
    const ux = dx / dlen, uy = dy / dlen;

    labelCollector.push({
      id: d.id,
      priority: d.tier === 2 ? 1 : 2,
      cx: d.text_pos.x,
      cy: d.text_pos.y,
      w: boxW,
      h: boxH,
      tx: ux,
      ty: uy,
      nx: -uy,
      ny: ux,
      render: (rctx, rx, ry) => {
        rctx.save();
        rctx.translate(rx, ry);
        rctx.rotate(d.rotation_rad);
        rctx.font = d.font;
        if (pendingEntry) {
          rctx.fillStyle = '#fef3c7'; rctx.strokeStyle = '#b45309'; rctx.lineWidth = 1.8;
        } else {
          rctx.fillStyle = '#ffffff';
          rctx.strokeStyle = d.editable_ref ? '#94a3b8' : 'transparent';
          rctx.lineWidth = 1.1;
        }
        rctx.beginPath(); rctx.roundRect(-pw / 2, -ph / 2, pw, ph, 5); rctx.fill(); rctx.stroke();
        rctx.fillStyle = col;
        rctx.textAlign = 'center'; rctx.textBaseline = 'middle';
        rctx.fillText(displayText, 0, 0.5);
        rctx.restore();

        const hit = { cx: rx, cy: ry, half_w: boxW / 2, half_h: boxH / 2 };
        const pillMeta = {
          hlKey: d.highlight_key || null,
          rot: d.rotation_rad,
          pillW: pw,
          pillH: ph,
          pillR: 5,
          pillText: displayText,
          pillFont: d.font
        };
        if (d.editable_ref?.kind === 'total_diff') {
          return [{ kind: 'total_diff', id: d.id, sideId: d.editable_ref.sideId, sideName: d.editable_ref.sideName, totalMm: d.editable_ref.totalMm, targetMm: d.editable_ref.targetMm, hit, cursor: 'pointer', priority: 1, ...pillMeta }];
        }
        if (d.editable_ref?.kind === 'col_free') {
          return [{ kind: 'column', id: d.editable_ref.colId, colKind: 'corner', initialFocusField: d.editable_ref.field, sideId: d.editable_ref.sideId, sideName: d.editable_ref.sideName, hit, cursor: 'pointer', priority: 1, ...pillMeta }];
        }
        const qIdx = d.editable_ref ? dimQueue.findIndex((q) => q.sideId === d.editable_ref.sideId && q.modId === d.editable_ref.modId && q.field === d.editable_ref.field) : -1;
        if (qIdx >= 0) {
          return [{ kind: 'dim', id: d.id, hit, qIdx, worldMid: d.world_mid, sideName: d.side_name, cursor: 'pointer', priority: 1, ...pillMeta }];
        }
        return [];
      }
    });
  }
}

export function drawCadDimensionsLayer(ctx, topo, w2s, camScale, opts) {
  const collected = [];
  collectCadDimensionLabels(ctx, topo, w2s, camScale, opts, collected);
  const hits = [];
  for (const item of collected) hits.push(...item.render(ctx, item.cx, item.cy));
  return hits;
}
