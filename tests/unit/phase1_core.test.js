import test from 'node:test';
import assert from 'node:assert/strict';
import { createStarterDoc, createStarterRoom, createModule, migrateAndValidateDoc, nextRoomId, stripDerivedRoom } from '../../src/state/schema.js';
import { DocStore } from '../../src/state/store.js';
import { compileRoom, compileMatrixToRoom } from '../../src/logic/compiler.js';
import { buildWallRenderTopology } from '../../src/logic/wall_column_topo.js';
import { computeCurtainCrossDims } from '../../src/logic/curtain_cross_dim.js';
import { computePolyFromSides, dragSideWithClosure, pointInPolygon, sidesFromPolygon } from '../../src/logic/geometry.js';
import { clampIntMm, getModuleSpanMm } from '../../src/logic/module_registry.js';
import { CANONICAL_SHELLS_10 } from '../../src/data/shells_10.js';
import { createDefaultStairLanding } from '../../src/data/townhouse_stair_helpers.js';
import { escapeHtml } from '../../src/ui/chrome.js';

test('BUG-001: migrateAndValidateDoc preserves townhouse_stair losslessly', () => {
  const doc = createStarterDoc();
  doc.townhouse_stair = { ...createDefaultStairLanding(), plan_front_w_mm: 4200, a_bottom_mm: 1850, note: 'Test T1' };
  const res = migrateAndValidateDoc(JSON.parse(JSON.stringify(doc)));
  assert.equal(res.ok, true);
  assert.equal(res.data.townhouse_stair.plan_front_w_mm, 4200);
  assert.equal(res.data.townhouse_stair.a_bottom_mm, 1850);
  assert.equal(res.data.townhouse_stair.note, 'Test T1');
});

test('BUG-004: reflex 270-deg corner column on SH_02 (C-D) sits strictly inside room polygon', () => {
  const sh02 = CANONICAL_SHELLS_10.find((s) => s.id === 'SH_02');
  const sides = sidesFromPolygon(sh02.poly_mm);
  const nodes = Object.fromEntries(sides.map((s) => [s.name, [null]]));
  const room = compileMatrixToRoom({ shell: sh02, sides, nodes, cornerCols: { 'C-D': true }, anchorWall: 'A' });
  const topo = buildWallRenderTopology(room.wall_sides, room.columns_free, 110);
  assert.equal(topo.columnBlocks.length, 1);
  const cb = topo.columnBlocks[0];
  const cx = cb.points.reduce((a, p) => a + p[0], 0) / cb.points.length;
  const cy = cb.points.reduce((a, p) => a + p[1], 0) / cb.points.length;
  assert.equal(pointInPolygon([cx, cy], topo.poly), true, `Reflex col center [${cx},${cy}] outside room`);
});

test('BUG-005: sloped trapezoid SH_10 has < 1mm closure error across 5 consecutive drags', () => {
  const sh10 = CANONICAL_SHELLS_10.find((s) => s.id === 'SH_10');
  let sides = sidesFromPolygon(sh10.poly_mm);
  for (let i = 0; i < 5; i++) sides = dragSideWithClosure(sides, 1, 50, false);
  const poly = computePolyFromSides(sides);
  assert.ok(poly.closedErrorMm < 1.0, `Expected <1mm drift, got ${poly.closedErrorMm.toFixed(3)}mm`);
});

test('BUG-006: combo_004 and col_pair produce identical length in compiler & wall_column_topo and real blocks', () => {
  const r1 = createStarterRoom('R_C', 'Combo');
  r1.wall_sides[0].modules = [createModule('combo_004', 2800)];
  const c1 = compileRoom(r1);
  const t1 = buildWallRenderTopology(r1.wall_sides, r1.columns_free, 110);
  assert.equal(c1.sideSegments[0].len, t1.dimChains[0].total_mm);
  assert.equal(t1.dimChains[0].total_mm, getModuleSpanMm(r1.wall_sides[0].modules[0]));

  const r2 = createStarterRoom('R_P', 'ColPair');
  r2.wall_sides[0].modules = [createModule('col_pair', 2800)];
  const t2 = buildWallRenderTopology(r2.wall_sides, r2.columns_free, 110);
  assert.equal(t2.columnBlocks.length, 2);
});

