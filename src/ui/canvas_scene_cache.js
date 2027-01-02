import { compileRoom } from '../logic/compiler.js';
import { compileRoomCached } from '../logic/compile_cache.js';
import { validateRoomInvariants } from '../logic/invariants.js';
import { expandModuleToPrimitives } from '../logic/module_registry.js';

/**
 * Memoizes compiled geometry, topology, invariants, dimQueue, and CanvasPattern hatch
 * keyed strictly by (room.id, roomRevision) -> 0ms compile on pan/zoom/hover.
 */
export class CanvasSceneCache {
  constructor() {
    this.key = null;
    this.data = null;
    this._hatchPattern = null;
  }

  invalidate() {
    this.key = null;
    this.data = null;
  }

  get(room, rev) {
    if (!room) return null;
    const nextKey = `${room.id}:${rev}:${room.wall_sides?.length || 0}`;
    if (this.key === nextKey && this.data) return this.data;

    const res = compileRoomCached(room, compileRoom);
    const errs = validateRoomInvariants(room, { compiled: res });
    const errSides = new Set(errs.map((e) => (/Side\s+([A-Z]+)/.exec(e.repro_step || '') || [])[1]).filter(Boolean));
    const dimQueue = buildComprehensiveDimQueue(room);
    this.key = nextKey;
    this.data = { res, errs, errSides, dimQueue };
    return this.data;
  }

  getHatchPattern(ctx) {
    if (this._hatchPattern) return this._hatchPattern;
    if (typeof document === 'undefined') return null;
    const tile = document.createElement('canvas');
    tile.width = 8;
    tile.height = 8;
    const tctx = tile.getContext('2d');
    tctx.fillStyle = '#0f172a';
    tctx.fillRect(0, 0, 8, 8);
    tctx.strokeStyle = '#64748b';
    tctx.lineWidth = 1.1;
    tctx.beginPath();
    tctx.moveTo(0, 8); tctx.lineTo(8, 0);
    tctx.moveTo(-4, 4); tctx.lineTo(4, -4);
    tctx.moveTo(4, 12); tctx.lineTo(12, 4);
    tctx.stroke();
    this._hatchPattern = ctx.createPattern(tile, 'repeat');
    return this._hatchPattern;
  }
}

