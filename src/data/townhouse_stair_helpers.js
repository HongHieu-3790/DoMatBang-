/**
 * Reference geometry, default schema keys, normalization, and diagnostic checks
 * for the townhouse staircase & under-stair survey model.
 */
export const TOWNHOUSE_STAIR_SPEC = {
  total_len_mm: 16500,
  overhang_left_mm: 900,
  wall_t_mm: 110,
  axes_x: [
    { label: '1', x: 0 },
    { label: '2', x: 4210 },
    { label: '3', x: 5800 },
    { label: '4', x: 8670 },
    { label: '5', x: 10630 },
    { label: '6', x: 16280 }
  ],
  spans_x: [4210, 1590, 2870, 1960, 5650],
  left_clear_w_mm: 3120,
  right_clear_w_mm: 3065,
  left_len_mm: 5000,
  right_len_mm: 4200,
  corridor_left_mm: 1130,
  corridor_right_mm: 1090,
  stair: {
    x_start: 5800,
    width_mm: 2870,
    flight_w_mm: 900,
    void_w_mm: 960,
    landing_depth_mm: 900,
    landing_width_mm: 2870
  },
  excluded_zones: [
    { id: 'wc_left', label: 'WC cũ (bỏ)', x: 4210, y: 110, w: 1590, h: 1970 },
    { id: 'elevator', label: 'Thang máy (bỏ)', x: 8780, y: 110, w: 1700, h: 1750 },
    { id: 'wc_right', label: 'WC cũ (bỏ)', x: 10630, y: 110, w: 1300, h: 1970 }
  ]
};

export const STAIR_LANDING_NUM_KEYS = [
  // Townhouse envelope & cos (nhà phố thực tế)
  'plan_front_w_mm',
  'plan_back_w_mm',
  'plan_total_left_mm',
  'plan_total_right_mm',
  'plan_stair_run_mm',
  'plan_stair_balustrade_mm',
  'cos_back_mm',
  'cos_mid_mm',
  'cos_front_mm',
  'beam_soffit_mm',
  // Plan dims (mặt bằng cầu thang)
  'plan_width_mm',
  'plan_depth_mm',
  'plan_landing_d_mm',
  'plan_flight_l_mm',
  'plan_void_mm',
  'plan_flight_r_mm',
  'plan_stair_void_depth_mm',
  // Elevation A (mặt đứng gầm cầu thang vế chính — ngũ giác vát trái-trên)
  'a_bottom_mm',
  'a_right_mm',
  'a_top_mm',
  'a_slope_mm',
  'a_left_mm',
  'a_mid_mm',
  'a_depth_mm',
  // Elevation A-A real survey details (mép thang máy, giật cấp chân, vách trong, vế phụ)
  'a_elev_edge_dist_mm',
  'a_elev_drop_mm',
  'a_kick_mm',
  'a_inner_h_mm',
  'a_slope2_mm',
  'a_flat2_mm',
  'a_run2_mm',
  // Elevation B (mặt đứng gầm cầu thang vế phụ — ngũ giác vát phải-trên)
  'b_bottom_mm',
  'b_left_mm',
  'b_top_mm',
  'b_slope_mm',
  'b_right_mm',
  'b_mid_mm',
  'b_depth_mm',
  'b_kick_mm',
  'b_soffit_slope_mm',
  // Legacy landing keys kept for backward compatibility
  'landing_width_mm',
  'landing_depth_mm',
  'flight_left_w_mm',
  'void_w_mm',
  'flight_right_w_mm',
  'landing_height_mm',
  'landing_thick_mm'
];

/**
 * Editable townhouse stair & under-stair elevation measurements.
 * Defaults are strictly null / '' (rendered as "___") so unmeasured dimensions
 * are never mistaken for verified site measurements.
 */
export function createDefaultStairLanding() {
  const out = {};
  for (const k of STAIR_LANDING_NUM_KEYS) out[k] = null;
  out.flipped = false;
  out.flipY = false;
  out.rot = 0;
  out.note = '';
  return out;
}

