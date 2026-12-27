/**
 * AABB collision solver for SVG matrix edge labels and Canvas dimension chips.
 * @typedef {{ id: string, x: number, y: number, w: number, h: number, tx?: number, ty?: number, nx?: number, ny?: number }} LabelBox
 * @typedef {{ id: string, x: number, y: number, w: number, h: number }} Rect
 */

/** @param {Rect} a @param {Rect} b @param {number} pad */
export function boxOverlapArea(a, b, pad = 0) {
  const ix = Math.max(0, Math.min(a.x + a.w + pad, b.x + b.w + pad) - Math.max(a.x - pad, b.x - pad));
  const iy = Math.max(0, Math.min(a.y + a.h + pad, b.y + b.h + pad) - Math.max(a.y - pad, b.y - pad));
  return ix * iy;
}

/** @param {Rect} b @param {Rect} bounds */
function clampToBounds(b, bounds) {
  if (!bounds) return b;
  const x = Math.max(bounds.x, Math.min(bounds.x + bounds.w - b.w, b.x));
  const y = Math.max(bounds.y, Math.min(bounds.y + bounds.h - b.h, b.y));
  return Object.assign(b, { x, y });
}

/** @param {Rect} cand @param {Array<Rect>} placed @param {Array<Rect>} obstacles @param {number} obsPad */
function totalPenalty(cand, placed, obstacles, obsPad) {
  let score = 0;
  for (const p of placed) {
    const a = boxOverlapArea(cand, p, 2);
    if (a > 0) score += a * 10 + 500;
  }
  for (const o of obstacles) {
    const a = boxOverlapArea(cand, o, obsPad);
    if (a > 0) score += a * 8 + 400;
  }
  return score;
}

/**
 * Resolves overlapping labels by probing outward, tangent slides, and inward flip candidates.
 * @param {LabelBox[]} boxes
 * @param {Rect[]} obstacles
 * @param {Rect} bounds
 * @param {number} obsPad
 */
export function resolveLabelBoxes(boxes, obstacles = [], bounds = null, obsPad = 4) {
  const placed = [];
  for (const src of boxes) {
    const tx = src.tx ?? 1;
    const ty = src.ty ?? 0;
    const tlen = Math.hypot(tx, ty) || 1;
    const ux = tx / tlen;
    const uy = ty / tlen;
    const nx = src.nx ?? 0;
    const ny = src.ny ?? -1;

    const candidates = [
      { x: src.x, y: src.y },
      { x: src.x + nx * 16, y: src.y + ny * 16 },
      { x: src.x - nx * 42, y: src.y - ny * 42 },
      { x: src.x + ux * 24, y: src.y + uy * 24 },
      { x: src.x - ux * 24, y: src.y - uy * 24 },
      { x: src.x + nx * 14 + ux * 26, y: src.y + ny * 14 + uy * 26 },
      { x: src.x + nx * 14 - ux * 26, y: src.y + ny * 14 - uy * 26 },
      { x: src.x - nx * 44 + ux * 22, y: src.y - ny * 44 + uy * 22 },
      { x: src.x - nx * 44 - ux * 22, y: src.y - ny * 44 - uy * 22 },
      { x: src.x + ux * 42, y: src.y + uy * 42 },
      { x: src.x - ux * 42, y: src.y - uy * 42 }
    ];

    let best = null;
    let bestScore = Infinity;

    for (const c of candidates) {
      const box = clampToBounds({ id: src.id, x: c.x, y: c.y, w: src.w, h: src.h }, bounds);
      const pen = totalPenalty(box, placed, obstacles, obsPad);
      const drift = Math.hypot(box.x - src.x, box.y - src.y) * 0.1;
      const score = pen + drift;
      if (score < bestScore) {
        bestScore = score;
        best = box;
      }
      if (pen === 0) break;
    }

    // Ring search fallback for dense corners
    if (bestScore >= 400) {
      for (const r of [24, 38, 54, 72]) {
        let found = false;
        for (let k = 0; k < 12; k++) {
          const ang = (k / 12) * Math.PI * 2;
          const box = clampToBounds({
            id: src.id,
            x: src.x + Math.cos(ang) * r,
            y: src.y + Math.sin(ang) * r,
            w: src.w,
            h: src.h
          }, bounds);
          const pen = totalPenalty(box, placed, obstacles, obsPad);
          if (pen === 0) {
            best = box;
            bestScore = 0;
            found = true;
            break;
          }
          if (pen < bestScore) {
            bestScore = pen;
            best = box;
          }
        }
        if (found) break;
      }
    }

    placed.push(best);
  }

  // Final deterministic repulsion pass if any residual overlap exists
  for (let iter = 0; iter < 12; iter++) {
    let moved = false;
    for (let i = 0; i < placed.length; i++) {
      for (let j = i + 1; j < placed.length; j++) {
        const a = placed[i], b = placed[j];
        if (boxOverlapArea(a, b, 0) > 0) {
          const dx = b.x + b.w / 2 - (a.x + a.w / 2);
          const dy = b.y + b.h / 2 - (a.y + a.h / 2);
          const pushX = dx >= 0 ? 4 : -4;
          const pushY = dy >= 0 ? 4 : -4;
          clampToBounds(Object.assign(b, { x: b.x + pushX, y: b.y + pushY }), bounds);
          clampToBounds(Object.assign(a, { x: a.x - pushX, y: a.y - pushY }), bounds);
          moved = true;
        }
      }
    }
    if (!moved) break;
  }

  return placed;
}
