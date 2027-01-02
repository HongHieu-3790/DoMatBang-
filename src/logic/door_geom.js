export const DOOR_SWING_MODES = ['left', 'right', 'double', 'sliding'];
export const DOOR_SWING_DIRS = ['in', 'out'];

/** @param {string | undefined} mode */
export function normalizeSwingMode(mode) {
  return DOOR_SWING_MODES.includes(mode) ? mode : 'left';
}

/** @param {string | undefined} dir */
export function normalizeSwingDir(dir) {
  return dir === 'out' ? 'out' : 'in';
}

/**
 * Pure geometry builder for CAD door leaves & 90-degree dashed swing arcs in world mm.
 * @param {{ width_mm: number, swing_mode?: string, swing_dir?: string }} door
 * @param {number} offsetMm
 * @param {{ sx: number, sy: number, vx: number, vy: number, inNx: number, inNy: number }} sideGeom
 */
export function buildDoorCadPrimitives(door, offsetMm, sideGeom) {
  const mode = normalizeSwingMode(door?.swing_mode);
  const dir = normalizeSwingDir(door?.swing_dir);
  const sign = dir === 'out' ? -1 : 1;
  const w = Math.max(50, Number(door?.width_mm) || 900);
  const { sx, sy, vx, vy } = sideGeom;
  const inNx = sideGeom.inNx * sign;
  const inNy = sideGeom.inNy * sign;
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
      swing_dir: dir,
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
      swing_dir: dir,
      leaves: [
        { hinge: pStart, tip: tipL, radius_mm: half },
        { hinge: pEnd, tip: tipR, radius_mm: half }
      ],
      arcs: [makeArc(pStart, pMid, tipL), makeArc(pEnd, pMid, tipR)]
    };
  }

  if (mode === 'sliding') {
    const trackOff = 22;
    const panelLen = w * 0.56;
    const l1Start = [sx + vx * offsetMm + inNx * trackOff, sy + vy * offsetMm + inNy * trackOff];
    const l1End = [sx + vx * (offsetMm + panelLen) + inNx * trackOff, sy + vy * (offsetMm + panelLen) + inNy * trackOff];
    const l2Start = [sx + vx * (offsetMm + w * 0.44) - inNx * trackOff, sy + vy * (offsetMm + w * 0.44) - inNy * trackOff];
    const l2End = [sx + vx * (offsetMm + w) - inNx * trackOff, sy + vy * (offsetMm + w) - inNy * trackOff];
    const arrowLen = Math.max(120, Math.min(260, w * 0.24));
    const arrOff = 60;
    const c1 = offsetMm + w * 0.28;
    const c2 = offsetMm + w * 0.72;
    return {
      swing_mode: 'sliding',
      swing_dir: dir,
      leaves: [
        { hinge: l1Start, tip: l1End, radius_mm: panelLen },
        { hinge: l2Start, tip: l2End, radius_mm: panelLen }
      ],
      arcs: [],
      slide_arrows: [
        {
          start: [sx + vx * (c1 - arrowLen * 0.5) + inNx * arrOff, sy + vy * (c1 - arrowLen * 0.5) + inNy * arrOff],
          end: [sx + vx * (c1 + arrowLen * 0.5) + inNx * arrOff, sy + vy * (c1 + arrowLen * 0.5) + inNy * arrOff]
        },
        {
          start: [sx + vx * (c2 + arrowLen * 0.5) + inNx * arrOff, sy + vy * (c2 + arrowLen * 0.5) + inNy * arrOff],
          end: [sx + vx * (c2 - arrowLen * 0.5) + inNx * arrOff, sy + vy * (c2 - arrowLen * 0.5) + inNy * arrOff]
        }
      ]
    };
  }

  const tip = [pStart[0] + inNx * w, pStart[1] + inNy * w];
  return {
    swing_mode: 'left',
    swing_dir: dir,
    leaves: [{ hinge: pStart, tip, radius_mm: w }],
    arcs: [makeArc(pStart, pEnd, tip)]
  };
}
