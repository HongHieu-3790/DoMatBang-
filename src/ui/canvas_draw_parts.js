import { buildDoorCadPrimitives } from '../logic/door_geom.js';
import { matchesHighlight } from './canvas_overlays.js';
import { drawTag } from './canvas_primitives.js';

export function drawTownhouseStairOverlay(ctx, room, res, camScale, isMep, w2s) {
  if (!room.townhouse_stair || res.sideSegments.length !== 12) return;
  const s2 = res.sideSegments[1], s3 = res.sideSegments[2], s5 = res.sideSegments[4], s7 = res.sideSegments[6], s8 = res.sideSegments[7];
  const [topLx, topLy] = w2s(s2.sx, s2.sy);
  const [topRx, topRy] = w2s(s8.ex, s8.ey);
  const [lBotLx, lBotLy] = w2s(s2.ex, s2.ey);
  const [lBotRx] = w2s(s3.ex, s3.ey);
  const [, landLy] = w2s(s2.sx, s5.sy);
  const [rBotLx] = w2s(s7.sx, s7.sy);
  const [rBotRx, rBotRy] = w2s(s7.ex, s7.ey);
  const x0 = Math.min(topLx, topRx), x1 = Math.max(topLx, topRx);
  const yTop = Math.min(topLy, topRy), yLand = landLy, yBot = Math.max(lBotLy, rBotRy);
  const lx0 = Math.min(lBotLx, lBotRx), lx1 = Math.max(lBotLx, lBotRx);
  const rx0 = Math.min(rBotLx, rBotRx), rx1 = Math.max(rBotLx, rBotRx);
  const wallThickPx = Math.max(4, (room.wall_sides[0]?.thickness_mm || 110) * camScale);

  ctx.save();
  // Outer top wall closure bar
  ctx.fillStyle = isMep ? '#64748b' : '#1e293b';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.4;
  ctx.fillRect(x0, yTop - wallThickPx, x1 - x0, wallThickPx);
  ctx.strokeRect(x0, yTop - wallThickPx, x1 - x0, wallThickPx);

  // Light teal landing box across top landing band
  if (yLand > yTop + 1) {
    ctx.fillStyle = 'rgba(20,184,166,0.22)';
    ctx.strokeStyle = '#0f766e';
    ctx.lineWidth = 1.3;
    ctx.fillRect(x0, yTop, x1 - x0, yLand - yTop);
    ctx.strokeRect(x0, yTop, x1 - x0, yLand - yTop);
  }

  // Light teal flight boxes + horizontal stair tread lines
  if (yBot > yLand + 2) {
    const flightH = yBot - yLand;
    ctx.fillStyle = 'rgba(20,184,166,0.10)';
    ctx.fillRect(lx0, yLand, lx1 - lx0, flightH);
    ctx.fillRect(rx0, yLand, rx1 - rx0, flightH);
    ctx.strokeStyle = '#0d9488';
    ctx.lineWidth = 1.1;
    const treadCount = 5;
    ctx.beginPath();
    for (let i = 1; i <= treadCount; i++) {
      const ty = yLand + (flightH * i) / (treadCount + 1);
      ctx.moveTo(lx0, ty); ctx.lineTo(lx1, ty);
      ctx.moveTo(rx0, ty); ctx.lineTo(rx1, ty);
    }
    ctx.stroke();
  }

  // Subtle architectural cut arrows ↑ A and ← B
  if (!isMep) {
    ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.fillStyle = '#0f766e';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText('↑ A', (x0 + x1) / 2, yTop - wallThickPx - 4);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText('← B', lx0 - 8, (yLand + yBot) / 2);
  }
  ctx.restore();
}

