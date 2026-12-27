import test from 'node:test';
import assert from 'node:assert/strict';
import { CANONICAL_SHELLS_10 } from '../../src/data/shells_10.js';
import { sidesFromPolygon } from '../../src/logic/geometry.js';
import { compileMatrixToRoom } from '../../src/logic/compiler.js';
import { buildWallRenderTopology } from '../../src/logic/wall_column_topo.js';

test('corner column 220x220 cuts BOTH adjacent walls A and F on L-shape SH_02', () => {
  const shell = CANONICAL_SHELLS_10.find((s) => s.id === 'SH_02');
  const sides = sidesFromPolygon(shell.poly_mm); // A=4200, ..., F=4400
  const nodes = Object.fromEntries(sides.map((s) => [s.name, [null]]));
  const room = compileMatrixToRoom({ shell, sides, nodes, cornerCols: { 'A-F': true }, anchorWall: 'A' });
  const topo = buildWallRenderTopology(room.wall_sides, room.columns_free, 110);

  assert.equal(topo.cornerJoinMode, 'open_butt_corner', 'Expected open_butt_corner mode');
  assert.equal(topo.cornerCaps.length, 0, 'Expected NO miter cornerCaps');
  assert.equal(topo.cornerAnchors.length, 6, 'Expected 6 corner Cos snap anchors on SH_02');
  assert.equal(topo.columnBlocks.length, 1, 'Expected 1 corner column block');

  const chainA = topo.dimChains.find((c) => c.side_name === 'A');
  const chainF = topo.dimChains.find((c) => c.side_name === 'F');
  assert.deepEqual(chainA.segments.map((s) => [s.kind, s.len_mm]), [['col_corner', 220], ['wall', 3980]]);
  assert.deepEqual(chainF.segments.map((s) => [s.kind, s.len_mm]), [['wall', 4180], ['col_corner', 220]]);
  assert.equal(chainA.total_mm, 4200);
  assert.equal(chainF.total_mm, 4400);
  assert.equal(chainA.has_sub_segments, true);
  assert.equal(chainF.has_sub_segments, true);
});

test('single unbroken wall sets has_sub_segments=false', () => {
  const shell = CANONICAL_SHELLS_10.find((s) => s.id === 'SH_02');
  const sides = sidesFromPolygon(shell.poly_mm);
  const nodes = Object.fromEntries(sides.map((s) => [s.name, [null]]));
  const room = compileMatrixToRoom({ shell, sides, nodes, anchorWall: 'A' });
  const topo = buildWallRenderTopology(room.wall_sides, room.columns_free, 110);
  const chainC = topo.dimChains.find((c) => c.side_name === 'C');
  assert.equal(chainC.has_sub_segments, false);
  assert.equal(chainC.segments.length, 1);
});

test('midwall column splits wall into 3 continuous segments R1 + R2 + R3 === L_total', () => {
  const shell = CANONICAL_SHELLS_10.find((s) => s.id === 'SH_01');
  const sides = sidesFromPolygon(shell.poly_mm);
  const nodes = { A: ['col'], B: [null], C: [null], D: [null] };
  const room = compileMatrixToRoom({ shell, sides, nodes, anchorWall: 'A' });
  const topo = buildWallRenderTopology(room.wall_sides, room.columns_free, 110);
  const chainA = topo.dimChains.find((c) => c.side_name === 'A');
  assert.equal(chainA.segments.length, 3);
  const sum = chainA.segments.reduce((acc, s) => acc + s.len_mm, 0);
  assert.equal(sum, chainA.total_mm);
  assert.equal(chainA.segments[1].kind, 'col_mid');
});
