export const RAPID_PRESETS_MM = {
  door_w: [750, 810, 900, 1000],
  door_h: [2100, 2200, 2400],
  win_w: [800, 1200, 1500, 1800],
  win_c1: [800, 900, 1000],
  win_c2: [1200, 1400, 1600],
  cos: [2600, 2700, 2800, 3000, 3200],
  col: [200, 220, 250, 300],
  step_w: [400, 600, 900, 1200],
  step_d: [50, 100, 120, 150, 200]
};

export const MATRIX_TOOLS = [
  { id: 'col', label: 'Cột', short: 'C', key: '1', hint: 'Cột lồi / cột góc (220×220)' },
  { id: 'door', label: 'Cửa đi', short: 'Đi', key: '2', hint: 'Cửa đi (900×2200)' },
  { id: 'win', label: 'Cửa sổ', short: 'Sổ', key: '3', hint: 'Cửa sổ (1200×1400)' },
  { id: 'wall_step', label: 'Giật cấp', short: 'G', key: '4', hint: 'Tường giật cấp (mặc định 50mm)' },
  { id: 'curtain', label: 'Khe rèm', short: 'R', key: '5', hint: 'Khe rèm (200×150)' },
  { id: 'beam', label: 'Dầm', short: 'D', key: '6', hint: 'Dầm trần (220×2400)' },
  { id: 'erase', label: 'Xóa', short: '✕', key: '7', hint: 'Xóa phần tử trên nút' }
];

