import { CANONICAL_SHELLS_10, renderShellThumbSvg } from './shells_10.js';

export const OPEN_SHELLS_3 = [
  {
    id: 'SH_I',
    name_vi: 'Đường thẳng (I)',
    edges: 1,
    ortho: true,
    open: true,
    use_case: 'Tường phẳng / Bếp thẳng / Tủ áo',
    poly_mm: [[0, 0], [3600, 0]]
  },
  {
    id: 'SH_L',
    name_vi: 'Chữ L (mở)',
    edges: 2,
    ortho: true,
    open: true,
    use_case: 'Bếp góc L / Vách 2 mặt vuông góc',
    poly_mm: [[0, 0], [3000, 0], [3000, 2400]]
  },
  {
    id: 'SH_U',
    name_vi: 'Chữ U (mở)',
    edges: 3,
    ortho: true,
    open: true,
    use_case: 'Bếp chữ U / Phòng thay đồ 3 mặt',
    poly_mm: [[0, 0], [2000, 0], [2000, 3200], [0, 3200]]
  }
];

export const OPEN_SHELL_IDS = new Set(OPEN_SHELLS_3.map((s) => s.id));
export const EXTRA_SHELLS = [
  {
    id: 'SH_11',
    name_vi: 'Hõm đối xứng (G-F trên / C-D dưới)',
    edges: 8,
    ortho: true,
    use_case: 'Hõm trên-trái và hõm dưới-phải đối xứng chéo',
    poly_mm: [[1000, 0], [4200, 0], [4200, 3300], [3200, 3300], [3200, 4000], [0, 4000], [0, 700], [1000, 700]]
  }
];
export const ALL_SHELLS = [...CANONICAL_SHELLS_10, ...OPEN_SHELLS_3, ...EXTRA_SHELLS];
export const HIDDEN_GALLERY_IDS = new Set(['SH_03', 'SH_04', 'SH_05', 'SH_06', 'SH_07']);
const GALLERY_PRIORITY = ['SH_I', 'SH_L', 'SH_U', 'SH_01', 'SH_02', 'SH_08', 'SH_11', 'SH_09', 'SH_10'];
export const GALLERY_SHELLS = GALLERY_PRIORITY
  .map((id) => ALL_SHELLS.find((s) => s.id === id))
  .filter((s) => s && !HIDDEN_GALLERY_IDS.has(s.id));

/** @param {any} shell */
export function isOpenShell(shell) {
  return Boolean(shell && (shell.open || OPEN_SHELL_IDS.has(shell.id)));
}

/** @param {{ poly_mm: Array<[number, number]>, open?: boolean, id?: string }} shell */
export function renderAnyShellThumbSvg(shell) {
  if (!isOpenShell(shell)) return renderShellThumbSvg(shell);
  const pts = shell.poly_mm;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [x, y] of pts) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  const W = 64, H = 64, pad = 11;
  const bw = Math.max(800, maxX - minX);
  const bh = Math.max(800, maxY - minY);
  const sc = Math.min((W - pad * 2) / bw, (H - pad * 2) / bh);
  const ox = (W - (maxX - minX) * sc) / 2 - minX * sc;
  const oy = (H - (maxY - minY) * sc) / 2 - minY * sc;
  const pstr = pts.map(([x, y]) => `${(x * sc + ox).toFixed(1)},${(y * sc + oy).toFixed(1)}`).join(' ');
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" height="100%" aria-hidden="true"><polyline points="${pstr}" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}
