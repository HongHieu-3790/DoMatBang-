import { MAX_JSON_KB } from '../state/schema.js';
import { compileRoom, sideRealLen } from './compiler.js';
import { hasSelfIntersection, pointInPolygon } from './geometry.js';

/**
 * Shift-Left runtime & static geometry/domain validator.
 * @param {any} room
 * @param {{ checkPayload?: boolean }} opts
 */
export function validateRoomInvariants(room, opts = {}) {
  const errors = [];
  const isOpen = Boolean(room?.is_open);
  const minWalls = isOpen ? 1 : 3;
  if (!room || !Array.isArray(room.wall_sides) || room.wall_sides.length < minWalls) {
    errors.push({
      source: 'static_schema',
      file_line: 'src/logic/invariants.js:11',
      error_code: 'ERR_SCHEMA_EMPTY',
      expected: `>= ${minWalls} wall_sides`,
      actual: room?.wall_sides?.length ?? 0,
      repro_step: 'validateRoomInvariants(room)'
    });
    return errors;
  }

  const res = compileRoom(room);
  if (!isOpen && res.closedErrorMm > 2) {
    errors.push({
      source: 'unit_geometry',
      file_line: 'src/logic/invariants.js:24',
      error_code: 'ERR_POLY_OPEN',
      expected: '<= 2mm',
      actual: Number(res.closedErrorMm.toFixed(2)),
      repro_step: `compileRoom(${room.id})`
    });
  }

  if (!isOpen && hasSelfIntersection(res.poly)) {
    errors.push({
      source: 'unit_geometry',
      file_line: 'src/logic/invariants.js:36',
      error_code: 'ERR_POLY_SELF_INTERSECT',
      expected: false,
      actual: true,
      repro_step: `hasSelfIntersection(${room.id})`
    });
  }

  for (const s of room.wall_sides) {
    const slen = sideRealLen(s);
    for (const m of s.modules || []) {
      if (m.type === 'window' && (Number(m.c1_mm) || 0) + (Number(m.c2_mm) || 0) > s.cos_mm) {
        errors.push({
          source: 'static_schema',
          file_line: 'src/logic/invariants.js:49',
          error_code: 'ERR_OPENING_OVERFLOW',
          expected: `c1+c2 <= ${s.cos_mm}`,
          actual: (Number(m.c1_mm) || 0) + (Number(m.c2_mm) || 0),
          repro_step: `Side ${s.name} window ${m.id}`
        });
      }
      if (m.type === 'door' && (Number(m.c1_mm) || 0) > s.cos_mm) {
        errors.push({
          source: 'static_schema',
          file_line: 'src/logic/invariants.js:59',
          error_code: 'ERR_OPENING_OVERFLOW',
          expected: `door_h <= ${s.cos_mm}`,
          actual: Number(m.c1_mm) || 0,
          repro_step: `Side ${s.name} door ${m.id}`
        });
      }
    }
    if (s.target_total_mm > 0 && Math.abs(slen - s.target_total_mm) > 2) {
      errors.push({
        source: 'unit_geometry',
        file_line: 'src/logic/invariants.js:70',
        error_code: 'ERR_OPENING_OVERFLOW',
        expected: s.target_total_mm,
        actual: slen,
        repro_step: `Side ${s.name} target_total_mm mismatch`
      });
    }
  }

  for (const fc of room.columns_free || []) {
    if (fc.kind === 'mid' && !pointInPolygon([fc.x, fc.y], res.poly)) {
      errors.push({
        source: 'unit_geometry',
        file_line: 'src/logic/invariants.js:82',
        error_code: 'ERR_MID_COL_OUTSIDE',
        expected: 'pointInPolygon === true',
        actual: { x: fc.x, y: fc.y },
        repro_step: `Free column ${fc.id}`
      });
    }
  }

  if (opts.checkPayload) {
    const kb = JSON.stringify(room).length / 1024;
    if (kb > MAX_JSON_KB) {
      errors.push({
        source: 'perf_gate',
        file_line: 'src/logic/invariants.js:95',
        error_code: 'ERR_PAYLOAD_OVER_30KB',
        expected: `<= ${MAX_JSON_KB} KB`,
        actual: Number(kb.toFixed(2)),
        repro_step: `JSON.stringify(${room.id}).length / 1024`
      });
    }
  }

  return errors;
}
