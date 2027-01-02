import { escapeHtml } from './chrome.js';

const TOOL_COLORS = {
  socket: '#5b21b6',
  switch: '#92400e',
  plumbing: '#1d4ed8',
  ac_unit: '#0369a1'
};

const MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

/** Returns true if room polygon is CCW in Y-down screen space (signedArea < 0). */
export function isPolygonCcw(fpWalls) {
  if (!Array.isArray(fpWalls) || fpWalls.length < 3) return false;
  let area2 = 0;
  for (let i = 0; i < fpWalls.length; i++) {
    const w = fpWalls[i];
    area2 += w.x1 * w.y2 - w.x2 * w.y1;
  }
  return area2 < -1;
}

function renderMepIcon(type, x, y, color) {
  if (type === 'socket') {
    return `<rect x="${x - 9}" y="${y - 7}" width="18" height="14" rx="3" fill="#fff" stroke="${color}" stroke-width="2"/>` +
      `<circle cx="${x - 3.5}" cy="${y}" r="1.8" fill="${color}"/><circle cx="${x + 3.5}" cy="${y}" r="1.8" fill="${color}"/>`;
  }
  if (type === 'switch') {
    return `<circle cx="${x}" cy="${y}" r="8" fill="#fff" stroke="${color}" stroke-width="2"/>` +
      `<path d="M${x - 3.5} ${y + 3.5} L${x + 4} ${y - 4} M${x + 4} ${y - 4} L${x + 0.5} ${y - 4} M${x + 4} ${y - 4} L${x + 4} ${y - 0.5}" fill="none" stroke="${color}" stroke-width="1.6" stroke-linecap="round"/>`;
  }
  if (type === 'plumbing') {
    return `<circle cx="${x}" cy="${y}" r="8" fill="#fff" stroke="${color}" stroke-width="2"/><circle cx="${x}" cy="${y}" r="3.5" fill="${color}"/>`;
  }
  return `<rect x="${x - 14}" y="${y - 6}" width="28" height="12" rx="3" fill="#fff" stroke="${color}" stroke-width="2"/>` +
    `<line x1="${x - 10}" y1="${y + 2}" x2="${x + 10}" y2="${y + 2}" stroke="${color}" stroke-width="1.6"/>`;
}

/**
 * Renders an infinite horizontal SVG strip:
 *   Left:  Mini room floorplan with inward look arrows (inside room -> wall)
 *   Right: Continuous wall elevations (A, B, C, D...) always viewed from inside the room
 */
