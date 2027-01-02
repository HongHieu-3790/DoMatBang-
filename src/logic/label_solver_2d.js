/**
 * Deterministic 2D Label Collision Solver using Spatial Hash Grid (O(1) amortized lookup).
 * Shared by Canvas 2D interactive view and Print A4 adapter to guarantee 0% label overlap.
 */

const CELL_SIZE = 56;

function rectIntersects(a, b, pad = 2) {
  return !(
    a.x + a.w + pad <= b.x ||
    b.x + b.w + pad <= a.x ||
    a.y + a.h + pad <= b.y ||
    b.y + b.h + pad <= a.y
  );
}

class SpatialGrid {
  constructor(cellSize = CELL_SIZE) {
    this.cell = cellSize;
    this.map = new Map();
  }

  _range(r, pad = 2) {
    const c = this.cell;
    return [
      Math.floor((r.x - pad) / c),
      Math.floor((r.y - pad) / c),
      Math.floor((r.x + r.w + pad) / c),
      Math.floor((r.y + r.h + pad) / c)
    ];
  }

  insert(rect) {
    const [x0, y0, x1, y1] = this._range(rect, 0);
    for (let gx = x0; gx <= x1; gx++) {
      for (let gy = y0; gy <= y1; gy++) {
        const k = (gx << 16) ^ gy;
        let bucket = this.map.get(k);
        if (!bucket) { bucket = []; this.map.set(k, bucket); }
        bucket.push(rect);
      }
    }
  }

  hasCollision(cand, pad = 2) {
    const [x0, y0, x1, y1] = this._range(cand, pad);
    for (let gx = x0; gx <= x1; gx++) {
      for (let gy = y0; gy <= y1; gy++) {
        const bucket = this.map.get((gx << 16) ^ gy);
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          if (rectIntersects(cand, bucket[i], pad)) return true;
        }
      }
    }
    return false;
  }
}

function clampRect(r, bounds) {
  if (!bounds) return r;
  const x = Math.max(bounds.x, Math.min(bounds.x + bounds.w - r.w, r.x));
  const y = Math.max(bounds.y, Math.min(bounds.y + bounds.h - r.h, r.y));
  return { x, y, w: r.w, h: r.h };
}

/**
 * Resolves 2D screen label positions deterministically with 0 overlaps.
 * Items that cannot fit cleanly without colliding inside extreme overcrowding (>60 overlapping)
 * are marked `hidden = true` and aggregated into cluster counts rather than overlapping.
 * @param {Array<{ id: string, priority: number, cx: number, cy: number, w: number, h: number, nx?: number, ny?: number, tx?: number, ty?: number, lockPos?: boolean }>} items
 * @param {{ x: number, y: number, w: number, h: number } | null} bounds
 * @param {number} pad
 */
export function resolveCanvasLabels(items, bounds = null, pad = 3) {
  const ordered = items
    .map((it, idx) => ({ ...it, _origIdx: idx }))
    .sort((a, b) => (a.priority - b.priority) || (a._origIdx - b._origIdx));

  const grid = new SpatialGrid(CELL_SIZE);
  const placed = new Array(items.length);
  const maxVisible = bounds ? Math.max(28, Math.floor((bounds.w * bounds.h) / 3600)) : 200;
  let visibleCount = 0;
  let lowPriFailStreak = 0;

  for (let i = 0; i < ordered.length; i++) {
    const it = ordered[i];
    const hw = it.w / 2;
    const hh = it.h / 2;
    const baseRect = clampRect({ x: it.cx - hw, y: it.cy - hh, w: it.w, h: it.h }, bounds);
    if (it.priority >= 4 && (visibleCount >= maxVisible || lowPriFailStreak >= 8)) {
      placed[it._origIdx] = { ...it, x: baseRect.x, y: baseRect.y, cx: it.cx, cy: it.cy, anchorX: it.cx, anchorY: it.cy, displaced: 0, needsLeader: false, hidden: true };
      continue;
    }
    const nx = it.nx ?? 0;
    const ny = it.ny ?? -1;
    const tx = it.tx ?? 1;
    const ty = it.ty ?? 0;
    const tLen = Math.hypot(tx, ty) || 1;
    const ux = tx / tLen;
    const uy = ty / tLen;

    let chosen = null;

    if (!grid.hasCollision(baseRect, pad)) {
      chosen = baseRect;
    } else if (!it.lockPos) {
      const stepN = Math.max(24, it.h + pad + 4);
      const stepT = Math.max(30, it.w * 0.55 + pad);
      const offsets = [
        [nx * stepN, ny * stepN],
        [-nx * stepN, -ny * stepN],
        [ux * stepT, uy * stepT],
        [-ux * stepT, -uy * stepT],
        [nx * stepN + ux * stepT, ny * stepN + uy * stepT],
        [nx * stepN - ux * stepT, ny * stepN - uy * stepT],
        [-nx * stepN + ux * stepT, -ny * stepN + uy * stepT],
        [-nx * stepN - ux * stepT, -ny * stepN - uy * stepT]
      ];
      for (let k = 0; k < offsets.length; k++) {
        const cand = clampRect({ x: it.cx + offsets[k][0] - hw, y: it.cy + offsets[k][1] - hh, w: it.w, h: it.h }, bounds);
        if (!grid.hasCollision(cand, pad)) { chosen = cand; break; }
      }
      if (!chosen) {
        const radii = it.priority <= 3 ? [stepN * 2.2, stepN * 3.4, stepN * 4.6] : [stepN * 2.2];
        const steps = it.priority <= 3 ? 10 : 8;
        outer: for (let ri = 0; ri < radii.length; ri++) {
          const rad = radii[ri];
          for (let a = 0; a < steps; a++) {
            const ang = (a * Math.PI * 2) / steps;
            const cand = clampRect({ x: it.cx + Math.cos(ang) * rad - hw, y: it.cy + Math.sin(ang) * rad - hh, w: it.w, h: it.h }, bounds);
            if (!grid.hasCollision(cand, pad)) { chosen = cand; break outer; }
          }
        }
      }
    }

    if (chosen) {
      grid.insert(chosen);
      visibleCount++;
      if (it.priority >= 4) lowPriFailStreak = 0;
      const rcx = chosen.x + hw;
      const rcy = chosen.y + hh;
      const displaced = Math.hypot(rcx - it.cx, rcy - it.cy);
      placed[it._origIdx] = {
        ...it,
        x: chosen.x, y: chosen.y, cx: rcx, cy: rcy,
        anchorX: it.cx, anchorY: it.cy,
        displaced,
        needsLeader: displaced > 18,
        hidden: false
      };
    } else {
      if (it.priority >= 4) lowPriFailStreak++;
      placed[it._origIdx] = {
        ...it,
        x: baseRect.x, y: baseRect.y, cx: it.cx, cy: it.cy,
        anchorX: it.cx, anchorY: it.cy,
        displaced: 0, needsLeader: false,
        hidden: true
      };
    }
  }

  return placed;
}

export function countResolvedOverlaps(resolved, pad = 0) {
  const vis = resolved.filter((r) => r && !r.hidden);
  let overlaps = 0;
  for (let i = 0; i < vis.length; i++) {
    for (let j = i + 1; j < vis.length; j++) {
      if (rectIntersects(vis[i], vis[j], pad)) overlaps++;
    }
  }
  return overlaps;
}
