import { buildStarterRoomSpec, getModuleDefaults } from './schema_defaults.js';
import { normalizeStairLanding } from '../data/townhouse_stair_helpers.js';
import { SUPPORTED_SCHEMA_VERSIONS, normalizePhotosMeta, runMigrationPipeline, stripDerivedDoc, stripDerivedRoom } from './migrations.js';
import { clampIntMm } from '../logic/module_registry.js';

export const SCHEMA_VERSION = '1.1';
export const BACKWARD_COMPAT_SCHEMA = '1.0';
export const STORAGE_KEY = 'domatbang_canvas_v3';
export const SHAPE_ORDER_KEY = 'domatbang_shape_order_v1';
export const MAX_JSON_KB = 30;
export const SNAP_STEP_MM = 50;
export const MIN_WALL_LEN_MM = 300;
export const MAX_WALL_LEN_MM = 20000;
export const DEFAULT_WALL_THICK_MM = 110;
export const DEFAULT_STEP_DEPTH_MM = 50;
export const MIN_STEP_DEPTH_MM = 10;
export const MAX_STEP_DEPTH_MM = 1000;
export const DEFAULT_COS_MM = 2800;

export const DIR_TO_ANGLE = { right: 0, down: 90, left: 180, up: 270 };
export { stripDerivedDoc, stripDerivedRoom };

export function normalizeAngleDeg(deg) {
  const n = Number.isFinite(deg) ? deg : 0;
  return ((n % 360) + 360) % 360;
}

export function angleToDir(deg) {
  const a = normalizeAngleDeg(deg);
  if (Math.abs(a - 0) < 0.5 || Math.abs(a - 360) < 0.5) return 'right';
  if (Math.abs(a - 90) < 0.5) return 'down';
  if (Math.abs(a - 180) < 0.5) return 'left';
  if (Math.abs(a - 270) < 0.5) return 'up';
  return 'angle';
}

let seqCounter = 1;
let roomSeq = 1;

export function nextId(prefix = 'M') {
  return `${prefix}${seqCounter++}`;
}

export function nextRoomId() {
  const rand = Math.floor(Math.random() * 1296).toString(36).padStart(2, '0');
  return `R_${Date.now().toString(36)}_${roomSeq++}_${rand}`;
}

export function resetIdSeq(n = 1) {
  seqCounter = n;
}

export function envelope(ok, data = null, error = null) {
  return { ok: Boolean(ok), data, error };
}

export function createModule(type, cos = DEFAULT_COS_MM, ov = {}) {
  const base = getModuleDefaults(type, cos, DEFAULT_STEP_DEPTH_MM);
  return Object.assign({ id: nextId('M'), type }, base, ov);
}

export function normalizeModule(m) {
  if (!m || typeof m !== 'object' || !m.type) return null;
  const out = createModule(String(m.type), Number(m.cos_mm) || DEFAULT_COS_MM, m);
  if (!out.id) out.id = nextId('M');
  const idMatch = /^M(\d+)$/.exec(String(out.id));
  if (idMatch) seqCounter = Math.max(seqCounter, Number(idMatch[1]) + 1);
  if (out.type === 'door') {
    out.swing_mode = ['left', 'right', 'double', 'sliding'].includes(out.swing_mode) ? out.swing_mode : 'left';
    out.swing_dir = out.swing_dir === 'out' ? 'out' : 'in';
    out.width_mm = clampIntMm(out.width_mm, 50, 10000, 900);
    out.c1_mm = clampIntMm(out.c1_mm, 500, 6000, 2200);
  } else if (out.type === 'window') {
    out.width_mm = clampIntMm(out.width_mm, 50, 10000, 1200);
    out.c1_mm = clampIntMm(out.c1_mm, 0, 5000, 900);
    out.c2_mm = clampIntMm(out.c2_mm, 100, 5000, 1400);
  } else if (out.type === 'wall_step') {
    out.width_mm = clampIntMm(out.width_mm, 100, 20000, 600);
    out.depth_mm = clampIntMm(out.depth_mm, MIN_STEP_DEPTH_MM, MAX_STEP_DEPTH_MM, DEFAULT_STEP_DEPTH_MM);
    out.cos_mm = clampIntMm(out.cos_mm, 1500, 6000, DEFAULT_COS_MM);
  } else if (out.type === 'wall') {
    out.width_mm = clampIntMm(out.width_mm, 50, 50000, 1500);
  }
  return out;
}

