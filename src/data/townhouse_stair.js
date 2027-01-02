import { normalizeRoom, createModule, DEFAULT_COS_MM, DEFAULT_WALL_THICK_MM } from '../state/schema.js';
import { normalizeStairLanding } from './townhouse_stair_helpers.js';

export {
  TOWNHOUSE_STAIR_SPEC,
  STAIR_LANDING_NUM_KEYS,
  createDefaultStairLanding,
  normalizeStairLanding,
  computeUnderLandingClear,
  computeLandingSpanSum,
  computeTownhouseChecks
} from './townhouse_stair_helpers.js';
export { MS_PHUONG_T1_STAIR, MS_PHUONG_T1_META } from './townhouse_ms_phuong.js';

/**
 * Build a valid closed 12-wall T1 Nhà phố polygon (`S1`..`S12`, names `A`..`L`,
 * zero `wall_step`) whose top wall forms 2 protruding vertical stair flights
 * (`Vế trái`, `Vế phải`) and 1 shallower middle landing (`Chiếu nghỉ`).
 * Unmeasured dimensions remain unconfirmed in `confirmed_dims` so surveyors
 * can verify and fill them directly on the floorplan canvas.
 * @param {any} stairData
 * @param {{ id?: string, name?: string }} [opts]
 */
export function buildTownhouseT1Room(stairData, opts = {}) {
  const s = normalizeStairLanding(stairData);
  const pos = (v) => (Number.isFinite(v) && v > 0 ? Math.round(v) : null);

  const rawLen = pos(s.plan_total_right_mm) || pos(s.plan_total_left_mm);
  const rawWid = pos(s.plan_front_w_mm) || pos(s.plan_back_w_mm);
  const length = rawLen || 15000;
  const width = rawWid || 3425;

  const rawCosMid = pos(s.cos_mid_mm);
  const rawCosFront = pos(s.cos_front_mm);
  const rawCosBack = pos(s.cos_back_mm);
  const defaultCos = rawCosMid || rawCosFront || rawCosBack || 3180 || DEFAULT_COS_MM;
  const hasAnyCos = Boolean(rawCosMid || rawCosFront || rawCosBack);

  // U-shaped staircase (2 protruding vertical flights + shallower middle landing)
  const rawFlightL = pos(s.plan_flight_l_mm) || pos(s.flight_left_w_mm);
  const rawFlightR = pos(s.plan_flight_r_mm) || pos(s.flight_right_w_mm);
  const rawVoid = pos(s.plan_void_mm) || pos(s.void_w_mm);
  const rawPlanW = pos(s.plan_width_mm) || pos(s.landing_width_mm);
  const rawFlightDepth = pos(s.plan_stair_void_depth_mm);
  const rawLandingDepth = pos(s.plan_landing_d_mm) || pos(s.landing_depth_mm);

  let flightL = Math.max(500, rawFlightL || 1000);
  let flightR = Math.max(500, rawFlightR || flightL);
  let voidW = Math.max(
    300,
    rawVoid || (rawPlanW && rawPlanW > flightL + flightR + 200 ? rawPlanW - flightL - flightR : 1200)
  );

  const maxStairW = Math.max(1200, length - 1200);
  if (flightL + voidW + flightR > maxStairW) {
    const scale = maxStairW / (flightL + voidW + flightR);
    flightL = Math.max(300, Math.round(flightL * scale));
    flightR = Math.max(300, Math.round(flightR * scale));
    voidW = Math.max(300, maxStairW - flightL - flightR);
  }
  const stairTotalW = flightL + voidW + flightR;

  const flightDepth = Math.min(Math.max(900, rawFlightDepth || 2000), Math.max(900, width - 900));
  const landingDepth = Math.min(Math.max(400, rawLandingDepth || 957), Math.max(400, flightDepth - 350));
  const innerDrop = flightDepth - landingDepth;

  const baseLeftA = Math.max(400, Math.round((length - stairTotalW) * 0.40));
  let leftA = s.flipped ? Math.max(400, length - baseLeftA - stairTotalW) : baseLeftA;
  if (length - leftA - stairTotalW < 400) leftA = Math.max(400, length - stairTotalW - 400);
  const rightA = length - leftA - stairTotalW;

  // 12 straight/door walls (zero wall_step)
  const modA = createModule('wall', defaultCos, { width_mm: leftA });
  const modB = createModule('wall', defaultCos, { width_mm: flightDepth });
  const modC = createModule('wall', defaultCos, { width_mm: flightL });
  const modD = createModule('wall', defaultCos, { width_mm: innerDrop });
  const modE = createModule('wall', defaultCos, { width_mm: voidW });
  const modF = createModule('wall', defaultCos, { width_mm: innerDrop });
  const modG = createModule('wall', defaultCos, { width_mm: flightR });
  const modH = createModule('wall', defaultCos, { width_mm: flightDepth });
  const modI = createModule('wall', defaultCos, { width_mm: rightA });

  // S10 (J, 90°): right back wall + back double door + wall
  const backDoorW = Math.min(2495, Math.max(900, Math.round(width * 0.55)));
  const backTop = Math.max(300, Math.round((width - backDoorW) / 2));
  const backBot = width - backTop - backDoorW;
  const modJT = createModule('wall', defaultCos, { width_mm: backTop });
  const modJD = createModule('door', defaultCos, { width_mm: backDoorW, c1_mm: 2200, swing_mode: 'double', swing_dir: 'in' });
  const modJB = createModule('wall', defaultCos, { width_mm: backBot });

  // S11 (K, 180°): bottom straight wall
  const modK = createModule('wall', defaultCos, { width_mm: length });

  // S12 (L, 270°): left front entrance wall + front double door + wall
  const frontDoorW = Math.min(2400, Math.max(900, Math.round(width * 0.6)));
  const frontBot = Math.max(300, Math.round((width - frontDoorW) / 2));
  const frontTop = width - frontBot - frontDoorW;
  const modLB = createModule('wall', defaultCos, { width_mm: frontBot });
  const modLD = createModule('door', defaultCos, { width_mm: frontDoorW, c1_mm: 2400, swing_mode: 'double', swing_dir: 'in' });
  const modLT = createModule('wall', defaultCos, { width_mm: frontTop });

  const cos_markers = [
    { id: 'CM1', label: 'Cos Trước', x: Math.round(leftA * 0.55), y: Math.round(width * 0.30), z_mm: rawCosFront || defaultCos },
    { id: 'CM2', label: 'Cos Giữa',  x: Math.round(leftA + stairTotalW * 0.5), y: Math.round(flightDepth + (width - flightDepth) * 0.52), z_mm: rawCosMid || defaultCos },
    { id: 'CM3', label: 'Cos Sau',   x: Math.round(leftA + stairTotalW + rightA * 0.45), y: Math.round(width * 0.30), z_mm: rawCosBack || defaultCos }
  ];

  /** @type {Record<string, boolean>} */
  const confirmed_dims = {};
  if (rawLen) {
    confirmed_dims['total:S11:target_total_mm'] = true;
    confirmed_dims[`wall:${modK.id}:width_mm`] = true;
  }
  if (rawFlightL) confirmed_dims[`mod:${modC.id}:width_mm`] = true;
  if (rawVoid) confirmed_dims[`mod:${modE.id}:width_mm`] = true;
  if (rawFlightR) confirmed_dims[`mod:${modG.id}:width_mm`] = true;
  if (rawFlightDepth) {
    confirmed_dims[`mod:${modB.id}:width_mm`] = true;
    confirmed_dims[`mod:${modH.id}:width_mm`] = true;
  }
  if (rawCosFront) confirmed_dims['cos_marker:CM1:z_mm'] = true;
  if (rawCosMid) confirmed_dims['cos_marker:CM2:z_mm'] = true;
  if (rawCosBack) confirmed_dims['cos_marker:CM3:z_mm'] = true;

  return normalizeRoom({
    id: opts.id || 'R_T1',
    name: opts.name || 'Tầng 1 — Nhà phố',
    note: s.note || 'Tạo từ Ma trận → Nhà phố (T1). Kiểm tra các kích thước chưa xác nhận.',
    shell_id: 'SH_CUSTOM',
    is_open: false,
    anchor_wall: 'A',
    default_cos_mm: defaultCos,
    cos_confirmed: hasAnyCos,
    confirmed_dims,
    townhouse_stair: s,
    wall_sides: [
      { id: 'S1',  name: 'A', angle_deg: 0,   thickness_mm: DEFAULT_WALL_THICK_MM, cos_mm: defaultCos, target_total_mm: 0, modules: [modA] },
      { id: 'S2',  name: 'B', angle_deg: 90,  thickness_mm: DEFAULT_WALL_THICK_MM, cos_mm: defaultCos, target_total_mm: 0, modules: [modB] },
      { id: 'S3',  name: 'C', angle_deg: 0,   thickness_mm: DEFAULT_WALL_THICK_MM, cos_mm: defaultCos, target_total_mm: 0, modules: [modC] },
      { id: 'S4',  name: 'D', angle_deg: 270, thickness_mm: DEFAULT_WALL_THICK_MM, cos_mm: defaultCos, target_total_mm: 0, modules: [modD] },
      { id: 'S5',  name: 'E', angle_deg: 0,   thickness_mm: DEFAULT_WALL_THICK_MM, cos_mm: defaultCos, target_total_mm: 0, modules: [modE] },
      { id: 'S6',  name: 'F', angle_deg: 90,  thickness_mm: DEFAULT_WALL_THICK_MM, cos_mm: defaultCos, target_total_mm: 0, modules: [modF] },
      { id: 'S7',  name: 'G', angle_deg: 0,   thickness_mm: DEFAULT_WALL_THICK_MM, cos_mm: defaultCos, target_total_mm: 0, modules: [modG] },
      { id: 'S8',  name: 'H', angle_deg: 270, thickness_mm: DEFAULT_WALL_THICK_MM, cos_mm: defaultCos, target_total_mm: 0, modules: [modH] },
      { id: 'S9',  name: 'I', angle_deg: 0,   thickness_mm: DEFAULT_WALL_THICK_MM, cos_mm: defaultCos, target_total_mm: 0, modules: [modI] },
      { id: 'S10', name: 'J', angle_deg: 90,  thickness_mm: DEFAULT_WALL_THICK_MM, cos_mm: defaultCos, target_total_mm: pos(s.plan_back_w_mm) || 0, modules: [modJT, modJD, modJB] },
      { id: 'S11', name: 'K', angle_deg: 180, thickness_mm: DEFAULT_WALL_THICK_MM, cos_mm: defaultCos, target_total_mm: rawLen || 0, modules: [modK] },
      { id: 'S12', name: 'L', angle_deg: 270, thickness_mm: DEFAULT_WALL_THICK_MM, cos_mm: defaultCos, target_total_mm: pos(s.plan_front_w_mm) || 0, modules: [modLB, modLD, modLT] }
    ],
    cos_markers,
    floor_plan: { active_floor: 'T1', room_type: 'living' }
  }, 0);
}
