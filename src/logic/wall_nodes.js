import { DEFAULT_STEP_DEPTH_MM, DEFAULT_WALL_THICK_MM } from '../state/schema.js';
import { angleVector, pointInPolygon } from './geometry.js';

/** @param {number} baseThickMm @param {number} stepDepthMm */
export function calcEffectiveThickness(baseThickMm = DEFAULT_WALL_THICK_MM, stepDepthMm = 0) {
  const base = Math.max(50, Number(baseThickMm) || DEFAULT_WALL_THICK_MM);
  const step = Math.max(0, Number(stepDepthMm) || 0);
  return base + step;
}

/**
 * Generates deduplicated corner nodes (t=0, t=1) and interior edge nodes (t=i/(n-1))
 * so every straight segment always shows at least 3 '+' nodes (default 3n: start, mid, end).
 * @param {Array<{ name: string, length_mm: number }>} sides
 * @param {Array<[number, number]>} pts
 * @param {Record<string, Array<string|null>>} edgeNodesMap
 * @param {number} tolMm
 */
export function buildInteractiveNodes(sides, pts, edgeNodesMap = {}, tolMm = 1, open = false) {
  const n = sides.length;
  const cornerNodes = [];
  const edgeNodes = [];

  const findCorner = (x, y) => cornerNodes.find((c) => Math.hypot(c.x_mm - x, c.y_mm - y) <= tolMm);

  for (let i = 0; i < n; i++) {
    const s = sides[i];
    const p1 = pts[i];
    const p2 = open ? pts[i + 1] : pts[(i + 1) % n];
    if (!p1 || !p2) continue;

    const addCorner = (px, py, tVal) => {
      const existing = findCorner(px, py);
      if (existing) {
        if (!existing.edge_ids.includes(s.name)) existing.edge_ids.push(s.name);
        return existing;
      }
      const node = {
        id: `C_${s.name}_${i}`,
        kind: 'corner',
        x_mm: px,
        y_mm: py,
        edge_ids: [s.name],
        t: tVal
      };
      cornerNodes.push(node);
      return node;
    };

    addCorner(p1[0], p1[1], 0);
    addCorner(p2[0], p2[1], 1);

    const innerRow = Array.isArray(edgeNodesMap[s.name]) && edgeNodesMap[s.name].length > 0
      ? edgeNodesMap[s.name]
      : [null];
    const total = innerRow.length + 2;
    for (let k = 0; k < innerRow.length; k++) {
      const t = (k + 1) / (total - 1);
      edgeNodes.push({
        id: `E_${s.name}_${k + 1}`,
        testId: `node-edge-${s.name}-${k + 1}`,
        kind: 'edge',
        x_mm: p1[0] + (p2[0] - p1[0]) * t,
        y_mm: p1[1] + (p2[1] - p1[1]) * t,
        edge_ids: [s.name],
        edge_name: s.name,
        slot: k,
        value: innerRow[k],
        t
      });
    }
  }

  // Canonical IDs & testIds for corner nodes: sorted adjacent edge names (e.g. node-corner-A-B)
  for (const c of cornerNodes) {
    const sorted = c.edge_ids.slice().sort();
    c.pairKey = sorted.join('-');
    c.id = `C_${c.pairKey}`;
    c.testId = `node-corner-${c.pairKey}`;
  }

  return { cornerNodes, edgeNodes, allNodes: [...cornerNodes, ...edgeNodes] };
}

/** @param {Record<string, boolean>} cornerCols @param {{ pairKey: string, kind: string, edge_ids: string[] }} node */
export function placeCornerColumn(cornerCols, node) {
  if (!node || node.kind !== 'corner') {
    return { ok: false, error: { code: 'INVALID_NODE_KIND', message: 'Nút không phải đỉnh góc' } };
  }
  if (cornerCols[node.pairKey]) {
    return { ok: false, error: { code: 'DUPLICATE_CORNER_COLUMN', message: `Đã có cột tại góc ${node.pairKey}` } };
  }
  cornerCols[node.pairKey] = true;
  return {
    ok: true,
    data: { column_id: `CC_${node.pairKey}`, anchor_kind: 'corner', attached_edges: node.edge_ids.slice() }
  };
}

/** Computes inward unit normal for each polygon edge given the polygon winding. */
function edgeInwardNormal(p1, p2, polyPts) {
  const dx = p2[0] - p1[0];
  const dy = p2[1] - p1[1];
  const len = Math.hypot(dx, dy) || 1;
  const n1x = -dy / len, n1y = dx / len;
  const mx = (p1[0] + p2[0]) / 2, my = (p1[1] + p2[1]) / 2;
  const testPt = [mx + n1x * 20, my + n1y * 20];
  if (pointInPolygon(testPt, polyPts)) return [n1x, n1y];
  return [-n1x, -n1y];
}

function lineIntersect(p, d, q, e) {
  const det = d[0] * e[1] - d[1] * e[0];
  if (Math.abs(det) < 1e-6) return p;
  const dx = q[0] - p[0], dy = q[1] - p[1];
  const t = (dx * e[1] - dy * e[0]) / det;
  return [p[0] + d[0] * t, p[1] + d[1] * t];
}

/**
 * Builds solid closed wall polygons where the OUTER face stays aligned to the room boundary
 * and the INNER face steps inward by step_depth_mm (effective_thickness = base + step_depth_mm).
 * @param {Array<{ name: string, angle_deg: number }>} sides
 * @param {Array<[number, number]>} pts
 * @param {number} baseThickMm
 * @param {Record<string, number>} stepDepthBySide
 */
