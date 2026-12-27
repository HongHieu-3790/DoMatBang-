import { modRealLen } from '../logic/compiler.js';
import { drawHighlightColors, matchesHighlight } from './canvas_overlays.js';

export const MEP_TYPES = new Set(['socket', 'switch', 'plumbing', 'ac_unit']);

/** Splits a wall side into continuous spans separated by door openings. */
export function getWallSpansForMep(side) {
  const spans = [];
  let cursor = 0;
  let spanStart = 0;
  for (const m of side?.modules || []) {
    const len = modRealLen(m);
    if (len <= 0) continue;
    if (m.type === 'door') {
      if (cursor > spanStart) spans.push({ start: spanStart, end: cursor, len: cursor - spanStart });
      cursor += len;
      spanStart = cursor;
    } else {
      cursor += len;
    }
  }
  if (cursor > spanStart) spans.push({ start: spanStart, end: cursor, len: cursor - spanStart });
  if (!spans.length && cursor > 0) spans.push({ start: 0, end: cursor, len: cursor });
  return spans;
}

/** Returns the active measurement span for an MEP device (respecting door splits when span_idx is set). */
export function resolveMepSpan(side, seg, mod) {
  const fullLen = seg ? seg.len : (side?.modules || []).reduce((a, m) => a + modRealLen(m), 0);
  if (mod?.span_idx === undefined || mod?.span_idx === null) {
    return { start: 0, end: fullLen, len: fullLen, idx: 0 };
  }
  const spans = getWallSpansForMep(side);
  if (!spans.length) return { start: 0, end: fullLen, len: fullLen, idx: 0 };
  const idx = Math.max(0, Math.min(spans.length - 1, Number(mod.span_idx) || 0));
  return { ...spans[idx], idx };
}

/** Compute world point along wall segment for an MEP device respecting anchor ('left'|'right') and door-split span. */
export function resolveMepWorldPos(seg, mod, side = null) {
  const span = side ? resolveMepSpan(side, seg, mod) : { start: 0, end: seg.len, len: seg.len };
  const rawOff = Math.max(0, Number(mod.offset_mm ?? mod.r1_mm) || 0);
  const clamped = Math.min(span.len, rawOff);
  const dist = mod.anchor === 'right'
    ? Math.max(span.start, span.end - clamped)
    : Math.min(span.end, span.start + clamped);
  return {
    wx: seg.sx + seg.vx * dist,
    wy: seg.sy + seg.vy * dist,
    distMm: Math.round(dist)
  };
}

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

export function mepHorizSymbol(mod) {
  const ref = mod.ref_mode === 'left' ? '|→' : mod.ref_mode === 'right' ? '←|' : mod.ref_mode === 'edge' ? (mod.anchor === 'right' ? '←|' : '|→') : '(·)';
  const dir = mod.anchor === 'right' ? '→' : '←';
  return `${ref}${dir}`;
}

export function mepVertSymbol(mode) {
  if (mode === 'bottom' || mode === 'edge') return '⊥';
  if (mode === 'top') return '⊤';
  return '(·)';
}

export function getSocketHeights(mod) {
  const baseMode = mod.z_ref_mode || 'center';
  const list = [{
    idx: 1, key: 'c1_mm', refKey: 'c1_ref_mode',
    mm: Math.round(Number(mod.c1_mm ?? mod.z_mm) || 0),
    refMode: mod.c1_ref_mode || baseMode
  }];
  const cCount = Number(mod.c_count) || 1;
  if (cCount >= 2 || Number(mod.c2_mm) > 0) {
    list.push({ idx: 2, key: 'c2_mm', refKey: 'c2_ref_mode', mm: Math.round(Number(mod.c2_mm) || 0), refMode: mod.c2_ref_mode || baseMode });
  }
  if (cCount >= 3 || Number(mod.c3_mm) > 0) {
    list.push({ idx: 3, key: 'c3_mm', refKey: 'c3_ref_mode', mm: Math.round(Number(mod.c3_mm) || 0), refMode: mod.c3_ref_mode || baseMode });
  }
  (mod.extra_c || []).forEach((it, i) => {
    list.push({ idx: 4 + i, key: `extra_${i}`, refKey: `extra_${i}_ref`, mm: Math.round(Number(it?.mm) || 0), refMode: it?.ref_mode || baseMode });
  });
  return list;
}

export function addSocketHeight(mod) {
  const cur = getSocketHeights(mod);
  const nextIdx = cur.length + 1;
  if (nextIdx === 2) { mod.c_count = Math.max(2, Number(mod.c_count) || 1); if (mod.c2_mm === undefined) mod.c2_mm = 0; }
  else if (nextIdx === 3) { mod.c_count = Math.max(3, Number(mod.c_count) || 1); if (mod.c3_mm === undefined) mod.c3_mm = 0; }
  else {
    mod.c_count = Math.max(3, Number(mod.c_count) || 3);
    mod.extra_c = Array.isArray(mod.extra_c) ? mod.extra_c : [];
    mod.extra_c.push({ mm: 0, ref_mode: 'center' });
  }
  return nextIdx;
}

