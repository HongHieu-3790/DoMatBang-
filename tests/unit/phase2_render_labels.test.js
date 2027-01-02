import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveCanvasLabels, countResolvedOverlaps } from '../../src/logic/label_solver_2d.js';
import { buildComprehensiveDimQueue } from '../../src/ui/canvas_scene_cache.js';
import { buildMultiEditSpec } from '../../src/ui/direct_edit.js';
import { createStarterRoom, createModule } from '../../src/state/schema.js';

test('BUG-009: resolveCanvasLabels eliminates 100% of overlaps on dense 40-label cluster', () => {
  const items = [];
  for (let i = 0; i < 40; i++) {
    items.push({
      id: `L_${i}`,
      priority: i % 4,
      cx: 180 + (i % 5) * 8,
      cy: 220 + Math.floor(i / 5) * 6,
      w: 64,
      h: 24,
      nx: 0,
      ny: -1
    });
  }
  const solved = resolveCanvasLabels(items, { x: 8, y: 40, w: 374, h: 680 }, 3);
  assert.equal(countResolvedOverlaps(solved, 0), 0, 'Expected 0 overlaps among visible solved labels');
  const visible = solved.filter((s) => !s.hidden);
  assert.ok(visible.length >= 25, `Expected most labels placed cleanly, got ${visible.length}`);
});

test('buildComprehensiveDimQueue includes walls, openings, columns, curtains, beams, cos, and corner_diags', () => {
  const room = createStarterRoom('R_Q', 'Full Queue');
  room.wall_sides[0].modules.push(createModule('curtain_box', 2800), createModule('beam', 2800));
  room.columns_free.push({ id: 'CC_A-B', kind: 'corner', attached_edges: ['A', 'B'], r1_mm: 220, r2_mm: 220 });
  room.corner_diags.push({ id: 'DG1', edges: ['A', 'B'], leg_mm: 1000, diag_mm: 1414 });
  const q = buildComprehensiveDimQueue(room);
  const hasType = (pred) => q.some(pred);
  assert.equal(hasType((x) => x.type === 'wall'), true);
  assert.equal(hasType((x) => x.type === 'door'), true);
  assert.equal(hasType((x) => x.type === 'window'), true);
  assert.equal(hasType((x) => x.type === 'curtain_box'), true);
  assert.equal(hasType((x) => x.type === 'beam'), true);
  assert.equal(hasType((x) => x.special === 'col_free'), true);
  assert.equal(hasType((x) => x.special === 'room_cos'), true);
  assert.equal(hasType((x) => x.special === 'corner_diag'), true);
});

test('col_single exposes R1/R2/R3 and deleteLabel on columns, beams, and curtains', () => {
  const room = createStarterRoom('R_DEL', 'Delete Spec');
  const col = createModule('col_single', 2800, { r1_mm: 220, r2_mm: 200, r3_mm: 300 });
  const beam = createModule('beam', 2800);
  const curtain = createModule('curtain_box', 2800);
  room.wall_sides[0].modules.push(col, beam, curtain);
  room.columns_free.push({ id: 'FC1', kind: 'mid', x: 500, y: 500, r1_mm: 220, r2_mm: 220 });

  const colSpec = buildMultiEditSpec(room, { kind: 'column', id: col.id });
  assert.deepEqual(colSpec.fields.map((f) => f.key), ['r1_mm', 'r2_mm', 'r3_mm']);
  assert.equal(colSpec.fields[2].value, 300);
  assert.equal(colSpec.deleteLabel, 'Xóa cột');

  const fcSpec = buildMultiEditSpec(room, { kind: 'column', id: 'FC1' });
  assert.equal(fcSpec.deleteLabel, 'Xóa cột');

  const beamSpec = buildMultiEditSpec(room, { kind: 'overlay', sideId: room.wall_sides[0].id, modId: beam.id });
  assert.equal(beamSpec.deleteLabel, 'Xóa dầm');

  const curSpec = buildMultiEditSpec(room, { kind: 'overlay', sideId: room.wall_sides[0].id, modId: curtain.id });
  assert.equal(curSpec.deleteLabel, 'Xóa hốc rèm');

  const doorMod = room.wall_sides[0].modules.find((m) => m.type === 'door');
  const winMod = room.wall_sides[1].modules.find((m) => m.type === 'window');
  assert.equal(buildMultiEditSpec(room, { kind: 'door', sideId: room.wall_sides[0].id, modId: doorMod.id }).deleteLabel, 'Xóa cửa đi');
  assert.equal(buildMultiEditSpec(room, { kind: 'window', sideId: room.wall_sides[1].id, modId: winMod.id }).deleteLabel, 'Xóa cửa sổ');

  const q = buildComprehensiveDimQueue(room);
  assert.equal(q.some((x) => x.type === 'col_single' && x.field === 'r3_mm'), true);
});
