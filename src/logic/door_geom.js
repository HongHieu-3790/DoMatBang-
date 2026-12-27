export const DOOR_SWING_MODES = ['left', 'right', 'double'];

/** @param {string | undefined} mode */
export function normalizeSwingMode(mode) {
  return DOOR_SWING_MODES.includes(mode) ? mode : 'left';
}

/**
 * Pure geometry builder for CAD door leaves & 90-degree dashed swing arcs in world mm.
 * @param {{ width_mm: number, swing_mode?: string }} door
 * @param {number} offsetMm
 * @param {{ sx: number, sy: number, vx: number, vy: number, inNx: number, inNy: number }} sideGeom
 */
export function buildDoorCadPrimitives(door, offsetMm, sideGeom) {
  const mode = normalizeSwingMode(door?.swing_mode);
  const w = Math.max(50, Number(door?.width_mm) || 900);
  const { sx, sy, vx, vy, inNx, inNy } = sideGeom;
  const pStart = [sx + vx * offsetMm, sy + vy * offsetMm];
  const pEnd = [sx + vx * (offsetMm + w), sy + vy * (offsetMm + w)];

  const makeArc = (hinge, closedPt, tipPt) => {
    const aClosed = Math.atan2(closedPt[1] - hinge[1], closedPt[0] - hinge[0]);
    const aTip = Math.atan2(tipPt[1] - hinge[1], tipPt[0] - hinge[0]);
    let diff = aTip - aClosed;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return {
      hinge,
      radius_mm: Math.hypot(closedPt[0] - hinge[0], closedPt[1] - hinge[1]),
      start_angle: aClosed,
      end_angle: aClosed + diff,
      anticlockwise: diff < 0
    };
  };

  if (mode === 'right') {
    const tip = [pEnd[0] + inNx * w, pEnd[1] + inNy * w];
    return {
      swing_mode: mode,
      leaves: [{ hinge: pEnd, tip, radius_mm: w }],
      arcs: [makeArc(pEnd, pStart, tip)]
    };
  }

  if (mode === 'double') {
    const half = w / 2;
    const pMid = [sx + vx * (offsetMm + half), sy + vy * (offsetMm + half)];
    const tipL = [pStart[0] + inNx * half, pStart[1] + inNy * half];
    const tipR = [pEnd[0] + inNx * half, pEnd[1] + inNy * half];
    return {
      swing_mode: mode,
      leaves: [
        { hinge: pStart, tip: tipL, radius_mm: half },
        { hinge: pEnd, tip: tipR, radius_mm: half }
      ],
      arcs: [makeArc(pStart, pMid, tipL), makeArc(pEnd, pMid, tipR)]
    };
  }

  const tip = [pStart[0] + inNx * w, pStart[1] + inNy * w];
  return {
    swing_mode: 'left',
    leaves: [{ hinge: pStart, tip, radius_mm: w }],
    arcs: [makeArc(pStart, pEnd, tip)]
  };
}