export function buildInfiniteMepStripSvg({ room, res, focusedSideId, zp, armedTool }) {
  const fp = res?.floor_plan || {};
  const walls = Array.isArray(fp.walls) ? fp.walls : [];
  const ccw = isPolygonCcw(walls);
  const scale = 0.095; // 1000mm = 95px
  const wallGap = 52;
  const planW = 300;
  const planGap = 38;
  const maxCos = walls.reduce((m, w) => Math.max(m, Number(w.cos_mm) || 2800), 2800);
  const topPad = 48;
  const botPad = 56;
  const stripH = Math.max(300, Math.round(maxCos * scale));

  let curX = planW + planGap;
  const slots = [];
  for (let i = 0; i < walls.length; i++) {
    const fw = walls[i];
    const side = room.wall_sides.find((s) => s.id === fw.id) || room.wall_sides[i];
    const len = Math.max(100, Number(fw.length_mm) || 1000);
    const cos = Math.max(1200, Number(fw.cos_mm) || maxCos);
    const wPx = len * scale;
    const hPx = cos * scale;
    slots.push({ fw, side, len, cos, x: curX, y: topPad + (stripH - hPx), w: wPx, h: hPx });
    curX += wPx + wallGap;
  }

  const baseW = Math.max(820, curX + 20);
  const baseH = topPad + stripH + botPad;
  const z = Math.max(0.25, Math.min(6, zp?.zoom || 1));
  const vw = baseW / z;
  const vh = baseH / z;
  const vx = (baseW - vw) / 2 - (zp?.panX || 0) / z;
  const vy = (baseH - vh) / 2 - (zp?.panY || 0) / z;

  const parts = [];
  parts.push(`<svg class="mev-strip-svg" viewBox="${vx.toFixed(1)} ${vy.toFixed(1)} ${vw.toFixed(1)} ${vh.toFixed(1)}" xmlns="http://www.w3.org/2000/svg">`);

  // Mini floorplan on left
  parts.push(`<g class="mev-mini-plan">`);
  parts.push(`<rect x="10" y="${topPad - 12}" width="${planW - 20}" height="${stripH + 24}" rx="8" fill="#0f172a" stroke="#334155" stroke-width="1.2"/>`);
  parts.push(`<text x="22" y="${topPad + 8}" fill="#38bdf8" font-size="11.5" font-weight="800" font-family="Inter,sans-serif">MẶT BẰNG (HƯỚNG NHÌN TRONG PHÒNG)</text>`);
  if (walls.length) {
    const xs = walls.flatMap((w) => [w.x1, w.x2]);
    const ys = walls.flatMap((w) => [w.y1, w.y2]);
    const minX = Math.min(...xs), maxX = Math.max(...xs);
    const minY = Math.min(...ys), maxY = Math.max(...ys);
    const bw = Math.max(100, maxX - minX), bh = Math.max(100, maxY - minY);
    const sc = Math.min((planW - 76) / bw, (stripH - 44) / bh);
    const px0 = (planW - bw * sc) / 2 - minX * sc;
    const py0 = topPad + 22 + (stripH - 28 - bh * sc) / 2 - minY * sc;
    const tx = (x) => px0 + x * sc;
    const ty = (y) => py0 + y * sc;
    const nSign = ccw ? -1 : 1;
    for (const fw of walls) {
      const active = focusedSideId && fw.id === focusedSideId;
      const dx = fw.x2 - fw.x1, dy = fw.y2 - fw.y1;
      const L = Math.hypot(dx, dy) || 1;
      const nx = (-dy / L) * nSign, ny = (dx / L) * nSign;
      const mx = tx((fw.x1 + fw.x2) / 2), my = ty((fw.y1 + fw.y2) / 2);
      parts.push(`<line x1="${tx(fw.x1).toFixed(1)}" y1="${ty(fw.y1).toFixed(1)}" x2="${tx(fw.x2).toFixed(1)}" y2="${ty(fw.y2).toFixed(1)}" stroke="${active ? '#38bdf8' : '#cbd5e1'}" stroke-width="${active ? 4.5 : 2.8}" stroke-linecap="round" class="mev-plan-wall" data-side-id="${escapeHtml(fw.id)}" style="cursor:pointer"/>`);
      parts.push(`<line x1="${(mx + nx * 16).toFixed(1)}" y1="${(my + ny * 16).toFixed(1)}" x2="${(mx + nx * 4).toFixed(1)}" y2="${(my + ny * 4).toFixed(1)}" stroke="${active ? '#38bdf8' : '#f59e0b'}" stroke-width="1.4"/>`);
      parts.push(`<circle cx="${(mx + nx * 4).toFixed(1)}" cy="${(my + ny * 4).toFixed(1)}" r="2" fill="${active ? '#38bdf8' : '#f59e0b'}"/>`);
      parts.push(`<text x="${(mx - nx * 13).toFixed(1)}" y="${(my - ny * 13 + 3.5).toFixed(1)}" text-anchor="middle" fill="${active ? '#38bdf8' : '#e2e8f0'}" font-size="10.5" font-weight="800" font-family="${MONO}">${escapeHtml(fw.name)}</text>`);
    }
  }
  parts.push(`</g>`);

  // Continuous horizontal strip of wall elevations
  for (const s of slots) {
    const active = focusedSideId && s.fw.id === focusedSideId;
    const mods = Array.isArray(s.side?.modules) ? s.side.modules : [];
    const wallX = (offMm) => s.x + (ccw ? (s.len - offMm) : offMm) * scale;
    const wallY = (zMm) => s.y + (s.cos - zMm) * scale;

    parts.push(`<g class="mev-strip-wall" data-side-id="${escapeHtml(s.fw.id)}" data-wall-x="${s.x.toFixed(1)}" data-wall-y="${s.y.toFixed(1)}" data-wall-len="${s.len}" data-wall-cos="${s.cos}" data-scale="${scale}" data-ccw="${ccw ? 1 : 0}">`);
    parts.push(`<rect x="${s.x.toFixed(1)}" y="${s.y.toFixed(1)}" width="${s.w.toFixed(1)}" height="${s.h.toFixed(1)}" fill="#ffffff" stroke="${active ? '#0284c7' : '#334155'}" stroke-width="${active ? 2.4 : 1.5}" style="cursor:${armedTool ? 'crosshair' : 'default'}"/>`);
    parts.push(`<text x="${(s.x + s.w / 2).toFixed(1)}" y="${(s.y - 12).toFixed(1)}" text-anchor="middle" fill="${active ? '#0284c7' : '#0f172a'}" font-size="12.5" font-weight="800" font-family="Inter,sans-serif">TƯỜNG ${escapeHtml(s.fw.name)} (${Math.round(s.len)} × ${Math.round(s.cos)})</text>`);

    // Render doors & windows from compiled floor_plan
    for (const d of (fp.doors || [])) {
      if (d.side !== s.fw.name) continue;
      const x1 = wallX(d.offset_mm), x2 = wallX(d.offset_mm + d.width_mm);
      const dx = Math.min(x1, x2), dw = Math.abs(x2 - x1), dh = Math.min(s.h, (d.c1_mm || 2200) * scale);
      parts.push(`<rect x="${dx.toFixed(1)}" y="${(s.y + s.h - dh).toFixed(1)}" width="${dw.toFixed(1)}" height="${dh.toFixed(1)}" fill="#fef3c7" stroke="#b45309" stroke-width="1.3"/>`);
      parts.push(`<text x="${(dx + dw / 2).toFixed(1)}" y="${(s.y + s.h - dh / 2).toFixed(1)}" text-anchor="middle" fill="#92400e" font-size="9.5" font-weight="700" font-family="${MONO}">Cửa ${d.width_mm}</text>`);
    }
    for (const w of (fp.windows || [])) {
      if (w.side !== s.fw.name) continue;
      const x1 = wallX(w.offset_mm), x2 = wallX(w.offset_mm + w.width_mm);
      const wx = Math.min(x1, x2), ww = Math.abs(x2 - x1);
      const wy = wallY((w.c1_mm || 900) + (w.c2_mm || 1400));
      const wh = Math.max(8, (w.c2_mm || 1400) * scale);
      parts.push(`<rect x="${wx.toFixed(1)}" y="${wy.toFixed(1)}" width="${ww.toFixed(1)}" height="${wh.toFixed(1)}" fill="#e0f2fe" stroke="#0284c7" stroke-width="1.3"/>`);
      parts.push(`<text x="${(wx + ww / 2).toFixed(1)}" y="${(wy + wh / 2).toFixed(1)}" text-anchor="middle" fill="#0369a1" font-size="9.5" font-weight="700" font-family="${MONO}">CS ${w.width_mm}</text>`);
    }

    // Render MEP items on this wall
    for (const m of mods) {
      if (!TOOL_COLORS[m.type]) continue;
      const off = Number(m.offset_mm ?? m.r1_mm ?? 500);
      const zm = Number(m.z_mm ?? m.c1_mm ?? 400);
      const cx = wallX(off), cy = wallY(zm), col = TOOL_COLORS[m.type];
      parts.push(`<g class="mev-strip-item" data-side-id="${escapeHtml(s.fw.id)}" data-mod-id="${escapeHtml(m.id)}" style="cursor:pointer">`);
      parts.push(`<line x1="${cx.toFixed(1)}" y1="${cy.toFixed(1)}" x2="${cx.toFixed(1)}" y2="${(s.y + s.h).toFixed(1)}" stroke="${col}" stroke-width="0.9" stroke-dasharray="3 2" opacity="0.5"/>`);
      parts.push(renderMepIcon(m.type, cx, cy, col));
      parts.push(`<text x="${cx.toFixed(1)}" y="${(cy - 12).toFixed(1)}" text-anchor="middle" fill="${col}" font-size="9.5" font-weight="800" font-family="${MONO}">Z:${Math.round(zm)} X:${Math.round(off)}</text>`);
      parts.push(`</g>`);
    }
    // Bottom baseline total dim
    parts.push(`<line x1="${s.x.toFixed(1)}" y1="${(s.y + s.h + 18).toFixed(1)}" x2="${(s.x + s.w).toFixed(1)}" y2="${(s.y + s.h + 18).toFixed(1)}" stroke="#475569" stroke-width="1"/>`);
    parts.push(`<text x="${(s.x + s.w / 2).toFixed(1)}" y="${(s.y + s.h + 33).toFixed(1)}" text-anchor="middle" fill="#0f172a" font-size="10.5" font-weight="800" font-family="${MONO}">${Math.round(s.len)} mm</text>`);
    parts.push(`</g>`);
  }

  parts.push(`</svg>`);
  return { svg: parts.join(''), baseW, baseH, ccw, slots };
}
