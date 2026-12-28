import { emptyFloorPlan, normalizeRoom, DEFAULT_COS_MM, DEFAULT_STEP_DEPTH_MM, DEFAULT_WALL_THICK_MM } from '../state/schema.js';
import { angleVector, computePolyFromSides, findSafeInteriorPoint, polygonSignedArea } from './geometry.js';
import { buildInteractiveNodes, calcEffectiveThickness, computeCornerColumnCenter, computeWallPolygons, resolveSideStepDepth } from './wall_nodes.js';
import { buildWallRenderTopology } from './wall_column_topo.js';
import { computeCurtainCrossDims } from './curtain_cross_dim.js';
import { compileSideModules, computeCurtainClearances, formatYaml3D } from './compiler_helpers.js';

/** @param {any} m */
export function modRealLen(m) {
  switch (m.type) {
    case 'wall':
    case 'door':
    case 'window':
    case 'wall_step': return Number(m.width_mm) || 0;
    case 'col_single': return Number(m.r1_mm) || 0;
    case 'col_pair': return (Number(m.r1_mm) || 0) + (Number(m.gap_mm) || 0) + (Number(m.r2_mm) || 0);
    case 'combo_004': return (Number(m.r1_mm) || 0) + (Number(m.win_w_mm) || 0) + (Number(m.r2_mm) || 0) + (Number(m.door_w_mm) || 0) + (Number(m.r3_mm) || 0);
    case 'combo_005': return (Number(m.r1_mm) || 0) + (Number(m.win_w_mm) || 0) + (Number(m.door_w_mm) || 0) + (Number(m.r3_mm) || 0);
    case 'combo_006':
    case 'combo_007': return (Number(m.r1_mm) || 0) + (Number(m.door_w_mm) || 0) + (Number(m.r2_mm) || 0);
    default: return 0;
  }
}

/** @param {any} side */
export function sideRealLen(side) {
  return (side?.modules || []).reduce((acc, m) => acc + modRealLen(m), 0);
}