export const MODULE_CATALOG = [
  { type: 'wall', label: 'Tường đặc', short: 'Tường', cat: 'arch', svg: '<rect x="4" y="10" width="38" height="8" fill="#cbd5e1" stroke="#334155" stroke-width="1.5"/>' },
  { type: 'free_wall', label: 'Tường rời', short: 'Tường rời', cat: 'arch', svg: '<line x1="6" y1="22" x2="38" y2="6" stroke="#14b8a6" stroke-width="4" stroke-linecap="round"/><circle cx="6" cy="22" r="3" fill="#f59e0b"/><circle cx="38" cy="6" r="3" fill="#f59e0b"/>' },
  { type: 'door', label: 'Cửa đi', short: 'Cửa đi', cat: 'arch', svg: '<rect x="4" y="10" width="9" height="8" fill="#94a3b8"/><rect x="13" y="10" width="20" height="8" fill="#fef3c7" stroke="#d97706" stroke-width="1.5"/><path d="M13 18 L13 26 A8 8 0 0 0 21 18" fill="none" stroke="#d97706" stroke-width="1.2"/><rect x="33" y="10" width="9" height="8" fill="#94a3b8"/>' },
  { type: 'window', label: 'Cửa sổ', short: 'Cửa sổ', cat: 'arch', svg: '<rect x="4" y="10" width="9" height="8" fill="#94a3b8"/><rect x="13" y="10" width="20" height="8" fill="#e0f2fe" stroke="#0284c7" stroke-width="1.5"/><line x1="13" y1="14" x2="33" y2="14" stroke="#0284c7" stroke-width="1.3"/><rect x="33" y="10" width="9" height="8" fill="#94a3b8"/>' },
  { type: 'wall_step', label: 'Giật cấp', short: 'Giật cấp', cat: 'arch', svg: '<path d="M4 18 H15 V9 H31 V18 H42" fill="#e2e8f0" stroke="#0f766e" stroke-width="2"/>' },
  { type: 'col_single', label: 'Cột đơn (002)', short: 'Cột', cat: 'struct', svg: '<rect x="16" y="4" width="14" height="20" fill="#334155" stroke="#f59e0b" stroke-width="1.6"/>' },
  { type: 'col_pair', label: '2 Cột biên (001)', short: '2 Cột', cat: 'struct', svg: '<rect x="4" y="5" width="9" height="18" fill="#334155" stroke="#f59e0b" stroke-width="1.4"/><line x1="13" y1="14" x2="33" y2="14" stroke="#94a3b8" stroke-dasharray="2 2"/><rect x="33" y="5" width="9" height="18" fill="#334155" stroke="#f59e0b" stroke-width="1.4"/>' },
  { type: 'beam', label: 'Dầm trần', short: 'Dầm', cat: 'struct', svg: '<rect x="4" y="8" width="38" height="12" fill="#e0e7ff" stroke="#4338ca" stroke-width="1.5" stroke-dasharray="4 2"/>' },
  { type: 'curtain_box', label: 'Khe rèm', short: 'Khe rèm', cat: 'struct', svg: '<rect x="4" y="6" width="38" height="9" fill="#ccfbf1" stroke="#0f766e" stroke-width="1.5"/>' },
  { type: 'combo_004', label: 'Sổ+Đi cách (004)', short: '004', cat: 'arch', svg: '<rect x="2" y="5" width="42" height="18" fill="#cbd5e1"/><rect x="7" y="9" width="13" height="8" fill="#e0f2fe" stroke="#0284c7" stroke-width="1.2"/><rect x="25" y="7" width="13" height="16" fill="#fef3c7" stroke="#d97706" stroke-width="1.2"/>' },
  { type: 'combo_005', label: 'Sổ+Đi sát (005)', short: '005', cat: 'arch', svg: '<rect x="2" y="5" width="42" height="18" fill="#cbd5e1"/><rect x="9" y="9" width="14" height="8" fill="#e0f2fe" stroke="#0284c7" stroke-width="1.2"/><rect x="23" y="7" width="13" height="16" fill="#fef3c7" stroke="#d97706" stroke-width="1.2"/>' },
  { type: 'combo_006', label: 'Đi trái (006)', short: '006', cat: 'arch', svg: '<rect x="2" y="5" width="42" height="18" fill="#cbd5e1"/><rect x="7" y="7" width="12" height="16" fill="#fef3c7" stroke="#d97706" stroke-width="1.2"/>' },
  { type: 'combo_007', label: 'Đi phải (007)', short: '007', cat: 'arch', svg: '<rect x="2" y="5" width="42" height="18" fill="#cbd5e1"/><rect x="27" y="7" width="12" height="16" fill="#fef3c7" stroke="#d97706" stroke-width="1.2"/>' },
  { type: 'socket', label: 'Ổ cắm (003)', short: 'Ổ cắm', cat: 'mep', svg: '<rect x="11" y="6" width="24" height="16" rx="3" fill="#ede9fe" stroke="#7c3aed" stroke-width="1.6"/><circle cx="19" cy="14" r="2.2" fill="#7c3aed"/><circle cx="27" cy="14" r="2.2" fill="#7c3aed"/>' },
  { type: 'switch', label: 'Công tắc', short: 'Công tắc', cat: 'mep', svg: '<circle cx="23" cy="14" r="8" fill="#fef3c7" stroke="#d97706" stroke-width="1.6"/><path d="M19 18 L27 10" stroke="#d97706" stroke-width="1.6"/>' },
  { type: 'plumbing', label: 'Ống nước', short: 'Ống nước', cat: 'mep', svg: '<circle cx="23" cy="14" r="8" fill="#dbeafe" stroke="#2563eb" stroke-width="1.6"/>' },
  { type: 'ac_unit', label: 'Điều hòa', short: 'Điều hòa', cat: 'mep', svg: '<rect x="6" y="7" width="34" height="13" rx="3" fill="#e0f2fe" stroke="#0369a1" stroke-width="1.6"/>' }
];

export const CAT_MAP = Object.fromEntries(MODULE_CATALOG.map((item) => [item.type, item]));
export const OVERLAY_TYPES = new Set(['socket', 'switch', 'beam', 'curtain_box', 'plumbing', 'ac_unit']);

export const SERVICE_PARTNERS = [
  { id: 'design', title: 'Tư vấn thiết kế', desc: 'Gửi file .json lên phương án 3D & công năng.' },
  { id: 'cnc', title: 'Gia công CNC & Lắp đặt', desc: 'Kết nối xưởng CNC gần khu vực báo giá chuẩn mm.' },
  { id: 'hardware', title: 'Phụ kiện & Vật tư', desc: 'Bản lề, ray trượt, đèn LED & vật tư tiêu hao.' }
];
