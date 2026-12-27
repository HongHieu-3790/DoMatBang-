import test from 'node:test';
import assert from 'node:assert/strict';
import { CANONICAL_SHELLS_10 } from '../../src/data/shells_10.js';
import { computePolyFromSides, sidesFromPolygon } from '../../src/logic/geometry.js';
import { resolveLabelBoxes, boxOverlapArea } from '../../src/logic/label_layout.js';

function buildEdgeBoxes(shell, scale = 0.08, ox = 80, oy = 60) {
  const sides = sidesFromPolygon(shell.poly_mm);
  const poly = computePolyFromSides(sides);
  const boxes = [];
  const obstacles = [];
  for (let i = 0; i < sides.length; i++) {
    const p1 = poly.pts[i];
    const p2 = poly.pts[(i + 1) % sides.length];
    const x1 = p1[0] * scale + ox, y1 = p1[1] * scale + oy;
    const x2 = p2[0] * scale + ox, y2 = p2[1] * scale + oy;
    const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
    const len = Math.hypot(x2 - x1, y2 - y1) || 1;
    const nx = (y2 - y1) / len, ny = -(x2 - x1) / len;
    boxes.push({
      id: sides[i].name,
      x: mx + nx * 20 - 15,
      y: my + ny * 20 - 11,
      w: 30,
      h: 22,
      tx: x2 - x1,
      ty: y2 - y1,
      nx,
      ny
    });
    obstacles.push({ id: `N${i}`, x: mx - 9, y: my - 9, w: 18, h: 18 });
  }
  return { boxes, obstacles };
}

test('resolveLabelBoxes eliminates ERR_LABEL_OVERLAP across all 10 shells including SH_02 and SH_04', () => {
  const bounds = { x: 4, y: 4, w: 620, h: 460 };
  for (const shell of CANONICAL_SHELLS_10) {
    const { boxes, obstacles } = buildEdgeBoxes(shell, 0.075, 110, 70);
    const resolved = resolveLabelBoxes(boxes, obstacles, bounds);
    assert.equal(resolved.length, boxes.length);
    for (let i = 0; i < resolved.length; i++) {
      for (let j = i + 1; j < resolved.length; j++) {
        const area = boxOverlapArea(resolved[i], resolved[j]);
        assert.equal(area, 0, `${shell.id}: ${resolved[i].id} overlaps ${resolved[j].id} by ${area.toFixed(1)}px²`);
      }
      for (const obs of obstacles) {
        const area = boxOverlapArea(resolved[i], obs, 2);
        assert.equal(area, 0, `${shell.id}: ${resolved[i].id} overlaps node ${obs.id}`);
      }
    }
  }
});
