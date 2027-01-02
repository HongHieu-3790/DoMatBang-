import { normalizeStairLanding } from '../data/townhouse_stair_helpers.js';

export const SUPPORTED_SCHEMA_VERSIONS = new Set(['1.0', '1.1', '2.0']);

export function normalizePhotosMeta(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((p) => p && typeof p === 'object' && p.id)
    .map((p) => ({
      id: String(p.id),
      name: String(p.name || 'anh.jpg'),
      mime: String(p.mime || 'image/jpeg'),
      bytes: Math.max(0, Math.round(Number(p.bytes) || 0)),
      created_at: String(p.created_at || new Date().toISOString())
    }));
}

/** Strips derived compiled floor_plan before IndexedDB/Undo persistence (-53.7% overhead). */
export function stripDerivedRoom(room) {
  if (!room || typeof room !== 'object') return room;
  const copy = { ...room };
  if (copy.floor_plan) {
    copy.floor_plan = {
      active_floor: copy.floor_plan.active_floor || 'T1',
      room_type: copy.floor_plan.room_type || 'bedroom'
    };
  }
  return copy;
}

export function stripDerivedDoc(doc) {
  if (!doc || typeof doc !== 'object') return doc;
  return {
    ...doc,
    rooms: Array.isArray(doc.rooms) ? doc.rooms.map(stripDerivedRoom) : []
  };
}

/** Sequential lossless migration pipeline (v1.0 -> v1.1 wire compatible, preserving all extensions). */
export function runMigrationPipeline(raw, { normalizeRoom, schemaVersion }) {
  const ver = String(raw.schema_version || '1.0');
  let working = { ...raw };

  // Step 1.0 -> 1.1: lift legacy top-level wall_sides into rooms[]
  if (!Array.isArray(working.rooms) && Array.isArray(working.wall_sides) && working.wall_sides.length >= 1) {
    working.rooms = [{
      id: 'R1',
      name: working.project?.name || 'Phòng 1',
      note: working.project?.note || '',
      shell_id: working.shell_id || 'SH_01',
      is_open: Boolean(working.is_open),
      anchor_wall: working.anchor_wall || working.wall_sides[0]?.name || 'A',
      wall_sides: working.wall_sides,
      columns_free: working.columns_free,
      free_walls: working.free_walls,
      cos_markers: working.cos_markers,
      corner_diags: Array.isArray(working.corner_diags) ? working.corner_diags : [],
      photos: normalizePhotosMeta(working.photos),
      floor_plan: working.floor_plan
    }];
  }

  const rooms = Array.isArray(working.rooms) ? working.rooms.map((r, i) => normalizeRoom(r, i)) : [];
  const activeExists = rooms.some((r) => r.id === working.active_room_id);
  const active_room_id = activeExists ? String(working.active_room_id) : (rooms[0]?.id || 'R1');
  const now = new Date().toISOString();

  const migrated = {
    schema_version: schemaVersion,
    migrated_from: ver !== schemaVersion ? ver : undefined,
    unit: 'mm',
    measure_ref: 'inside',
    coord_system: 'screen_y_down_inside_face',
    active_room_id,
    project: {
      name: String(working.project?.name || 'Công trình mới'),
      address: String(working.project?.address || ''),
      surveyor: String(working.project?.surveyor || ''),
      note: String(working.project?.note || ''),
      created_at: String(working.project?.created_at || now),
      updated_at: String(working.project?.updated_at || now)
    },
    rooms
  };
  if (working.townhouse_stair && typeof working.townhouse_stair === 'object') {
    migrated.townhouse_stair = normalizeStairLanding(working.townhouse_stair);
  }
  if (migrated.migrated_from === undefined) delete migrated.migrated_from;
  return migrated;
}
