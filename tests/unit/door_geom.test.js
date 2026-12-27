import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDoorCadPrimitives, normalizeSwingMode } from '../../src/logic/door_geom.js';

const horizSide = { sx: 0, sy: 0, vx: 1, vy: 0, inNx: 0, inNy: 1 };

test('normalizeSwingMode defaults to left and accepts left/right/double', () => {
  assert.equal(normalizeSwingMode('right'), 'right');
  assert.equal(normalizeSwingMode('double'), 'double');
  assert.equal(normalizeSwingMode('invalid'), 'left');
  assert.equal(normalizeSwingMode(undefined), 'left');
});

test('buildDoorCadPrimitives produces 1 leaf for left/right and 2 symmetric leaves for double', () => {
  const left = buildDoorCadPrimitives({ width_mm: 900, swing_mode: 'left' }, 0, horizSide);
  assert.equal(left.swing_mode, 'left');
  assert.equal(left.leaves.length, 1);
  assert.equal(left.arcs.length, 1);
  assert.equal(left.leaves[0].radius_mm, 900);
  assert.deepEqual(left.leaves[0].hinge, [0, 0]);
  assert.deepEqual(left.leaves[0].tip, [0, 900]);

  const right = buildDoorCadPrimitives({ width_mm: 900, swing_mode: 'right' }, 100, horizSide);
  assert.equal(right.swing_mode, 'right');
  assert.equal(right.leaves.length, 1);
  assert.equal(right.leaves[0].radius_mm, 900);
  assert.deepEqual(right.leaves[0].hinge, [1000, 0]);
  assert.deepEqual(right.leaves[0].tip, [1000, 900]);

  const dbl = buildDoorCadPrimitives({ width_mm: 1600, swing_mode: 'double' }, 0, horizSide);
  assert.equal(dbl.swing_mode, 'double');
  assert.equal(dbl.leaves.length, 2);
  assert.equal(dbl.arcs.length, 2);
  assert.equal(dbl.leaves[0].radius_mm, 800);
  assert.equal(dbl.leaves[1].radius_mm, 800);
  assert.deepEqual(dbl.leaves[0].hinge, [0, 0]);
  assert.deepEqual(dbl.leaves[1].hinge, [1600, 0]);
});
