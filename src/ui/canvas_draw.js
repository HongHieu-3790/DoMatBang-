import { modRealLen } from '../logic/compiler.js';
import { OVERLAY_TYPES } from '../data/catalog.js';
import { DEFAULT_COS_MM, DEFAULT_STEP_DEPTH_MM } from '../state/schema.js';
import { findSafeInteriorPoint } from '../logic/geometry.js';
import { buildWallRenderTopology } from '../logic/wall_column_topo.js';
import { getCadStyle } from '../logic/cad_dim.js';
import { buildDoorCadPrimitives } from '../logic/door_geom.js';
import { computeCurtainCrossDims } from '../logic/curtain_cross_dim.js';
import { computeWindowStackedTagGeom } from '../logic/overlay_layout.js';
import { drawBeamStackedTag, drawColumnDimHighlight, drawCurtainCrossDims, drawWindowStackedTag, matchesHighlight } from './canvas_overlays.js';
import { drawMepWallItems } from './canvas_mep.js';
import { drawCornerDiags } from './canvas_diag.js';
import { drawCadDimensionsLayer, drawCosSymbol, drawHatch45, drawTag, longestSolidMidOffset, traceWorldPoly } from './canvas_primitives.js';

export function drawRoomScene(ctx, state) {
  const { w, h, pan, zoom, sc, activeLayer, room, res, errs, dimQueue, w2s, activeModId, activeHighlight, pendingDims, hoverId, armedTool, isMobile } = state;
  const camScale = sc * zoom;
  const st = getCadStyle(Boolean(isMobile));
  const errSides = new Set(errs.map((e) => (/Side\s+([A-Z]+)/.exec(e.repro_step || '') || [])[1]).filter(Boolean));
  const defaultCos = Number(room.default_cos_mm) || room.wall_sides[0]?.cos_mm || DEFAULT_COS_MM;

  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#f8fafc'; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = 1;
  const step = 32;
  ctx.beginPath();
  for (let x = ((pan.x % step) + step) % step; x < w; x += step) { ctx.moveTo(x, 0); ctx.lineTo(x, h); }
  for (let y = ((pan.y % step) + step) % step; y < h; y += step) { ctx.moveTo(0, y); ctx.lineTo(w, y); }
  ctx.stroke();

  const topo = buildWallRenderTopology(room.wall_sides, room.columns_free, undefined, Boolean(room.is_open));
  if (topo.poly.length >= 3) {
    traceWorldPoly(ctx, topo.poly, w2s);
    ctx.fillStyle = 'rgba(20,184,166,0.05)'; ctx.fill();
  }

  const isMep = activeLayer === 'mep';
  const hitTargets = [];

  for (const wp of topo.wallPolygons) {
    traceWorldPoly(ctx, wp.points, w2s);
    ctx.fillStyle = errSides.has(wp.edgeName) ? '#991b1b' : (isMep ? '#64748b' : (wp.isStepped ? '#0f766e' : '#1e293b'));
    ctx.fill(); ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 1.4; ctx.stroke();
  }

  for (const cb of topo.columnBlocks) {
    traceWorldPoly(ctx, cb.points, w2s);
    ctx.fillStyle = '#0f172a'; ctx.fill();
    drawHatch45(ctx, cb.points, w2s);
    traceWorldPoly(ctx, cb.points, w2s);
    ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 1.5; ctx.stroke();
    drawColumnDimHighlight(ctx, cb, cb.points, w2s, activeHighlight, st.openingFont);
    let cx = 0, cy = 0;
    for (const [px, py] of cb.points) { const [sx, sy] = w2s(px, py); cx += sx; cy += sy; }
    cx /= cb.points.length; cy /= cb.points.length;
    hitTargets.push({ kind: 'column', id: cb.id, colKind: cb.kind, sideName: cb.sideName, r1_mm: cb.r1_mm, r2_mm: cb.r2_mm, hit: { cx, cy, half_w: 24, half_h: 24 }, cursor: 'pointer', priority: 6 });
  }

  for (const fc of topo.freeColBlocks) {
    const [fx, fy] = w2s(fc.x, fc.y);
    const cw = Math.max(10, fc.r1_mm * camScale), ch = Math.max(10, fc.r2_mm * camScale);
    const rectPts = [[fc.x - fc.r1_mm / 2, fc.y - fc.r2_mm / 2], [fc.x + fc.r1_mm / 2, fc.y - fc.r2_mm / 2], [fc.x + fc.r1_mm / 2, fc.y + fc.r2_mm / 2], [fc.x - fc.r1_mm / 2, fc.y + fc.r2_mm / 2]];
    ctx.fillStyle = '#0f172a'; ctx.fillRect(fx - cw / 2, fy - ch / 2, cw, ch);
    drawHatch45(ctx, rectPts, w2s);
    ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 1.6; ctx.strokeRect(fx - cw / 2, fy - ch / 2, cw, ch);
    drawColumnDimHighlight(ctx, { ...fc, kind: 'mid' }, rectPts, w2s, activeHighlight, st.openingFont);
    hitTargets.push({ kind: 'column', id: fc.id, colKind: 'mid', r1_mm: fc.r1_mm, r2_mm: fc.r2_mm, hit: { cx: fx, cy: fy, half_w: Math.max(24, cw / 2 + 4), half_h: Math.max(24, ch / 2 + 4) }, cursor: 'pointer', priority: 6 });
  }

  for (const seg of res.sideSegments) {
    const side = room.wall_sides.find((s) => s.id === seg.id);
    if (!side) continue;
    const inNx = -seg.vy, inNy = seg.vx;
    const curtainMod = side.modules.find((m) => m.type === 'curtain_box');
    const hasCurtain = Boolean(curtainMod);
    const curtainWMm = curtainMod ? (Number(curtainMod.width_mm) || 200) : 0;

    for (const m of side.modules) {
      if (m.type === 'curtain_box') {
        const bw = Math.max(10, (Number(m.width_mm) || 200) * camScale);
        const [a1, a2] = w2s(seg.sx, seg.sy);
        const [b1, b2] = w2s(seg.ex, seg.ey);
        ctx.fillStyle = 'rgba(13, 148, 136, 0.22)';
        ctx.strokeStyle = '#0f766e'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(a1, a2); ctx.lineTo(b1, b2); ctx.lineTo(b1 + inNx * bw, b2 + inNy * bw); ctx.lineTo(a1 + inNx * bw, a2 + inNy * bw); ctx.closePath();
        ctx.fill(); ctx.stroke();
        ctx.strokeStyle = 'rgba(15, 118, 110, 0.45)'; ctx.lineWidth = 1.1; ctx.setLineDash([4, 3]);
        ctx.beginPath(); ctx.moveTo(a1 + inNx * (bw * 0.5), a2 + inNy * (bw * 0.5)); ctx.lineTo(b1 + inNx * (bw * 0.5), b2 + inNy * (bw * 0.5)); ctx.stroke(); ctx.setLineDash([]);
        const safeMid = longestSolidMidOffset(side);
        if (safeMid >= 0) {
          const [lx, ly] = w2s(seg.sx + seg.vx * safeMid, seg.sy + seg.vy * safeMid);
          const hlC = matchesHighlight(activeHighlight, `curtain:${m.id}:width_mm`) ? activeHighlight : null;
          const hit = drawTag(ctx, lx + inNx * (bw + 16), ly + inNy * (bw + 16), `Rèm ${m.width_mm}`, st.openingFont, '#f8fafc', '#0f766e', '#ffffff', hlC);
          hitTargets.push({ kind: 'overlay', id: m.id, sideId: side.id, sideName: side.name, modId: m.id, modType: m.type, hit, cursor: 'pointer', priority: 3 });
        } else {
          const [lx, ly] = w2s((seg.sx + seg.ex) / 2, (seg.sy + seg.ey) / 2);
          hitTargets.push({ kind: 'overlay', id: m.id, sideId: side.id, sideName: side.name, modId: m.id, modType: m.type, hit: { cx: lx + inNx * (bw / 2), cy: ly + inNy * (bw / 2), half_w: 24, half_h: 24 }, cursor: 'pointer', priority: 3 });
        }
      } else if (m.type === 'beam') {
        const bw = Math.max(12, (Number(m.width_mm) || 220) * camScale);
        const [a1, a2] = w2s(seg.sx, seg.sy);
        const [b1, b2] = w2s(seg.ex, seg.ey);
        ctx.fillStyle = 'rgba(79, 70, 229, 0.14)'; ctx.strokeStyle = '#4338ca'; ctx.lineWidth = 1.6; ctx.setLineDash([8, 4]);
        ctx.beginPath(); ctx.moveTo(a1, a2); ctx.lineTo(b1, b2); ctx.lineTo(b1 + inNx * bw, b2 + inNy * bw); ctx.lineTo(a1 + inNx * bw, a2 + inNy * bw); ctx.closePath();
        ctx.fill(); ctx.stroke(); ctx.setLineDash([]);
        const offExtra = hasCurtain ? 42 : 28;
        const [lx, ly] = w2s((seg.sx + seg.ex) / 2, (seg.sy + seg.ey) / 2);
        hitTargets.push(...drawBeamStackedTag(ctx, lx + inNx * (bw + offExtra), ly + inNy * (bw + offExtra), m, side.id, side.name, st.openingFont, activeHighlight, pendingDims));
      }
    }
    if (isMep) hitTargets.push(...drawMepWallItems(ctx, side, seg, w2s, inNx, inNy, st.openingFont, activeHighlight));

    let cursor = 0;
    for (const m of side.modules) {
      if (OVERLAY_TYPES.has(m.type)) continue;
      const mlen = modRealLen(m);
      if (mlen <= 0) continue;
      const [a1, a2] = w2s(seg.sx + seg.vx * cursor, seg.sy + seg.vy * cursor);
      const [b1, b2] = w2s(seg.sx + seg.vx * (cursor + mlen), seg.sy + seg.vy * (cursor + mlen));
      const mx = (a1 + b1) / 2, my = (a2 + b2) / 2;
      if (m.type === 'door') {
        ctx.strokeStyle = '#f8fafc'; ctx.lineWidth = Math.max(4, side.thickness_mm * camScale);
        ctx.beginPath(); ctx.moveTo(a1, a2); ctx.lineTo(b1, b2); ctx.stroke();
        const prim = buildDoorCadPrimitives(m, cursor, { sx: seg.sx, sy: seg.sy, vx: seg.vx, vy: seg.vy, inNx, inNy });
        ctx.strokeStyle = '#d97706'; ctx.lineWidth = 1.8;
        for (const leaf of prim.leaves) {
          const [h1, h2] = w2s(leaf.hinge[0], leaf.hinge[1]);
          const [t1, t2] = w2s(leaf.tip[0], leaf.tip[1]);
          ctx.beginPath(); ctx.moveTo(h1, h2); ctx.lineTo(t1, t2); ctx.stroke();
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
        const hit = drawTag(ctx, mx + inNx * 24, my + inNy * 24, doorCLabel, st.openingFont, pendingDoorC ? '#b45309' : '#92400e', pendingDoorC ? '#fef3c7' : 'rgba(254,243,199,0.95)', '#d97706', isHlDoorC);
        hitTargets.push({ kind: 'door', id: m.id, sideId: side.id, sideName: side.name, modId: m.id, initialFocusField: 'c1_mm', hit, cursor: 'pointer', priority: 4 });
        hitTargets.push({ kind: 'door', id: `${m.id}_leaf`, sideId: side.id, sideName: side.name, modId: m.id, initialFocusField: 'c1_mm', hit: { cx: mx, cy: my, half_w: Math.max(24, Math.abs(b1 - a1) / 2), half_h: Math.max(24, Math.abs(b2 - a2) / 2) }, cursor: 'pointer', priority: 5 });
      } else if (m.type === 'window') {
        ctx.strokeStyle = '#e0f2fe'; ctx.lineWidth = Math.max(4, side.thickness_mm * camScale);
        ctx.beginPath(); ctx.moveTo(a1, a2); ctx.lineTo(b1, b2); ctx.stroke();
        ctx.strokeStyle = '#0284c7'; ctx.lineWidth = 1.4;
        for (const off of [-2, 2]) { ctx.beginPath(); ctx.moveTo(a1 + seg.vy * off, a2 - seg.vx * off); ctx.lineTo(b1 + seg.vy * off, b2 - seg.vx * off); ctx.stroke(); }
        const tagGeom = computeWindowStackedTagGeom(m, { id: side.id, name: side.name, sx: seg.sx, sy: seg.sy, vx: seg.vx, vy: seg.vy, inNx, inNy }, cursor, curtainWMm, camScale, w2s, { cosMm: side.cos_mm || defaultCos, fontSizePx: 14, clearancePx: 12 });
        hitTargets.push(...drawWindowStackedTag(ctx, tagGeom, st.openingFont, activeHighlight, pendingDims));
      } else if (m.type === 'wall_step') {
        const depth = (Number(m.depth_mm) || DEFAULT_STEP_DEPTH_MM) * camScale;
        ctx.fillStyle = 'rgba(20,184,166,0.35)'; ctx.strokeStyle = '#0f766e'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(a1, a2); ctx.lineTo(a1 + inNx * depth, a2 + inNy * depth); ctx.lineTo(b1 + inNx * depth, b2 + inNy * depth); ctx.lineTo(b1, b2); ctx.closePath(); ctx.fill(); ctx.stroke();
      }
      hitTargets.push({ kind: 'wall', id: m.id, sideId: side.id, sideName: side.name, modId: m.id, hit: { cx: mx, cy: my, half_w: Math.max(24, Math.abs(b1 - a1) / 2), half_h: Math.max(24, Math.abs(b2 - a2) / 2) }, cursor: armedTool === 'beam' || armedTool === 'curtain_box' ? 'crosshair' : 'pointer', priority: 7 });
      cursor += mlen;
    }
  }

  const crossDims = computeCurtainCrossDims(room, topo);
  if (!isMep && crossDims.length > 0) hitTargets.push(...drawCurtainCrossDims(ctx, crossDims, w2s, st.crossDimFont, activeHighlight, pendingDims));

  const [rcx, rcy] = findSafeInteriorPoint(topo.poly);
  const [rscx, rscy] = w2s(rcx, rcy);
  drawCosSymbol(ctx, rscx - 52, rscy, 7, '#0f172a', '#ffffff');
  const hlRoomCos = matchesHighlight(activeHighlight, 'room:cos:default_cos_mm') ? activeHighlight : null;
  const pendingCos = pendingDims?.get?.('room:cos:default_cos_mm');
  const cosLabel = pendingCos
    ? `Trần: ${pendingCos.value}*`
    : (room.cos_confirmed ? `Trần: ${room.default_cos_mm}` : 'Trần: ___');
  const cosFg = pendingCos ? '#b45309' : (room.cos_confirmed ? '#0f172a' : '#64748b');
  const cosBg = pendingCos ? '#fef3c7' : 'rgba(255,255,255,0.94)';
  const cosBd = pendingCos ? '#d97706' : (room.cos_confirmed ? '#475569' : '#94a3b8');
  const cosHit = drawTag(ctx, rscx + 6, rscy, cosLabel, st.cosFont, cosFg, cosBg, cosBd, hlRoomCos);
  cosHit.half_w = Math.max(cosHit.half_w, 56);
  hitTargets.push({ kind: 'room_cos', id: 'ROOM_COS', hit: cosHit, cursor: 'pointer', priority: 2 });

  if (armedTool === 'cos') {
    for (const ca of topo.cornerAnchors) {
      const [sx, sy] = w2s(ca.snapX, ca.snapY);
      ctx.fillStyle = 'rgba(180,83,9,0.2)'; ctx.strokeStyle = '#b45309'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(sx, sy, 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
  }

  for (const cm of room.cos_markers || []) {
    const [sx, sy] = w2s(cm.x, cm.y);
    const delta = (Number(cm.z_mm) || defaultCos) - defaultCos;
    const isWarn = delta !== 0;
    const txt = `${cm.label || 'Cos'}: ${cm.z_mm}${isWarn ? ` (Δ${delta > 0 ? '+' : ''}${delta})` : ''}`;
    drawCosSymbol(ctx, sx, sy, 6, isWarn ? '#dc2626' : '#b45309', '#fef3c7');
    const isHl = matchesHighlight(activeHighlight, `cos_marker:${cm.id}:z_mm`) ? activeHighlight : null;
    const hit = drawTag(ctx, sx, sy - 20, txt, st.openingFont, isWarn ? '#dc2626' : '#92400e', 'rgba(254,243,199,0.96)', isWarn ? '#dc2626' : '#b45309', isHl);
    hitTargets.push({ kind: 'cos_marker', id: cm.id, marker: cm, hit: { cx: sx, cy: sy - 8, half_w: Math.max(24, hit.half_w), half_h: Math.max(26, hit.half_h) }, cursor: 'move', priority: 2 });
  }

  if (!isMep) {
    hitTargets.push(...drawCornerDiags(ctx, room, topo, w2s, st, activeHighlight, armedTool));
    hitTargets.push(...drawCadDimensionsLayer(ctx, topo, w2s, camScale, { activeModId, errSides, isMobile, hoverId, activeHighlight, pendingDims, confirmedDims: room.confirmed_dims, dimQueue }));
  }
  return { hitTargets, cornerAnchors: topo.cornerAnchors };
}
