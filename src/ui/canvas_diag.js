import { drawTag } from './canvas_primitives.js';
import { matchesHighlight } from './canvas_overlays.js';
import {
  DEFAULT_DIAG_LEG_MM,
  computeCornerAngleDeg,
  classifyCornerAngle,
  cornerOutwardBisector
} from '../logic/diag_solver.js';

export { DEFAULT_DIAG_LEG_MM, computeCornerAngleDeg, classifyCornerAngle };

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
  const [uxOut, uyOut] = cornerOutwardBisector(dcPrev.inward_normal, dcNext.inward_normal);
  return {
    vp: dcNext.start_pt,
    uPrev: [-dcPrev.dir[0], -dcPrev.dir[1]],
    uNext: [dcNext.dir[0], dcNext.dir[1]],
    uxOut,
    uyOut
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
    const { uxOut, uyOut } = frame;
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

    ctx.save();
    ctx.strokeStyle = stroke; ctx.lineWidth = 1.1; ctx.setLineDash([4, 3]);
    ctx.beginPath(); ctx.moveTo(vx, vy); ctx.lineTo(tvx, tvy); ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.fillStyle = fill;
    ctx.beginPath(); ctx.moveTo(tvx, tvy); ctx.lineTo(ax, ay); ctx.lineTo(bx, by); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = stroke; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(tvx, tvy); ctx.lineTo(bx, by); ctx.stroke();
    ctx.setLineDash([5, 4]);
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
    ctx.restore();

    const legTxt = leg === 1000 ? '1m' : `${leg}`;
    drawLegLabel(ctx, (tvx + ax) / 2 - frame.uNext[0] * 14, (tvy + ay) / 2 - frame.uNext[1] * 14, legTxt, stroke);
    drawLegLabel(ctx, (tvx + bx) / 2 - frame.uPrev[0] * 14, (tvy + by) / 2 - frame.uPrev[1] * 14, legTxt, stroke);

    if (deg !== null) {
      drawLegLabel(ctx, tvx + uxOut * 16, tvy + uyOut * 14, `${deg}° ${classifyCornerAngle(deg)}`, stroke);
    }

    const mx = (ax + bx) / 2;
    const my = (ay + by) / 2;
    const diagTxt = Number(cd.diag_mm) > 0 ? `${Math.round(Number(cd.diag_mm))}` : '___';
    const hl = matchesHighlight(activeHighlight, `corner_diag:${cd.id}:diag_mm`) ? activeHighlight : null;
    const hit = drawTag(ctx, mx, my, diagTxt, st.openingFont, isOff ? '#92400e' : '#0f766e', 'rgba(255,255,255,0.96)', stroke, hl);
    hits.push({ kind: 'corner_diag', id: cd.id, diag: cd, hit, cursor: 'pointer', priority: 2 });

    const delX = hit.cx + hit.half_w + 14;
    const delY = hit.cy;
    ctx.fillStyle = '#fee2e2'; ctx.strokeStyle = '#dc2626'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(delX, delY, 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#dc2626'; ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('×', delX, delY + 0.5);
    hits.push({ kind: 'corner_diag_del', id: cd.id, hit: { cx: delX, cy: delY, half_w: 24, half_h: 24 }, cursor: 'pointer', priority: 1 });
  }
  return hits;
}
