export function drawHighlightColors(isInvalid = false) {
  return isInvalid
    ? { bg: '#fee2e2', border: '#dc2626', text: '#7f1d1d', glow: 'rgba(220, 38, 38, 0.5)' }
    : { bg: '#fef08a', border: '#ea580c', text: '#7c2d12', glow: 'rgba(245, 158, 11, 0.72)' };
}

export function drawTick45(ctx, x, y, len, color, width = 1.9) {
  const half = len / 2;
  ctx.strokeStyle = color; ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x - half * 0.707, y + half * 0.707);
  ctx.lineTo(x + half * 0.707, y - half * 0.707);
  ctx.stroke();
}

export function matchesHighlight(activeHighlight, key) {
  return Boolean(activeHighlight?.key && key && activeHighlight.key === key);
}

/**
 * Draws the vertical 2-line stacked window elevation box (C1 above C2) with independent per-row highlight & tap targets.
 * @param {CanvasRenderingContext2D} ctx
 * @param {any} tag
 * @param {string} font
 * @param {{ key: string | null, is_invalid: boolean }} activeHighlight
 */
export function drawWindowStackedTag(ctx, tag, font, activeHighlight, pendingDims = null) {
  const r1 = tag.row_c1_rect_screen;
  const r2 = tag.row_c2_rect_screen;

  ctx.save();
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (const row of [r1, r2]) {
    const isHl = matchesHighlight(activeHighlight, row.highlight_key);
    const pending = pendingDims?.get?.(row.highlight_key);
    const label = pending ? `${row.highlight_key.endsWith('c1_mm') ? 'C1' : 'C2'}: ${pending.value}*` : row.text;
    const rx = row.x - 2, ry = row.y - 1, rw = row.w + 4, rh = row.h + 2;
    if (isHl) {
      const c = drawHighlightColors(activeHighlight.is_invalid);
      ctx.save();
      ctx.shadowColor = c.glow;
      ctx.shadowBlur = 12;
      ctx.fillStyle = c.bg;
      ctx.strokeStyle = c.border;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.roundRect(rx, ry, rw, rh, 6);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      ctx.fillStyle = c.text;
    } else if (pending) {
      ctx.fillStyle = '#fef3c7';
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(rx, ry, rw, rh, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#b45309';
    } else {
      ctx.fillStyle = 'rgba(240, 249, 255, 0.96)';
      ctx.strokeStyle = tag.is_invalid ? '#dc2626' : '#0284c7';
      ctx.lineWidth = tag.is_invalid ? 2 : 1.5;
      ctx.beginPath();
      ctx.roundRect(rx, ry, rw, rh, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#075985';
    }
    ctx.fillText(label, rx + rw / 2, ry + rh / 2 + 0.5);
  }
  ctx.restore();

  return [
    { kind: 'window', id: `${tag.mod_id}_C1`, sideId: tag.side_id, sideName: tag.side_name, modId: tag.mod_id, initialFocusField: 'c1_mm', hit: tag.hit_c1, cursor: 'pointer', priority: 3 },
    { kind: 'window', id: `${tag.mod_id}_C2`, sideId: tag.side_id, sideName: tag.side_name, modId: tag.mod_id, initialFocusField: 'c2_mm', hit: tag.hit_c2, cursor: 'pointer', priority: 3 }
  ];
}

/**
 * Draws the vertical 2-line stacked beam box (`Dầm` width above `Đáy` bottom height) with independent per-row edit targets.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} cx
 * @param {number} cy
 * @param {{ id: string, width_mm: number, bottom_height_mm?: number }} mod
 * @param {string} sideId
 * @param {string} sideName
 * @param {string} font
 * @param {{ key: string | null, is_invalid: boolean }} activeHighlight
 * @param {Map<string, any> | null} pendingDims
 */
export function drawBeamStackedTag(ctx, cx, cy, mod, sideId, sideName, font, activeHighlight, pendingDims = null) {
  const kW = `beam:${mod.id}:width_mm`;
  const kB = `beam:${mod.id}:bottom_height_mm`;
  const pW = pendingDims?.get?.(kW);
  const pB = pendingDims?.get?.(kB);
  const rows = [
    { key: kW, field: 'width_mm', text: pW ? `Dầm ${pW.value}*` : `Dầm ${mod.width_mm || 220}`, pending: Boolean(pW) },
    { key: kB, field: 'bottom_height_mm', text: pB ? `Đáy ${pB.value}*` : `Đáy ${mod.bottom_height_mm || 2400}`, pending: Boolean(pB) }
  ];

  ctx.save();
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const rowH = 22, gap = 3;
  const maxW = Math.max(...rows.map((r) => ctx.measureText(r.text).width)) + 16;
  const totalH = rowH * 2 + gap;
  const topY = cy - totalH / 2;
  const hits = [];

  rows.forEach((row, idx) => {
    const ry = topY + idx * (rowH + gap);
    const rx = cx - maxW / 2;
    const isHl = matchesHighlight(activeHighlight, row.key);
    if (isHl) {
      const c = drawHighlightColors(activeHighlight.is_invalid);
      ctx.save();
      ctx.shadowColor = c.glow; ctx.shadowBlur = 12;
      ctx.fillStyle = c.bg; ctx.strokeStyle = c.border; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.roundRect(rx, ry, maxW, rowH, 6); ctx.fill(); ctx.stroke();
      ctx.restore();
      ctx.fillStyle = c.text;
    } else if (row.pending) {
      ctx.fillStyle = '#fef3c7'; ctx.strokeStyle = '#d97706'; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.roundRect(rx, ry, maxW, rowH, 6); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#b45309';
    } else {
      ctx.fillStyle = '#4338ca'; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.roundRect(rx, ry, maxW, rowH, 6); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#f8fafc';
    }
    ctx.fillText(row.text, cx, ry + rowH / 2 + 0.5);
    hits.push({
      kind: 'overlay', id: `${mod.id}_${row.field}`, sideId, sideName, modId: mod.id, modType: 'beam',
      initialFocusField: row.field,
      hit: { cx, cy: ry + rowH / 2, half_w: Math.max(24, maxW / 2 + 2), half_h: Math.max(14, rowH / 2 + 2) },
      cursor: 'pointer', priority: 3
    });
  });

  ctx.restore();
  return hits;
}

/**
 * Draws the interior CAD cross-dimension line perpendicular to a curtain wall (#059669).
 * @param {CanvasRenderingContext2D} ctx
 * @param {Array<any>} crossDims
 * @param {(wx: number, wy: number) => [number, number]} w2s
 * @param {string} font
 * @param {{ key: string | null, is_invalid: boolean }} activeHighlight
 * @param {Map<string, any> | null} pendingDims
 */
export function drawCurtainCrossDims(ctx, crossDims, w2s, font, activeHighlight, pendingDims = null) {
  const hits = [];
  for (const cd of crossDims || []) {
    const baseCol = cd.is_invalid ? '#dc2626' : '#059669';
    const [sx1, sy1] = w2s(cd.line_p1.x, cd.line_p1.y);
    const [sx2, sy2] = w2s(cd.line_p2.x, cd.line_p2.y);
    const dx = sx2 - sx1, dy = sy2 - sy1;
    const lenPx = Math.hypot(dx, dy) || 1;
    const ux = dx / lenPx, uy = dy / lenPx;
    const nx = -uy, ny = ux;
    const usableSpan = Math.max(0, cd.room_inner_span_mm - (cd.col_proj_mm || 0));
    const pWidth = pendingDims?.get?.(`curtain:${cd.curtain_id}:width_mm`);
    const pNet = pendingDims?.get?.(`curtain:${cd.curtain_id}:net_clear_mm`);

    ctx.save();
    ctx.strokeStyle = baseCol;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(sx1, sy1);
    ctx.lineTo(sx2, sy2);
    ctx.stroke();

    // Small perpendicular extension stubs at both room inner faces
    ctx.beginPath();
    ctx.moveTo(sx1 - nx * 10, sy1 - ny * 10); ctx.lineTo(sx1 + nx * 10, sy1 + ny * 10);
    ctx.moveTo(sx2 - nx * 10, sy2 - ny * 10); ctx.lineTo(sx2 + nx * 10, sy2 + ny * 10);
    ctx.stroke();

    let flip = 0;
    for (const seg of cd.segments) {
      let label = seg.label;
      let isPending = false;
      if (seg.kind === 'curtain_x') {
        if (pWidth) { label = `${Math.round(Number(pWidth.value))}*`; isPending = true; }
        else if (pNet) { label = `${Math.max(0, Math.round(usableSpan - Number(pNet.value)))}*`; isPending = true; }
      } else if (seg.kind === 'net_clear_after_curtain') {
        if (pNet) { label = `${Math.round(Number(pNet.value))}*`; isPending = true; }
        else if (pWidth) { label = `${Math.max(0, Math.round(usableSpan - Number(pWidth.value)))}*`; isPending = true; }
      }

      const t0 = seg.start_mm / Math.max(1, cd.room_inner_span_mm);
      const t1 = seg.end_mm / Math.max(1, cd.room_inner_span_mm);
      const p1x = sx1 + dx * t0, p1y = sy1 + dy * t0;
      const p2x = sx1 + dx * t1, p2y = sy1 + dy * t1;
      const segPx = Math.hypot(p2x - p1x, p2y - p1y);

      drawTick45(ctx, p1x, p1y, 10, baseCol, 1.8);
      drawTick45(ctx, p2x, p2y, 10, baseCol, 1.8);

      ctx.font = font;
      const tw = ctx.measureText(label).width;
      const isTight = segPx < tw + 14;
      const yOff = isTight ? (flip++ % 2 === 0 ? -24 : 24) : -14;
      const mx = (p1x + p2x) / 2;
      const my = (p1y + p2y) / 2;
      const tx = mx + nx * yOff;
      const ty = my + ny * yOff;

      if (isTight) {
        ctx.strokeStyle = baseCol;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(mx, my);
        ctx.lineTo(tx, ty);
        ctx.stroke();
      }

      const isHl = matchesHighlight(activeHighlight, seg.highlight_key);
      const padX = 6, boxH = 22, boxW = tw + padX * 2;
      if (isHl) {
        const c = drawHighlightColors(activeHighlight.is_invalid);
        ctx.save();
        ctx.shadowColor = c.glow;
        ctx.shadowBlur = 12;
        ctx.fillStyle = c.bg;
        ctx.strokeStyle = c.border;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.roundRect(tx - boxW / 2, ty - boxH / 2, boxW, boxH, 5);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
        ctx.fillStyle = c.text;
      } else if (isPending) {
        ctx.fillStyle = '#fef3c7';
        ctx.strokeStyle = '#d97706';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.roundRect(tx - boxW / 2, ty - boxH / 2, boxW, boxH, 5);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#b45309';
      } else {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
        ctx.strokeStyle = baseCol;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(tx - boxW / 2, ty - boxH / 2, boxW, boxH, 5);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = baseCol;
      }
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, tx, ty + 0.5);

      if (seg.editable_target) {
        const t = seg.editable_target;
        hits.push(
          t.kind === 'overlay'
            ? { kind: 'overlay', id: `${seg.id}_HIT`, sideId: t.sideId, modId: t.modId, modType: 'curtain_box', initialFocusField: t.field || 'width_mm', curtainSpanMm: t.spanMm, hit: { cx: tx, cy: ty, half_w: Math.max(26, boxW / 2 + 4), half_h: Math.max(26, boxH / 2 + 4) }, cursor: 'pointer', priority: 1 }
            : { kind: 'column', id: t.id, colKind: t.kind, sideName: t.sideName, hit: { cx: tx, cy: ty, half_w: Math.max(26, boxW / 2 + 4), half_h: Math.max(26, boxH / 2 + 4) }, cursor: 'pointer', priority: 1 }
        );
      }
    }
    ctx.restore();
  }
  return hits;
}

/**
 * Highlights a column's active R1 or R2 dimension edge + floating pill tag on canvas.
 * Matches keys `col:<id>:r1_mm|r2_mm` and `col_single:<id>:r1_mm|r2_mm`.
 */
export function drawColumnDimHighlight(ctx, col, pts, w2s, activeHighlight, font) {
  const key = activeHighlight?.key;
  if (!key || !col?.id || !Array.isArray(pts) || pts.length < 4) return;
  const isR1 = key === `col:${col.id}:r1_mm` || key === `col_single:${col.id}:r1_mm`;
  const isR2 = key === `col:${col.id}:r2_mm` || key === `col_single:${col.id}:r2_mm`;
  if (!isR1 && !isR2) return;

  const isCornerFree = col.kind === 'col_corner' && Array.isArray(col.attachedEdges) && col.attachedEdges.length >= 2;
  const isFreeMid = col.kind === 'mid';
  const [pA, pB] = isCornerFree
    ? (isR1 ? [pts[1], pts[2]] : [pts[3], pts[2]])
    : isFreeMid
      ? (isR1 ? [pts[3], pts[2]] : [pts[1], pts[2]])
      : (isR1 ? [pts[3], pts[2]] : [pts[1], pts[2]]);

  const c = drawHighlightColors(activeHighlight.is_invalid);
  const sPts = pts.map(([x, y]) => w2s(x, y));
  let cx = 0, cy = 0;
  for (const [sx, sy] of sPts) { cx += sx; cy += sy; }
  cx /= sPts.length; cy /= sPts.length;

  ctx.save();
  ctx.shadowColor = c.glow;
  ctx.shadowBlur = 12;
  ctx.strokeStyle = c.border;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  sPts.forEach(([sx, sy], i) => { if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy); });
  ctx.closePath();
  ctx.stroke();

  const [a1, a2] = w2s(pA[0], pA[1]);
  const [b1, b2] = w2s(pB[0], pB[1]);
  ctx.lineWidth = 4.6;
  ctx.beginPath();
  ctx.moveTo(a1, a2);
  ctx.lineTo(b1, b2);
  ctx.stroke();
  ctx.restore();
}
