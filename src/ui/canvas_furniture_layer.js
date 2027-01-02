/**
 * Renders 2D furniture blocks (Công năng 2D) onto the DoMatBang canvas,
 * anchored to compiled wall segments with inward normals (CW/CCW safe).
 */
export function drawFurnitureLayer(ctx, state) {
  const { room, res, w2s, activeFurnId } = state;
  const cabs = Array.isArray(room?.cabinets) ? room.cabinets : [];
  if (!cabs.length || !res?.sideSegments?.length) return [];
  const segMap = new Map();
  for (const seg of res.sideSegments) segMap.set(seg.id, seg);

  const hits = [];
  for (const c of cabs) {
    if (!c) continue;
    const seg = segMap.get(c.wall_id) || res.sideSegments[0];
    if (!seg) continue;
    const off = Number(c.wall_offset_mm || 0);
    const wMm = Number(c.width_mm || 800);
    const dMm = Number(c.depth_mm || 500);
    const setb = Number(c.wall_setback_mm || 0);
    const ux = seg.vx, uy = seg.vy;
    const nx = seg.nx, ny = seg.ny;

    // Corners in world mm
    const p0x = seg.sx + ux * off + nx * setb;
    const p0y = seg.sy + uy * off + ny * setb;
    const p1x = p0x + ux * wMm;
    const p1y = p0y + uy * wMm;
    const p2x = p1x + nx * dMm;
    const p2y = p1y + ny * dMm;
    const p3x = p0x + nx * dMm;
    const p3y = p0y + ny * dMm;

    const s0 = w2s(p0x, p0y), s1 = w2s(p1x, p1y), s2 = w2s(p2x, p2y), s3 = w2s(p3x, p3y);
    const isSel = activeFurnId && c.id === activeFurnId;
    const isUpper = c.category === 'kitchen_upper' || Number(c.z_mm || 0) >= 1000;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(s0[0], s0[1]);
    ctx.lineTo(s1[0], s1[1]);
    ctx.lineTo(s2[0], s2[1]);
    ctx.lineTo(s3[0], s3[1]);
    ctx.closePath();
    ctx.fillStyle = isUpper ? 'rgba(20, 184, 166, 0.20)' : (isSel ? 'rgba(14, 165, 233, 0.28)' : 'rgba(56, 189, 248, 0.16)');
    ctx.fill();
    ctx.strokeStyle = isSel ? '#0284c7' : (c.color || '#0284c7');
    ctx.lineWidth = isSel ? 2.6 : 1.6;
    if (isUpper) ctx.setLineDash([5, 3]);
    ctx.stroke();
    ctx.setLineDash([]);

    // Front face accent line
    ctx.beginPath();
    ctx.moveTo(s3[0], s3[1]);
    ctx.lineTo(s2[0], s2[1]);
    ctx.strokeStyle = isSel ? '#ea580c' : '#059669';
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // Label at center
    const cx = (s0[0] + s1[0] + s2[0] + s3[0]) / 4;
    const cy = (s0[1] + s1[1] + s2[1] + s3[1]) / 4;
    ctx.font = '700 11px ui-monospace, Menlo, Consolas, monospace';
    ctx.fillStyle = '#0f172a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const lbl = `${c.code} ${Math.round(wMm)}`;
    const tw = ctx.measureText(lbl).width + 8;
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.fillRect(cx - tw / 2, cy - 8, tw, 16);
    ctx.fillStyle = isSel ? '#0284c7' : '#0f172a';
    ctx.fillText(lbl, cx, cy);
    ctx.restore();

    hits.push({ id: `furn:${c.id}`, furnId: c.id, cx, cy, half_w: Math.max(24, tw / 2), half_h: 18 });
  }
  return hits;
}
