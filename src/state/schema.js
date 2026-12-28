import { buildStarterRoomSpec, getModuleDefaults } from './schema_defaults.js';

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

/** @param {number} deg */
export function normalizeAngleDeg(deg) {
  const n = Number.isFinite(deg) ? deg : 0;
  return ((n % 360) + 360) % 360;
}

/** @param {number} deg */
export function angleToDir(deg) {
  const a = normalizeAngleDeg(deg);
  if (Math.abs(a - 0) < 0.5 || Math.abs(a - 360) < 0.5) return 'right';
  if (Math.abs(a - 90) < 0.5) return 'down';
  if (Math.abs(a - 180) < 0.5) return 'left';
  if (Math.abs(a - 270) < 0.5) return 'up';
  return 'angle';
}

let seqCounter = 1;
export function nextId(prefix = 'M') {
  return `${prefix}${seqCounter++}`;
}

export function resetIdSeq(n = 1) {
  seqCounter = n;
}

/** @param {any} ok @param {any} data @param {any} error */
export function envelope(ok, data = null, error = null) {
  return { ok: Boolean(ok), data, error };
}

/** @param {string} type @param {number} cos @param {Record<string, any>} ov */
export function createModule(type, cos = DEFAULT_COS_MM, ov = {}) {
  const base = getModuleDefaults(type, cos, DEFAULT_STEP_DEPTH_MM);
  return Object.assign({ id: nextId('M'), type }, base, ov);
}

/** @param {any} m */
export function normalizeModule(m) {
  if (!m || typeof m !== 'object' || !m.type) return null;
  const out = createModule(String(m.type), Number(m.cos_mm) || DEFAULT_COS_MM, m);
  if (!out.id) out.id = nextId('M');
  const idMatch = /^M(\d+)$/.exec(String(out.id));
  if (idMatch) seqCounter = Math.max(seqCounter, Number(idMatch[1]) + 1);
  if (out.type === 'door') {
    out.swing_mode = ['left', 'right', 'double'].includes(out.swing_mode) ? out.swing_mode : 'left';
    out.swing_dir = out.swing_dir === 'out' ? 'out' : 'in';
  }
  if (out.type === 'wall_step') {
    out.width_mm = Math.max(100, Number(out.width_mm) || 600);
    out.depth_mm = Number.isFinite(Number(out.depth_mm)) ? Number(out.depth_mm) : DEFAULT_STEP_DEPTH_MM;
    out.cos_mm = Math.max(1500, Number(out.cos_mm) || DEFAULT_COS_MM);
  }
  return out;
}

/** @param {any} s @param {number} idx */
export function normalizeWallSide(s, idx = 0) {
  const name = String(s?.name || String.fromCharCode(65 + idx));
  let angle = Number(s?.angle_deg);
  if (!Number.isFinite(angle)) angle = DIR_TO_ANGLE[s?.dir] ?? 0;
  angle = normalizeAngleDeg(angle);
  const dir = angleToDir(angle);
  const thickness_mm = Math.max(50, Number(s?.thickness_mm) || DEFAULT_WALL_THICK_MM);
  const cos_mm = Math.max(1500, Number(s?.cos_mm) || DEFAULT_COS_MM);
  const modules = Array.isArray(s?.modules) ? s.modules.map(normalizeModule).filter(Boolean) : [];
  return {
    id: String(s?.id || `S${idx + 1}`),
    name, dir, angle_deg: Number(angle.toFixed(3)), thickness_mm, cos_mm,
    target_total_mm: Math.max(0, Number(s?.target_total_mm) || 0),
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

/** @param {any} raw @param {number} idx */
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
    default_cos_mm: Math.max(1500, Math.min(6000, Number(raw?.default_cos_mm) || wall_sides[0]?.cos_mm || DEFAULT_COS_MM)),
    cos_confirmed: Boolean(raw?.cos_confirmed),
    confirmed_dims: raw?.confirmed_dims && typeof raw.confirmed_dims === 'object' ? Object.assign({}, raw.confirmed_dims) : null,
    wall_sides,
    columns_free: Array.isArray(raw?.columns_free) ? raw.columns_free.map((c) => Object.assign({}, c)) : [],
    free_walls: Array.isArray(raw?.free_walls) ? raw.free_walls.map((w) => Object.assign({}, w)) : [],
    cos_markers: Array.isArray(raw?.cos_markers) ? raw.cos_markers.map((c) => Object.assign({}, c)) : [],
    corner_diags: Array.isArray(raw?.corner_diags) ? raw.corner_diags.map((d) => Object.assign({}, d)) : [],
    floor_plan: raw?.floor_plan ? Object.assign(emptyFloorPlan(), raw.floor_plan) : emptyFloorPlan()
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

/** @param {any} raw */
export function migrateAndValidateDoc(raw) {
  if (!raw || typeof raw !== 'object') {
    return envelope(false, null, { code: 'ERR_SCHEMA_INVALID', message: 'Dữ liệu không phải đối tượng JSON hợp lệ' });
  }
  const ver = String(raw.schema_version || BACKWARD_COMPAT_SCHEMA);
  if (ver !== SCHEMA_VERSION && ver !== BACKWARD_COMPAT_SCHEMA) {
    return envelope(false, null, {
      code: 'ERR_SCHEMA_VERSION',
      message: `Phiên bản schema không được hỗ trợ: ${ver}`,
      field: 'schema_version',
      details: { expected: [BACKWARD_COMPAT_SCHEMA, SCHEMA_VERSION], actual: ver }
    });
  }

  let rooms = [];
  if (Array.isArray(raw.rooms) && raw.rooms.length > 0) {
    rooms = raw.rooms.map((r, i) => normalizeRoom(r, i));
  } else if (Array.isArray(raw.wall_sides) && raw.wall_sides.length >= 3) {
    rooms = [normalizeRoom({
      id: 'R1',
      name: raw.project?.name || 'Phòng 1',
      note: raw.project?.note || '',
      shell_id: raw.shell_id || 'SH_01',
      anchor_wall: raw.anchor_wall || raw.wall_sides[0]?.name || 'A',
      wall_sides: raw.wall_sides,
      columns_free: raw.columns_free,
      free_walls: raw.free_walls,
      cos_markers: raw.cos_markers,
      corner_diags: Array.isArray(raw.corner_diags) ? raw.corner_diags : [],
      floor_plan: raw.floor_plan
    }, 0)];
  } else {
    return envelope(false, null, {
      code: 'ERR_SCHEMA_EMPTY',
      message: 'File không chứa danh sách phòng hoặc cạnh tường (wall_sides)',
      field: 'rooms'
    });
  }

  const activeExists = rooms.some((r) => r.id === raw.active_room_id);
  const active_room_id = activeExists ? String(raw.active_room_id) : rooms[0].id;
  const now = new Date().toISOString();

  return envelope(true, {
    schema_version: SCHEMA_VERSION,
    unit: 'mm',
    measure_ref: 'inside',
    coord_system: 'screen_y_down_inside_face',
    active_room_id,
    project: {
      name: String(raw.project?.name || 'Công trình mới'),
      address: String(raw.project?.address || ''),
      surveyor: String(raw.project?.surveyor || ''),
      note: String(raw.project?.note || ''),
      created_at: String(raw.project?.created_at || now),
      updated_at: String(raw.project?.updated_at || now)
    },
    rooms
  }, null);
}

/** @param {any} doc */
export function getActiveRoom(doc) {
  if (!doc || !Array.isArray(doc.rooms) || doc.rooms.length === 0) return null;
  return doc.rooms.find((r) => r.id === doc.active_room_id) || doc.rooms[0];
}
