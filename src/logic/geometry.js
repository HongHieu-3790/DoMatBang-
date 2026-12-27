import { angleToDir, normalizeAngleDeg, MIN_WALL_LEN_MM, SNAP_STEP_MM } from '../state/schema.js';

/** @param {number} angleDeg */
export function angleVector(angleDeg) {
  const rad = (normalizeAngleDeg(angleDeg) * Math.PI) / 180;
  return { x: Math.cos(rad), y: Math.sin(rad) };
}

/** @param {number} v @param {number} step */
export function snapMm(v, step = SNAP_STEP_MM) {
  return Math.round(v / step) * step;
}

/** @param {Array<[number, number]>} poly @param {boolean} open */
export function sidesFromPolygon(poly, open = false) {
  const n = poly.length;
  const count = open ? Math.max(0, n - 1) : n;
  const out = [];
  for (let i = 0; i < count; i++) {
    const p1 = poly[i];
    const p2 = open ? poly[i + 1] : poly[(i + 1) % n];
    const dx = p2[0] - p1[0];
    const dy = p2[1] - p1[1];
    const len = Math.max(MIN_WALL_LEN_MM, Math.round(Math.hypot(dx, dy)));
    const angle_deg = Number(normalizeAngleDeg((Math.atan2(dy, dx) * 180) / Math.PI).toFixed(3));
    out.push({
      id: `S${i + 1}`,
      name: String.fromCharCode(65 + i),
      dir: angleToDir(angle_deg),
      angle_deg,
      length_mm: len
    });
  }
  return out;
}

/** @param {Array<{ angle_deg: number, length_mm: number }>} sides @param {boolean} open */
export function computePolyFromSides(sides, open = false) {
  const pts = [[0, 0]];
  let x = 0;
  let y = 0;
  for (let i = 0; i < sides.length; i++) {
    const s = sides[i];
    const v = angleVector(s.angle_deg);
    x += v.x * s.length_mm;
    y += v.y * s.length_mm;
    if (open || i < sides.length - 1) pts.push([x, y]);
  }
  if (open) return { pts, closureDx: 0, closureDy: 0, closedErrorMm: 0 };
  return { pts, closureDx: x, closureDy: y, closedErrorMm: Math.hypot(x, y) };
}

/** @param {Array<[number, number]>} pts */
export function polygonSignedArea(pts) {
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % pts.length];
    area += x1 * y2 - x2 * y1;
  }
  return area / 2;
}

/** @param {Array<[number, number]>} pts */
export function polygonBounds(pts) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [x, y] of pts) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  return { minX, minY, maxX, maxY, w: Math.max(0, maxX - minX), h: Math.max(0, maxY - minY) };
}

/** @param {[number, number]} pt @param {Array<[number, number]>} poly */
export function pointInPolygon(pt, poly) {
  const [px, py] = pt;
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    const intersect = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function pointToSegDist(px, py, a, b) {
  const vx = b[0] - a[0], vy = b[1] - a[1];
  const l2 = vx * vx + vy * vy || 1;
  const t = Math.max(0, Math.min(1, ((px - a[0]) * vx + (py - a[1]) * vy) / l2));
  return Math.hypot(px - (a[0] + t * vx), py - (a[1] + t * vy));
}

/** @param {Array<[number, number]>} poly */
export function findSafeInteriorPoint(poly) {
  if (!poly || poly.length < 3) return [0, 0];
  const b = polygonBounds(poly);
  const cx = (b.minX + b.maxX) / 2;
  const cy = (b.minY + b.maxY) / 2;
  if (pointInPolygon([cx, cy], poly)) return [Math.round(cx), Math.round(cy)];

  let bestPt = poly[0];
  let bestDist = -1;
  const steps = 16;
  for (let ix = 1; ix < steps; ix++) {
    for (let iy = 1; iy < steps; iy++) {
      const px = b.minX + (b.w * ix) / steps;
      const py = b.minY + (b.h * iy) / steps;
      if (!pointInPolygon([px, py], poly)) continue;
      let minD = Infinity;
      for (let i = 0; i < poly.length; i++) {
        const d = pointToSegDist(px, py, poly[i], poly[(i + 1) % poly.length]);
        if (d < minD) minD = d;
      }
      if (minD > bestDist) {
        bestDist = minD;
        bestPt = [Math.round(px), Math.round(py)];
      }
    }
  }
  return bestPt;
}

function orient(a, b, c) {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

function segmentsCross(a, b, c, d) {
  const o1 = orient(a, b, c), o2 = orient(a, b, d);
  const o3 = orient(c, d, a), o4 = orient(c, d, b);
  return o1 * o2 < -1e-3 && o3 * o4 < -1e-3;
}

/** @param {Array<[number, number]>} pts */
export function hasSelfIntersection(pts) {
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const c = pts[j], d = pts[(j + 1) % n];
      if (segmentsCross(a, b, c, d)) return true;
    }
  }
  return false;
}