export function normalizeWallSide(s, idx = 0) {
  const name = String(s?.name || String.fromCharCode(65 + idx));
  let angle = Number(s?.angle_deg);
  if (!Number.isFinite(angle)) angle = DIR_TO_ANGLE[s?.dir] ?? 0;
  angle = normalizeAngleDeg(angle);
  const dir = angleToDir(angle);
  const thickness_mm = clampIntMm(s?.thickness_mm, 50, 1500, DEFAULT_WALL_THICK_MM);
  const cos_mm = clampIntMm(s?.cos_mm, 1500, 6000, DEFAULT_COS_MM);
  const modules = Array.isArray(s?.modules) ? s.modules.map(normalizeModule).filter(Boolean) : [];
  return {
    id: String(s?.id || `S${idx + 1}`),
    name, dir, angle_deg: Number(angle.toFixed(4)), thickness_mm, cos_mm,
    target_total_mm: clampIntMm(s?.target_total_mm, 0, 100000, 0),
    cos_dx: Number.isFinite(Number(s?.cos_dx)) ? Number(s.cos_dx) : 0,
    cos_dy: Number.isFinite(Number(s?.cos_dy)) ? Number(s.cos_dy) : 0,
    cos_hidden: Boolean(s?.cos_hidden),
    modules
  };
}

export function emptyFloorPlan() {
  return {
    active_floor: 'T1', room_type: 'bedroom',
    walls: [], doors: [], windows: [], columns: [], beams: [],
    curtain_boxes: [], wall_steps: [], sockets: [], plumbing: [], ac_units: [], free_walls: []
  };
}

export function normalizeRoom(raw, idx = 0) {
  const wall_sides = Array.isArray(raw?.wall_sides)
    ? raw.wall_sides.map((s, i) => normalizeWallSide(s, i))
    : [];
  return {
    id: String(raw?.id || `R${idx + 1}`),
    name: String(raw?.name || `Phòng ${idx + 1}`),
    note: String(raw?.note || ''),
    shell_id: String(raw?.shell_id || 'SH_01'),
    is_open: Boolean(raw?.is_open),
    anchor_wall: String(raw?.anchor_wall || wall_sides[0]?.name || 'A'),
    default_cos_mm: clampIntMm(raw?.default_cos_mm, 1500, 6000, wall_sides[0]?.cos_mm || DEFAULT_COS_MM),
    cos_confirmed: Boolean(raw?.cos_confirmed),
    confirmed_dims: raw?.confirmed_dims && typeof raw.confirmed_dims === 'object' ? Object.assign({}, raw.confirmed_dims) : null,
    wall_sides,
    columns_free: Array.isArray(raw?.columns_free) ? raw.columns_free.map((c) => Object.assign({}, c)) : [],
    free_walls: Array.isArray(raw?.free_walls) ? raw.free_walls.map((w) => Object.assign({}, w)) : [],
    cos_markers: Array.isArray(raw?.cos_markers) ? raw.cos_markers.map((c) => Object.assign({}, c)) : [],
    corner_diags: Array.isArray(raw?.corner_diags) ? raw.corner_diags.map((d) => Object.assign({}, d)) : [],
    photos: normalizePhotosMeta(raw?.photos),
    floor_plan: raw?.floor_plan ? Object.assign(emptyFloorPlan(), raw.floor_plan) : emptyFloorPlan(),
    ...(raw?.townhouse_stair && typeof raw.townhouse_stair === 'object' ? { townhouse_stair: normalizeStairLanding(raw.townhouse_stair) } : {})
  };
}

export function createStarterRoom(id = 'R1', name = 'Phòng 1') {
  return normalizeRoom(buildStarterRoomSpec(createModule, id, name), 0);
}

export function createStarterDoc() {
  resetIdSeq(1);
  const room = createStarterRoom('R1', 'Phòng ngủ mẫu');
  const now = new Date().toISOString();
  return {
    schema_version: SCHEMA_VERSION,
    unit: 'mm',
    measure_ref: 'inside',
    coord_system: 'screen_y_down_inside_face',
    active_room_id: room.id,
    project: { name: 'Công trình mới', address: '', surveyor: '', note: '', created_at: now, updated_at: now },
    rooms: [room]
  };
}

export function migrateAndValidateDoc(raw) {
  if (!raw || typeof raw !== 'object') {
    return envelope(false, null, { code: 'ERR_SCHEMA_INVALID', message: 'Dữ liệu không phải đối tượng JSON hợp lệ' });
  }
  const ver = String(raw.schema_version || BACKWARD_COMPAT_SCHEMA);
  if (!SUPPORTED_SCHEMA_VERSIONS.has(ver)) {
    return envelope(false, null, {
      code: 'ERR_SCHEMA_VERSION',
      message: `Phiên bản schema không được hỗ trợ: ${ver}`,
      field: 'schema_version',
      details: { expected: [...SUPPORTED_SCHEMA_VERSIONS], actual: ver }
    });
  }

  const migrated = runMigrationPipeline(raw, { normalizeRoom, schemaVersion: SCHEMA_VERSION });
  if (!migrated.rooms.length) {
    return envelope(false, null, {
      code: 'ERR_SCHEMA_EMPTY',
      message: 'File không chứa danh sách phòng hoặc cạnh tường (wall_sides)',
      field: 'rooms'
    });
  }
  return envelope(true, migrated, null);
}

export function getActiveRoom(doc) {
  if (!doc || !Array.isArray(doc.rooms) || doc.rooms.length === 0) return null;
  return doc.rooms.find((r) => r.id === doc.active_room_id) || doc.rooms[0];
}
