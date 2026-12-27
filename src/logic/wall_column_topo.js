import { DEFAULT_WALL_THICK_MM } from '../state/schema.js';
import { angleVector, pointInPolygon } from './geometry.js';
import { calcEffectiveThickness } from './wall_nodes.js';

export const CORNER_SNAP_TOL_MM = 260;

function edgeInwardNormal(p1, p2, polyPts) {
  const dx = p2[0] - p1[0];
  const dy = p2[1] - p1[1];
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const mx = (p1[0] + p2[0]) / 2;
  const my = (p1[1] + p2[1]) / 2;
  return pointInPolygon([mx + nx * 20, my + ny * 20], polyPts) ? [nx, ny] : [-nx, -ny];
}

function modLen(m) {
  if (!m) return 0;
  if (m.type === 'wall' || m.type === 'door' || m.type === 'window' || m.type === 'wall_step') return Number(m.width_mm) || 0;
  if (m.type === 'col_single') return Number(m.r1_mm) || 0;
  if (m.type === 'col_pair') return (Number(m.r1_mm) || 0) + (Number(m.gap_mm) || 0) + (Number(m.r2_mm) || 0);
  return 0;
}

/**
 * Pure topology builder using open_butt_corner geometry:
 * - Each wall segment is a straight flat butt-end rectangle (no 45° miter join, no cornerCaps)
 * - Corner columns cut BOTH adjacent edges cleanly so continuing walls stop at the column face
 * - Midwall columns split wall into R1 -> R2 -> R3 preserving R1 + R2 + R3 === L_total
 * @param {Array<any>} wallSides
 * @param {Array<any>} freeColumns
 * @param {number} baseThickMm
 */