export function removeSocketHeight(mod, key) {
  if (!mod || key === 'c1_mm' || key === 'z_mm') return false;
  const cur = getSocketHeights(mod);
  if (cur.length <= 1) return false;
  const remaining = cur.filter((h) => h.key !== key);
  if (remaining.length === cur.length) return false;
  mod.c1_mm = remaining[0].mm;
  mod.c1_ref_mode = remaining[0].refMode;
  if (remaining.length >= 2) { mod.c2_mm = remaining[1].mm; mod.c2_ref_mode = remaining[1].refMode; }
  else { delete mod.c2_mm; delete mod.c2_ref_mode; }
  if (remaining.length >= 3) { mod.c3_mm = remaining[2].mm; mod.c3_ref_mode = remaining[2].refMode; }
  else { delete mod.c3_mm; delete mod.c3_ref_mode; }
  const extras = remaining.slice(3).map((h) => ({ mm: h.mm, ref_mode: h.refMode }));
  if (extras.length) mod.extra_c = extras;
  else delete mod.extra_c;
  mod.c_count = Math.min(3, remaining.length);
  return true;
}

function drawPill(ctx, cx, cy, w, h, text, color, hl) {
  ctx.save();
  if (hl) {
    const c = drawHighlightColors(hl.is_invalid);
    ctx.fillStyle = c.bg; ctx.strokeStyle = c.border; ctx.lineWidth = 2.2;
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.97)'; ctx.strokeStyle = color; ctx.lineWidth = 1.25;
  }
  ctx.beginPath(); ctx.roundRect(cx - w / 2, cy - h / 2, w, h, 5); ctx.fill(); ctx.stroke();
  ctx.fillStyle = hl ? drawHighlightColors(hl.is_invalid).text : color;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, cx, cy + 0.5);
  ctx.restore();
}

/** Draws all MEP items on a wall segment with separate icon & number pills, generous spacing, and anti-overlap. */
export function drawMepWallItems(ctx, side, seg, w2s, inNx, inNy, font, activeHighlight) {
  const hits = [];
  const items = (side.modules || []).filter((m) => MEP_TYPES.has(m.type));
  if (!items.length) return hits;

  const isHorizWall = Math.abs(inNy) >= Math.abs(inNx);
  const pillH = 22, rowGap = 6, colGap = 4;
  const iconW = 42, numW = 54, groupW = iconW + colGap + numW;

  const prepared = items.map((m) => {
    const { wx, wy } = resolveMepWorldPos(seg, m, side);
    const [sx, sy] = w2s(wx, wy);
    return { m, sx, sy, drawX: sx + inNx * (38 + groupW / 2) };
  });

  if (isHorizWall && prepared.length > 1) {
    prepared.sort((a, b) => a.drawX - b.drawX);
    const minStep = groupW + 10;
    for (let i = 1; i < prepared.length; i++) {
      if (prepared[i].drawX - prepared[i - 1].drawX < minStep) {
        prepared[i].drawX = prepared[i - 1].drawX + minStep;
      }
    }
    const origAvg = prepared.reduce((s, p) => s + p.sx, 0) / prepared.length;
    const drawAvg = prepared.reduce((s, p) => s + p.drawX, 0) / prepared.length;
    for (const p of prepared) p.drawX -= (drawAvg - origAvg);
  }

  for (const { m, sx, sy, drawX } of prepared) {
    const ox = sx + inNx * 16;
    const oy = sy + inNy * 16;
    const color = m.type === 'socket' ? '#7c3aed' : m.type === 'switch' ? '#d97706' : m.type === 'plumbing' ? '#2563eb' : '#0369a1';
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

    const addBtnH = m.type === 'socket' ? 20 : 0;
    const totalH = rows.length * pillH + (rows.length - 1) * rowGap + (addBtnH ? rowGap + addBtnH : 0);
    const baseCx = isHorizWall ? drawX : sx + inNx * (38 + groupW / 2);
    const startY = sy + inNy * (34 + (Math.abs(inNy) > 0.5 ? totalH / 2 : 0)) - totalH / 2 + pillH / 2;
    const iconCx = baseCx - groupW / 2 + iconW / 2;
    const numCx = baseCx + groupW / 2 - numW / 2;

    if (isHorizWall && Math.abs(baseCx - ox) > 6) {
      ctx.save();
      ctx.strokeStyle = color; ctx.globalAlpha = 0.35; ctx.lineWidth = 1; ctx.setLineDash([2, 2]);
      ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(baseCx, startY - pillH / 2); ctx.stroke();
      ctx.restore();
    }

    hits.push({
      kind: 'overlay', id: m.id, sideId: side.id, sideName: side.name, modId: m.id, modType: m.type,
      initialFocusField: offKey, mepPart: 'icon',
      hit: { cx: ox, cy: oy, half_w: 13, half_h: 13 }, cursor: 'pointer', priority: 1
    });

    ctx.save();
    ctx.font = font;
    rows.forEach((r, idx) => {
      const py = startY + idx * (pillH + rowGap);
      const hl = matchesHighlight(activeHighlight, r.hlKey) ? activeHighlight : null;
      drawPill(ctx, iconCx, py, iconW, pillH, r.iconTxt, color, null);
      drawPill(ctx, numCx, py, numW, pillH, r.numTxt, color, hl);
      hits.push({
        kind: 'overlay', id: `${m.id}_${r.field}_icon`, sideId: side.id, sideName: side.name, modId: m.id, modType: m.type,
        initialFocusField: r.field, mepPart: 'icon',
        hit: { cx: iconCx, cy: py, half_w: iconW / 2 + 1, half_h: pillH / 2 + 1 }, cursor: 'pointer', priority: 1
      });
      hits.push({
        kind: 'overlay', id: `${m.id}_${r.field}_num`, sideId: side.id, sideName: side.name, modId: m.id, modType: m.type,
        initialFocusField: r.field, mepPart: 'num',
        hit: { cx: numCx, cy: py, half_w: numW / 2 + 1, half_h: pillH / 2 + 1 }, cursor: 'pointer', priority: 1
      });
    });
    const footerY = startY + rows.length * (pillH + rowGap) - pillH / 2 + 10;
    if (m.type === 'socket') {
      drawPill(ctx, baseCx - 16, footerY, 28, 20, '+', '#0d9488', null);
      hits.push({
        kind: 'overlay', id: `${m.id}_add_c`, sideId: side.id, sideName: side.name, modId: m.id, modType: m.type,
        mepPart: 'add_c',
        hit: { cx: baseCx - 16, cy: footerY, half_w: 16, half_h: 12 }, cursor: 'pointer', priority: 1
      });
      drawPill(ctx, baseCx + 18, footerY, 24, 20, '×', '#dc2626', null);
      hits.push({
        kind: 'overlay', id: `${m.id}_del_dev`, sideId: side.id, sideName: side.name, modId: m.id, modType: m.type,
        mepPart: 'del_dev',
        hit: { cx: baseCx + 18, cy: footerY, half_w: 14, half_h: 12 }, cursor: 'pointer', priority: 1
      });
    } else {
      drawPill(ctx, baseCx, footerY, 26, 20, '×', '#dc2626', null);
      hits.push({
        kind: 'overlay', id: `${m.id}_del_dev`, sideId: side.id, sideName: side.name, modId: m.id, modType: m.type,
        mepPart: 'del_dev',
        hit: { cx: baseCx, cy: footerY, half_w: 15, half_h: 12 }, cursor: 'pointer', priority: 1
      });
    }
    ctx.restore();
  }
  return hits;
}

