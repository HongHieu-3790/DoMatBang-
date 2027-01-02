import { ALL_SHELLS, renderAnyShellThumbSvg } from '../data/open_shells.js';
import { MATRIX_TOOLS } from '../data/catalog.js';

export const TOOL_ICON = {
  col: `<rect x="6" y="6" width="12" height="12" rx="1.5" fill="currentColor" fill-opacity="0.22"/><path d="M6 18L18 6M6 12l6-6M12 18l6-6"/>`,
  door: `<path d="M5 20V4h10v16M3 20h18"/><path d="M15 20a9 9 0 0 0-9-9" stroke-dasharray="2.5 2"/><circle cx="12" cy="12" r="1" fill="currentColor"/>`,
  win: `<rect x="3" y="6" width="18" height="12" rx="1.5"/><path d="M12 6v12M3 12h18"/>`,
  wall_step: `<path d="M3 17h6V9h6v8h6"/>`,
  curtain: `<path d="M4 5h16M6 5v14M10 5v14M14 5v14M18 5v14"/>`,
  beam: `<path d="M3 7h18v5H3z" fill="currentColor" fill-opacity="0.22"/><path d="M3 17h18" stroke-dasharray="3 2.5"/>`,
  erase: `<path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13M10 11v6M14 11v6"/>`,
  undo: `<path d="M9 14L4 9l5-5"/><path d="M20 20v-7a4 4 0 0 0-4-4H4"/>`,
  redo: `<path d="M15 14l5-5-5-5"/><path d="M4 20v-7a4 4 0 0 1 4-4h12"/>`,
  reset: `<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>`
};

export const iconSvg = (id) => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${TOOL_ICON[id] || ''}</svg>`;

/** @param {string[]} order @param {string} activeShellId */
export function renderMatrixGalleryHtml(order, activeShellId) {
  const map = Object.fromEntries(ALL_SHELLS.map((s) => [s.id, s]));
  return order.map((id) => {
    const sh = map[id];
    if (!sh) return '';
    const active = sh.id === activeShellId ? ' active' : '';
    return `<button type="button" class="mx-tcard${active}" draggable="true" data-shell="${sh.id}" title="${sh.id}: ${sh.name_vi}">${renderAnyShellThumbSvg(sh)}</button>`;
  }).join('');
}

/** @param {string} activeTool @param {boolean} canUndo @param {boolean} canRedo */
export function renderMatrixToolsHtml(activeTool, canUndo, canRedo) {
  const uDis = canUndo ? '' : ' disabled style="opacity:0.35"';
  const rDis = canRedo ? '' : ' disabled style="opacity:0.35"';
  return MATRIX_TOOLS.map((t) => {
    const act = t.id === activeTool ? ' active' : '';
    return `<button type="button" class="mx-tool${act}" data-tool="${t.id}" title="${t.label}: ${t.hint} [${t.key}]" aria-label="${t.label}">${iconSvg(t.id)}</button>`;
  }).join('')
    + `<button type="button" class="mx-tool" data-tool="undo" title="Hoàn tác" aria-label="Hoàn tác"${uDis}>${iconSvg('undo')}</button>`
    + `<button type="button" class="mx-tool" data-tool="redo" title="Làm lại" aria-label="Làm lại"${rDis}>${iconSvg('redo')}</button>`
    + `<button type="button" class="mx-tool" data-tool="reset" title="Đặt lại node" aria-label="Đặt lại">${iconSvg('reset')}</button>`;
}

/** @param {Array<{name: string}>} sides @param {string} anchorWall */
export function renderMatrixAnchorsHtml(sides, anchorWall) {
  return sides.map((sd) => {
    const act = sd.name === anchorWall ? ' active' : '';
    return `<button type="button" class="mx-anc${act}" data-anc="${sd.name}">${sd.name === anchorWall ? '★ ' : ''}${sd.name}</button>`;
  }).join('');
}

/** @param {Array<string | null>} cur @param {number} delta */
export function computeSteppedNodes(cur, delta) {
  const next = Math.max(1, Math.min(9, cur.length + delta));
  const arr = new Array(next).fill(null);
  const shift = Math.floor((next - cur.length) / 2);
  for (let i = 0; i < cur.length; i++) {
    const target = i + shift;
    if (target >= 0 && target < next) arr[target] = cur[i];
  }
  return arr;
}
