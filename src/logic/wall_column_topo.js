import { DEFAULT_WALL_THICK_MM } from '../state/schema.js';
import { angleVector, pointInPolygon } from './geometry.js';
import { calcEffectiveThickness } from './wall_nodes.js';
import { getModuleSpanMm, expandModuleToPrimitives } from './module_registry.js';
import { isCornerReflex } from './diag_solver.js';

export const CORNER_SNAP_TOL_MM = 260;

function edgeInwardNormal(p1, p2, polyPts, openChain = false) {
  const dx = p2[0] - p1[0];
  const dy = p2[1] - p1[1];
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  if (openChain || !polyPts || polyPts.length < 3) return [nx, ny];
  const mx = (p1[0] + p2[0]) / 2;
  const my = (p1[1] + p2[1]) / 2;
  return pointInPolygon([mx + nx * 20, my + ny * 20], polyPts) ? [nx, ny] : [-nx, -ny];
}

function resolveVertexPair(i1, i2, n, openChain) {
  if (i1 === undefined || i2 === undefined) return null;
  if (!openChain) {
    if ((i1 + 1) % n === i2) return { vIdx: i2, eEdge: i1, sEdge: i2 };
    if ((i2 + 1) % n === i1) return { vIdx: i1, eEdge: i2, sEdge: i1 };
    return null;
  }
  if (i1 + 1 === i2) return { vIdx: i2, eEdge: i1, sEdge: i2 };
  if (i2 + 1 === i1) return { vIdx: i1, eEdge: i2, sEdge: i1 };
  return null;
}

