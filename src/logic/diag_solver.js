export const DEFAULT_DIAG_LEG_MM = 1000;

export function computeCornerAngleDeg(diagMm, legMm = DEFAULT_DIAG_LEG_MM) {
  const d = Number(diagMm);
  const L = Number(legMm) || DEFAULT_DIAG_LEG_MM;
  if (!Number.isFinite(d) || d <= 0 || d >= 2 * L) return null;
  const cosTheta = Math.max(-1, Math.min(1, (2 * L * L - d * d) / (2 * L * L)));
  return Number(((Math.acos(cosTheta) * 180) / Math.PI).toFixed(1));
}

export function classifyCornerAngle(deg) {
  if (deg === null) return '';
  if (Math.abs(deg - 90) < 0.3) return 'vuông';
  return deg > 90 ? 'tù' : 'nhọn';
}

export function computeCornerDeviationMm(diagMm, legMm = DEFAULT_DIAG_LEG_MM) {
  const d = Number(diagMm);
  const L = Number(legMm) || DEFAULT_DIAG_LEG_MM;
  if (!Number.isFinite(d) || d <= 0 || d >= 2 * L) return null;
  return Math.round(d - L * Math.SQRT2);
}

/**
 * Determines if the vertex formed by incoming prev edge (uPrev pointing back along prev)
 * and outgoing next edge (uNext pointing forward along next) is reflex (> 180° interior).
 */
export function isCornerReflex(uPrev, uNext, inNormPrev, inNormNext) {
  const bx = uPrev[0] + uNext[0];
  const by = uPrev[1] + uNext[1];
  const nx = inNormPrev[0] + inNormNext[0];
  const ny = inNormPrev[1] + inNormNext[1];
  return bx * nx + by * ny < -1e-6;
}

/**
 * Returns unit outward vector pointing away from the room interior at a corner vertex.
 */
export function cornerOutwardBisector(inNormPrev, inNormNext) {
  const ox = -(inNormPrev[0] + inNormNext[0]);
  const oy = -(inNormPrev[1] + inNormNext[1]);
  const len = Math.hypot(ox, oy);
  if (len > 1e-6) return [ox / len, oy / len];
  return [-inNormNext[0], -inNormNext[1]];
}
