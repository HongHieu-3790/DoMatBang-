/**
 * Real-world T1 townhouse survey preset ("Ms phuong t1").
 * Captures multi-level Cos ceiling zones, L-kitchen 620mm zone, elevator edge line,
 * U-stair plan, and under-stair elevation A-A / B measurements directly from survey sheets.
 */
export const MS_PHUONG_T1_STAIR = {
  // Townhouse envelope & multi-zone Cos
  plan_front_w_mm: 3425,
  plan_back_w_mm: 2815,
  plan_total_left_mm: 6300,
  plan_total_right_mm: 15005,
  plan_stair_run_mm: 3560,
  plan_stair_balustrade_mm: 1140,
  cos_back_mm: 3000,
  cos_mid_mm: 3185,
  cos_front_mm: 3175,
  beam_soffit_mm: 2880,
  // Plan dims (cụm cầu thang chữ U)
  plan_width_mm: 2459,
  plan_depth_mm: 3560,
  plan_landing_d_mm: 957,
  plan_flight_l_mm: 1140,
  plan_void_mm: 1200,
  plan_flight_r_mm: 1140,
  plan_stair_void_depth_mm: 2420,
  // Elevation A-A (gầm thang vế chính + mép thang máy)
  a_bottom_mm: 2459,
  a_right_mm: 2445,
  a_top_mm: 695,
  a_slope_mm: 2180,
  a_left_mm: 1159,
  a_mid_mm: 2230,
  a_depth_mm: 957,
  a_elev_edge_dist_mm: 972,
  a_elev_drop_mm: 2230,
  a_kick_mm: 55,
  a_inner_h_mm: 1159,
  a_slope2_mm: 1820,
  a_flat2_mm: 685,
  a_run2_mm: 2100,
  // Elevation B (gầm thang vế phụ)
  b_bottom_mm: 2068,
  b_left_mm: 1163,
  b_top_mm: 668,
  b_slope_mm: 1182,
  b_right_mm: 1163,
  b_mid_mm: 1163,
  b_depth_mm: 957,
  b_kick_mm: 55,
  b_soffit_slope_mm: 1182,
  // Legacy mirrors
  landing_width_mm: 2459,
  landing_depth_mm: 957,
  flight_left_w_mm: 1140,
  void_w_mm: 1200,
  flight_right_w_mm: 1140,
  landing_height_mm: 2445,
  landing_thick_mm: 120,
  flipped: false,
  flipY: false,
  rot: 0,
  note: 'Ms phuong t1 | Cos đa vùng: Bếp 2880, Hậu 3000, Giữa 3185/3180, Trái 3175 | Cửa hậu 2495+210 | Bếp sâu 620, cấp nước 1420, ổ cắm 1740/2100 | Mép thang máy 972 / ↓2230'
};

export const MS_PHUONG_T1_META = {
  id: 'MS_PHUONG_T1',
  name: 'T1 Nhà phố (Ms Phương)',
  total_right_mm: 15005,
  left_upper_mm: 3840,
  left_stair_mm: 2459,
  left_total_mm: 6300,
  back_width_mm: 2815,
  back_door_mm: 2495,
  back_stub_mm: 210,
  front_segments_mm: [322, 3425, 446, 950, 304],
  kitchen_depth_mm: 620,
  kitchen_plumbing_offset_mm: 1420,
  kitchen_socket_y_mm: 1740,
  kitchen_socket_x_mm: 2100,
  cos_zones: [
    { zone: 'kitchen_top', cos_mm: 2880, label: 'Cos: 2880 (Bếp)' },
    { zone: 'back_door', cos_mm: 3000, label: 'Cos: 3000 (Cửa hậu)' },
    { zone: 'mid_right', cos_mm: 3185, label: 'Cos: 3185 (Giữa)' },
    { zone: 'front_right', cos_mm: 3180, label: 'Cos: 3180 (Trước phải)' },
    { zone: 'front_left', cos_mm: 3175, label: 'Cos: 3175 (Trước trái)' }
  ],
  elevator_edge: {
    dist_from_right_mm: 972,
    drop_height_mm: 2230,
    label: 'Mép thang máy'
  }
};
