export function drawHighlightColors(isInvalid = false) {
  return isInvalid
    ? { bg: '#fee2e2', border: '#991b1b', text: '#450a0a', glow: 'rgba(153, 27, 27, 0.4)' }
    : { bg: '#fef08a', border: '#c2410c', text: '#431407', glow: 'rgba(194, 65, 12, 0.5)' };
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

export function drawWindowStackedTag(ctx, tag, font, activeHighlight, pendingDims = null, overrideCenter = null) {
  const origCx = tag.box_rect_screen.x + tag.box_rect_screen.w / 2;
  const origCy = tag.box_rect_screen.y + tag.box_rect_screen.h / 2;
  const dx = overrideCenter ? overrideCenter.x - origCx : 0;
  const dy = overrideCenter ? overrideCenter.y - origCy : 0;

  const r1 = { ...tag.row_c1_rect_screen, x: tag.row_c1_rect_screen.x + dx, y: tag.row_c1_rect_screen.y + dy };
  const r2 = { ...tag.row_c2_rect_screen, x: tag.row_c2_rect_screen.x + dx, y: tag.row_c2_rect_screen.y + dy };

  ctx.save();
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (const row of [r1, r2]) {
    const isHl = matchesHighlight(activeHighlight, row.highlight_key);
    const pending = pendingDims?.get?.(row.highlight_key);
    const label = pending ? `${row.highlight_key.endsWith('c1_mm') ? 'C1' : 'C2'}: ${pending.value}*` : row.text;
    const rx = row.x - 1, ry = row.y, rw = row.w + 2, rh = row.h;
    if (isHl) {
      const c = drawHighlightColors(activeHighlight.is_invalid);
      ctx.fillStyle = c.bg; ctx.strokeStyle = c.border; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.roundRect(rx, ry, rw, rh, 5); ctx.fill(); ctx.stroke();
      ctx.fillStyle = c.text;
    } else if (pending) {
      ctx.fillStyle = '#fef3c7'; ctx.strokeStyle = '#b45309'; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.roundRect(rx, ry, rw, rh, 5); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#78350f';
    } else {
      ctx.fillStyle = '#f0f9ff';
      ctx.strokeStyle = tag.is_invalid ? '#991b1b' : '#0369a1';
      ctx.lineWidth = tag.is_invalid ? 2 : 1.4;
      ctx.beginPath(); ctx.roundRect(rx, ry, rw, rh, 5); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#0c4a6e';
    }
    ctx.fillText(label, rx + rw / 2, ry + rh / 2 + 0.5);
  }
  ctx.restore();

  return [
    { kind: 'window', id: `${tag.mod_id}_C1`, sideId: tag.side_id, sideName: tag.side_name, modId: tag.mod_id, initialFocusField: 'c1_mm', hit: { cx: r1.x + r1.w / 2, cy: r1.y + r1.h / 2, half_w: r1.w / 2, half_h: r1.h / 2 }, cursor: 'pointer', priority: 3 },
    { kind: 'window', id: `${tag.mod_id}_C2`, sideId: tag.side_id, sideName: tag.side_name, modId: tag.mod_id, initialFocusField: 'c2_mm', hit: { cx: r2.x + r2.w / 2, cy: r2.y + r2.h / 2, half_w: r2.w / 2, half_h: r2.h / 2 }, cursor: 'pointer', priority: 3 }
  ];
}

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
  const rowH = 22, gap = 4;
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
      ctx.fillStyle = c.bg; ctx.strokeStyle = c.border; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.roundRect(rx, ry, maxW, rowH, 5); ctx.fill(); ctx.stroke();
      ctx.fillStyle = c.text;
    } else if (row.pending) {
      ctx.fillStyle = '#fef3c7'; ctx.strokeStyle = '#b45309'; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.roundRect(rx, ry, maxW, rowH, 5); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#78350f';
    } else {
      ctx.fillStyle = '#312e81'; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.roundRect(rx, ry, maxW, rowH, 5); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffffff';
    }
    ctx.fillText(row.text, cx, ry + rowH / 2 + 0.5);
    hits.push({
      kind: 'overlay', id: `${mod.id}_${row.field}`, sideId, sideName, modId: mod.id, modType: 'beam',
      initialFocusField: row.field,
      hit: { cx, cy: ry + rowH / 2, half_w: maxW / 2, half_h: rowH / 2 },
      cursor: 'pointer', priority: 3
    });
  });

  ctx.restore();
  return hits;
}

export function drawColumnDimHighlight(ctx, col, pts, w2s, activeHighlight) {
  const key = activeHighlight?.key;
  if (!key || !col?.id || !Array.isArray(pts) || pts.length < 4) return;
  const isR1 = key === `col:${col.id}:r1_mm` || key === `col_single:${col.id}:r1_mm`;
  const isR2 = key === `col:${col.id}:r2_mm` || key === `col_single:${col.id}:r2_mm`;
  const isR3 = key === `col_single:${col.id}:r3_mm`;
  if (!isR1 && !isR2 && !isR3) return;

  const isCornerFree = col.kind === 'col_corner' && Array.isArray(col.attachedEdges) && col.attachedEdges.length >= 2;
  const [pA, pB] = isCornerFree
    ? (isR1 ? [pts[1], pts[2]] : [pts[3], pts[2]])
    : (isR1 ? [pts[3], pts[2]] : (isR3 ? [pts[1], pts[2]] : [pts[0], pts[3]]));

  const c = drawHighlightColors(activeHighlight.is_invalid);
  const sPts = pts.map(([x, y]) => w2s(x, y));
  ctx.save();
  ctx.strokeStyle = c.border;
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  sPts.forEach(([sx, sy], i) => { if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy); });
  ctx.closePath();
  ctx.stroke();

  const [a1, a2] = w2s(pA[0], pA[1]);
  const [b1, b2] = w2s(pB[0], pB[1]);
  ctx.lineWidth = 4.8;
  ctx.beginPath();
  ctx.moveTo(a1, a2); ctx.lineTo(b1, b2);
  ctx.stroke();
  ctx.restore();
}
