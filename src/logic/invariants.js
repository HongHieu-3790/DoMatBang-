import { MAX_JSON_KB } from '../state/schema.js';
import { compileRoom, sideRealLen } from './compiler.js';
import { hasSelfIntersection, pointInPolygon } from './geometry.js';

export const CLOSURE_WARN_THRESHOLD_MM = 30;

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

  const res = opts.compiled || compileRoom(room);
  const gapRound = Math.round(res.closedErrorMm);
  const confirmedGap = room.confirmed_closure_gap_mm != null ? Math.round(Number(room.confirmed_closure_gap_mm)) : null;
  const isGapConfirmed = Number.isFinite(confirmedGap) && Math.abs(gapRound - confirmedGap) <= 1;
  if (!isOpen && res.closedErrorMm > CLOSURE_WARN_THRESHOLD_MM && !isGapConfirmed) {
    errors.push({
      source: 'unit_geometry',
      file_line: 'src/logic/invariants.js:24',
      error_code: 'ERR_POLY_OPEN',
      severity: 'ERROR',
      expected: `<= ${CLOSURE_WARN_THRESHOLD_MM}mm`,
      actual: Number(res.closedErrorMm.toFixed(1)),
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

  for (const w of res.topo?.warnings || []) {
    errors.push({
      source: 'unit_geometry',
      file_line: 'src/logic/invariants.js:47',
      error_code: w.code,
      expected: w.expected,
      actual: w.actual,
      repro_step: `Side ${w.side} topology constraint`
    });
  }

  for (const cd of res.crossDims || []) {
    if (cd.is_invalid) {
      errors.push({
        source: 'unit_geometry',
        file_line: 'src/logic/invariants.js:58',
        error_code: 'ERR_CURTAIN_OVERFLOW',
        expected: `< ${cd.room_inner_span_mm}mm`,
        actual: cd.curtain_w_mm + (cd.col_proj_mm || 0),
        repro_step: `Side ${cd.side_name} curtain ${cd.curtain_id}`
      });
    }
  }

  for (const s of room.wall_sides) {
    const slen = sideRealLen(s);
    for (const m of s.modules || []) {
      if (m.type === 'window' && (Number(m.c1_mm) || 0) + (Number(m.c2_mm) || 0) > s.cos_mm) {
        errors.push({
          source: 'static_schema',
          file_line: 'src/logic/invariants.js:73',
          error_code: 'ERR_OPENING_OVERFLOW',
          expected: `c1+c2 <= ${s.cos_mm}`,
          actual: (Number(m.c1_mm) || 0) + (Number(m.c2_mm) || 0),
          repro_step: `Side ${s.name} window ${m.id}`
        });
      }
      if (m.type === 'door' && (Number(m.c1_mm) || 0) > s.cos_mm) {
        errors.push({
          source: 'static_schema',
          file_line: 'src/logic/invariants.js:84',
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
        file_line: 'src/logic/invariants.js:95',
        error_code: 'ERR_TOTAL_MISMATCH',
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
        file_line: 'src/logic/invariants.js:107',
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
        file_line: 'src/logic/invariants.js:120',
        error_code: 'ERR_PAYLOAD_OVER_30KB',
        expected: `<= ${MAX_JSON_KB} KB`,
        actual: Number(kb.toFixed(2)),
        repro_step: `JSON.stringify(${room.id}).length / 1024`
      });
    }
  }

  return errors;
}
