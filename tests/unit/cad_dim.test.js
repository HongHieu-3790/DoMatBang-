import test from 'node:test';
import assert from 'node:assert/strict';
import { createStarterRoom } from '../../src/state/schema.js';
import { buildWallRenderTopology } from '../../src/logic/wall_column_topo.js';
import { buildCadDimensions, computeCadTextRotation, countDimLabelOverlaps } from '../../src/logic/cad_dim.js';

test('CAD dim emits 2 separated tiers for multi-segment edge and 1 tier for unbroken edge', () => {
  const room = createStarterRoom('R1', 'CAD Test');
  const topo = buildWallRenderTopology(room.wall_sides, room.columns_free, 110);
  const sc = 0.12;
  const w2s = (x, y) => [100 + x * sc, 100 + y * sc];
  const cad = buildCadDimensions(topo, w2s, sc);

  // Side B (vertical 90 deg, 3 segments: 1500/1200/1500) -> 3 Tier1 + 1 Tier2
  const bTier1 = cad.items.filter((d) => d.side_name === 'B' && d.tier === 1);
  const bTier2 = cad.items.filter((d) => d.side_name === 'B' && d.tier === 2);
  assert.equal(bTier1.length, 3);
  assert.equal(bTier2.length, 1);
  assert.ok(bTier2[0].p1.x - bTier1[0].p1.x >= 36, 'Expected tier2 - tier1 >= 36px (38px/76px)');
  assert.ok(Math.abs(bTier1[0].rotation_rad + Math.PI / 2) < 0.01, 'ERR_VERTICAL_TEXT_UNROTATED');

  // Side C (unbroken 3600) -> ONLY 1 overall dim (no duplicate)
  const cDims = cad.items.filter((d) => d.side_name === 'C');
  assert.equal(cDims.length, 1, 'ERR_DIM_DUPLICATE_SINGLE on unbroken side C');

  // Zero label overlaps & every hit box >= 44x44px
  assert.equal(countDimLabelOverlaps(cad.items), 0, 'ERR_DIM_OVERLAP');
  for (const item of cad.items) {
    assert.ok(item.hit_box_screen.half_w >= 22, 'ERR_MOBILE_HIT_TOO_SMALL (width)');
    assert.ok(item.hit_box_screen.half_h >= 22, 'ERR_MOBILE_HIT_TOO_SMALL (height)');
  }
});

test('computeCadTextRotation keeps slanted angles upright', () => {
  assert.equal(computeCadTextRotation(0), 0);
  assert.equal(computeCadTextRotation(180), 0);
  assert.equal(computeCadTextRotation(90), -Math.PI / 2);
  assert.equal(computeCadTextRotation(270), -Math.PI / 2);
  const rot135 = computeCadTextRotation(135);
  assert.ok(rot135 > -Math.PI / 2 && rot135 < 0, 'Expected 135 deg flipped upright to -45 deg');
});
