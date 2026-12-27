import test from 'node:test';
import assert from 'node:assert/strict';
import { createStarterRoom, createModule, migrateAndValidateDoc } from '../../src/state/schema.js';
import { compileRoom, compileMatrixToRoom, buildYaml3D } from '../../src/logic/compiler.js';
import { CANONICAL_SHELLS_10 } from '../../src/data/shells_10.js';
import { sidesFromPolygon } from '../../src/logic/geometry.js';

test('wall_step compiles cleanly into wall_sides, floor_plan, and YAML (no ERR_WALL_STEP_DROPPED)', () => {
  const shell = CANONICAL_SHELLS_10.find((s) => s.id === 'SH_01');
  const sides = sidesFromPolygon(shell.poly_mm);
  const nodes = {
    A: ['col', 'door', null],
    B: [null, 'wall_step', null],
    C: [null, 'win', null],
    D: [null, null, null]
  };
  const room = compileMatrixToRoom({ shell, sides, nodes, anchorWall: 'A', roomName: 'Test Step' });
  const hasWallStepMod = room.wall_sides.some((s) => s.modules.some((m) => m.type === 'wall_step'));
  assert.equal(hasWallStepMod, true, 'wall_step module missing from wall_sides');

  compileRoom(room);
  assert.equal(room.floor_plan.wall_steps.length, 1, 'wall_step missing from compiled floor_plan');
  assert.equal(room.floor_plan.wall_steps[0].width_mm, 600);
  assert.equal(room.floor_plan.wall_steps[0].depth_mm, 50);
  assert.equal(room.floor_plan.wall_steps[0].effective_wall_thickness_mm, 160);

  const yaml = buildYaml3D({ project: { name: 'Demo' }, rooms: [room], active_room_id: room.id }, room);
  assert.match(yaml, /wall_step/);
});

test('v1.0 JSON backward compatibility migrates cleanly to v1.1', () => {
  const legacyV1 = {
    schema_version: '1.0',
    unit: 'mm',
    project: { name: 'Phòng cũ' },
    wall_sides: [
      { id: 'S1', name: 'A', dir: 'right', thickness_mm: 110, cos_mm: 2800, modules: [createModule('wall', 2800, { width_mm: 3600 })] },
      { id: 'S2', name: 'B', dir: 'down', thickness_mm: 110, cos_mm: 2800, modules: [createModule('wall', 2800, { width_mm: 4000 })] },
      { id: 'S3', name: 'C', dir: 'left', thickness_mm: 110, cos_mm: 2800, modules: [createModule('wall', 2800, { width_mm: 3600 })] },
      { id: 'S4', name: 'D', dir: 'up', thickness_mm: 110, cos_mm: 2800, modules: [createModule('wall', 2800, { width_mm: 4000 })] }
    ]
  };
  const res = migrateAndValidateDoc(legacyV1);
  assert.equal(res.ok, true);
  assert.equal(res.data.schema_version, '1.1');
  assert.equal(res.data.rooms.length, 1);
  assert.equal(res.data.rooms[0].wall_sides[1].angle_deg, 90);
});

test('export payload for starter room stays well under 30 KB', () => {
  const room = createStarterRoom('R1', 'Phòng ngủ');
  compileRoom(room);
  const bytes = Buffer.byteLength(JSON.stringify(room), 'utf8');
  assert.ok(bytes / 1024 <= 30, `Payload too large: ${(bytes / 1024).toFixed(2)} KB`);
});
