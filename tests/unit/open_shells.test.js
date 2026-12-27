import test from 'node:test';
import assert from 'node:assert/strict';
import { OPEN_SHELLS_3, ALL_SHELLS, isOpenShell, renderAnyShellThumbSvg } from '../../src/data/open_shells.js';
import { sidesFromPolygon, computePolyFromSides, dragSideWithClosure } from '../../src/logic/geometry.js';
import { compileMatrixToRoom } from '../../src/logic/compiler.js';
import { validateRoomInvariants } from '../../src/logic/invariants.js';
import { buildWallRenderTopology } from '../../src/logic/wall_column_topo.js';

test('OPEN_SHELLS_3 provides Straight (I), L-open, and U-open templates', () => {
  assert.equal(OPEN_SHELLS_3.length, 3);
  assert.equal(ALL_SHELLS.length, 14);
  const byId = Object.fromEntries(OPEN_SHELLS_3.map((s) => [s.id, s]));
  assert.ok(byId.SH_I && byId.SH_L && byId.SH_U);
  for (const sh of OPEN_SHELLS_3) {
    assert.equal(isOpenShell(sh), true);
    const svg = renderAnyShellThumbSvg(sh);
    assert.ok(svg.includes('<polyline'), `${sh.id} thumb must use <polyline>`);
  }
});

test('Open shells compile cleanly with 1, 2, 3 walls and 0 invariant errors', () => {
  const expected = { SH_I: 1, SH_L: 2, SH_U: 3 };
  for (const sh of OPEN_SHELLS_3) {
    const sides = sidesFromPolygon(sh.poly_mm, true);
    assert.equal(sides.length, expected[sh.id], `${sh.id} edge count`);
    const poly = computePolyFromSides(sides, true);
    assert.equal(poly.pts.length, sides.length + 1);
    assert.equal(poly.closedErrorMm, 0);

    const nodes = Object.fromEntries(sides.map((s) => [s.name, [null]]));
    const room = compileMatrixToRoom({ shell: sh, sides, nodes, anchorWall: 'A', roomName: sh.name_vi });
    assert.equal(room.is_open, true);
    assert.equal(room.wall_sides.length, expected[sh.id]);
    assert.equal(validateRoomInvariants(room).length, 0);

    const topo = buildWallRenderTopology(room.wall_sides, room.columns_free, undefined, true);
    assert.equal(topo.wallPolygons.length, expected[sh.id]);
  }
});

test('dragSideWithClosure in open mode resizes only the targeted wall', () => {
  const shL = OPEN_SHELLS_3.find((s) => s.id === 'SH_L');
  const orig = sidesFromPolygon(shL.poly_mm, true);
  const next = dragSideWithClosure(orig, 0, 500, true);
  assert.equal(next[0].length_mm, orig[0].length_mm + 500);
  assert.equal(next[1].length_mm, orig[1].length_mm);
});
