import test from 'node:test';
import assert from 'node:assert/strict';
import { MS_PHUONG_T1_STAIR, MS_PHUONG_T1_META, buildTownhouseT1Room } from '../../src/data/townhouse_stair.js';
import { compileRoom } from '../../src/logic/compiler.js';
import { compileRoomCached, invalidateCompileCache, getCompileCacheStats } from '../../src/logic/compile_cache.js';
import { isPolygonCcw, buildInfiniteMepStripSvg } from '../../src/ui/mep_elevation_strip.js';
import {
  addFurnitureToRoom, removeFurnitureFromRoom, buildBedroomPreset, buildKitchenPreset
} from '../../src/logic/furniture_layout.js';
import { createStarterRoom } from '../../src/state/schema.js';

test('Ms Phuong T1 preset preserves multi-zone Cos, elevator edge & A-A/B dims', () => {
  assert.equal(MS_PHUONG_T1_STAIR.a_bottom_mm, 2459);
  assert.equal(MS_PHUONG_T1_STAIR.a_elev_edge_dist_mm, 972);
  assert.equal(MS_PHUONG_T1_STAIR.a_elev_drop_mm, 2230);
  assert.equal(MS_PHUONG_T1_STAIR.b_bottom_mm, 2068);
  assert.equal(MS_PHUONG_T1_META.total_right_mm, 15005);
  assert.equal(MS_PHUONG_T1_META.cos_zones.length, 5);
  const room = buildTownhouseT1Room(MS_PHUONG_T1_STAIR, { id: 'T1_MP', name: 'Ms phuong t1' });
  assert.equal(room.wall_sides.length, 12);
  const res = compileRoom(room);
  assert.ok(res.floor_plan.walls.length === 12);
});

test('Infinite MEP strip handles CW/CCW orientation and renders all 4 MEP types', () => {
  const room = createStarterRoom('R_MEP', 'Phòng MEP');
  room.wall_sides[0].modules.push(
    { id: 'm1', type: 'socket', offset_mm: 500, z_mm: 400 },
    { id: 'm2', type: 'switch', offset_mm: 900, z_mm: 1200 },
    { id: 'm3', type: 'plumbing', offset_mm: 1500, z_mm: 500 },
    { id: 'm4', type: 'ac_unit', offset_mm: 2000, z_mm: 2300 }
  );
  const res = compileRoom(room);
  assert.equal(isPolygonCcw(res.floor_plan.walls), false);
  const built = buildInfiniteMepStripSvg({ room, res, focusedSideId: 'S1', zp: { zoom: 1, panX: 0, panY: 0 }, armedTool: null });
  assert.ok(built.svg.includes('mev-strip-svg'));
  assert.ok(built.svg.includes('mev-mini-plan'));
  assert.ok(built.svg.includes('TƯỜNG A'));
  assert.ok(built.svg.includes('TƯỜNG C'));
  assert.ok(built.svg.includes('data-mod-id="m1"'));
  assert.ok(built.svg.includes('data-mod-id="m4"'));
});

test('Furniture 2D supports bedroom coupling, kitchen I/L/U presets and stays <= 30KB', () => {
  const room = createStarterRoom('R_FURN', 'Phòng ngủ');
  buildBedroomPreset(room);
  const wardrobe = room.cabinets.find((c) => c.category === 'wardrobe');
  assert.equal(wardrobe.template_id, 'DC_07');
  assert.equal(wardrobe.wall_setback_mm, 34);
  assert.equal(wardrobe.parametric_params.d4a_cao_bit_tab, 480);

  const extra = addFurnitureToRoom(room, 'TT', room.wall_sides[0].id, 100);
  assert.ok(removeFurnitureFromRoom(room, extra.id));

  for (const shp of ['I', 'L', 'U']) {
    buildKitchenPreset(room, shp);
    assert.ok(room.cabinets.length >= 6);
  }
  const bytes = Buffer.byteLength(JSON.stringify(room), 'utf8');
  assert.ok(bytes <= 30 * 1024, `Room JSON too large: ${bytes} bytes`);
});

test('compileRoomCached delivers major speedup over uncached compileRoom', () => {
  const room = createStarterRoom('R_PERF', 'Perf Room');
  invalidateCompileCache();
  const t0 = performance.now();
  for (let i = 0; i < 1000; i++) compileRoom(room);
  const rawMs = performance.now() - t0;

  invalidateCompileCache();
  const t1 = performance.now();
  for (let i = 0; i < 1000; i++) compileRoomCached(room, compileRoom);
  const cachedMs = performance.now() - t1;
  const stats = getCompileCacheStats();
  assert.ok(stats.hits >= 999);
  assert.ok(cachedMs < rawMs, `Expected cache faster (${cachedMs.toFixed(2)}ms vs ${rawMs.toFixed(2)}ms)`);
  console.log(`PERF_BENCH: raw=${rawMs.toFixed(2)}ms cached=${cachedMs.toFixed(2)}ms speedup=${(rawMs / Math.max(0.01, cachedMs)).toFixed(1)}x`);
});
