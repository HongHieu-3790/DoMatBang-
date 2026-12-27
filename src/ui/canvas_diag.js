import { drawTag } from './canvas_primitives.js';
import { matchesHighlight } from './canvas_overlays.js';

export const DEFAULT_DIAG_LEG_MM = 1000;

/**
 * Compute corner angle (degrees) via Law of Cosines for an isosceles triangle
 * with two fixed legs (default 1000mm x 1000mm) and measured diagonal diagMm.
 * Returns null if diagMm is empty or geometrically invalid (0 < d < 2*leg).
 */
export function computeCornerAngleDeg(diagMm, legMm = DEFAULT_DIAG_LEG_MM) {
  const d = Number(diagMm);
  const L = Number(legMm) || DEFAULT_DIAG_LEG_MM;
  if (!Number.isFinite(d) || d <= 0 || d >= 2 * L) return null;
  const cosTheta = Math.max(-1, Math.min(1, (2 * L * L - d * d) / (2 * L * L)));
  return Number(((Math.acos(cosTheta) * 180) / Math.PI).toFixed(1));
}

export function classifyCornerAngle(deg) {
  if (deg === null) return '';
  if (Math.abs(deg - 90) < 0.3) return 'vuông';
  return deg > 90 ? 'tù' : 'nhọn';
}

function findCornerFrame(topo, edges) {
  if (!Array.isArray(edges) || edges.length < 2 || !topo?.dimChains?.length) return null;
  const n = topo.dimChains.length;
  const idxMap = Object.fromEntries(topo.dimChains.map((dc, i) => [dc.side_name, i]));
  const i1 = idxMap[edges[0]];
  const i2 = idxMap[edges[1]];
  if (i1 === undefined || i2 === undefined) return null;

  let prevIdx = i1;
  let nextIdx = i2;
  if ((i1 + 1) % n === i2) { prevIdx = i1; nextIdx = i2; }
  else if ((i2 + 1) % n === i1) { prevIdx = i2; nextIdx = i1; }
  else return null;

  const dcPrev = topo.dimChains[prevIdx];
  const dcNext = topo.dimChains[nextIdx];
  return {
    vp: dcNext.start_pt,
    uPrev: [-dcPrev.dir[0], -dcPrev.dir[1]],
    uNext: [dcNext.dir[0], dcNext.dir[1]]
  };
}

function drawLegLabel(ctx, x, y, text, color) {
  ctx.save();
  ctx.font = 'bold 10px system-ui, sans-serif';
  const tw = ctx.measureText(text).width + 6;
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.fillRect(x - tw / 2, y - 7, tw, 14);
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y + 0.5);
  ctx.restore();
}

export function drawCornerDiags(ctx, room, topo, w2s, st, activeHighlight, armedTool) {
  const hits = [];
  if (armedTool === 'diag') {
    for (const ca of topo.cornerAnchors || []) {
      const [sx, sy] = w2s(ca.snapX, ca.snapY);
      ctx.fillStyle = 'rgba(13,148,136,0.22)';
      ctx.strokeStyle = '#0f766e';
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(sx, sy, 11, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
  }

  for (const cd of room.corner_diags || []) {
    const frame = findCornerFrame(topo, cd.edges);
    if (!frame) continue;
    const leg = Number(cd.leg_mm) || DEFAULT_DIAG_LEG_MM;
    const [vx, vy] = w2s(frame.vp[0], frame.vp[1]);

    // Project entire 1m x 1m callout triangle OUTSIDE the room beyond tier-2 dim lines
    const outX = -(frame.uPrev[0] + frame.uNext[0]);
    const outY = -(frame.uPrev[1] + frame.uNext[1]);
    const outLen = Math.hypot(outX, outY) || 1;
    const uxOut = outX / outLen;
    const uyOut = outY / outLen;
    const legPx = 68;
    const pushPx = 152;
    const tvx = vx + uxOut * pushPx;
    const tvy = vy + uyOut * pushPx;
    const ax = tvx + frame.uPrev[0] * legPx;
    const ay = tvy + frame.uPrev[1] * legPx;
    const bx = tvx + frame.uNext[0] * legPx;
    const by = tvy + frame.uNext[1] * legPx;

    const deg = computeCornerAngleDeg(cd.diag_mm, leg);
    const isOff = deg !== null && Math.abs(deg - 90) >= 0.3;
    const stroke = isOff ? '#b45309' : '#0f766e';
    const fill = isOff ? 'rgba(245,158,11,0.12)' : 'rgba(20,184,166,0.12)';

    // Subtle leader line from actual corner vertex to exterior triangle apex
    ctx.save();
    ctx.strokeStyle = stroke; ctx.lineWidth = 1.1; ctx.setLineDash([4, 3]);
    ctx.beginPath(); ctx.moveTo(vx, vy); ctx.lineTo(tvx, tvy); ctx.stroke();
    ctx.restore();

    // Exterior callout triangle (fixed 1m x 1m legs + dashed hypotenuse)
    ctx.save();
    ctx.fillStyle = fill;
    ctx.beginPath(); ctx.moveTo(tvx, tvy); ctx.lineTo(ax, ay); ctx.lineTo(bx, by); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = stroke; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(tvx, tvy); ctx.lineTo(bx, by); ctx.stroke();
    ctx.setLineDash([5, 4]);
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
    ctx.restore();

    // Labels "1m" on both fixed legs
    const legTxt = leg === 1000 ? '1m' : `${leg}`;
    drawLegLabel(ctx, (tvx + ax) / 2 - frame.uNext[0] * 14, (tvy + ay) / 2 - frame.uNext[1] * 14, legTxt, stroke);
    drawLegLabel(ctx, (tvx + bx) / 2 - frame.uPrev[0] * 14, (tvy + by) / 2 - frame.uPrev[1] * 14, legTxt, stroke);

    // Angle readout at the triangle apex (outside corner)
    if (deg !== null) {
      drawLegLabel(ctx, tvx + uxOut * 16, tvy + uyOut * 14, `${deg}° ${classifyCornerAngle(deg)}`, stroke);
    }

    // Clickable diagonal input pill right on the hypotenuse midpoint
    const mx = (ax + bx) / 2;
    const my = (ay + by) / 2;
    const diagTxt = Number(cd.diag_mm) > 0 ? `${Math.round(Number(cd.diag_mm))}` : '___';
    const hl = matchesHighlight(activeHighlight, `corner_diag:${cd.id}:diag_mm`) ? activeHighlight : null;
    const hit = drawTag(ctx, mx, my, diagTxt, st.openingFont, isOff ? '#92400e' : '#0f766e', 'rgba(255,255,255,0.96)', stroke, hl);
    hits.push({ kind: 'corner_diag', id: cd.id, diag: cd, hit, cursor: 'pointer', priority: 2 });

    // Small red delete button near apex opposite hypotenuse
    const delX = hit.cx + hit.half_w + 10;
    const delY = hit.cy;
    ctx.fillStyle = '#fee2e2'; ctx.strokeStyle = '#dc2626'; ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.arc(delX, delY, 8.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#dc2626'; ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('×', delX, delY + 0.5);
    hits.push({ kind: 'corner_diag_del', id: cd.id, hit: { cx: delX, cy: delY, half_w: 11, half_h: 11 }, cursor: 'pointer', priority: 1 });
  }
  return hits;
}
