import test from 'node:test';
import assert from 'node:assert/strict';
import { CANONICAL_SHELLS_10, verifyD4Uniqueness } from '../../src/data/shells_10.js';
import {
  angleVector,
  computePolyFromSides,
  sidesFromPolygon,
  dragSideWithClosure,
  pointInPolygon,
  findSafeInteriorPoint,
  polygonSignedArea,
  hasSelfIntersection
} from '../../src/logic/geometry.js';

test('D4 uniqueness holds 10/10 for canonical Vietnamese room shells', () => {
  const res = verifyD4Uniqueness(CANONICAL_SHELLS_10);
  assert.equal(res.ok, true, `Duplicates: ${JSON.stringify(res.duplicates)}`);
  assert.equal(res.count, 10);
  assert.equal(res.uniqueCount, 10);
});

test('SH_09 (45° chamfer) and SH_10 (trapezoid) preserve real angles (no ERR_ANGLE_QUANTIZED)', () => {
  const sh09 = CANONICAL_SHELLS_10.find((s) => s.id === 'SH_09');
  const sh10 = CANONICAL_SHELLS_10.find((s) => s.id === 'SH_10');
  const sides09 = sidesFromPolygon(sh09.poly_mm);
  const sides10 = sidesFromPolygon(sh10.poly_mm);

  assert.equal(sides09.some((s) => s.dir === 'angle' && Math.abs(s.angle_deg - 45) < 0.5), true);
  assert.equal(sides10.some((s) => s.dir === 'angle'), true);

  for (const [label, sides] of [['SH_09', sides09], ['SH_10', sides10]]) {
    const poly = computePolyFromSides(sides);
    const err = Math.hypot(poly.closureDx, poly.closureDy);
    assert.ok(err <= 2, `${label} polygon open by ${err.toFixed(2)}mm`);
    assert.equal(hasSelfIntersection(poly.pts), false, `${label} self-intersects`);
  }
});

test('angleVector computes exact unit vectors', () => {
  const v45 = angleVector(45);
  assert.ok(Math.abs(v45.x - Math.SQRT1_2) < 1e-6);
  assert.ok(Math.abs(v45.y - Math.SQRT1_2) < 1e-6);
});

test('dragSideWithClosure prevents ERR_EDGE_DRAG_DRIFT and keeps L/U/recess polygons closed', () => {
  for (const id of ['SH_01', 'SH_02', 'SH_04', 'SH_05', 'SH_07']) {
    const shell = CANONICAL_SHELLS_10.find((s) => s.id === id);
    const orig = sidesFromPolygon(shell.poly_mm);
    let cur = orig;
    for (const delta of [150, 300, -100, 300]) {
      cur = dragSideWithClosure(orig, 1, delta);
      const poly = computePolyFromSides(cur);
      const err = Math.hypot(poly.closureDx, poly.closureDy);
      assert.ok(err <= 2, `${id} delta=${delta} drifted open by ${err.toFixed(2)}mm`);
      assert.ok(Math.abs(polygonSignedArea(poly.pts)) > 1e5, `${id} collapsed`);
    }
    const checkReset = dragSideWithClosure(orig, 1, 0);
    assert.equal(checkReset[1].length_mm, orig[1].length_mm);
  }
});

test('findSafeInteriorPoint guarantees MID column lies inside concave polygon (no ERR_MID_COL_OUTSIDE)', () => {
  const sh02 = CANONICAL_SHELLS_10.find((s) => s.id === 'SH_02');
  const sh05 = CANONICAL_SHELLS_10.find((s) => s.id === 'SH_05');
  for (const shell of [sh02, sh05]) {
    const pt = findSafeInteriorPoint(shell.poly_mm);
    assert.equal(pointInPolygon(pt, shell.poly_mm), true, `${shell.id} MID point outside`);
  }
});