/** @param {any} room */
export function compileRoom(room) {
  const fp = emptyFloorPlan();
  fp.active_floor = room.floor_plan?.active_floor || 'T1';
  fp.room_type = room.floor_plan?.room_type || 'bedroom';

  let x = 0;
  let y = 0;
  const poly = [[0, 0]];
  const sideSegments = [];

  for (let i = 0; i < room.wall_sides.length; i++) {
    const s = room.wall_sides[i];
    const v = angleVector(s.angle_deg);
    const nx = -v.y;
    const ny = v.x;
    const sx = x;
    const sy = y;
    const len = sideRealLen(s);
    const ex = sx + v.x * len;
    const ey = sy + v.y * len;
    const baseThick = Math.max(50, Number(s.base_thickness_mm) || Number(s.thickness_mm) || DEFAULT_WALL_THICK_MM);
    const maxStep = s.modules.reduce((acc, m) => m.type === 'wall_step' ? Math.max(acc, Number(m.depth_mm) || 0) : acc, 0);
    const effThick = maxStep > 0 ? calcEffectiveThickness(baseThick, maxStep) : (Number(s.thickness_mm) || baseThick);

    fp.walls.push({
      id: s.id, name: s.name, dir: s.dir, angle_deg: s.angle_deg,
      x1: Math.round(sx), y1: Math.round(sy), x2: Math.round(ex), y2: Math.round(ey),
      length_mm: len, base_wall_thickness_mm: baseThick, step_depth_mm: maxStep,
      effective_wall_thickness_mm: effThick, thickness_mm: effThick, cos_mm: s.cos_mm, cos_hidden: Boolean(s.cos_hidden)
    });

    let cursor = 0;
    for (const m of s.modules) {
      const mlen = modRealLen(m);
      const ox = sx + v.x * cursor;
      const oy = sy + v.y * cursor;

      if (m.type === 'door') {
        fp.doors.push({ id: m.id, side: s.name, offset_mm: cursor, width_mm: m.width_mm, c1_mm: m.c1_mm, swing_mode: m.swing_mode || 'left', swing_dir: m.swing_dir === 'out' ? 'out' : 'in', x: Math.round(ox), y: Math.round(oy) });
      } else if (m.type === 'window') {
        fp.windows.push({ id: m.id, side: s.name, offset_mm: cursor, width_mm: m.width_mm, c1_mm: m.c1_mm, c2_mm: m.c2_mm, x: Math.round(ox), y: Math.round(oy) });
      } else if (m.type === 'wall_step') {
        const sd = Number.isFinite(Number(m.depth_mm)) ? Number(m.depth_mm) : DEFAULT_STEP_DEPTH_MM;
        const bt = Math.max(50, Number(s.base_thickness_mm) || DEFAULT_WALL_THICK_MM);
        fp.wall_steps.push({
          id: m.id, side: s.name, offset_mm: cursor, width_mm: Number(m.width_mm) || 600, depth_mm: sd,
          base_wall_thickness_mm: bt, effective_wall_thickness_mm: calcEffectiveThickness(bt, sd),
          cos_mm: Number(m.cos_mm) || s.cos_mm, x: Math.round(ox), y: Math.round(oy)
        });
      } else if (m.type === 'col_single') {
        fp.columns.push({ id: m.id, side: s.name, offset_mm: cursor, r1_mm: m.r1_mm, r2_mm: m.r2_mm, cos_mm: m.cos_mm, x: Math.round(ox), y: Math.round(oy) });
      } else if (m.type === 'col_pair') {
        fp.columns.push({ id: m.id + 'a', side: s.name, offset_mm: cursor, r1_mm: m.r1_mm, r2_mm: m.r1_mm, cos_mm: m.cos_mm, x: Math.round(ox), y: Math.round(oy) });
        const o2 = cursor + (m.r1_mm || 0) + (m.gap_mm || 0);
        fp.columns.push({ id: m.id + 'b', side: s.name, offset_mm: o2, r1_mm: m.r2_mm, r2_mm: m.r2_mm, cos_mm: m.cos_mm, x: Math.round(sx + v.x * o2), y: Math.round(sy + v.y * o2) });
      } else if (m.type === 'beam') {
        fp.beams.push({ id: m.id, side: s.name, width_mm: m.width_mm, bottom_height_mm: m.bottom_height_mm });
      } else if (m.type === 'curtain_box') {
        fp.curtain_boxes.push({ id: m.id, side: s.name, width_mm: m.width_mm, depth_mm: m.depth_mm, offset_left_mm: m.offset_left_mm || 0, offset_right_mm: m.offset_right_mm || 0 });
      } else if (m.type === 'socket') {
        fp.sockets.push({ id: m.id, side: s.name, offset_mm: m.offset_mm, count: m.count, z_mm: m.z_mm });
      } else if (m.type === 'plumbing') {
        fp.plumbing.push({ id: m.id, side: s.name, offset_mm: m.offset_mm, r1_mm: m.r1_mm, r2_mm: m.r2_mm, z_mm: m.z_mm });
      } else if (m.type === 'ac_unit') {
        fp.ac_units.push({ id: m.id, side: s.name, r1_mm: m.r1_mm, r2_mm: m.r2_mm, z_mm: m.z_mm });
      } else if (m.type.startsWith('combo_')) {
        if (m.win_w_mm) fp.windows.push({ id: m.id + 'w', side: s.name, offset_mm: cursor + (m.r1_mm || 0), width_mm: m.win_w_mm, c1_mm: m.win_c1_mm || 900, c2_mm: m.win_c2_mm || 1400 });
        if (m.door_w_mm) {
          const doff = cursor + (m.r1_mm || 0) + (m.win_w_mm || 0) + (m.type === 'combo_004' ? (m.r2_mm || 0) : 0);
          fp.doors.push({ id: m.id + 'd', side: s.name, offset_mm: doff, width_mm: m.door_w_mm, c1_mm: m.door_h_mm || 2200 });
        }
      }
      cursor += mlen;
    }

    sideSegments.push({ id: s.id, name: s.name, sx, sy, ex, ey, vx: v.x, vy: v.y, nx, ny, len });
    x = ex;
    y = ey;
    if (room.is_open || i < room.wall_sides.length - 1) poly.push([x, y]);
  }

  for (const fc of room.columns_free || []) {
    fp.columns.push({ id: fc.id, kind: fc.kind || 'mid', x: Math.round(fc.x), y: Math.round(fc.y), r1_mm: fc.r1_mm || 220, r2_mm: fc.r2_mm || 220, cos_mm: fc.cos_mm || DEFAULT_COS_MM });
  }
  for (const fw of room.free_walls || []) {
    fp.free_walls.push(Object.assign({}, fw));
  }
  fp.curtain_clearances = computeCurtainClearances(room.wall_sides, sideRealLen);
  fp.corner_diags = Array.isArray(room.corner_diags) ? room.corner_diags.slice() : [];

  if (!room.is_open && room.wall_sides.length >= 3) {
    const topo = buildWallRenderTopology(room.wall_sides, room.columns_free);
    fp.curtain_cross_dims = computeCurtainCrossDims(room, topo);
  }
  room.floor_plan = fp;
  const closedErrorMm = room.is_open ? 0 : Math.hypot(x, y);
  const area_m2 = room.is_open ? 0 : Math.abs(polygonSignedArea(poly)) / 1e6;
  return { floor_plan: fp, poly, closureDx: room.is_open ? 0 : x, closureDy: room.is_open ? 0 : y, closedErrorMm, sideSegments, area_m2 };
}