/** @param {any} raw */
export function normalizeStairLanding(raw) {
  const def = createDefaultStairLanding();
  if (!raw || typeof raw !== 'object') return def;
  for (const k of STAIR_LANDING_NUM_KEYS) {
    const v = raw[k];
    def[k] = (v === null || v === undefined || v === '')
      ? null
      : (Number.isFinite(Number(v)) && Number(v) > 0 ? Math.round(Number(v)) : null);
  }
  def.flipped = Boolean(raw.flipped);
  def.flipY = Boolean(raw.flipY);
  def.rot = [0, 90, 180, 270].includes(Number(raw.rot)) ? Number(raw.rot) : 0;
  def.note = typeof raw.note === 'string' ? raw.note : '';
  return def;
}

/** @param {ReturnType<typeof createDefaultStairLanding>} s */
export function computeUnderLandingClear(s) {
  if (Number.isFinite(s?.landing_height_mm) && Number.isFinite(s?.landing_thick_mm)) {
    const val = s.landing_height_mm - s.landing_thick_mm;
    return val > 0 ? val : null;
  }
  return null;
}

/** @param {ReturnType<typeof createDefaultStairLanding>} s */
export function computeLandingSpanSum(s) {
  const l = s?.plan_flight_l_mm ?? s?.flight_left_w_mm;
  const v = s?.plan_void_mm ?? s?.void_w_mm;
  const r = s?.plan_flight_r_mm ?? s?.flight_right_w_mm;
  if (Number.isFinite(l) && Number.isFinite(v) && Number.isFinite(r)) return l + v + r;
  return null;
}

/**
 * Pure diagnostic checks for real-world townhouse survey measurements.
 * Non-breaking: unmeasured (null) dimensions are skipped cleanly.
 * @param {ReturnType<typeof createDefaultStairLanding>} s
 */
export function computeTownhouseChecks(s) {
  const num = (v) => (Number.isFinite(v) && v > 0 ? v : null);
  const warnings = [];

  const frontW = num(s?.plan_front_w_mm);
  const backW = num(s?.plan_back_w_mm);
  const widthDiffMm = (frontW !== null && backW !== null) ? (frontW - backW) : null;
  if (widthDiffMm !== null && widthDiffMm !== 0) {
    warnings.push(`Lệch rộng trước–sau: ${widthDiffMm > 0 ? '+' : ''}${widthDiffMm} mm`);
  }

  const totalL = num(s?.plan_total_left_mm);
  const totalR = num(s?.plan_total_right_mm);
  const lengthDiffMm = (totalL !== null && totalR !== null) ? (totalL - totalR) : null;
  if (lengthDiffMm !== null && lengthDiffMm !== 0) {
    warnings.push(`Lệch dài trái–phải: ${lengthDiffMm > 0 ? '+' : ''}${lengthDiffMm} mm`);
  }

  const cosVals = [num(s?.cos_back_mm), num(s?.cos_mid_mm), num(s?.cos_front_mm)]
    .filter((v) => v !== null);
  let cosDeltaMm = null;
  let cosMinMm = null;
  let cosMaxMm = null;
  if (cosVals.length >= 2) {
    cosMinMm = Math.min(...cosVals);
    cosMaxMm = Math.max(...cosVals);
    cosDeltaMm = cosMaxMm - cosMinMm;
    if (cosDeltaMm > 0) {
      warnings.push(`Chênh Cos trần: ${cosDeltaMm} mm (${cosMinMm}–${cosMaxMm})`);
    }
  }

  const planW = num(s?.plan_width_mm) ?? num(s?.landing_width_mm);
  const spanSumMm = computeLandingSpanSum(s);
  const spanSumDiffMm = (planW !== null && spanSumMm !== null) ? (spanSumMm - planW) : null;
  if (spanSumDiffMm !== null && spanSumDiffMm !== 0) {
    warnings.push(`Lệch tổng nhịp thang: ${spanSumDiffMm > 0 ? '+' : ''}${spanSumDiffMm} mm (tổng ${spanSumMm} / rộng ${planW})`);
  }

  return {
    widthDiffMm,
    lengthDiffMm,
    cosDeltaMm,
    cosMinMm,
    cosMaxMm,
    cosCount: cosVals.length,
    spanSumMm,
    spanSumDiffMm,
    warnings,
    hasMismatch: warnings.length > 0
  };
}
