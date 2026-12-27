import test from 'node:test';
import assert from 'node:assert/strict';
import { computeCurtainCrossDims } from '../../src/logic/curtain_cross_dim.js';
import { buildWallRenderTopology } from '../../src/logic/wall_column_topo.js';
import { compileMatrixToRoom } from '../../src/logic/compiler.js';
import { CANONICAL_SHELLS_10 } from '../../src/data/shells_10.js';

test('curtain cross dim splits 3600 room with 250 corner col and 200 curtain into [250, 3150, 200]', () => {
  const sh = CANONICAL_SHELLS_10[0];
  const sides = [
    { name: 'A', dir: 'right', angle_deg: 0, length_mm: 3600 },
    { name: 'B', dir: 'down', angle_deg: 90, length_mm: 4200 },
    { name: 'C', dir: 'left', angle_deg: 180, length_mm: 3600 },
    { name: 'D', dir: 'up', angle_deg: 270, length_mm: 4200 }
  ];
  const nodes = { A: [null, null, null], B: [null, 'curtain', null], C: [null, null, null], D: [null, null, null] };
  const room = compileMatrixToRoom({ shell: sh, sides, nodes, cornerCols: { 'A-D': true }, anchorWall: 'A' });
  const cc = room.columns_free.find((c) => c.kind === 'corner');
  cc.r1_mm = 250;
  cc.r2_mm = 220;
  const cb = room.wall_sides[1].modules.find((m) => m.type === 'curtain_box');
  cb.width_mm = 200;

  const topo = buildWallRenderTopology(room.wall_sides, room.columns_free);
  const cross = computeCurtainCrossDims(room, topo);
  assert.equal(cross.length, 1);
  const cdim = cross[0];
  assert.equal(cdim.axis, 'horizontal');
  assert.equal(cdim.room_inner_span_mm, 3600);
  const lens = cdim.segments.map((s) => s.len_mm);
  assert.deepEqual(lens, [250, 3150, 200]);
  assert.equal(lens.reduce((a, b) => a + b, 0), 3600);
  for (const s of cdim.segments) {
    assert.ok(!s.label.includes('...'), `Truncated label found: ${s.label}`);
  }
});