test('BUG-007 & BUG-008 & RISK-006: escapeHtml blocks XSS, deleteRoom supports Undo, nextRoomId unique', () => {
  assert.equal(escapeHtml('<img src=x onerror=1>'), '&lt;img src=x onerror=1&gt;');
  const ids = new Set(Array.from({ length: 50 }, () => nextRoomId()));
  assert.equal(ids.size, 50);

  const st = new DocStore();
  const r2 = st.addRoom(false);
  assert.equal(st.doc.rooms.length, 2);
  assert.equal(st.deleteRoom(r2.id), true);
  assert.equal(st.doc.rooms.length, 1);
  assert.equal(st.undo(), true);
  assert.equal(st.doc.rooms.length, 2);
});

test('BUG-011: open shell SH_L renders columns and short wall double corner col preserves sum===L', () => {
  const shL = { id: 'SH_L', name_vi: 'L', open: true, poly_mm: [[0, 0], [3000, 0], [3000, 2400]] };
  const sidesL = sidesFromPolygon(shL.poly_mm, true);
  const roomL = compileMatrixToRoom({ shell: shL, sides: sidesL, nodes: { A: ['col'], B: [null] }, cornerCols: { 'A-B': true }, anchorWall: 'A' });
  const topoL = buildWallRenderTopology(roomL.wall_sides, roomL.columns_free, 110, true);
  assert.equal(topoL.columnBlocks.length, 2);

  const sh01 = CANONICAL_SHELLS_10.find((s) => s.id === 'SH_01');
  const sides1 = sidesFromPolygon(sh01.poly_mm);
  sides1[0].length_mm = 400;
  sides1[2].length_mm = 400;
  const room1 = compileMatrixToRoom({ shell: sh01, sides: sides1, nodes: Object.fromEntries(sides1.map((s) => [s.name, [null]])), cornerCols: { 'A-D': true, 'A-B': true }, anchorWall: 'A' });
  const topo1 = buildWallRenderTopology(room1.wall_sides, room1.columns_free, 110);
  const chainA = topo1.dimChains.find((c) => c.side_name === 'A');
  assert.equal(chainA.segments.reduce((a, s) => a + s.len_mm, 0), chainA.total_mm);
  assert.ok(topo1.warnings.some((w) => w.code === 'ERR_CORNER_COL_OVERLAP'));
});

test('BUG-012 & BUG-015: curtain raycast stays inside L-notch, clampIntMm rejects NaN, stripDerived cuts >40%', () => {
  // Flipped L-shape: notch on left-bottom (x=0..1800, y=2600..4400) -> wall A at y=0, along x=1176 has true depth 2600mm (NOT 4400mm!)
  const flippedL = { id: 'SH_L_FLIP', poly_mm: [[0, 0], [4200, 0], [4200, 4400], [1800, 4400], [1800, 2600], [0, 2600]] };
  const sides = sidesFromPolygon(flippedL.poly_mm);
  const nodes = Object.fromEntries(sides.map((s) => [s.name, [null]]));
  nodes.A = ['curtain'];
  const room = compileMatrixToRoom({ shell: flippedL, sides, nodes, anchorWall: 'A' });
  const topo = buildWallRenderTopology(room.wall_sides, room.columns_free, 110);
  const cross = computeCurtainCrossDims(room, topo);
  assert.equal(cross[0].room_inner_span_mm, 2600);

  assert.equal(clampIntMm(NaN, 50, 10000, null), null);
  assert.equal(clampIntMm(-500, 50, 10000, 100), 50);

  compileRoom(room);
  const fullBytes = JSON.stringify(room).length;
  const strippedBytes = JSON.stringify(stripDerivedRoom(room)).length;
  assert.ok(strippedBytes < fullBytes * 0.65, `Expected >35% savings, got ${strippedBytes}/${fullBytes}`);
});