export function buildWallRenderTopology(wallSides = [], freeColumns = [], baseThickMm = DEFAULT_WALL_THICK_MM, isOpen = false) {
  const n = wallSides.length;
  const openChain = Boolean(isOpen);
  const empty = {
    cornerJoinMode: 'open_butt_corner', poly: [], cornerAnchors: [],
    wallPolygons: [], cornerCaps: [], columnBlocks: [], dimChains: [], freeColBlocks: [], warnings: []
  };
  if (openChain ? n < 1 : n < 3) return empty;

  const pts = [[0, 0]];
  const dirs = [];
  const sideTotals = [];
  let x = 0, y = 0;
  for (let i = 0; i < n; i++) {
    const s = wallSides[i];
    const v = angleVector(s.angle_deg);
    const len = (s.modules || []).reduce((acc, m) => acc + getModuleSpanMm(m), 0);
    dirs.push([v.x, v.y]);
    sideTotals.push(len);
    x += v.x * len;
    y += v.y * len;
    if (openChain || i < n - 1) pts.push([x, y]);
  }

  const inNorms = [];
  const effThicks = [];
  for (let i = 0; i < n; i++) {
    const s = wallSides[i];
    const p1 = pts[i];
    const p2 = openChain ? pts[i + 1] : pts[(i + 1) % n];
    inNorms.push(edgeInwardNormal(p1, p2, pts, openChain));
    const baseT = Math.max(50, Number(s.base_thickness_mm) || baseThickMm);
    const maxStep = (s.modules || []).reduce((acc, m) => m.type === 'wall_step' ? Math.max(acc, Number(m.depth_mm) || 0) : acc, 0);
    effThicks.push(maxStep > 0 ? calcEffectiveThickness(baseT, maxStep) : (Number(s.thickness_mm) || baseT));
  }

  const startCut = new Array(n).fill(0);
  const endCut = new Array(n).fill(0);
  const startCutRef = new Array(n).fill(null);
  const endCutRef = new Array(n).fill(null);
  const columnBlocks = [];
  const freeColBlocks = [];
  const warnings = [];
  const sideIdxByName = Object.fromEntries(wallSides.map((s, i) => [s.name, i]));

  for (const fc of freeColumns || []) {
    if (fc.kind === 'corner' && Array.isArray(fc.attached_edges) && fc.attached_edges.length >= 2) {
      const pair = resolveVertexPair(sideIdxByName[fc.attached_edges[0]], sideIdxByName[fc.attached_edges[1]], n, openChain);
      if (!pair) continue;
      const { vIdx, eEdge, sEdge } = pair;
      const r1 = Math.max(50, Math.round(Number(fc.r1_mm) || 220));
      const r2 = Math.max(50, Math.round(Number(fc.r2_mm) || 220));
      const vp = pts[vIdx];
      const uPrev = [-dirs[eEdge][0], -dirs[eEdge][1]];
      const uNext = [dirs[sEdge][0], dirs[sEdge][1]];
      const reflex = !openChain && isCornerReflex(uPrev, uNext, inNorms[eEdge], inNorms[sEdge]);

      let colPts;
      if (reflex) {
        const nPrev = inNorms[eEdge];
        const nNext = inNorms[sEdge];
        const cA = [vp[0] + nPrev[0] * r2, vp[1] + nPrev[1] * r2];
        const cB = [vp[0] + nNext[0] * r1, vp[1] + nNext[1] * r1];
        const cIn = [vp[0] + nPrev[0] * r2 + nNext[0] * r1, vp[1] + nPrev[1] * r2 + nNext[1] * r1];
        colPts = [vp, cA, cIn, cB];
      } else {
        if (r2 >= endCut[eEdge]) {
          endCut[eEdge] = r2;
          endCutRef[eEdge] = { kind: 'col_free', colId: fc.id, field: 'r2_mm', type: 'col', sideId: wallSides[eEdge].id, sideName: wallSides[eEdge].name, value: r2 };
        }
        if (r1 >= startCut[sEdge]) {
          startCut[sEdge] = r1;
          startCutRef[sEdge] = { kind: 'col_free', colId: fc.id, field: 'r1_mm', type: 'col', sideId: wallSides[sEdge].id, sideName: wallSides[sEdge].name, value: r1 };
        }
        const cA = [vp[0] + uPrev[0] * r2, vp[1] + uPrev[1] * r2];
        const cB = [vp[0] + uNext[0] * r1, vp[1] + uNext[1] * r1];
        const cIn = [vp[0] + uPrev[0] * r2 + uNext[0] * r1, vp[1] + uPrev[1] * r2 + uNext[1] * r1];
        colPts = [vp, cA, cIn, cB];
      }
      columnBlocks.push({
        id: fc.id, kind: 'col_corner', isReflex: reflex, sideName: wallSides[sEdge].name,
        attachedEdges: [wallSides[eEdge].name, wallSides[sEdge].name],
        r1_mm: r1, r2_mm: r2, points: colPts
      });
    } else {
      freeColBlocks.push({
        id: fc.id, kind: fc.kind || 'mid',
        x: Math.round(Number(fc.x) || 0), y: Math.round(Number(fc.y) || 0),
        r1_mm: Math.max(50, Math.round(Number(fc.r1_mm) || 220)),
        r2_mm: Math.max(50, Math.round(Number(fc.r2_mm) || 220))
      });
    }
  }

  const wallPolygons = [];
  const dimChains = [];
  const cornerAnchors = [];

  for (let i = 0; i < n; i++) {
    const s = wallSides[i];
    const v = dirs[i];
    const nIn = inNorms[i];
    const p1 = pts[i];
    const p2 = openChain ? pts[i + 1] : pts[(i + 1) % n];
    const L = sideTotals[i];
    const baseT = Math.max(50, Number(s.base_thickness_mm) || baseThickMm);
    const stepD = Math.max(0, effThicks[i] - baseT);

    if (!openChain || i > 0) {
      const prev = (i - 1 + n) % n;
      const vp = pts[i];
      const pName = wallSides[prev].name;
      const cName = s.name;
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
    }

    // Clamp overlapping corner cuts so sum(segments.len_mm) === L
    let effStartCut = Math.min(startCut[i], L);
    let effEndCut = endCut[i];
    if (effStartCut + effEndCut > L) {
      warnings.push({
        code: 'ERR_CORNER_COL_OVERLAP',
        side: s.name,
        expected: `startCut+endCut <= ${L}`,
        actual: effStartCut + effEndCut
      });
      effEndCut = Math.max(0, L - effStartCut);
    }

    const ws = effStartCut;
    const we = Math.max(ws, L - effEndCut);
    if (we > ws) {
      const aIn = [p1[0] + v[0] * ws + nIn[0] * stepD, p1[1] + v[1] * ws + nIn[1] * stepD];
      const bIn = [p1[0] + v[0] * we + nIn[0] * stepD, p1[1] + v[1] * we + nIn[1] * stepD];
      const aOut = [p1[0] + v[0] * ws - nIn[0] * baseT, p1[1] + v[1] * ws - nIn[1] * baseT];
      const bOut = [p1[0] + v[0] * we - nIn[0] * baseT, p1[1] + v[1] * we - nIn[1] * baseT];
      wallPolygons.push({ edgeName: s.name, sideId: s.id, points: [aOut, bOut, bIn, aIn], isStepped: stepD > 0 });
    }

    const segs = [];
    if (effStartCut > 0) {
      segs.push({ id: `${s.id}_cs`, kind: 'col_corner', start_mm: 0, end_mm: effStartCut, len_mm: effStartCut, editable_ref: startCutRef[i] });
    }

    let cursor = 0;
    for (const rawMod of s.modules || []) {
      for (const m of expandModuleToPrimitives(rawMod, s.cos_mm)) {
        const ml = getModuleSpanMm(m);
        if (ml <= 0) continue;
        const rawStart = cursor;
        const rawEnd = cursor + ml;
        cursor = rawEnd;
        const cStart = Math.max(rawStart, effStartCut);
        const cEnd = Math.min(rawEnd, L - effEndCut);
        if (cEnd <= cStart) continue;

        let kind = 'wall';
        if (m.type === 'door') kind = 'door';
        else if (m.type === 'window') kind = 'window';
        else if (m.type === 'wall_step') kind = 'wall_step';
        else if (m.type === 'col_single') {
          kind = (rawStart <= CORNER_SNAP_TOL_MM && effStartCut === 0) || (L - rawEnd <= CORNER_SNAP_TOL_MM && effEndCut === 0)
            ? 'col_corner' : 'col_mid';
          const dIn = Math.max(100, Number(m.r2_mm) || 220);
          const dInEnd = Math.max(100, Number(m.r3_mm ?? m.r2_mm) || dIn);
          const ca = [p1[0] + v[0] * cStart, p1[1] + v[1] * cStart];
          const cb = [p1[0] + v[0] * cEnd, p1[1] + v[1] * cEnd];
          columnBlocks.push({
            id: m.id, parentModId: m.parentModId || m.id, kind, sideName: s.name, attachedEdges: [s.name],
            r1_mm: ml, r2_mm: dIn, r3_mm: dInEnd, inward_normal: nIn, dir: v,
            points: [
              [ca[0] - nIn[0] * baseT, ca[1] - nIn[1] * baseT],
              [cb[0] - nIn[0] * baseT, cb[1] - nIn[1] * baseT],
              [cb[0] + nIn[0] * dInEnd, cb[1] + nIn[1] * dInEnd],
              [ca[0] + nIn[0] * dIn, ca[1] + nIn[1] * dIn]
            ]
          });
        }

        const editModId = m.parentModId || m.id;
        const editField = m.editField || (m.type === 'col_single' ? 'r1_mm' : 'width_mm');
        segs.push({
          id: m.id, kind, start_mm: cStart, end_mm: cEnd, len_mm: cEnd - cStart,
          editable_ref: { sideId: s.id, sideName: s.name, modId: editModId, field: editField, type: m.type, value: ml }
        });
      }
    }

    if (effEndCut > 0) {
      segs.push({ id: `${s.id}_ce`, kind: 'col_corner', start_mm: L - effEndCut, end_mm: L, len_mm: effEndCut, editable_ref: endCutRef[i] });
    }

    dimChains.push({
      side_id: s.id, side_name: s.name, angle_deg: s.angle_deg, total_mm: L, target_total_mm: Number(s.target_total_mm) || 0,
      has_sub_segments: segs.length >= 2, start_pt: p1, end_pt: p2, dir: v,
      inward_normal: nIn, outward_normal: [-nIn[0], -nIn[1]], base_thickness_mm: baseT, segments: segs
    });
  }

  return {
    cornerJoinMode: 'open_butt_corner',
    poly: openChain ? [] : pts,
    cornerAnchors, wallPolygons, cornerCaps: [], columnBlocks, freeColBlocks, dimChains, warnings
  };
}
