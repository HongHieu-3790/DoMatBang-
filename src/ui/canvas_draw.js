import { modRealLen } from '../logic/compiler.js';
import { expandModuleToPrimitives, OVERLAY_MODULE_TYPES as OVERLAY_TYPES } from '../logic/module_registry.js';
import { DEFAULT_COS_MM } from '../state/schema.js';
import { getCadStyle } from '../logic/cad_dim.js';
import { computeWindowStackedTagGeom } from '../logic/overlay_layout.js';
import { resolveCanvasLabels } from '../logic/label_solver_2d.js';
import { drawBeamStackedTag, drawColumnDimHighlight, drawHighlightColors, drawWindowStackedTag, matchesHighlight } from './canvas_overlays.js';
import { buildTownhouseStairDimTopo } from './canvas_draw_parts.js';
import { collectCadDimensionLabels, drawCosSymbol, drawTag, longestSolidMidOffset, measureTagBox } from './canvas_primitives.js';

export function drawRoomScene(ctx, state) {
  const { w, h, pan, staticLayer, dynamicLayer, hatchPattern } = state;

  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#f8fafc'; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = 1;
  const step = 32;
  ctx.beginPath();
  for (let x = ((pan.x % step) + step) % step; x < w; x += step) { ctx.moveTo(x, 0); ctx.lineTo(x, h); }
  for (let y = ((pan.y % step) + step) % step; y < h; y += step) { ctx.moveTo(0, y); ctx.lineTo(w, y); }
  ctx.stroke();

  // Layer 1: Static geometry cache (1 drawImage blit on pan, CanvasPattern hatch)
  staticLayer.drawTo(ctx, state, hatchPattern);

  // Layer 2: Cached base dynamic overlays & collision-free labels (excludes hoverId & activeHighlight!)
  const out = dynamicLayer
    ? dynamicLayer.drawOrBlit(ctx, state, (octx) => renderDynamicOverlay(octx, state))
    : renderDynamicOverlay(ctx, state);

  // Layer 3: Ultra-fast (<0.05ms) hover & active pill highlight ring pass on top of blitted overlay
  _drawHighlightRingPass(ctx, state, out.hitTargets);
  return out;
}