export function computeWallPolygons(sides, pts, baseThickMm = DEFAULT_WALL_THICK_MM, stepDepthBySide = {}, open = false) {
  const n = sides.length;
  if (open) {
    const out = [];
    for (let i = 0; i < n; i++) {
      const p1 = pts[i];
      const p2 = pts[i + 1];
      if (!p1 || !p2) continue;
      const dx = p2[0] - p1[0], dy = p2[1] - p1[1];
      const len = Math.hypot(dx, dy) || 1;
      const nIn = [-dy / len, dx / len];
      const s = sides[i];
      const stepDepthMm = Math.max(0, Number(stepDepthBySide[s.name]) || 0);
      const eff = calcEffectiveThickness(baseThickMm, stepDepthMm);
      const o1 = [p1[0] - nIn[0] * baseThickMm, p1[1] - nIn[1] * baseThickMm];
      const o2 = [p2[0] - nIn[0] * baseThickMm, p2[1] - nIn[1] * baseThickMm];
      const i1 = [p1[0] + nIn[0] * stepDepthMm, p1[1] + nIn[1] * stepDepthMm];
      const i2 = [p2[0] + nIn[0] * stepDepthMm, p2[1] + nIn[1] * stepDepthMm];
      out.push({ edgeName: s.name, edgeIdx: i, baseThicknessMm: baseThickMm, stepDepthMm, effectiveThicknessMm: eff, inwardNormal: nIn, outerStart: o1, outerEnd: o2, innerEnd: i2, innerStart: i1, points: [o1, o2, i2, i1] });
    }
    return out;
  }
  if (n < 3) return [];

  const inNorms = [];
  const dirs = [];
  const effThicks = [];

  for (let i = 0; i < n; i++) {
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const v = angleVector(sides[i].angle_deg);
    dirs.push([v.x, v.y]);
    inNorms.push(edgeInwardNormal(p1, p2, pts));
    const sd = Math.max(0, Number(stepDepthBySide[sides[i].name]) || 0);
    effThicks.push(calcEffectiveThickness(baseThickMm, sd));
  }

  // Outer vertices are offset outward by baseThickMm so outer wall face stays straight and aligned.
  const outerPts = [];
  const innerPts = [];
  for (let i = 0; i < n; i++) {
    const prev = (i - 1 + n) % n;
    const p = pts[i];

    const op1 = [p[0] - inNorms[prev][0] * baseThickMm, p[1] - inNorms[prev][1] * baseThickMm];
    const op2 = [p[0] - inNorms[i][0] * baseThickMm, p[1] - inNorms[i][1] * baseThickMm];
    outerPts.push(lineIntersect(op1, dirs[prev], op2, dirs[i]));

    const dPrev = Math.max(0, effThicks[prev] - baseThickMm);
    const dCurr = Math.max(0, effThicks[i] - baseThickMm);
    const ip1 = [p[0] + inNorms[prev][0] * dPrev, p[1] + inNorms[prev][1] * dPrev];
    const ip2 = [p[0] + inNorms[i][0] * dCurr, p[1] + inNorms[i][1] * dCurr];
    innerPts.push(lineIntersect(ip1, dirs[prev], ip2, dirs[i]));
  }

  const polys = [];
  for (let i = 0; i < n; i++) {
    const next = (i + 1) % n;
    const s = sides[i];
    const stepDepthMm = Math.max(0, Number(stepDepthBySide[s.name]) || 0);
    polys.push({
      edgeName: s.name,
      edgeIdx: i,
      baseThicknessMm: baseThickMm,
      stepDepthMm,
      effectiveThicknessMm: effThicks[i],
      inwardNormal: inNorms[i],
      outerStart: outerPts[i],
      outerEnd: outerPts[next],
      innerEnd: innerPts[next],
      innerStart: innerPts[i],
      points: [outerPts[i], outerPts[next], innerPts[next], innerPts[i]]
    });
  }
  return polys;
}

/** @param {Record<string, Array<string|null>>} nodes @param {Record<string, number>} stepDepths @param {string} sideName */
export function resolveSideStepDepth(nodes, stepDepths = {}, sideName) {
  const row = nodes?.[sideName] || [];
  const hasStep = row.includes('wall_step');
  if (!hasStep) return 0;
  const val = Number(stepDepths[sideName]);
  return Number.isFinite(val) && val > 0 ? val : DEFAULT_STEP_DEPTH_MM;
}

/**
 * Computes snug inside-corner column center for a corner node.
 * @param {Array<[number, number]>} pts
 * @param {{ x_mm: number, y_mm: number, edge_ids: string[] }} cornerNode
 * @param {Array<{ edgeName: string, inwardNormal: [number, number], stepDepthMm: number }>} wallPolys
 * @param {number} colSizeMm
 */
export function computeCornerColumnCenter(cornerNode, wallPolys, colSizeMm = 220) {
  const half = colSizeMm / 2;
  let ox = 0, oy = 0;
  for (const ename of cornerNode.edge_ids) {
    const wp = wallPolys.find((w) => w.edgeName === ename);
    if (!wp) continue;
    const push = wp.stepDepthMm + half;
    ox += wp.inwardNormal[0] * push;
    oy += wp.inwardNormal[1] * push;
  }
  return [Math.round(cornerNode.x_mm + ox), Math.round(cornerNode.y_mm + oy)];
}