export function buildComprehensiveDimQueue(room) {
  const q = [];
  if (!room) return q;
  for (const s of room.wall_sides || []) {
    for (const rawMod of s.modules || []) {
      for (const m of expandModuleToPrimitives(rawMod, s.cos_mm)) {
        const modId = m.parentModId || m.id;
        const wField = m.editField || 'width_mm';
        if (m.type === 'wall') {
          q.push({ sideId: s.id, sideName: s.name, modId, type: 'wall', field: wField, presetKey: 'width_mm', label: 'Tường', value: m.width_mm, hlKey: `wall:${modId}:${wField}` });
        } else if (m.type === 'door') {
          q.push({ sideId: s.id, sideName: s.name, modId, type: 'door', field: wField, presetKey: 'door_w', label: 'Rộng cửa đi', value: m.width_mm, hlKey: `door:${modId}:${wField}` });
          if (!m.parentModId) q.push({ sideId: s.id, sideName: s.name, modId, type: 'door', field: 'c1_mm', presetKey: 'door_h', label: 'Cao cửa đi C', value: m.c1_mm || 2200, hlKey: `door:${modId}:c1_mm` });
        } else if (m.type === 'window') {
          q.push({ sideId: s.id, sideName: s.name, modId, type: 'window', field: wField, presetKey: 'win_w', label: 'Rộng cửa sổ', value: m.width_mm, hlKey: `window:${modId}:${wField}` });
          if (!m.parentModId) {
            q.push({ sideId: s.id, sideName: s.name, modId, type: 'window', field: 'c1_mm', presetKey: 'win_c1', label: 'Bệ cửa sổ C1', value: m.c1_mm || 900, hlKey: `window:${modId}:c1_mm` });
            q.push({ sideId: s.id, sideName: s.name, modId, type: 'window', field: 'c2_mm', presetKey: 'win_c2', label: 'Cao cửa sổ C2', value: m.c2_mm || 1400, hlKey: `window:${modId}:c2_mm` });
          }
        } else if (m.type === 'wall_step') {
          q.push({ sideId: s.id, sideName: s.name, modId, type: 'wall_step', field: wField, presetKey: 'step_w', label: 'Giật dài', value: m.width_mm, hlKey: `wall_step:${modId}:${wField}` });
          q.push({ sideId: s.id, sideName: s.name, modId, type: 'wall_step', field: 'depth_mm', presetKey: 'depth_mm', label: 'Giật sâu', value: m.depth_mm, hlKey: `wall_step:${modId}:depth_mm` });
        } else if (m.type === 'col_single') {
          q.push({ sideId: s.id, sideName: s.name, modId, type: 'col_single', field: m.editField || 'r1_mm', presetKey: 'r1_mm', label: 'Cột R1', value: m.r1_mm, hlKey: `col_single:${modId}:${m.editField || 'r1_mm'}` });
          if (!m.parentModId) {
            q.push({ sideId: s.id, sideName: s.name, modId, type: 'col_single', field: 'r2_mm', presetKey: 'r2_mm', label: 'Cột R2', value: m.r2_mm, hlKey: `col_single:${modId}:r2_mm` });
            q.push({ sideId: s.id, sideName: s.name, modId, type: 'col_single', field: 'r3_mm', presetKey: 'r3_mm', label: 'Cột R3', value: m.r3_mm ?? m.r2_mm, hlKey: `col_single:${modId}:r3_mm` });
          }
        }
      }
      if (rawMod.type === 'curtain_box') {
        q.push({ sideId: s.id, sideName: s.name, modId: rawMod.id, type: 'curtain_box', field: 'width_mm', presetKey: 'curtain_w', label: 'Rộng rèm X', value: rawMod.width_mm || 200, hlKey: `curtain:${rawMod.id}:width_mm` });
      } else if (rawMod.type === 'beam') {
        q.push({ sideId: s.id, sideName: s.name, modId: rawMod.id, type: 'beam', field: 'width_mm', presetKey: 'beam_w', label: 'Rộng dầm', value: rawMod.width_mm || 220, hlKey: `beam:${rawMod.id}:width_mm` });
        q.push({ sideId: s.id, sideName: s.name, modId: rawMod.id, type: 'beam', field: 'bottom_height_mm', presetKey: 'beam_h', label: 'Đáy dầm', value: rawMod.bottom_height_mm || 2400, hlKey: `beam:${rawMod.id}:bottom_height_mm` });
      }
    }
  }
  for (const fc of room.columns_free || []) {
    q.push({ special: 'col_free', colId: fc.id, sideName: fc.kind === 'corner' ? 'Cột góc' : 'Cột giữa', field: 'r1_mm', presetKey: 'r1_mm', label: 'Cột R1', value: fc.r1_mm || 220, hlKey: `col:${fc.id}:r1_mm` });
    q.push({ special: 'col_free', colId: fc.id, sideName: fc.kind === 'corner' ? 'Cột góc' : 'Cột giữa', field: 'r2_mm', presetKey: 'r2_mm', label: 'Cột R2', value: fc.r2_mm || 220, hlKey: `col:${fc.id}:r2_mm` });
  }
  q.push({ special: 'room_cos', sideName: 'Trần', field: 'cos_mm', presetKey: 'cos_mm', label: 'Cao độ trần (Cos)', value: room.default_cos_mm || 2800, hlKey: 'room:cos:default_cos_mm' });
  for (const cd of room.corner_diags || []) {
    q.push({ special: 'corner_diag', diagId: cd.id, sideName: (cd.edges || []).join('-'), field: 'diag_mm', presetKey: 'width_mm', label: 'Đường chéo 1m×1m', value: cd.diag_mm || 1414, hlKey: `corner_diag:${cd.id}:diag_mm` });
  }
  return q;
}
