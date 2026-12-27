import { angleVector } from './geometry.js';

/**
 * Computes interior CAD cross-dimensions perpendicular to every wall holding a curtain_box.
 * Breaks room inner span into: [opposite column (if any)] | [net clear - X] | [curtain X].
 * Invariant: sum(segments.map(s => s.len_mm)) === room_inner_span_mm.
 * @param {any} room
 * @param {any} topo
 */
export function computeCurtainCrossDims(room, topo) {
  const results = [];
  const chains = topo?.dimChains || [];
  const n = chains.length;
  if (n < 3) return results;

  for (let i = 0; i < n; i++) {
    const side = room.wall_sides[i];
    const cb = (side?.modules || []).find((m) => m.type === 'curtain_box');
    if (!cb) continue;

    const chain = chains[i];
    const inNx = chain.inward_normal[0];
    const inNy = chain.inward_normal[1];
    const dir = chain.dir;
    const axis = Math.abs(inNx) >= Math.abs(inNy) ? 'horizontal' : 'vertical';
    const xMm = Math.max(50, Math.round(Number(cb.width_mm) || 200));

    // Measure perpendicular inner room span from this wall inward to the farthest polygon vertex
    const baseProj = chain.start_pt[0] * inNx + chain.start_pt[1] * inNy;
    let maxSpan = 0;
    for (const pt of topo.poly || []) {
      const d = (pt[0] * inNx + pt[1] * inNy) - baseProj;
      if (d > maxSpan) maxSpan = d;
    }
    const spanMm = Math.round(maxSpan);
    if (spanMm < 300) continue;

    // Pick a clean interior line position along the wall (upper 28% band away from room center Cos)
    const along = Math.round(chain.total_mm * 0.28);
    const pCurtainFace = [chain.start_pt[0] + dir[0] * along, chain.start_pt[1] + dir[1] * along];
    const pOppositeFace = [pCurtainFace[0] + inNx * spanMm, pCurtainFace[1] + inNy * spanMm];

    // Detect opposite corner/midwall column projecting along -inN into the room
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

    const netClear = spanMm - colW - xMm;
    const segments = [];
    let cursor = 0;
    if (colW > 0) {
      segments.push({
        id: `${cb.id}_COL`,
        kind: 'col_proj',
        start_mm: 0,
        end_mm: colW,
        len_mm: colW,
        label: `${colW}`,
        formula_hint: '',
        highlight_key: colTarget ? `col:${colTarget.id}:r1_mm` : '',
        editable_target: colTarget
      });
      cursor += colW;
    }
    const usableSpan = Math.max(0, spanMm - colW);
    segments.push({
      id: `${cb.id}_NET`,
      kind: 'net_clear_after_curtain',
      start_mm: cursor,
      end_mm: cursor + netClear,
      len_mm: netClear,
      label: `${netClear}`,
      formula_hint: `${usableSpan} - ${xMm}`,
      highlight_key: `curtain:${cb.id}:net_clear_mm`,
      editable_target: { kind: 'overlay', sideId: side.id, modId: cb.id, field: 'net_clear_mm', spanMm: usableSpan }
    });
    cursor += netClear;
    segments.push({
      id: `${cb.id}_X`,
      kind: 'curtain_x',
      start_mm: cursor,
      end_mm: spanMm,
      len_mm: xMm,
      label: `${xMm}`,
      formula_hint: '',
      highlight_key: `curtain:${cb.id}:width_mm`,
      editable_target: { kind: 'overlay', sideId: side.id, modId: cb.id, field: 'width_mm', spanMm: usableSpan }
    });

    // Line coordinates ordered from opposite face (start=0) -> curtain wall face (end=spanMm)
    const vFromOpp = angleVector(((Number(side.angle_deg) || 0) + 90) % 360);
    results.push({
      curtain_id: cb.id,
      side_id: side.id,
      side_name: side.name,
      axis,
      line_p1: { x: pOppositeFace[0], y: pOppositeFace[1] },
      line_p2: { x: pCurtainFace[0], y: pCurtainFace[1] },
      dir_from_opp: [-inNx, -inNy],
      along_dir: [dir[0], dir[1]],
      fallback_dir: [vFromOpp.x, vFromOpp.y],
      room_inner_span_mm: spanMm,
      curtain_w_mm: xMm,
      col_proj_mm: colW,
      net_clear_mm: netClear,
      is_invalid: netClear <= 0,
      segments
    });
  }
  return results;
}
