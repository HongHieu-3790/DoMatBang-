import { CANONICAL_SHELLS_10, verifyD4Uniqueness } from '../data/shells_10.js';
import { ALL_SHELLS, isOpenShell, renderAnyShellThumbSvg } from '../data/open_shells.js';
import { MATRIX_TOOLS } from '../data/catalog.js';
import { MIN_WALL_LEN_MM, MAX_WALL_LEN_MM, DEFAULT_STEP_DEPTH_MM, MIN_STEP_DEPTH_MM, MAX_STEP_DEPTH_MM } from '../state/schema.js';
import { sidesFromPolygon } from '../logic/geometry.js';
import { placeCornerColumn } from '../logic/wall_nodes.js';
import { buildMatrixShellHtml, buildMatrixSvgContent, renderTransformPreviewSvg } from './matrix_svg.js';
import { bindMatrixEvents, loadShellOrder } from './matrix_bindings.js';
import { MatrixCustomDraw } from './matrix_custom_draw.js';
import { MatrixStairPlan } from './matrix_stair_plan.js';

const TOOL_ICON = {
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

const iconSvg = (id) => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${TOOL_ICON[id] || ''}</svg>`;

export class MatrixView {
  /** @param {HTMLElement} root @param {{ store: any, onGenerate: (room: any) => void, onClose: () => void, onToast: (msg: string, err?: boolean) => void }} opts */
  constructor(root, opts) {
    this.root = root;
    this.store = opts.store;
    this.onGenerate = opts.onGenerate;
    this.onClose = opts.onClose;
    this.onToast = opts.onToast;

    this.order = loadShellOrder();
    this.shell = CANONICAL_SHELLS_10[0];
    this.sides = sidesFromPolygon(this.shell.poly_mm);
    this.nodes = {};
    this.cornerCols = {};
    this.stepDepths = {};
    this.anchorWall = 'A';
    this.selectedSideIdx = 0;
    this.activeTool = 'col';
    this.zoom = 1;
    this.pan = { x: 0, y: 0 };
    this.baseBox = { x: 0, y: 0, w: 720, h: 460 };
    this.pointers = new Map();
    this.dragCtx = null;
    this.pinchCtx = null;
    this.dragCardId = null;
    this.mode = 'preset';
    this.histUndo = [];
    this.histRedo = [];

    this._initNodes();
    this._mountDom();
    this.customDraw = new MatrixCustomDraw(this.root, {
      onApply: (poly, open) => this.applyCustomShell(poly, open),
      onToast: (msg, err) => this.onToast?.(msg, err)
    });
    this.stairPlan = new MatrixStairPlan(this.root, {
      store: this.store,
      onToast: (msg, err) => this.onToast?.(msg, err)
    });
    bindMatrixEvents(this);
    this.renderGallery();
    this.renderTools();
    this.renderSvg();
    this._syncInspector();
  }

  _initNodes() {
    this.nodes = {};
    this.cornerCols = {};
    this.stepDepths = {};
    for (const s of this.sides) this.nodes[s.name] = [null];
  }

  _mountDom() {
    const d4 = verifyD4Uniqueness(CANONICAL_SHELLS_10);
    this.root.innerHTML = buildMatrixShellHtml({
      d4, minWallMm: MIN_WALL_LEN_MM, maxWallMm: MAX_WALL_LEN_MM,
      minStepMm: MIN_STEP_DEPTH_MM, maxStepMm: MAX_STEP_DEPTH_MM, defaultStepMm: DEFAULT_STEP_DEPTH_MM
    });
    this.svg = this.root.querySelector('#mxSvg');
    this.stage = this.root.querySelector('#mxStage');
    this.galleryEl = this.root.querySelector('#mxGallery');
    this.toolsEl = this.root.querySelector('#mxTools');
    this.anchorsEl = this.root.querySelector('#mxAnchors');
  }

  setMode(mode) {
    this.mode = mode === 'custom' ? 'custom' : (mode === 'stair' ? 'stair' : 'preset');
    const isPreset = this.mode === 'preset';
    const isCustom = this.mode === 'custom';
    const isStair = this.mode === 'stair';
    this.galleryEl.hidden = !isPreset;
    this.stage.hidden = !isPreset;
    this.toolsEl.hidden = !isPreset;
    this.root.querySelector('.mx-foot').hidden = !isPreset;
    this.root.querySelectorAll('.mx-mtab').forEach((b) => {
      const act = b.dataset.mxmode === this.mode;
      b.classList.toggle('active', act);
      b.setAttribute('aria-selected', String(act));
    });
    if (isCustom) this.customDraw?.show(); else this.customDraw?.hide();
    if (isStair) this.stairPlan?.show(); else this.stairPlan?.hide();
    if (isPreset) { this.renderSvg(); this._syncInspector(); }
  }

  applyCustomShell(poly, open) {
    const custom = { id: 'SH_CUSTOM', name_vi: 'Tự vẽ tùy chỉnh', edges: open ? poly.length - 1 : poly.length, ortho: false, open, poly_mm: poly };
    this.shell = custom;
    this.sides = sidesFromPolygon(poly, open);
    this.selectedSideIdx = 0;
    this.anchorWall = this.sides[0]?.name || 'A';
    this.zoom = 1;
    this.pan = { x: 0, y: 0 };
    this._initNodes();
    this.renderGallery();
    this.setMode('preset');
    this.onToast?.(open ? 'Đã nạp tường hở tùy chỉnh' : 'Đã nạp phòng kín tùy chỉnh', false);
  }

  open() { this.root.classList.add('open'); this.renderSvg(); this._syncInspector(); }
  close() { this.root.classList.remove('open'); }

  selectShell(id) {
    const found = ALL_SHELLS.find((s) => s.id === id);
    if (!found) return;
    this.shell = found;
    this.sides = sidesFromPolygon(found.poly_mm, isOpenShell(found));
    this.selectedSideIdx = 0;
    this.anchorWall = this.sides[0]?.name || 'A';
    this.zoom = 1;
    this.pan = { x: 0, y: 0 };
    this._initNodes();
    this.renderGallery();
    this.renderSvg();
    this._syncInspector();
  }

  setStepDepth(sideName, valMm) {
    const n = Number(valMm);
    if (!Number.isFinite(n) || n < MIN_STEP_DEPTH_MM || n > MAX_STEP_DEPTH_MM) {
      this.onToast?.(`Khoảng giật cấp phải từ ${MIN_STEP_DEPTH_MM}–${MAX_STEP_DEPTH_MM} mm`, true);
      return false;
    }
    this.stepDepths[sideName] = Math.round(n);
    this.renderSvg();
    this._syncInspector();
    return true;
  }

  renderGallery() {
    const map = Object.fromEntries(ALL_SHELLS.map((s) => [s.id, s]));
    this.galleryEl.innerHTML = this.order.map((id) => {
      const sh = map[id];
      if (!sh) return '';
      const active = sh.id === this.shell.id ? ' active' : '';
      return `<button type="button" class="mx-tcard${active}" draggable="true" data-shell="${sh.id}" title="${sh.id}: ${sh.name_vi}">${renderAnyShellThumbSvg(sh)}</button>`;
    }).join('');
  }

  _snapState() {
    return JSON.stringify({ sides: this.sides, nodes: this.nodes, cornerCols: this.cornerCols, stepDepths: this.stepDepths });
  }
  _pushHistory() {
    const s = this._snapState();
    if (this.histUndo[this.histUndo.length - 1] !== s) {
      this.histUndo.push(s);
      if (this.histUndo.length > 40) this.histUndo.shift();
      this.histRedo = [];
    }
  }
  _restoreState(raw) {
    const d = JSON.parse(raw);
    this.sides = d.sides; this.nodes = d.nodes; this.cornerCols = d.cornerCols; this.stepDepths = d.stepDepths;
    this.renderSvg(); this.renderTools(); this._syncInspector();
  }
  undo() {
    if (!this.histUndo.length) return;
    this.histRedo.push(this._snapState());
    this._restoreState(this.histUndo.pop());
  }
  redo() {
    if (!this.histRedo.length) return;
    this.histUndo.push(this._snapState());
    this._restoreState(this.histRedo.pop());
  }

  renderTools() {
    const uDis = this.histUndo.length ? '' : ' disabled style="opacity:0.35"';
    const rDis = this.histRedo.length ? '' : ' disabled style="opacity:0.35"';
    this.toolsEl.innerHTML = MATRIX_TOOLS.filter((t) => t.id !== 'wall_step').map((t) => {
      const act = t.id === this.activeTool ? ' active' : '';
      return `<button type="button" class="mx-tool${act}" data-tool="${t.id}" title="${t.label}: ${t.hint} [${t.key}]" aria-label="${t.label}">${iconSvg(t.id)}</button>`;
    }).join('')
      + `<button type="button" class="mx-tool" data-tool="undo" title="Hoàn tác" aria-label="Hoàn tác"${uDis}>${iconSvg('undo')}</button>`
      + `<button type="button" class="mx-tool" data-tool="redo" title="Làm lại" aria-label="Làm lại"${rDis}>${iconSvg('redo')}</button>`
      + `<button type="button" class="mx-tool" data-tool="reset" title="Đặt lại node" aria-label="Đặt lại">${iconSvg('reset')}</button>`;
  }

  _applyViewBox() {
    const vw = this.baseBox.w / this.zoom;
    const vh = this.baseBox.h / this.zoom;
    const vx = this.baseBox.x + (this.baseBox.w - vw) / 2 + this.pan.x;
    const vy = this.baseBox.y + (this.baseBox.h - vh) / 2 + this.pan.y;
    this.svg.setAttribute('viewBox', `${vx.toFixed(1)} ${vy.toFixed(1)} ${vw.toFixed(1)} ${vh.toFixed(1)}`);
  }

  renderSvg() {
    const open = isOpenShell(this.shell);
    const built = buildMatrixSvgContent({
      sides: this.sides, nodes: this.nodes, cornerCols: this.cornerCols, stepDepths: this.stepDepths,
      selectedSideIdx: this.selectedSideIdx, anchorWall: this.anchorWall, zoom: this.zoom, open
    });
    this.renderMetrics = built.metrics;
    this.baseBox = built.baseBox;
    this.lastCornerNodes = built.cornerNodes;
    this.lastWallPolys = built.wallPolys;
    this.svg.innerHTML = built.html;
    this._applyViewBox();
    this.root.querySelector('#mxZoomVal').textContent = `${Math.round(this.zoom * 100)}%`;
    const fxBtn = this.root.querySelector('#mxFlipXBtn');
    const fyBtn = this.root.querySelector('#mxFlipYBtn');
    if (fxBtn) fxBtn.innerHTML = renderTransformPreviewSvg(this.sides, 'flipX', open);
    if (fyBtn) fyBtn.innerHTML = renderTransformPreviewSvg(this.sides, 'flipY', open);
  }

  _syncInspector() {
    const s = this.sides[this.selectedSideIdx] || this.sides[0];
    if (!s) return;
    this.root.querySelector('#mxInspName').textContent = s.name;
    this.root.querySelector('#mxInspNodes').textContent = `${(this.nodes[s.name] || [null]).length + 2}n`;
    const inp = this.root.querySelector('#mxInspLen');
    if (document.activeElement !== inp) inp.value = String(s.length_mm);
    const hasStep = (this.nodes[s.name] || []).includes('wall_step');
    const stepWrap = this.root.querySelector('#mxStepWrap');
    const stepInp = this.root.querySelector('#mxStepDepth');
    stepWrap.hidden = !hasStep;
    if (hasStep && document.activeElement !== stepInp) stepInp.value = String(this.stepDepths[s.name] || DEFAULT_STEP_DEPTH_MM);
    this.anchorsEl.innerHTML = this.sides.map((sd) => {
      const act = sd.name === this.anchorWall ? ' active' : '';
      return `<button type="button" class="mx-anc${act}" data-anc="${sd.name}">${sd.name === this.anchorWall ? '★ ' : ''}${sd.name}</button>`;
    }).join('');
  }

  _stepNodes(delta) {
    const s = this.sides[this.selectedSideIdx];
    if (!s) return;
    this._pushHistory();
    const cur = this.nodes[s.name] || [null];
    const next = Math.max(1, Math.min(9, cur.length + delta));
    const arr = new Array(next).fill(null);
    const shift = Math.floor((next - cur.length) / 2);
    for (let i = 0; i < cur.length; i++) {
      const target = i + shift;
      if (target >= 0 && target < next) arr[target] = cur[i];
    }
    this.nodes[s.name] = arr;
    this.renderSvg();
    this.renderTools();
    this._syncInspector();
  }

  _handleNodeClick(el) {
    if (el.dataset.kind === 'corner') {
      const pairKey = el.dataset.pair;
      if (this.activeTool === 'erase') { this._pushHistory(); delete this.cornerCols[pairKey]; this.renderSvg(); return this.renderTools(); }
      if (this.activeTool === 'col') {
        const cn = (this.lastCornerNodes || []).find((c) => c.pairKey === pairKey);
        this._pushHistory();
        const res = placeCornerColumn(this.cornerCols, cn);
        if (!res.ok) { this.histUndo.pop(); this.onToast?.(res.error.message, true); }
        this.renderSvg(); return this.renderTools();
      }
      this.onToast?.('Chọn công cụ Cột (C) để gắn cột góc', false);
      return;
    }
    this._pushHistory();
    const side = el.dataset.side, slot = Number(el.dataset.slot);
    const row = this.nodes[side] || [null];
    const prev = row[slot];
    row[slot] = this.activeTool === 'erase' ? null : (prev === this.activeTool ? null : this.activeTool);
    this.nodes[side] = row;
    this.selectedSideIdx = Math.max(0, this.sides.findIndex((s) => s.name === side));
    if (row[slot] === 'wall_step' && !this.stepDepths[side]) this.stepDepths[side] = DEFAULT_STEP_DEPTH_MM;
    if (!row.includes('wall_step')) delete this.stepDepths[side];
    this.renderSvg();
    this.renderTools();
    this._syncInspector();
  }

  _zoomBy(factor) { this.zoom = Math.max(0.6, Math.min(4, this.zoom * factor)); this.renderSvg(); }
}
