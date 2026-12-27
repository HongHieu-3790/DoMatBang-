import test from 'node:test';
import assert from 'node:assert/strict';
import { createStarterDoc, createModule, getActiveRoom } from '../../src/state/schema.js';
import { validateRoomInvariants } from '../../src/logic/invariants.js';
import { compileRoom } from '../../src/logic/compiler.js';

test('valid starter room passes all invariants with zero errors', () => {
  const doc = createStarterDoc();
  const room = getActiveRoom(doc);
  compileRoom(room);
  const errs = validateRoomInvariants(room);
  assert.equal(errs.length, 0, JSON.stringify(errs));
});

test('validateRoomInvariants detects ERR_OPENING_OVERFLOW when C1+C2 > cos_mm', () => {
  const doc = createStarterDoc();
  const room = getActiveRoom(doc);
  room.wall_sides[1].cos_mm = 2000;
  room.wall_sides[1].modules = [createModule('window', 2000, { width_mm: 1200, c1_mm: 1000, c2_mm: 1400 })];
  compileRoom(room);
  const errs = validateRoomInvariants(room);
  assert.ok(errs.some((e) => e.error_code === 'ERR_OPENING_OVERFLOW'));
});

test('validateRoomInvariants detects ERR_POLY_OPEN when wall lengths break closure', () => {
  const doc = createStarterDoc();
  const room = getActiveRoom(doc);
  room.wall_sides[0].modules = [createModule('wall', 2800, { width_mm: 5200 })];
  compileRoom(room);
  const errs = validateRoomInvariants(room);
  assert.ok(errs.some((e) => e.error_code === 'ERR_POLY_OPEN'));
});

test('validateRoomInvariants detects ERR_MID_COL_OUTSIDE when free column lies outside room', () => {
  const doc = createStarterDoc();
  const room = getActiveRoom(doc);
  room.columns_free.push({ id: 'FC1', kind: 'mid', x: -1000, y: -1000, r1_mm: 220, r2_mm: 220, cos_mm: 2800 });
  compileRoom(room);
  const errs = validateRoomInvariants(room);
  assert.ok(errs.some((e) => e.error_code === 'ERR_MID_COL_OUTSIDE'));
});
