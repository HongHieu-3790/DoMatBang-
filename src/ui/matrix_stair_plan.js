import {
  createDefaultStairLanding,
  normalizeStairLanding
} from '../data/townhouse_stair.js';
import {
  CAM_PRESETS,
  buildStairPlanHtml,
  renderDiagChipEl,
  renderStairSheetSvg
} from './matrix_stair_plan_view.js';
import {
  openStairFieldInput,
  bindStairPanZoom
} from './matrix_stair_plan_input.js';

export { buildStairPlanHtml };

export class MatrixStairPlan {
  /** @param {HTMLElement} root @param {{ store: any, onToast?: (msg: string, err?: boolean) => void, onCreateRoom?: (stairData: any) => void }} opts */
  constructor(root, opts) {
    this.root = root;
    this.store = opts.store;
    this.onToast = opts.onToast;
    this.onCreateRoom = opts.onCreateRoom;

    this.wrap = root.querySelector('#mxStairWrap');
    this.stage = root.querySelector('#mxStairStage');
    this.sheetSvg = root.querySelector('#mxStairSheetSvg');
    this.rotBtn = root.querySelector('#mxStairRotBtn');
    this.flipXBtn = root.querySelector('#mxStairFlipXBtn');
    this.flipYBtn = root.querySelector('#mxStairFlipYBtn');
    this.dirBadge = root.querySelector('#mxStairDirBadge');
    this.diagChip = root.querySelector('#mxStairDiagChip');
    this.zoomPct = root.querySelector('#mxStairZoomPct');
    this.noteInp = root.querySelector('#mxStairNote');

    this._closeInline = null;
    this._vb = { ...CAM_PRESETS.all };
    this._baseW = CAM_PRESETS.all.w;
    this._pointers = new Map();
    this._panStart = null;
    this._didPan = false;
    this._pinchDist = 0;

    this.data = this._loadFromStore();
    this._bind();
    this.render();
    this._applyViewBox();
  }

  _loadFromStore() {
    return normalizeStairLanding(this.store?.doc?.townhouse_stair);
  }

  _persist(silent = true) {
    if (!this.store?.doc) return;
    this.store.doc.townhouse_stair = { ...this.data };
    this.store.scheduleSave?.();
    if (!silent) this.onToast?.('Đã lưu thông số nhà phố & gầm cầu thang', false);
  }

  show() {
    this.data = this._loadFromStore();
    this.wrap.hidden = false;
    this.wrap.style.display = 'flex';
    this._syncMeta();
    this.render();
    this._setCamera('all');
  }

  hide() {
    this._closeInline?.();
    this.wrap.hidden = true;
    this.wrap.style.display = 'none';
  }

  _syncMeta() {
    if (this.noteInp) this.noteInp.value = this.data.note || '';
    const isFlip = Boolean(this.data.flipped);
    const rot = Number(this.data.rot) || 0;
    const parts = [];
    if (rot) parts.push(`${rot}°`);
    if (isFlip) parts.push('Lật X');
    if (this.data.flipY) parts.push('Lật Y');
    if (this.dirBadge) this.dirBadge.textContent = parts.length ? parts.join(' • ') : 'Thuận';
    this.flipXBtn?.classList.toggle('active', isFlip);
    this.flipYBtn?.classList.toggle('active', Boolean(this.data.flipY));
    this.rotBtn?.classList.toggle('active', rot !== 0);
  }

  _applyViewBox() {
    if (!this.sheetSvg) return;
    const { x, y, w, h } = this._vb;
    this.sheetSvg.setAttribute('viewBox', `${x.toFixed(1)} ${y.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}`);
    if (this.zoomPct) {
      const pct = Math.max(10, Math.round((this._baseW / w) * 100));
      this.zoomPct.textContent = `${pct}%`;
    }
  }

  _setCamera(key) {
    const preset = CAM_PRESETS[key] || CAM_PRESETS.all;
    this._vb = { ...preset };
    this._applyViewBox();
    this.wrap?.querySelectorAll('[data-cam]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.cam === key);
    });
  }

  _zoomAt(factor, clientX, clientY) {
    const rect = this.sheetSvg.getBoundingClientRect();
    const minW = 260;
    const maxW = 5400;
    const newW = Math.max(minW, Math.min(maxW, this._vb.w * factor));
    const scale = newW / this._vb.w;
    const newH = this._vb.h * scale;
    const fx = rect.width > 0 ? (clientX - rect.left) / rect.width : 0.5;
    const fy = rect.height > 0 ? (clientY - rect.top) / rect.height : 0.5;
    const wx = this._vb.x + fx * this._vb.w;
    const wy = this._vb.y + fy * this._vb.h;
    this._vb = {
      x: wx - fx * newW,
      y: wy - fy * newH,
      w: newW,
      h: newH
    };
    this._applyViewBox();
  }

  _focusField(sk, targetEl) {
    openStairFieldInput(this, sk, targetEl);
  }

  _bind() {
    this.rotBtn?.addEventListener('click', () => {
      this.data.rot = ((Number(this.data.rot) || 0) + 90) % 360;
      this._syncMeta();
      this._persist(true);
      this.render();
    });
    this.flipXBtn?.addEventListener('click', () => {
      this.data.flipped = !this.data.flipped;
      this._syncMeta();
      this._persist(true);
      this.render();
    });
    this.flipYBtn?.addEventListener('click', () => {
      this.data.flipY = !this.data.flipY;
      this._syncMeta();
      this._persist(true);
      this.render();
    });

    this.wrap?.querySelectorAll('[data-cam]').forEach((btn) => {
      btn.addEventListener('click', () => this._setCamera(btn.dataset.cam));
    });
    this.wrap?.querySelector('#mxStairZoomInBtn')?.addEventListener('click', () => {
      const r = this.sheetSvg.getBoundingClientRect();
      this._zoomAt(0.8, r.left + r.width / 2, r.top + r.height / 2);
    });
    this.wrap?.querySelector('#mxStairZoomOutBtn')?.addEventListener('click', () => {
      const r = this.sheetSvg.getBoundingClientRect();
      this._zoomAt(1.25, r.left + r.width / 2, r.top + r.height / 2);
    });
    this.wrap?.querySelector('#mxStairZoomFitBtn')?.addEventListener('click', () => this._setCamera('all'));

    bindStairPanZoom(this);

    this.sheetSvg?.addEventListener('click', (e) => {
      if (this._didPan) { this._didPan = false; return; }
      const target = e.target.closest('[data-edit-sk]');
      if (target) this._focusField(target.dataset.editSk, target);
    });

    this.noteInp?.addEventListener('input', () => { this.data.note = this.noteInp.value; });
    this.noteInp?.addEventListener('change', () => this._persist(true));

    this.wrap?.querySelector('#mxStairResetBtn')?.addEventListener('click', () => {
      const { flipped, flipY, rot } = this.data;
      this.data = createDefaultStairLanding();
      this.data.flipped = flipped;
      this.data.flipY = flipY;
      this.data.rot = rot;
      this._syncMeta();
      this._persist(true);
      this.render();
      this.onToast?.('Đã đặt lại số đo về trống', false);
    });

    this.wrap?.querySelector('#mxStairSaveBtn')?.addEventListener('click', () => this._persist(false));
    this.wrap?.querySelector('#mxStairCreateRoomBtn')?.addEventListener('click', () => {
      this._persist(true);
      this.onCreateRoom?.({ ...this.data });
    });
  }

  render() {
    this._syncMeta();
    renderDiagChipEl(this.diagChip, this.data);
    this.sheetSvg.innerHTML = renderStairSheetSvg(this.data);
  }
}
