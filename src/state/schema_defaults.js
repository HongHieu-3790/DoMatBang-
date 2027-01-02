export function getModuleDefaults(type, cos, defaultStepDepthMm) {
  const table = {
    wall:        { width_mm: 1500, cos_mm: cos },
    door:        { width_mm: 900, c1_mm: 2200, swing_mode: 'left', swing_dir: 'in' },
    window:      { width_mm: 1200, c1_mm: 900, c2_mm: 1400 },
    wall_step:   { width_mm: 600, depth_mm: defaultStepDepthMm, cos_mm: cos },
    col_single:  { r1_mm: 220, r2_mm: 220, r3_mm: 220, cos_mm: cos },
    col_pair:    { r1_mm: 220, gap_mm: 2400, r2_mm: 220, cos_mm: cos },
    socket:      { ref_mode: 'center', z_ref_mode: 'center', anchor: 'left', offset_mm: 900, count: 2, c1_mm: 400, c2_mm: 0, c3_mm: 0, z_mm: 400 },
    switch:      { ref_mode: 'center', z_ref_mode: 'center', anchor: 'left', offset_mm: 200, count: 1, z_mm: 1200 },
    beam:        { width_mm: 220, bottom_height_mm: 2400 },
    curtain_box: { offset_left_mm: 0, offset_right_mm: 0, width_mm: 200, depth_mm: 150 },
    plumbing:    { ref_mode: 'center', z_ref_mode: 'center', anchor: 'left', offset_mm: 600, r1_mm: 500, r2_mm: 700, z_mm: 500 },
    ac_unit:     { ref_mode: 'center', z_ref_mode: 'center', anchor: 'left', r1_mm: 800, r2_mm: 1650, z_mm: 2300 },
    combo_004:   { r1_mm: 400, win_w_mm: 1200, win_c1_mm: 900, win_c2_mm: 1400, r2_mm: 300, door_w_mm: 900, door_h_mm: 2200, r3_mm: 300 },
    combo_005:   { r1_mm: 400, win_w_mm: 1200, win_c1_mm: 900, win_c2_mm: 1400, door_w_mm: 900, door_h_mm: 2200, r3_mm: 300 },
    combo_006:   { r1_mm: 250, door_w_mm: 900, door_h_mm: 2200, r2_mm: 1850 },
    combo_007:   { r1_mm: 1850, door_w_mm: 900, door_h_mm: 2200, r2_mm: 250 }
  };
  return table[type] || { width_mm: 1000, cos_mm: cos };
}

export function buildStarterRoomSpec(createMod, id = 'R1', name = 'Phòng 1') {
  return {
    id,
    name,
    shell_id: 'SH_01',
    anchor_wall: 'A',
    wall_sides: [
      {
        id: 'S1', name: 'A', angle_deg: 0, thickness_mm: 110, cos_mm: 2800,
        modules: [
          createMod('wall', 2800, { width_mm: 1000 }),
          createMod('door', 2800, { width_mm: 900, c1_mm: 2200 }),
          createMod('wall', 2800, { width_mm: 1700 })
        ]
      },
      {
        id: 'S2', name: 'B', angle_deg: 90, thickness_mm: 110, cos_mm: 2800,
        modules: [
          createMod('wall', 2800, { width_mm: 1500 }),
          createMod('window', 2800, { width_mm: 1200, c1_mm: 900, c2_mm: 1400 }),
          createMod('wall', 2800, { width_mm: 1500 })
        ]
      },
      {
        id: 'S3', name: 'C', angle_deg: 180, thickness_mm: 110, cos_mm: 2800,
        modules: [createMod('wall', 2800, { width_mm: 3600 })]
      },
      {
        id: 'S4', name: 'D', angle_deg: 270, thickness_mm: 110, cos_mm: 2800,
        modules: [createMod('wall', 2800, { width_mm: 4200 })]
      }
    ]
  };
}