/**
 * Snapshot-based edge drag that compensates an opposite/parallel edge to keep the polygon closed.
 * @param {Array<{ id: string, name: string, dir: string, angle_deg: number, length_mm: number }>} origSides
 * @param {number} idx
 * @param {number} rawDeltaMm
 */
export function dragSideWithClosure(origSides, idx, rawDeltaMm, open = false) {
  const sides = origSides.map((s) => Object.assign({}, s));
  const n = sides.length;
  if (idx < 0 || idx >= n) return sides;
  const target = sides[idx];
  const delta = snapMm(rawDeltaMm);
  if (delta === 0) return sides;
  if (open) {
    target.length_mm = Math.max(MIN_WALL_LEN_MM, target.length_mm + delta);
    return sides;
  }

  const vt = angleVector(target.angle_deg);
  let partnerIdx = -1;
  let bestScore = Infinity;

  for (let i = 0; i < n; i++) {
    if (i === idx) continue;
    const vi = angleVector(sides[i].angle_deg);
    const dot = vt.x * vi.x + vt.y * vi.y;
    if (dot < -0.92) {
      const dist = Math.min(Math.abs(i - idx), n - Math.abs(i - idx));
      const score = -dist + dot;
      if (score < bestScore) {
        bestScore = score;
        partnerIdx = i;
      }
    }
  }

  if (partnerIdx >= 0) {
    const partner = sides[partnerIdx];
    const minD = Math.max(MIN_WALL_LEN_MM - target.length_mm, MIN_WALL_LEN_MM - partner.length_mm);
    const applied = Math.max(minD, delta);
    target.length_mm = Math.max(MIN_WALL_LEN_MM, target.length_mm + applied);
    partner.length_mm = Math.max(MIN_WALL_LEN_MM, partner.length_mm + applied);
    return sides;
  }

  // Fallback for sloped/trapezoid sides: shift adjacent end vertex along tangent and recompute angles.
  const poly = computePolyFromSides(origSides).pts;
  const pStart = poly[idx];
  const newLen = Math.max(MIN_WALL_LEN_MM, target.length_mm + delta);
  const nextIdx = (idx + 1) % n;
  poly[nextIdx] = [pStart[0] + vt.x * newLen, pStart[1] + vt.y * newLen];
  return sidesFromPolygon(poly);
}

/** @param {Array<{ id: string, name: string, dir: string, angle_deg: number, length_mm: number }>} sides @param {'rot90'|'flipX'|'flipY'} op @param {boolean} open */
export function transformSides(sides, op, open = false) {
  const poly = computePolyFromSides(sides, open).pts;
  const transformed = poly.map(([x, y]) => {
    if (op === 'rot90') return [-y, x];
    if (op === 'flipX') return [-x, y];
    if (op === 'flipY') return [x, -y];
    return [x, y];
  });
  const ordered = op === 'flipX' || op === 'flipY' ? transformed.slice().reverse() : transformed;
  const b = polygonBounds(ordered);
  const normalized = ordered.map(([x, y]) => [Math.round(x - b.minX), Math.round(y - b.minY)]);
  return sidesFromPolygon(normalized, open);
}

/** @param {number} len @param {Array<[number, number]>} poly */
export function closePolyVertices(poly) {
  const b = polygonBounds(poly);
  return poly.map(([x, y]) => [Math.round(x - b.minX), Math.round(y - b.minY)]);
}