/** Places an MEP device at the tapped world position along the hit wall segment (defaults: tim/tim, anchor=left). */
export function placeMepOnSide(room, hit, createModule, sideSegments = []) {
  const side = room.wall_sides.find((s) => s.id === hit.sideId);
  if (!side) return null;
  const seg = sideSegments.find((s) => s.id === side.id);
  const added = createModule(hit.armedTool, room.default_cos_mm || side.cos_mm);
  const allIds = new Set(room.wall_sides.flatMap((s) => (s.modules || []).map((m) => m.id)));
  if (!added.id || allIds.has(added.id)) {
    added.id = `E${Date.now().toString(36)}${Math.floor(Math.random() * 999)}`;
  }
  added.ref_mode = added.ref_mode || 'center';
  added.z_ref_mode = added.z_ref_mode || 'center';
  added.anchor = added.anchor || 'left';
  if (seg && Array.isArray(hit.worldPt)) {
    const dx = hit.worldPt[0] - seg.sx;
    const dy = hit.worldPt[1] - seg.sy;
    const proj = Math.max(0, Math.min(seg.len, dx * seg.vx + dy * seg.vy));
    const spans = getWallSpansForMep(side);
    if (spans.length > 1) {
      let bestIdx = 0;
      let bestDist = Infinity;
      spans.forEach((sp, i) => {
        const d = proj < sp.start ? sp.start - proj : proj > sp.end ? proj - sp.end : 0;
        if (d < bestDist) { bestDist = d; bestIdx = i; }
      });
      const sp = spans[bestIdx];
      added.span_idx = bestIdx;
      const local = Math.max(50, Math.min(Math.max(50, sp.len - 50), proj - sp.start));
      const snapped = Math.round(local / 10) * 10;
      if (added.type === 'ac_unit') added.r1_mm = snapped;
      else added.offset_mm = snapped;
    } else {
      const snapped = Math.round(Math.max(50, Math.min(Math.max(50, seg.len - 50), proj)) / 10) * 10;
      if (added.type === 'ac_unit') added.r1_mm = snapped;
      else added.offset_mm = snapped;
    }
  }
  side.modules.push(added);
  return { side, added };
}
