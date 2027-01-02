export const OVERLAY_MODULE_TYPES = new Set(['socket', 'switch', 'beam', 'curtain_box', 'plumbing', 'ac_unit']);
export const MEP_TYPES = new Set(['socket', 'switch', 'plumbing', 'ac_unit']);

export function clampIntMm(val, min = 0, max = 100000, fallback = null) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.round(Math.max(min, Math.min(max, n)));
}

export function getModuleSpanMm(m) {
  if (!m || typeof m !== 'object') return 0;
  switch (m.type) {
    case 'wall':
    case 'door':
    case 'window':
    case 'wall_step':
      return Math.max(0, Math.round(Number(m.width_mm) || 0));
    case 'col_single':
      return Math.max(0, Math.round(Number(m.r1_mm) || 0));
    case 'col_pair':
      return Math.max(0, Math.round(Number(m.r1_mm) || 0))
        + Math.max(0, Math.round(Number(m.gap_mm) || 0))
        + Math.max(0, Math.round(Number(m.r2_mm) || 0));
    case 'combo_004':
      return Math.max(0, Math.round(Number(m.r1_mm) || 0))
        + Math.max(0, Math.round(Number(m.win_w_mm) || 0))
        + Math.max(0, Math.round(Number(m.r2_mm) || 0))
        + Math.max(0, Math.round(Number(m.door_w_mm) || 0))
        + Math.max(0, Math.round(Number(m.r3_mm) || 0));
    case 'combo_005':
      return Math.max(0, Math.round(Number(m.r1_mm) || 0))
        + Math.max(0, Math.round(Number(m.win_w_mm) || 0))
        + Math.max(0, Math.round(Number(m.door_w_mm) || 0))
        + Math.max(0, Math.round(Number(m.r3_mm) || 0));
    case 'combo_006':
    case 'combo_007':
      return Math.max(0, Math.round(Number(m.r1_mm) || 0))
        + Math.max(0, Math.round(Number(m.door_w_mm) || 0))
        + Math.max(0, Math.round(Number(m.r2_mm) || 0));
    default:
      return 0;
  }
}

export function expandModuleToPrimitives(m, sideCos = 2800) {
  if (!m || OVERLAY_MODULE_TYPES.has(m.type)) return [];
  if (m.type === 'col_pair') {
    const r1 = Math.max(0, Math.round(Number(m.r1_mm) || 0));
    const gap = Math.max(0, Math.round(Number(m.gap_mm) || 0));
    const r2 = Math.max(0, Math.round(Number(m.r2_mm) || 0));
    const out = [];
    if (r1 > 0) out.push({ id: `${m.id}a`, parentModId: m.id, editField: 'r1_mm', type: 'col_single', r1_mm: r1, r2_mm: r1, r3_mm: r1, cos_mm: m.cos_mm || sideCos });
    if (gap > 0) out.push({ id: `${m.id}g`, parentModId: m.id, editField: 'gap_mm', type: 'wall', width_mm: gap, cos_mm: m.cos_mm || sideCos });
    if (r2 > 0) out.push({ id: `${m.id}b`, parentModId: m.id, editField: 'r2_mm', type: 'col_single', r1_mm: r2, r2_mm: r2, r3_mm: r2, cos_mm: m.cos_mm || sideCos });
    return out;
  }
  if (m.type === 'combo_004' || m.type === 'combo_005') {
    const out = [];
    const r1 = Math.max(0, Math.round(Number(m.r1_mm) || 0));
    const ww = Math.max(0, Math.round(Number(m.win_w_mm) || 0));
    const r2 = m.type === 'combo_004' ? Math.max(0, Math.round(Number(m.r2_mm) || 0)) : 0;
    const dw = Math.max(0, Math.round(Number(m.door_w_mm) || 0));
    const r3 = Math.max(0, Math.round(Number(m.r3_mm) || 0));
    if (r1 > 0) out.push({ id: `${m.id}_r1`, parentModId: m.id, editField: 'r1_mm', type: 'wall', width_mm: r1, cos_mm: sideCos });
    if (ww > 0) out.push({ id: `${m.id}w`, parentModId: m.id, editField: 'win_w_mm', type: 'window', width_mm: ww, c1_mm: Number(m.win_c1_mm) || 900, c2_mm: Number(m.win_c2_mm) || 1400 });
    if (r2 > 0) out.push({ id: `${m.id}_r2`, parentModId: m.id, editField: 'r2_mm', type: 'wall', width_mm: r2, cos_mm: sideCos });
    if (dw > 0) out.push({ id: `${m.id}d`, parentModId: m.id, editField: 'door_w_mm', type: 'door', width_mm: dw, c1_mm: Number(m.door_h_mm) || 2200, swing_mode: m.swing_mode || 'left', swing_dir: m.swing_dir || 'in' });
    if (r3 > 0) out.push({ id: `${m.id}_r3`, parentModId: m.id, editField: 'r3_mm', type: 'wall', width_mm: r3, cos_mm: sideCos });
    return out;
  }
  if (m.type === 'combo_006' || m.type === 'combo_007') {
    const out = [];
    const r1 = Math.max(0, Math.round(Number(m.r1_mm) || 0));
    const dw = Math.max(0, Math.round(Number(m.door_w_mm) || 0));
    const r2 = Math.max(0, Math.round(Number(m.r2_mm) || 0));
    if (r1 > 0) out.push({ id: `${m.id}_r1`, parentModId: m.id, editField: 'r1_mm', type: 'wall', width_mm: r1, cos_mm: sideCos });
    if (dw > 0) out.push({ id: `${m.id}d`, parentModId: m.id, editField: 'door_w_mm', type: 'door', width_mm: dw, c1_mm: Number(m.door_h_mm) || 2200, swing_mode: m.swing_mode || (m.type === 'combo_007' ? 'right' : 'left'), swing_dir: m.swing_dir || 'in' });
    if (r2 > 0) out.push({ id: `${m.id}_r2`, parentModId: m.id, editField: 'r2_mm', type: 'wall', width_mm: r2, cos_mm: sideCos });
    return out;
  }
  return getModuleSpanMm(m) > 0 ? [m] : [];
}
