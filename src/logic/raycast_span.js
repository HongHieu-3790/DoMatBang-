/**
 * Deterministic 2D ray-polygon intersection for interior clear-span measurement.
 * Casts ray origin + t * dir (t > eps) against all edges of closed polyPts
 * and returns the nearest hit distance in integer mm.
 */
export function raycastInteriorSpan(origin, dir, polyPts, ignoreEdgeIdx = -1) {
  if (!Array.isArray(polyPts) || polyPts.length < 3) return 0;
  const n = polyPts.length;
  const [ox, oy] = origin;
  const [dx, dy] = dir;
  const dLen = Math.hypot(dx, dy);
  if (dLen < 1e-9) return 0;
  const ux = dx / dLen;
  const uy = dy / dLen;

  let bestT = Infinity;
  for (let i = 0; i < n; i++) {
    if (i === ignoreEdgeIdx) continue;
    const [x1, y1] = polyPts[i];
    const [x2, y2] = polyPts[(i + 1) % n];
    const ex = x2 - x1;
    const ey = y2 - y1;
    const denom = ux * ey - uy * ex;
    if (Math.abs(denom) < 1e-9) continue;
    const qpx = x1 - ox;
    const qpy = y1 - oy;
    const t = (qpx * ey - qpy * ex) / denom;
    const u = (qpx * uy - qpy * ux) / denom;
    if (t > 1e-3 && u >= -1e-6 && u <= 1 + 1e-6 && t < bestT) {
      bestT = t;
    }
  }
  return Number.isFinite(bestT) ? Math.round(bestT) : 0;
}
