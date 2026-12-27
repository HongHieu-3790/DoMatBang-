import test from 'node:test';
import assert from 'node:assert/strict';
import { CANONICAL_SHELLS_10 } from '../../src/data/shells_10.js';
import { computePolyFromSides, sidesFromPolygon } from '../../src/logic/geometry.js';
import { buildInteractiveNodes, calcEffectiveThickness, computeWallPolygons, placeCornerColumn } from '../../src/logic/wall_nodes.js';
import { compileMatrixToRoom } from '../../src/logic/compiler.js';

test('default 3 nodes per edge with deduplicated corners on SH_01 and SH_02', () => {
  for (const [id, expectedEdges] of [['SH_01', 4], ['SH_02', 6]]) {
    const shell = CANONICAL_SHELLS_10.find((s) => s.id === id);
    const sides = sidesFromPolygon(shell.poly_mm);
    const { pts } = computePolyFromSides(sides);
    const nodes = Object.fromEntries(sides.map((s) => [s.name, [null]]));
    const built = buildInteractiveNodes(sides, pts, nodes, 1);

    assert.equal(built.cornerNodes.length, expectedEdges, `${id} corner count mismatch`);
    assert.equal(built.edgeNodes.length, expectedEdges, `${id} mid-edge node count mismatch`);
    for (const c of built.cornerNodes) {
      assert.equal(c.edge_ids.length, 2, `${id} corner ${c.id} should belong to 2 adjacent edges`);
    }
    // Verify no duplicate corner coordinates
    for (let i = 0; i < built.cornerNodes.length; i++) {
      for (let j = i + 1; j < built.cornerNodes.length; j++) {
        const d = Math.hypot(built.cornerNodes[i].x_mm - built.cornerNodes[j].x_mm, built.cornerNodes[i].y_mm - built.cornerNodes[j].y_mm);
        assert.ok(d > 1, `DUPLICATE_CORNER_PLUS on ${id}: ${built.cornerNodes[i].id} & ${built.cornerNodes[j].id}`);
      }
    }
  }
});

test('placeCornerColumn places snug corner column and guards duplicates', () => {
  const cols = {};
  const node = { pairKey: 'A-B', kind: 'corner', edge_ids: ['A', 'B'] };
  const r1 = placeCornerColumn(cols, node);
  assert.equal(r1.ok, true);
  assert.equal(r1.data.anchor_kind, 'corner');
  const r2 = placeCornerColumn(cols, node);
  assert.equal(r2.ok, false);
  assert.equal(r2.error.code, 'DUPLICATE_CORNER_COLUMN');
});

test('stepped wall auto-expands effective_wall_thickness_mm (base + step_depth_mm)', () => {
  const shell = CANONICAL_SHELLS_10.find((s) => s.id === 'SH_01');
  const sides = sidesFromPolygon(shell.poly_mm);
  const { pts } = computePolyFromSides(sides);
  assert.equal(calcEffectiveThickness(110, 50), 160);
  assert.equal(calcEffectiveThickness(110, 120), 230);
  assert.equal(calcEffectiveThickness(110, 200), 310);

  const polys = computeWallPolygons(sides, pts, 110, { A: 50, B: 120 });
  assert.equal(polys[0].effectiveThicknessMm, 160);
  assert.equal(polys[1].effectiveThicknessMm, 230);
  assert.equal(polys[2].effectiveThicknessMm, 110);

  const nodes = { A: ['wall_step'], B: [null], C: [null], D: [null] };
  const room = compileMatrixToRoom({ shell, sides, nodes, cornerCols: { 'A-B': true }, stepDepths: { A: 50 }, anchorWall: 'A' });
  assert.equal(room.wall_sides[0].thickness_mm, 160);
  assert.equal(room.columns_free.some((c) => c.kind === 'corner'), true);
  assert.equal(room.floor_plan.wall_steps[0].depth_mm, 50);
  assert.equal(room.floor_plan.wall_steps[0].effective_wall_thickness_mm, 160);
});
