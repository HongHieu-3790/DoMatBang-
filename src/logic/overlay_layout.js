/** @param {{ x: number, y: number, w: number, h: number }} a @param {{ x: number, y: number, w: number, h: number }} b */
export function rectIntersectionArea(a, b) {
  if (!a || !b) return 0;
  const ix = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
  const iy = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  return ix * iy;
}

/**
 * Computes screen geometry for the vertical 2-line stacked window elevation tag (C1 above C2).
 * Placed strictly inside the room, >= 12px away from the inner face of curtain band (or wall if no curtain).
 * @param {{ id: string, width_mm: number, c1_mm?: number, c2_mm?: number }} win
 * @param {{ id: string, name: string, sx: number, sy: number, vx: number, vy: number, inNx: number, inNy: number }} sideGeom
 * @param {number} offsetMm
 * @param {number} curtainWidthMm
 * @param {number} camScale
 * @param {(wx: number, wy: number) => [number, number]} w2s
 * @param {{ cosMm?: number, fontSizePx?: number, clearancePx?: number }} opts
 */
export function computeWindowStackedTagGeom(win, sideGeom, offsetMm, curtainWidthMm, camScale, w2s, opts = {}) {
  const c1 = Number(win.c1_mm ?? 900);
  const c2 = Number(win.c2_mm ?? 1400);
  const cosMm = Number(opts.cosMm) || 2800;
  const fontSize = Number(opts.fontSizePx) || 14;
  const clearancePx = Number(opts.clearancePx ?? 12);
  const padX = 8;
  const padY = 4;
  const rowGap = 10;
  const rowH = Math.ceil(fontSize * 1.55);

  const text1 = `C1: ${c1}`;
  const text2 = `C2: ${c2}`;
  const charW = fontSize * 0.62;
  const innerW = Math.ceil(Math.max(text1.length, text2.length) * charW);
  const boxW = innerW + padX * 2;
  const boxH = padY * 2 + rowH * 2 + rowGap;

  const { inNx, inNy, sx, sy, vx, vy } = sideGeom;
  const halfExtentAlongNormal = (Math.abs(inNx) * boxW + Math.abs(inNy) * boxH) / 2;
  const safeScale = Math.max(0.005, camScale || 0.1);
  const totalOffsetMm = Math.max(0, Number(curtainWidthMm) || 0) + (clearancePx + halfExtentAlongNormal) / safeScale;

  const midMm = offsetMm + (Number(win.width_mm) || 0) / 2;
  const wx = sx + vx * midMm + inNx * totalOffsetMm;
  const wy = sy + vy * midMm + inNy * totalOffsetMm;
  const [cx, cy] = w2s(wx, wy);

  const bx = cx - boxW / 2;
  const by = cy - boxH / 2;
  const row1 = {
    x: bx + padX - 2,
    y: by + padY,
    w: boxW - padX * 2 + 4,
    h: rowH,
    text: text1,
    highlight_key: `window:${win.id}:c1_mm`
  };
  const row2 = {
    x: bx + padX - 2,
    y: by + padY + rowH + rowGap,
    w: boxW - padX * 2 + 4,
    h: rowH,
    text: text2,
    highlight_key: `window:${win.id}:c2_mm`
  };

  return {
    mod_id: win.id,
    side_id: sideGeom.id,
    side_name: sideGeom.name,
    is_invalid: c1 + c2 > cosMm,
    box_rect_screen: { x: bx, y: by, w: boxW, h: boxH },
    row_c1_rect_screen: row1,
    row_c2_rect_screen: row2,
    hit_c1: { cx: row1.x + row1.w / 2, cy: row1.y + row1.h / 2, half_w: Math.max(28, row1.w / 2 + 4), half_h: Math.min(13, row1.h / 2 + 2) },
    hit_c2: { cx: row2.x + row2.w / 2, cy: row2.y + row2.h / 2, half_w: Math.max(28, row2.w / 2 + 4), half_h: Math.min(13, row2.h / 2 + 2) }
  };
}