export function drawDoorModule(ctx, side, seg, m, cursor, a1, a2, b1, b2, mx, my, inNx, inNy, camScale, w2s, st, activeHighlight, pendingDims) {
  ctx.strokeStyle = '#f8fafc'; ctx.lineWidth = Math.max(4, side.thickness_mm * camScale);
  ctx.beginPath(); ctx.moveTo(a1, a2); ctx.lineTo(b1, b2); ctx.stroke();
  const prim = buildDoorCadPrimitives(m, cursor, { sx: seg.sx, sy: seg.sy, vx: seg.vx, vy: seg.vy, inNx, inNy });
  const isSliding = prim.swing_mode === 'sliding';
  if (isSliding) {
    ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1; ctx.setLineDash([3, 3]);
    ctx.beginPath(); ctx.moveTo(a1, a2); ctx.lineTo(b1, b2); ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.strokeStyle = '#d97706'; ctx.lineWidth = isSliding ? 2.6 : 1.8;
  for (const leaf of prim.leaves) {
    const [h1, h2] = w2s(leaf.hinge[0], leaf.hinge[1]);
    const [t1, t2] = w2s(leaf.tip[0], leaf.tip[1]);
    ctx.beginPath(); ctx.moveTo(h1, h2); ctx.lineTo(t1, t2); ctx.stroke();
  }
  if (isSliding && Array.isArray(prim.slide_arrows)) {
    ctx.strokeStyle = '#d97706'; ctx.lineWidth = 1.4;
    for (const arr of prim.slide_arrows) {
      const [s1, s2] = w2s(arr.start[0], arr.start[1]);
      const [e1, e2] = w2s(arr.end[0], arr.end[1]);
      const ang = Math.atan2(e2 - s2, e1 - s1);
      const hl = 5;
      ctx.beginPath();
      ctx.moveTo(s1, s2); ctx.lineTo(e1, e2);
      ctx.moveTo(e1, e2); ctx.lineTo(e1 - Math.cos(ang - 0.55) * hl, e2 - Math.sin(ang - 0.55) * hl);
      ctx.moveTo(e1, e2); ctx.lineTo(e1 - Math.cos(ang + 0.55) * hl, e2 - Math.sin(ang + 0.55) * hl);
      ctx.stroke();
    }
  }
  ctx.lineWidth = 1.2; ctx.setLineDash([4, 3]);
  for (const arc of prim.arcs) {
    const [h1, h2] = w2s(arc.hinge[0], arc.hinge[1]);
    ctx.beginPath(); ctx.arc(h1, h2, Math.max(4, arc.radius_mm * camScale), arc.start_angle, arc.end_angle, arc.anticlockwise); ctx.stroke();
  }
  ctx.setLineDash([]);
  const isHlDoorC = matchesHighlight(activeHighlight, `door:${m.id}:c1_mm`) ? activeHighlight : null;
  const pendingDoorC = pendingDims?.get?.(`door:${m.id}:c1_mm`);
  const doorCLabel = pendingDoorC ? `C:${pendingDoorC.value}*` : `C:${m.c1_mm || 2200}`;
  const wallHalfPx = Math.max(4, side.thickness_mm * camScale) * 0.5;
  const doorArcPx = Math.max(4, (Number(m.width_mm) || 900) * camScale);
  const doorTagOffset = isSliding
    ? Math.max(38, Math.round(wallHalfPx + 28))
    : Math.max(48, Math.min(72, Math.round(wallHalfPx + Math.max(36, doorArcPx * 0.45))));
  const hit = drawTag(ctx, mx + inNx * doorTagOffset, my + inNy * doorTagOffset, doorCLabel, st.openingFont, pendingDoorC ? '#b45309' : '#92400e', pendingDoorC ? '#fef3c7' : 'rgba(254,243,199,0.95)', '#d97706', isHlDoorC);
  return [
    { kind: 'door', id: m.id, sideId: side.id, sideName: side.name, modId: m.id, initialFocusField: 'c1_mm', hit, cursor: 'pointer', priority: 4 },
    { kind: 'door', id: `${m.id}_leaf`, sideId: side.id, sideName: side.name, modId: m.id, initialFocusField: 'width_mm', hit: { cx: mx, cy: my, half_w: Math.max(14, Math.abs(b1 - a1) / 2), half_h: Math.max(14, Math.abs(b2 - a2) / 2) }, cursor: 'pointer', priority: 5 }
  ];
}

export function buildTownhouseStairDimTopo(room, res, topo) {
  if (!room.townhouse_stair || res.sideSegments.length !== 12 || topo.dimChains.length !== 12) return topo;
  const s1c = topo.dimChains[0];
  const s2 = res.sideSegments[1];
  const s8 = res.sideSegments[7];
  const stairSpanMm = Math.max(100, Math.round(Math.hypot(s8.ex - s2.sx, s8.ey - s2.sy)));
  const bridgeChain = {
    side_id: 'S_STAIR_SPAN',
    side_name: 'Ô thang',
    angle_deg: 0,
    total_mm: stairSpanMm,
    target_total_mm: 0,
    has_sub_segments: false,
    start_pt: [s2.sx, s2.sy],
    end_pt: [s8.ex, s8.ey],
    dir: [1, 0],
    inward_normal: [0, 1],
    outward_normal: [0, -1],
    base_thickness_mm: s1c?.base_thickness_mm || 110,
    segments: [{
      id: 'STAIR_SPAN',
      kind: 'wall',
      start_mm: 0,
      end_mm: stairSpanMm,
      len_mm: stairSpanMm,
      editable_ref: null
    }]
  };
  return {
    ...topo,
    dimChains: [
      topo.dimChains[0],
      bridgeChain,
      ...topo.dimChains.slice(8)
    ]
  };
}
