import { angleVector } from './geometry.js';
import { raycastInteriorSpan } from './raycast_span.js';

/**
 * Computes interior CAD cross-dimensions perpendicular to every wall holding a curtain_box.
 * Uses deterministic ray-polygon intersection so concave/L/U rooms never shoot outside the shell.
 */
export function computeCurtainCrossDims(room, topo) {
  const results = [];
  const chains = topo?.dimChains || [];
  const n = chains.length;
  if (n < 3) return results;

  for (let i = 0; i < n; i++) {
    const side = room.wall_sides[i];
    const curtains = (side?.modules || []).filter((m) => m.type === 'curtain_box');
    if (!curtains.length) continue;

    const chain = chains[i];
    const inNx = chain.inward_normal[0];
    const inNy = chain.inward_normal[1];
    const dir = chain.dir;
    const axis = Math.abs(inNx) >= Math.abs(inNy) ? 'horizontal' : 'vertical';

    curtains.forEach((cb, cIdx) => {
      const xMm = Math.max(50, Math.round(Number(cb.width_mm) || 200));
      const frac = curtains.length === 1 ? 0.28 : (0.22 + cIdx * 0.34);
      const along = Math.round(chain.total_mm * Math.min(0.82, frac));
      const pCurtainFace = [chain.start_pt[0] + dir[0] * along, chain.start_pt[1] + dir[1] * along];

      const spanMm = raycastInteriorSpan(pCurtainFace, [inNx, inNy], topo.poly, i);
      if (spanMm < 300) return;
      const pOppositeFace = [pCurtainFace[0] + inNx * spanMm, pCurtainFace[1] + inNy * spanMm];

      const baseProj = pCurtainFace[0] * inNx + pCurtainFace[1] * inNy;
      let colW = 0;
      let colTarget = null;
      for (const cbBlock of topo.columnBlocks || []) {
        if (cbBlock.sideName === side.name) continue;
        if (Array.isArray(cbBlock.attachedEdges) && cbBlock.attachedEdges.includes(side.name)) continue;
        let minD = Infinity, maxD = -Infinity;
        for (const pt of cbBlock.points || []) {
          const d = (pt[0] * inNx + pt[1] * inNy) - baseProj;
          if (d < minD) minD = d;
          if (d > maxD) maxD = d;
        }
        if (maxD >= spanMm - 40 && minD < spanMm) {
          const proj = Math.round(spanMm - minD);
          if (proj > colW && proj < spanMm - xMm) {
            colW = proj;
            colTarget = { id: cbBlock.id, sideName: cbBlock.sideName, kind: cbBlock.kind };
          }
        }
      }

      const rawNet = spanMm - colW - xMm;
      const isInvalid = rawNet <= 0;
      const netClear = Math.max(0, rawNet);
      const segments = [];
      let cursor = 0;
      if (colW > 0) {
        segments.push({
          id: `${cb.id}_COL`, kind: 'col_proj', start_mm: 0, end_mm: colW, len_mm: colW,
          label: `${colW}`, formula_hint: '',
          highlight_key: colTarget ? `col:${colTarget.id}:r1_mm` : '',
          editable_target: colTarget
        });
        cursor += colW;
      }
      const usableSpan = Math.max(0, spanMm - colW);
      segments.push({
        id: `${cb.id}_NET`, kind: 'net_clear_after_curtain',
        start_mm: cursor, end_mm: cursor + netClear, len_mm: netClear,
        label: isInvalid ? `0 (!)` : `${netClear}`,
        formula_hint: `${usableSpan} - ${xMm}`,
        highlight_key: `curtain:${cb.id}:net_clear_mm`,
        editable_target: { kind: 'overlay', sideId: side.id, modId: cb.id, field: 'net_clear_mm', spanMm: usableSpan }
      });
      cursor += netClear;
      const clampedX = Math.min(xMm, Math.max(0, spanMm - cursor));
      segments.push({
        id: `${cb.id}_X`, kind: 'curtain_x',
        start_mm: cursor, end_mm: spanMm, len_mm: clampedX,
        label: `${xMm}`, formula_hint: '',
        highlight_key: `curtain:${cb.id}:width_mm`,
        editable_target: { kind: 'overlay', sideId: side.id, modId: cb.id, field: 'width_mm', spanMm: usableSpan }
      });

      const vFromOpp = angleVector(((Number(side.angle_deg) || 0) + 90) % 360);
      results.push({
        curtain_id: cb.id, side_id: side.id, side_name: side.name, axis,
        line_p1: { x: pOppositeFace[0], y: pOppositeFace[1] },
        line_p2: { x: pCurtainFace[0], y: pCurtainFace[1] },
        dir_from_opp: [-inNx, -inNy], along_dir: [dir[0], dir[1]],
        fallback_dir: [vFromOpp.x, vFromOpp.y],
        room_inner_span_mm: spanMm, curtain_w_mm: xMm, col_proj_mm: colW,
        net_clear_mm: netClear, overflow_mm: isInvalid ? Math.abs(rawNet) : 0,
        is_invalid: isInvalid, segments
      });
    });
  }
  return results;
}
