import { CANONICAL_SHELLS_10, verifyD4Uniqueness } from '../data/shells_10.js';
import { ALL_SHELLS, isOpenShell } from '../data/open_shells.js';
import { MIN_WALL_LEN_MM, MAX_WALL_LEN_MM, DEFAULT_STEP_DEPTH_MM, MIN_STEP_DEPTH_MM, MAX_STEP_DEPTH_MM } from '../state/schema.js';
import { sidesFromPolygon } from '../logic/geometry.js';
import { placeCornerColumn } from '../logic/wall_nodes.js';
import { buildMatrixShellHtml, buildMatrixSvgContent, renderTransformPreviewSvg } from './matrix_svg.js';
import { bindMatrixEvents, loadShellOrder } from './matrix_bindings.js';
import { MatrixCustomDraw } from './matrix_custom_draw.js';
import { MatrixStairPlan } from './matrix_stair_plan.js';
import { buildTownhouseT1Room } from '../data/townhouse_stair.js';
import {
  renderMatrixGalleryHtml,
  renderMatrixToolsHtml,
  renderMatrixAnchorsHtml,
  computeSteppedNodes
} from './matrix_view_helpers.js';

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
      onToast: (msg, err) => this.onToast?.(msg, err),
      onCreateRoom: (stairData) => {
        const room = buildTownhouseT1Room(stairData, { name: 'Tầng 1 — Nhà phố' });
        this.onGenerate?.(room);
        this.close();
        this.onToast?.('Đã tạo Mặt bằng T1 để nhập số đo', false);
      }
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
    this.galleryEl.innerHTML = renderMatrixGalleryHtml(this.order, this.shell.id);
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
    this.toolsEl.innerHTML = renderMatrixToolsHtml(this.activeTool, this.histUndo.length > 0, this.histRedo.length > 0);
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
    this.anchorsEl.innerHTML = renderMatrixAnchorsHtml(this.sides, this.anchorWall);
  }

  _stepNodes(delta) {
    const s = this.sides[this.selectedSideIdx];
    if (!s) return;
    this._pushHistory();
    this.nodes[s.name] = computeSteppedNodes(this.nodes[s.name] || [null], delta);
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