function _drawHighlightRingPass(ctx, state, hitTargets) {
  const { hoverId, activeHighlight, res, w2s } = state;
  const hlKey = activeHighlight?.key || null;
  if (!hoverId && !hlKey) return;

  if (hlKey && (hlKey.startsWith('col:') || hlKey.startsWith('col_single:'))) {
    const topo = res?.topo;
    if (topo) {
      for (const cb of topo.columnBlocks || []) {
        if (hlKey.includes(cb.id) || (cb.parentModId && hlKey.includes(cb.parentModId))) {
          drawColumnDimHighlight(ctx, cb, cb.points, w2s, activeHighlight);
        }
      }
      for (const fc of topo.freeColBlocks || []) {
        if (hlKey.includes(fc.id)) {
          const rectPts = [
            [fc.x - fc.r1_mm / 2, fc.y - fc.r2_mm / 2],
            [fc.x + fc.r1_mm / 2, fc.y - fc.r2_mm / 2],
            [fc.x + fc.r1_mm / 2, fc.y + fc.r2_mm / 2],
            [fc.x - fc.r1_mm / 2, fc.y + fc.r2_mm / 2]
          ];
          drawColumnDimHighlight(ctx, { ...fc, kind: 'mid' }, rectPts, w2s, activeHighlight);
        }
      }
    }
  }

  for (let i = 0; i < hitTargets.length; i++) {
    const t = hitTargets[i];
    if (!t?.hit) continue;
    const isHl = Boolean(hlKey && t.hlKey === hlKey);
    const isHover = Boolean(hoverId && t.id === hoverId && !isHl);
    if (!isHl && !isHover) continue;

    const pw = t.pillW ?? (t.hit.half_w * 2);
    const ph = t.pillH ?? (t.hit.half_h * 2);
    const r = t.pillR ?? 5;
    ctx.save();
    ctx.translate(t.hit.cx, t.hit.cy);
    if (t.rot) ctx.rotate(t.rot);
    if (isHl) {
      const c = drawHighlightColors(Boolean(activeHighlight.is_invalid));
      if (t.pillText && t.pillFont) {
        ctx.fillStyle = c.bg;
        ctx.strokeStyle = c.border;
        ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.roundRect(-pw / 2, -ph / 2, pw, ph, r); ctx.fill(); ctx.stroke();
        ctx.font = t.pillFont;
        ctx.fillStyle = c.text;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(t.pillText, 0, 0.5);
      } else {
        ctx.strokeStyle = c.border;
        ctx.lineWidth = 2.8;
        ctx.beginPath(); ctx.roundRect(-pw / 2 - 1, -ph / 2 - 1, pw + 2, ph + 2, r + 1); ctx.stroke();
      }
    } else {
      ctx.fillStyle = 'rgba(29, 78, 216, 0.08)';
      ctx.strokeStyle = '#1d4ed8';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.roundRect(-pw / 2 - 1, -ph / 2 - 1, pw + 2, ph + 2, r + 1); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }
}

function renderDynamicOverlay(ctx, state) {
  const { w, h, zoom, sc, activeLayer, room, res, errSides, dimQueue, w2s, activeModId, pendingDims, armedTool, isMobile } = state;
  const activeHighlight = null;
  const hoverId = null;
  const camScale = sc * zoom;
  const st = getCadStyle(Boolean(isMobile));
  const defaultCos = Number(room.default_cos_mm) || room.wall_sides[0]?.cos_mm || DEFAULT_COS_MM;
  const isMep = activeLayer === 'mep';
  const topo = res.topo;
  const hitTargets = [];
  const labels = [];
  const inView = (sx, sy) => sx >= -100 && sx <= w + 100 && sy >= -100 && sy <= h + 100;

  for (const cb of topo.columnBlocks) {
    drawColumnDimHighlight(ctx, cb, cb.points, w2s, activeHighlight);
    let cx = 0, cy = 0;
    for (const [px, py] of cb.points) { const [sx, sy] = w2s(px, py); cx += sx; cy += sy; }
    cx /= cb.points.length; cy /= cb.points.length;
    hitTargets.push({ kind: 'column', id: cb.id, colKind: cb.kind, sideName: cb.sideName, r1_mm: cb.r1_mm, r2_mm: cb.r2_mm, hit: { cx, cy, half_w: 24, half_h: 24 }, cursor: 'pointer', priority: 6 });

    if (cb.inward_normal && cb.points.length >= 4 && !isMep) {
      const modId = cb.parentModId || cb.id;
      const nIn = cb.inward_normal;
      const dir = cb.dir || [-nIn[1], nIn[0]];
      const r2Val = cb.r2_mm;
      const r3Val = cb.r3_mm ?? cb.r2_mm;
      const edges = [
        { field: 'r2_mm', prefix: 'R2', val: r2Val, pTip: cb.points[3], outX: -dir[0], outY: -dir[1] },
        { field: 'r3_mm', prefix: 'R3', val: r3Val, pTip: cb.points[2], outX: dir[0], outY: dir[1] }
      ];
      for (const ed of edges) {
        const key = `col_single:${modId}:${ed.field}`;
        const pend = pendingDims?.get?.(key);
        const unm = Boolean(room.confirmed_dims && !room.confirmed_dims[key]);
        const lbl = pend ? `${ed.prefix}: ${pend.value}*` : (unm ? `${ed.prefix}: ___` : `${ed.prefix}: ${ed.val}`);
        const isHl = matchesHighlight(activeHighlight, key) ? activeHighlight : null;
        const midX = ed.pTip[0] - nIn[0] * (ed.val / 2);
        const midY = ed.pTip[1] - nIn[1] * (ed.val / 2);
        const [sx0, sy0] = w2s(midX, midY);
        const tx = sx0 + ed.outX * 22;
        const ty = sy0 + ed.outY * 22;
        const { w: bw, h: bh } = measureTagBox(ctx, lbl, st.openingFont);
        labels.push({
          id: `COL_${ed.prefix}_${cb.id}`, priority: 3, cx: tx, cy: ty, w: bw, h: bh,
          nx: ed.outX, ny: ed.outY, tx: nIn[0], ty: nIn[1],
          render: (rctx, rx, ry) => {
            const hit = drawTag(rctx, rx, ry, lbl, st.openingFont, pend ? '#78350f' : (unm ? '#334155' : '#78350f'), pend ? '#fef3c7' : '#ffffff', '#b45309', null);
            return [{ kind: 'column', id: modId, colKind: cb.kind, sideName: cb.sideName, initialFocusField: ed.field, r1_mm: cb.r1_mm, r2_mm: r2Val, r3_mm: r3Val, hit, cursor: 'pointer', priority: 3, hlKey: key, pillW: bw, pillH: bh, pillR: 6, pillText: lbl, pillFont: st.openingFont }];
          }
        });
      }
    }
  }

  for (const fc of topo.freeColBlocks) {
    const [fx, fy] = w2s(fc.x, fc.y);
    if (!inView(fx, fy)) continue;
    const cw = Math.max(10, fc.r1_mm * camScale), ch = Math.max(10, fc.r2_mm * camScale);
    if (activeHighlight?.key?.includes(fc.id)) {
      const rectPts = [[fc.x - fc.r1_mm / 2, fc.y - fc.r2_mm / 2], [fc.x + fc.r1_mm / 2, fc.y - fc.r2_mm / 2], [fc.x + fc.r1_mm / 2, fc.y + fc.r2_mm / 2], [fc.x - fc.r1_mm / 2, fc.y + fc.r2_mm / 2]];
      drawColumnDimHighlight(ctx, { ...fc, kind: 'mid' }, rectPts, w2s, activeHighlight);
    }
    hitTargets.push({ kind: 'column', id: fc.id, colKind: 'mid', r1_mm: fc.r1_mm, r2_mm: fc.r2_mm, hit: { cx: fx, cy: fy, half_w: Math.max(24, cw / 2 + 4), half_h: Math.max(24, ch / 2 + 4) }, cursor: 'pointer', priority: 6 });
  }

  for (let sIdx = 0; sIdx < res.sideSegments.length; sIdx++) {
    const seg = res.sideSegments[sIdx];
    const side = room.wall_sides.find((s) => s.id === seg.id);
    if (!side) continue;
    const chain = topo.dimChains[sIdx];
    const inNx = chain ? chain.inward_normal[0] : -seg.vy;
    const inNy = chain ? chain.inward_normal[1] : seg.vx;
    const curtainMod = side.modules.find((m) => m.type === 'curtain_box');
    const curtainWMm = curtainMod ? (Number(curtainMod.width_mm) || 200) : 0;

    if (!isMep) {
      for (const m of side.modules) {
        if (m.type === 'curtain_box') {
          const bw = Math.max(10, (Number(m.width_mm) || 200) * camScale);
          const safeMid = longestSolidMidOffset(side);
          const posOff = safeMid >= 0 ? safeMid : seg.len / 2;
          const [lx, ly] = w2s(seg.sx + seg.vx * posOff, seg.sy + seg.vy * posOff);
          const txt = `Rèm ${m.width_mm}`;
          const { w: tw, h: th } = measureTagBox(ctx, txt, st.openingFont);
          const hlC = matchesHighlight(activeHighlight, `curtain:${m.id}:width_mm`) ? activeHighlight : null;
          labels.push({
            id: `CURT_${m.id}`, priority: 4, cx: lx + inNx * (bw + 18), cy: ly + inNy * (bw + 18),
            w: tw, h: th, nx: inNx, ny: inNy, tx: seg.vx, ty: seg.vy,
            render: (rctx, rx, ry) => {
              const hit = drawTag(rctx, rx, ry, txt, st.openingFont, '#ffffff', '#065f46', '#ffffff', null);
              return [{ kind: 'overlay', id: m.id, sideId: side.id, sideName: side.name, modId: m.id, modType: m.type, hit, cursor: 'pointer', priority: 3, hlKey: `curtain:${m.id}:width_mm`, pillW: tw, pillH: th, pillR: 6, pillText: txt, pillFont: st.openingFont }];
            }
          });
        } else if (m.type === 'beam') {
          const bw = Math.max(12, (Number(m.width_mm) || 220) * camScale);
          const [lx, ly] = w2s((seg.sx + seg.ex) / 2, (seg.sy + seg.ey) / 2);
          labels.push({
            id: `BEAM_${m.id}`, priority: 4, cx: lx + inNx * (bw + (curtainMod ? 44 : 30)), cy: ly + inNy * (bw + (curtainMod ? 44 : 30)),
            w: 88, h: 48, nx: inNx, ny: inNy, tx: seg.vx, ty: seg.vy,
            render: (rctx, rx, ry) => {
              const bHits = drawBeamStackedTag(rctx, rx, ry, m, side.id, side.name, st.openingFont, null, pendingDims);
              for (let bi = 0; bi < bHits.length; bi++) bHits[bi].hlKey = `beam:${m.id}:${bHits[bi].initialFocusField}`;
              return bHits;
            }
          });
        }
      }
    } else {
      if (state.mepCollector) {
        hitTargets.push(...state.mepCollector(ctx, side, seg, w2s, inNx, inNy, st.openingFont, activeHighlight, w, h, labels));
      }
      const [wmx, wmy] = w2s((seg.sx + seg.ex) / 2, (seg.sy + seg.ey) / 2);
      const basePx = (chain?.base_thickness_mm || Number(side.thickness_mm) || 110) * camScale;
      const wLbl = `${side.name}`;
      const { w: ww, h: wh } = measureTagBox(ctx, wLbl, st.openingFont, 26, 22);
      labels.push({
        id: `MEP_WALL_${side.id}`, priority: 3,
        cx: wmx - inNx * (basePx + 18), cy: wmy - inNy * (basePx + 18),
        w: ww, h: wh, nx: -inNx, ny: -inNy, tx: seg.vx, ty: seg.vy,
        render: (rctx, rx, ry) => {
          const hit = drawTag(rctx, rx, ry, wLbl, st.openingFont, '#0f172a', '#ffffff', '#0d9488', null);
          return [{ kind: 'mep_wall_badge', id: `MEP_WALL_${side.id}`, sideId: side.id, sideName: side.name, hit, cursor: 'pointer', priority: 2, pillW: ww, pillH: wh, pillR: 6, pillText: wLbl, pillFont: st.openingFont }];
        }
      });
    }

    let cursor = 0;
    for (const rawMod of side.modules) {
      if (OVERLAY_TYPES.has(rawMod.type)) continue;
      for (const m of expandModuleToPrimitives(rawMod, side.cos_mm)) {
        const mlen = modRealLen(m);
        if (mlen <= 0) continue;
        const [a1, a2] = w2s(seg.sx + seg.vx * cursor, seg.sy + seg.vy * cursor);
        const [b1, b2] = w2s(seg.sx + seg.vx * (cursor + mlen), seg.sy + seg.vy * (cursor + mlen));
        const mx = (a1 + b1) / 2, my = (a2 + b2) / 2;
        if (!isMep && m.type === 'door') {
          const realModId = m.parentModId || m.id;
          const hField = m.parentModId ? 'door_h_mm' : 'c1_mm';
          const wField = m.editField || 'width_mm';
          const cHlKey = `door:${realModId}:${hField}`;
          const isHlD = matchesHighlight(activeHighlight, cHlKey) ? activeHighlight : null;
          const pD = pendingDims?.get?.(cHlKey);
          const lbl = pD ? `C:${pD.value}*` : `C:${m.c1_mm || 2200}`;
          const { w: dw, h: dh } = measureTagBox(ctx, lbl, st.openingFont);
          const off = Math.max(42, Math.min(68, Math.round((Number(m.width_mm) || 900) * camScale * 0.45 + 24)));
          labels.push({
            id: `DOOR_${m.id}`, priority: 3, cx: mx + inNx * off, cy: my + inNy * off,
            w: dw, h: dh, nx: inNx, ny: inNy, tx: seg.vx, ty: seg.vy,
            render: (rctx, rx, ry) => {
              const hit = drawTag(rctx, rx, ry, lbl, st.openingFont, '#78350f', '#fef3c7', '#b45309', null);
              return [{ kind: 'door', id: m.id, sideId: side.id, sideName: side.name, modId: realModId, initialFocusField: hField, hit, cursor: 'pointer', priority: 4, hlKey: cHlKey, pillW: dw, pillH: dh, pillR: 6, pillText: lbl, pillFont: st.openingFont }];
            }
          });
          hitTargets.push({ kind: 'door', id: `${m.id}_leaf`, sideId: side.id, sideName: side.name, modId: realModId, initialFocusField: wField, hlKey: `door:${realModId}:${wField}`, hit: { cx: mx, cy: my, half_w: Math.max(14, Math.abs(b1 - a1) / 2), half_h: Math.max(14, Math.abs(b2 - a2) / 2) }, cursor: 'pointer', priority: 5 });
        } else if (!isMep && m.type === 'window') {
          const tagGeom = computeWindowStackedTagGeom(m, { id: side.id, name: side.name, sx: seg.sx, sy: seg.sy, vx: seg.vx, vy: seg.vy, inNx, inNy }, cursor, curtainWMm, camScale, w2s, { cosMm: side.cos_mm || defaultCos, fontSizePx: 14, clearancePx: 12 });
          const br = tagGeom.box_rect_screen;
          labels.push({
            id: `WIN_${m.id}`, priority: 3, cx: br.x + br.w / 2, cy: br.y + br.h / 2,
            w: br.w + 2, h: br.h + 2, nx: inNx, ny: inNy, tx: seg.vx, ty: seg.vy,
            render: (rctx, rx, ry) => {
              const wHits = drawWindowStackedTag(rctx, tagGeom, st.openingFont, null, pendingDims, { x: rx, y: ry });
              if (wHits[0]) wHits[0].hlKey = tagGeom.row_c1_rect_screen.highlight_key;
              if (wHits[1]) wHits[1].hlKey = tagGeom.row_c2_rect_screen.highlight_key;
              return wHits;
            }
          });
        }
        hitTargets.push({ kind: 'wall', id: m.id, sideId: side.id, sideName: side.name, modId: m.parentModId || m.id, hit: { cx: mx, cy: my, half_w: Math.max(24, Math.abs(b1 - a1) / 2), half_h: Math.max(24, Math.abs(b2 - a2) / 2) }, cursor: armedTool === 'beam' || armedTool === 'curtain_box' ? 'crosshair' : 'pointer', priority: 7 });
        cursor += mlen;
      }
    }
  }

  if (!isMep && res.crossDims?.length > 0 && state.crossDimCollector) {
    state.crossDimCollector(ctx, res.crossDims, w2s, st.crossDimFont, activeHighlight, pendingDims, labels);
  }

  const [rcx, rcy] = (room.townhouse_stair && res.sideSegments.length === 12)
    ? [(res.sideSegments[7].ex + res.sideSegments[9].sx) / 2, res.sideSegments[9].sy + (res.sideSegments[9].ey - res.sideSegments[9].sy) * 0.68]
    : (res.safeInteriorPt || [0, 0]);
  const [rscx, rscy] = w2s(rcx, rcy);
  const hlRoomCos = matchesHighlight(activeHighlight, 'room:cos:default_cos_mm') ? activeHighlight : null;
  const pendingCos = pendingDims?.get?.('room:cos:default_cos_mm');
  const cosLabel = pendingCos ? `Trần: ${pendingCos.value}*` : (room.cos_confirmed ? `Trần: ${room.default_cos_mm}` : 'Trần: ___');
  const { w: cosW, h: cosH } = measureTagBox(ctx, cosLabel, st.cosFont, 92, 26);
  labels.push({
    id: 'ROOM_COS', priority: 4, cx: rscx, cy: rscy, w: cosW + 18, h: cosH, nx: 0, ny: 1,
    render: (rctx, rx, ry) => {
      drawCosSymbol(rctx, rx - cosW / 2 - 4, ry, 7, '#0f172a', '#ffffff');
      const hit = drawTag(rctx, rx + 6, ry, cosLabel, st.cosFont, pendingCos ? '#78350f' : (room.cos_confirmed ? '#0f172a' : '#334155'), pendingCos ? '#fef3c7' : '#ffffff', room.cos_confirmed ? '#334155' : '#64748b', null);
      return [{ kind: 'room_cos', id: 'ROOM_COS', hit, cursor: 'pointer', priority: 2, hlKey: 'room:cos:default_cos_mm', pillW: cosW, pillH: cosH, pillR: 6, pillText: cosLabel, pillFont: st.cosFont }];
    }
  });

  if (armedTool === 'cos') {
    for (const ca of topo.cornerAnchors) {
      const [sx, sy] = w2s(ca.snapX, ca.snapY);
      ctx.fillStyle = 'rgba(180,83,9,0.2)'; ctx.strokeStyle = '#b45309'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(sx, sy, 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
  }

  if (!isMep) {
    for (const cm of room.cos_markers || []) {
      const [sx, sy] = w2s(cm.x, cm.y);
      if (!inView(sx, sy)) continue;
      const delta = (Number(cm.z_mm) || defaultCos) - defaultCos;
      const isWarn = delta !== 0;
      const txt = `${cm.label || 'Cos'}: ${cm.z_mm}${isWarn ? ` (Δ${delta > 0 ? '+' : ''}${delta})` : ''}`;
      drawCosSymbol(ctx, sx, sy, 6, isWarn ? '#991b1b' : '#92400e', '#fef3c7');
      const isHl = matchesHighlight(activeHighlight, `cos_marker:${cm.id}:z_mm`) ? activeHighlight : null;
      const { w: cw, h: ch } = measureTagBox(ctx, txt, st.openingFont);
      labels.push({
        id: `COSM_${cm.id}`, priority: 5, cx: sx, cy: sy - 22, w: cw, h: ch, nx: 0, ny: -1,
        render: (rctx, rx, ry) => {
          const hit = drawTag(rctx, rx, ry, txt, st.openingFont, isWarn ? '#991b1b' : '#78350f', '#fef3c7', isWarn ? '#991b1b' : '#b45309', null);
          return [{ kind: 'cos_marker', id: cm.id, marker: cm, hit, cursor: 'move', priority: 2, hlKey: `cos_marker:${cm.id}:z_mm`, pillW: cw, pillH: ch, pillR: 6, pillText: txt, pillFont: st.openingFont }];
        }
      });
    }
  }

  if (!isMep) {
    if (state.activeLayer === 'furn' && state.furnDrawer) {
      const furnHits = state.furnDrawer(ctx, state);
      if (Array.isArray(furnHits)) hitTargets.push(...furnHits);
    }
    if (state.diagDrawer && (room.corner_diags?.length > 0 || armedTool === 'diag')) {
      hitTargets.push(...state.diagDrawer(ctx, room, topo, w2s, st, activeHighlight, armedTool));
    }
    const dimTopo = buildTownhouseStairDimTopo(room, res, topo);
    collectCadDimensionLabels(ctx, dimTopo, w2s, camScale, { activeModId, errSides, isMobile, hoverId, activeHighlight, pendingDims, confirmedDims: room.confirmed_dims, dimQueue }, labels);
  }

  // Global deterministic 0-overlap solve across ALL labels (Arch & MEP)
  const solved = resolveCanvasLabels(labels, { x: 6, y: 46, w: Math.max(120, w - 12), h: Math.max(120, h - 118) }, 4);
  for (let i = 0; i < solved.length; i++) {
    const item = solved[i];
    if (!item || item.hidden) continue;
    if (item.needsLeader) {
      ctx.save();
      ctx.strokeStyle = 'rgba(71,85,105,0.55)'; ctx.lineWidth = 1; ctx.setLineDash([3, 2]);
      ctx.beginPath(); ctx.moveTo(item.anchorX, item.anchorY); ctx.lineTo(item.cx, item.cy); ctx.stroke();
      ctx.restore();
    }
    hitTargets.push(...item.render(ctx, item.cx, item.cy));
  }

  return { hitTargets, cornerAnchors: topo.cornerAnchors };
}