/** @param {{ shell: any, sides: any[], nodes: Record<string, Array<string|null>>, cornerCols?: Record<string, boolean>, stepDepths?: Record<string, number>, anchorWall: string, roomName?: string, roomId?: string, cosMm?: number }} opts */
export function compileMatrixToRoom(opts) {
  const { shell, sides, nodes, cornerCols = {}, stepDepths = {}, anchorWall, roomName = 'Phòng mới', roomId = 'R' + Date.now(), cosMm = DEFAULT_COS_MM } = opts;
  const wall_sides = [];
  const columns_free = [];
  const stepDepthBySide = {};
  for (const s of sides) stepDepthBySide[s.name] = resolveSideStepDepth(nodes, stepDepths, s.name);

  for (let i = 0; i < sides.length; i++) {
    const s = sides[i];
    const row = Array.isArray(nodes[s.name]) ? nodes[s.name] : [null];
    const targetLen = Math.max(300, Math.round(s.length_mm));
    const sd = stepDepthBySide[s.name] || 0;
    const modules = compileSideModules(row, targetLen, cosMm, sd);
    const effThick = calcEffectiveThickness(DEFAULT_WALL_THICK_MM, sd);
    wall_sides.push({
      id: `S${i + 1}`, name: s.name, dir: s.dir, angle_deg: s.angle_deg,
      base_thickness_mm: DEFAULT_WALL_THICK_MM, step_depth_mm: sd, thickness_mm: effThick,
      cos_mm: cosMm, target_total_mm: 0, cos_dx: 0, cos_dy: 0, cos_hidden: false, modules
    });
  }

  const isOpen = Boolean(shell?.open);
  const poly = computePolyFromSides(sides, isOpen);
  const wallPolys = computeWallPolygons(sides, poly.pts, DEFAULT_WALL_THICK_MM, stepDepthBySide, isOpen);
  const { cornerNodes } = buildInteractiveNodes(sides, poly.pts, nodes, 1, isOpen);
  for (const cn of cornerNodes) {
    if (!cornerCols[cn.pairKey]) continue;
    const [cx, cy] = computeCornerColumnCenter(cn, wallPolys, 220);
    columns_free.push({
      id: `CC_${cn.pairKey}`, kind: 'corner', anchor_node_id: cn.id,
      attached_edges: cn.edge_ids.slice(), x: cx, y: cy, r1_mm: 220, r2_mm: 220, cos_mm: cosMm
    });
  }

  const room = normalizeRoom({ id: roomId, name: roomName, shell_id: shell?.id || 'SH_01', is_open: isOpen, cos_confirmed: false, confirmed_dims: {}, anchor_wall: anchorWall || sides[0]?.name || 'A', wall_sides, columns_free }, 0);
  compileRoom(room);
  return room;
}

/** @param {any} room @param {'mid'|'corner'} kind */
export function createSafeFreeColumn(room, kind = 'mid') {
  const res = compileRoom(room);
  const [x, y] = findSafeInteriorPoint(res.poly);
  return { id: 'FC' + Date.now().toString(36), kind, x, y, r1_mm: 220, r2_mm: 220, cos_mm: room.wall_sides[0]?.cos_mm || DEFAULT_COS_MM };
}

/** @param {any} doc @param {any} room @param {{ camera?: string, style?: string }} opts */
export function buildYaml3D(doc, room, opts = {}) {
  return formatYaml3D(doc, room, compileRoom(room), sideRealLen, opts);
}
