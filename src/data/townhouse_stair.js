/**
 * Reference geometry for the uploaded townhouse floorplan (axes 1-6, A-B).
 * Only the overall floorplan envelope and staircase (with landing / chiếu nghỉ)
 * are active; the 3 red-crossed zones (left WC, elevator, right WC) are omitted
 * by default and kept only as optional reference overlays.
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
  // Mặt bằng chi tiết chiếu nghỉ
  'landing_width_mm',
  'landing_depth_mm',
  'flight_left_w_mm',
  'void_w_mm',
  'flight_right_w_mm',
  'back_wall_t_mm',
  'col_left_mm',
  'col_right_mm',
  // Mặt đứng & cửa sổ / dầm chiếu nghỉ
  'landing_height_mm',
  'landing_thick_mm',
  'floor_height_mm',
  'beam_bottom_mm',
  'win_w_mm',
  'win_h_mm',
  'win_sill_mm',
  'win_left_mm',
  'win_right_mm'
];

/**
 * Editable landing (chiếu nghỉ) site measurements.
 * Defaults are strictly null / '' (rendered as "___") so unmeasured dimensions
 * are never mistaken for verified site measurements.
 */
export function createDefaultStairLanding() {
  const out = {};
  for (const k of STAIR_LANDING_NUM_KEYS) out[k] = null;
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
  if (
    Number.isFinite(s?.flight_left_w_mm)
    && Number.isFinite(s?.void_w_mm)
    && Number.isFinite(s?.flight_right_w_mm)
  ) {
    return s.flight_left_w_mm + s.void_w_mm + s.flight_right_w_mm;
  }
  return null;
}