export function buildWallRenderTopology(wallSides = [], freeColumns = [], baseThickMm = DEFAULT_WALL_THICK_MM, isOpen = false) {
  const n = wallSides.length;
  const openChain = Boolean(isOpen);
  if (openChain) {
    if (n < 1) return { cornerJoinMode: 'open_butt_corner', poly: [], cornerAnchors: [], wallPolygons: [], cornerCaps: [], columnBlocks: [], dimChains: [], freeColBlocks: [] };
    const pts = [[0, 0]], wallPolygons = [], dimChains = [];
    let x = 0, y = 0;
    for (let i = 0; i < n; i++) {
      const s = wallSides[i], v = angleVector(s.angle_deg);
      const len = (s.modules || []).reduce((acc, m) => acc + modLen(m), 0);
      const p1 = [x, y], p2 = [x + v.x * len, y + v.y * len];
      const nIn = [-v.y, v.x];
      const baseT = Math.max(50, Number(s.base_thickness_mm) || baseThickMm);
      const maxStep = (s.modules || []).reduce((acc, m) => m.type === 'wall_step' ? Math.max(acc, Number(m.depth_mm) || 0) : acc, 0);
      const effT = maxStep > 0 ? calcEffectiveThickness(baseT, maxStep) : (Number(s.thickness_mm) || baseT);
      const stepD = Math.max(0, effT - baseT);
      const aIn = [p1[0] + nIn[0] * stepD, p1[1] + nIn[1] * stepD], bIn = [p2[0] + nIn[0] * stepD, p2[1] + nIn[1] * stepD];
      const aOut = [p1[0] - nIn[0] * baseT, p1[1] - nIn[1] * baseT], bOut = [p2[0] - nIn[0] * baseT, p2[1] - nIn[1] * baseT];
      wallPolygons.push({ edgeName: s.name, sideId: s.id, points: [aOut, bOut, bIn, aIn], isStepped: stepD > 0 });
      const segs = []; let cur = 0;
      for (const m of (s.modules || []).filter((z) => modLen(z) > 0)) {
        const ml = modLen(m);
        segs.push({ id: m.id, kind: m.type === 'door' ? 'door' : (m.type === 'window' ? 'window' : (m.type === 'wall_step' ? 'wall_step' : 'wall')), start_mm: cur, end_mm: cur + ml, len_mm: ml, editable_ref: { sideId: s.id, sideName: s.name, modId: m.id, field: m.type === 'col_single' ? 'r1_mm' : 'width_mm', type: m.type, value: ml } });
        cur += ml;
      }
      dimChains.push({ side_id: s.id, side_name: s.name, angle_deg: s.angle_deg, total_mm: len, target_total_mm: Number(s.target_total_mm) || 0, has_sub_segments: segs.length >= 2, start_pt: p1, end_pt: p2, dir: [v.x, v.y], inward_normal: nIn, outward_normal: [-nIn[0], -nIn[1]], base_thickness_mm: baseT, segments: segs });
      x = p2[0]; y = p2[1]; pts.push(p2);
    }
    return { cornerJoinMode: 'open_butt_corner', poly: [], cornerAnchors: [], wallPolygons, cornerCaps: [], columnBlocks: [], dimChains, freeColBlocks: [] };
  }
  if (n < 3) return { cornerJoinMode: 'open_butt_corner', poly: [], cornerAnchors: [], wallPolygons: [], cornerCaps: [], columnBlocks: [], dimChains: [], freeColBlocks: [] };

  const pts = [[0, 0]];
  const dirs = [];
  const sideTotals = [];
  let x = 0, y = 0;
  for (let i = 0; i < n; i++) {
    const s = wallSides[i];
    const v = angleVector(s.angle_deg);
    const len = (s.modules || []).reduce((acc, m) => acc + modLen(m), 0);
    dirs.push([v.x, v.y]);
    sideTotals.push(len);
    x += v.x * len;
    y += v.y * len;
    if (i < n - 1) pts.push([x, y]);
  }

  const inNorms = [];
  const effThicks = [];
  for (let i = 0; i < n; i++) {
    const s = wallSides[i];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    inNorms.push(edgeInwardNormal(p1, p2, pts));
    const baseT = Math.max(50, Number(s.base_thickness_mm) || baseThickMm);
    const maxStep = (s.modules || []).reduce((acc, m) => m.type === 'wall_step' ? Math.max(acc, Number(m.depth_mm) || 0) : acc, 0);
    effThicks.push(maxStep > 0 ? calcEffectiveThickness(baseT, maxStep) : (Number(s.thickness_mm) || baseT));
  }

  // Detect corner columns cutting BOTH adjacent edges
  const startCut = new Array(n).fill(0);
  const endCut = new Array(n).fill(0);
  const startCutRef = new Array(n).fill(null);
  const endCutRef = new Array(n).fill(null);
  const columnBlocks = [];
  const freeColBlocks = [];
  const sideIdxByName = Object.fromEntries(wallSides.map((s, i) => [s.name, i]));

  for (const fc of freeColumns || []) {
    if (fc.kind === 'corner' && Array.isArray(fc.attached_edges) && fc.attached_edges.length >= 2) {
      const i1 = sideIdxByName[fc.attached_edges[0]];
      const i2 = sideIdxByName[fc.attached_edges[1]];
      if (i1 === undefined || i2 === undefined) continue;
      let vIdx = -1, sEdge = i1, eEdge = i2;
      if ((i1 + 1) % n === i2) { vIdx = i2; eEdge = i1; sEdge = i2; }
      else if ((i2 + 1) % n === i1) { vIdx = i1; eEdge = i2; sEdge = i1; }
      if (vIdx < 0) continue;

      const r1 = Number(fc.r1_mm) || 220;
      const r2 = Number(fc.r2_mm) || 220;
      if (r2 >= endCut[eEdge]) {
        endCut[eEdge] = r2;
        endCutRef[eEdge] = { kind: 'col_free', colId: fc.id, field: 'r2_mm', type: 'col', sideId: wallSides[eEdge].id, sideName: wallSides[eEdge].name, value: r2 };
      }
      if (r1 >= startCut[sEdge]) {
        startCut[sEdge] = r1;
        startCutRef[sEdge] = { kind: 'col_free', colId: fc.id, field: 'r1_mm', type: 'col', sideId: wallSides[sEdge].id, sideName: wallSides[sEdge].name, value: r1 };
      }

      const vp = pts[vIdx];
      const uPrev = [-dirs[eEdge][0], -dirs[eEdge][1]];
      const uNext = [dirs[sEdge][0], dirs[sEdge][1]];
      // Square rectangular corner column (no 45° miter flare)
      const cA = [vp[0] + uPrev[0] * r2, vp[1] + uPrev[1] * r2];
      const cB = [vp[0] + uNext[0] * r1, vp[1] + uNext[1] * r1];
      const cIn = [vp[0] + uPrev[0] * r2 + uNext[0] * r1, vp[1] + uPrev[1] * r2 + uNext[1] * r1];
      columnBlocks.push({
        id: fc.id, kind: 'col_corner', sideName: wallSides[sEdge].name,
        attachedEdges: [wallSides[eEdge].name, wallSides[sEdge].name],
        r1_mm: r1, r2_mm: r2,
        points: [vp, cA, cIn, cB]
      });
    } else {
      freeColBlocks.push({ id: fc.id, kind: fc.kind || 'mid', x: Number(fc.x) || 0, y: Number(fc.y) || 0, r1_mm: Number(fc.r1_mm) || 220, r2_mm: Number(fc.r2_mm) || 220 });
    }
  }

  // Build straight open butt-end wall strips (NO miter join, NO cornerCaps)
  const wallPolygons = [];
  const dimChains = [];
  const cornerAnchors = [];

  for (let i = 0; i < n; i++) {
    const prev = (i - 1 + n) % n;
    const vp = pts[i];
    const pName = wallSides[prev].name;
    const cName = wallSides[i].name;
    const offset = 180 + Math.max(endCut[prev], startCut[i]);
    const nx = (inNorms[prev][0] + inNorms[i][0]) / 2;
    const ny = (inNorms[prev][1] + inNorms[i][1]) / 2;
    const nlen = Math.hypot(nx, ny) || 1;
    cornerAnchors.push({
      label: `Góc ${[pName, cName].sort().join('-')}`,
      vertex: vp,
      snapX: Math.round(vp[0] + (nx / nlen) * offset),
      snapY: Math.round(vp[1] + (ny / nlen) * offset),
      edges: [pName, cName]
    });

    const s = wallSides[i];
    const v = dirs[i];
    const nIn = inNorms[i];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const L = sideTotals[i];
    const baseT = Math.max(50, Number(s.base_thickness_mm) || baseThickMm);
    const stepD = Math.max(0, effThicks[i] - baseT);

    // Flat butt-ended rectangle stopping precisely at startCut/endCut
    const ws = startCut[i];
    const we = Math.max(ws, L - endCut[i]);
    if (we > ws) {
      const aIn = [p1[0] + v[0] * ws + nIn[0] * stepD, p1[1] + v[1] * ws + nIn[1] * stepD];
      const bIn = [p1[0] + v[0] * we + nIn[0] * stepD, p1[1] + v[1] * we + nIn[1] * stepD];
      const aOut = [p1[0] + v[0] * ws - nIn[0] * baseT, p1[1] + v[1] * ws - nIn[1] * baseT];
      const bOut = [p1[0] + v[0] * we - nIn[0] * baseT, p1[1] + v[1] * we - nIn[1] * baseT];
      wallPolygons.push({ edgeName: s.name, sideId: s.id, points: [aOut, bOut, bIn, aIn], isStepped: stepD > 0 });
    }

    const segs = [];
    if (startCut[i] > 0) segs.push({ id: `${s.id}_cs`, kind: 'col_corner', start_mm: 0, end_mm: startCut[i], len_mm: startCut[i], editable_ref: startCutRef[i] });

    let cursor = 0;
    for (const m of (s.modules || []).filter((x) => modLen(x) > 0)) {
      const ml = modLen(m);
      const rawStart = cursor;
      const rawEnd = cursor + ml;
      cursor = rawEnd;
      const cStart = Math.max(rawStart, startCut[i]);
      const cEnd = Math.min(rawEnd, L - endCut[i]);
      if (cEnd <= cStart) continue;

      let kind = 'wall';
      if (m.type === 'door') kind = 'door';
      else if (m.type === 'window') kind = 'window';
      else if (m.type === 'wall_step') kind = 'wall_step';
      else if (m.type === 'col_single') {
        kind = (rawStart <= CORNER_SNAP_TOL_MM && startCut[i] === 0) || (L - rawEnd <= CORNER_SNAP_TOL_MM && endCut[i] === 0) ? 'col_corner' : 'col_mid';
        const dIn = Math.max(110, Number(m.r2_mm) || 220);
        const ca = [p1[0] + v[0] * cStart, p1[1] + v[1] * cStart];
        const cb = [p1[0] + v[0] * cEnd, p1[1] + v[1] * cEnd];
        columnBlocks.push({
          id: m.id, kind, sideName: s.name, attachedEdges: [s.name],
          r1_mm: ml, r2_mm: dIn,
          points: [
            [ca[0] - nIn[0] * baseT, ca[1] - nIn[1] * baseT],
            [cb[0] - nIn[0] * baseT, cb[1] - nIn[1] * baseT],
            [cb[0] + nIn[0] * dIn, cb[1] + nIn[1] * dIn],
            [ca[0] + nIn[0] * dIn, ca[1] + nIn[1] * dIn]
          ]
        });
      }

      segs.push({
        id: m.id, kind, start_mm: cStart, end_mm: cEnd, len_mm: cEnd - cStart,
        editable_ref: { sideId: s.id, sideName: s.name, modId: m.id, field: m.type === 'col_single' ? 'r1_mm' : 'width_mm', type: m.type, value: ml }
      });
    }

    if (endCut[i] > 0) segs.push({ id: `${s.id}_ce`, kind: 'col_corner', start_mm: L - endCut[i], end_mm: L, len_mm: endCut[i], editable_ref: endCutRef[i] });

    dimChains.push({
      side_id: s.id, side_name: s.name, angle_deg: s.angle_deg, total_mm: L, target_total_mm: Number(s.target_total_mm) || 0,
      has_sub_segments: segs.length >= 2, start_pt: p1, end_pt: p2, dir: v,
      inward_normal: nIn, outward_normal: [-nIn[0], -nIn[1]], base_thickness_mm: baseT, segments: segs
    });
  }

  return { cornerJoinMode: 'open_butt_corner', poly: pts, cornerAnchors, wallPolygons, cornerCaps: [], columnBlocks, freeColBlocks, dimChains };
}
