import { MOBILE_DIM_SHEET_HTML, buildDiffBannerContent, refToggleMeta, renderMultiFieldsHtml, renderPresetsHtml, renderSwingButtonsHtml } from './mobile_dim_presets.js';

export class MobileDimSheet {
  /** @param {HTMLElement} root @param {{ onApply: (item: any, value: number) => void, onApplyMulti?: (spec: any, values: Record<string, any>) => void, onActiveFieldChange?: (hl: { key: string | null, is_invalid: boolean }) => void, onFocusItem?: (item: any) => void, onClose?: () => void }} opts */
  constructor(root, opts) {
    this.root = root;
    this.onApply = opts.onApply;
    this.onApplyMulti = opts.onApplyMulti;
    this.onActiveFieldChange = opts.onActiveFieldChange;
    this.onFocusItem = opts.onFocusItem;
    this.onClose = opts.onClose;
    this.queue = [];
    this.idx = -1;
    this.multiSpec = null;
    this.activeFieldKey = null;
    this.isOpen = false;
    this._mount();
    this._bind();
  }

  _mount() {
    this.root.innerHTML = MOBILE_DIM_SHEET_HTML;
    this.crumbEl = this.root.querySelector('#mdsCrumb');
    this.singleWrap = this.root.querySelector('#mdsSingleWrap');
    this.swingWrap = this.root.querySelector('#mdsSwingWrap');
    this.multiWrap = this.root.querySelector('#mdsMultiWrap');
    this.diffPill = this.root.querySelector('#mdsDiffPill');
    this.inputEl = this.root.querySelector('#mdsInput');
    this.errEl = this.root.querySelector('#mdsErr');
    this.presetsEl = this.root.querySelector('#mdsPresets');
    this.navSingle = this.root.querySelector('#mdsNavSingle');
    this.navMulti = this.root.querySelector('#mdsNavMulti');
    this.clearTargetBtn = this.root.querySelector('#mdsClearTarget');
    this.prevBtn = this.root.querySelector('#mdsPrev');
  }

  /** @param {Array<any>} queue @param {number} startIdx */
  open(queue, startIdx = 0) {
    if (!Array.isArray(queue) || queue.length === 0) return;
    this.multiSpec = null;
    this.queue = queue;
    this.idx = Math.max(0, Math.min(queue.length - 1, startIdx));
    this.isOpen = true;
    this.singleWrap.hidden = false;
    this.swingWrap.hidden = true;
    this.multiWrap.hidden = true;
    this.diffPill.hidden = true;
    this.navSingle.hidden = false;
    this.navMulti.hidden = true;
    this.root.classList.add('open');
    this._showCurrent();
  }

  /**
   * Opens a large multi-field sheet (e.g. Door: Rộng + Cao, Beam: Rộng + Đáy, Curtain: Rộng + Sâu, Column: R1 + R2, Total diff).
   * @param {{ title: string, fields: Array<{ key: string, label: string, value: number, min?: number, max?: number, presetKey?: string }>, meta?: any, compareTotalMm?: number, sideId?: string, modId?: string, note?: string }} spec
   */
  openMulti(spec) {
    if (!spec || !Array.isArray(spec.fields) || spec.fields.length === 0) return;
    this.multiSpec = spec;
    this.queue = [];
    this.idx = -1;
    this.isOpen = true;
    this.singleWrap.hidden = true;
    this.multiWrap.hidden = false;
    this.navSingle.hidden = true;
    this.navMulti.hidden = false;
    this.errEl.hidden = true;
    this.crumbEl.textContent = spec.title;
    this.clearTargetBtn.hidden = !spec.compareTotalMm;
    if (spec.swingControl) {
      this.swingWrap.innerHTML = renderSwingButtonsHtml(spec.swingControl);
      this.swingWrap.hidden = false;
    } else {
      this.swingWrap.hidden = true;
    }
    const hasRef = spec.fields.some((f) => f.refToggle);
    this.multiWrap.style.gridTemplateColumns = hasRef
      ? 'repeat(2, 1fr)'
      : `repeat(${Math.min(3, spec.fields.length)}, 1fr)`;
    this.multiWrap.innerHTML = renderMultiFieldsHtml(spec.fields);
    const initField = spec.fields.find((f) => f.key === spec.initialFocusField) || spec.fields[0];
    this.activeFieldKey = initField.key;
    this._renderMultiPresets(initField.presetKey || initField.key);
    this._updateDiffBanner();
    this.onActiveFieldChange?.({ key: initField.highlightKey || null, is_invalid: false });
    this.root.classList.add('open');
    if (spec.sideId) this.onFocusItem?.({ sideId: spec.sideId, modId: spec.modId });
    requestAnimationFrame(() => {
      const targetInp = this.multiWrap.querySelector(`[data-key="${initField.key}"]`) || this.multiWrap.querySelector('.mds-m-inp');
      if (targetInp) { targetInp.focus({ preventScroll: true }); targetInp.select(); }
    });
  }

  _updateDiffBanner() {
    const inp = this.multiWrap.querySelector('[data-key="target_total_mm"]');
    const res = buildDiffBannerContent(this.multiSpec, inp?.value);
    this.diffPill.hidden = res.hidden;
    if (res.html) this.diffPill.innerHTML = res.html;
    else if (res.text) this.diffPill.textContent = res.text;
  }

  _renderMultiPresets(key) {
    this.presetsEl.innerHTML = renderPresetsHtml(key);
  }

  close() {
    this.isOpen = false;
    this.multiSpec = null;
    this.root.classList.remove('open');
    this.errEl.hidden = true;
    this.inputEl.classList.remove('has-err');
    this.queue = [];
    this.idx = -1;
    this.swingWrap.hidden = true;
    this.onActiveFieldChange?.({ key: null, is_invalid: false });
    this.onClose?.();
  }

  _showCurrent() {
    const item = this.queue[this.idx];
    if (!item) return this.close();
    this.crumbEl.textContent = `Cạnh ${item.sideName || ''} • Đoạn ${this.idx + 1}/${this.queue.length}: ${item.label} (mm)`;
    this.inputEl.value = String(item.value);
    this.errEl.hidden = true;
    this.inputEl.classList.remove('has-err');
    this.prevBtn.disabled = this.idx <= 0;
    this._renderMultiPresets(item.presetKey || item.field);
    const hlKey = item.special === 'room_cos'
      ? 'room:cos:default_cos_mm'
      : item.special === 'cos_marker'
        ? `cos_marker:${item.markerId}:z_mm`
        : (item.modId ? `${item.type || 'wall'}:${item.modId}:${item.field}` : null);
    this.onActiveFieldChange?.({ key: hlKey, is_invalid: false });
    this.onFocusItem?.(item);
    requestAnimationFrame(() => { this.inputEl.focus({ preventScroll: true }); this.inputEl.select(); });
  }

  _commitSingle(step = 0) {
    const item = this.queue[this.idx];
    if (!item) return false;
    const val = Number(this.inputEl.value);
    const min = item.field === 'depth_mm' ? 10 : 50;
    if (!Number.isFinite(val) || val < min) {
      this.errEl.textContent = `Tối thiểu ${min} mm`;
      this.errEl.hidden = false; this.inputEl.classList.add('has-err'); return false;
    }
    this.errEl.hidden = true; this.inputEl.classList.remove('has-err');
    const rounded = Math.round(val);
    item.value = rounded;
    this.onApply(item, rounded);
    if (step !== 0) {
      const next = this.idx + step;
      if (next >= 0 && next < this.queue.length) { this.idx = next; this._showCurrent(); }
      else if (next >= this.queue.length) this.close();
    }
    return true;
  }

  _commitMulti(shouldClose = true) {
    if (!this.multiSpec) return false;
    const values = {};
    for (const inp of this.multiWrap.querySelectorAll('.mds-m-inp')) {
      const v = Number(inp.value);
      const min = Number(inp.dataset.min), max = Number(inp.dataset.max);
      if (!Number.isFinite(v) || v < min || v > max) {
        this.errEl.textContent = `Giá trị phải từ ${min}–${max} mm`;
        this.errEl.hidden = false; inp.classList.add('has-err'); return false;
      }
      inp.classList.remove('has-err');
      values[inp.dataset.key] = Math.round(v);
    }
    this.errEl.hidden = true;
    this.onApplyMulti?.(this.multiSpec, values);
    if (shouldClose) this.close();
    return true;
  }

  _bind() {
    this.root.querySelector('#mdsClose').addEventListener('click', () => this.close());
    this.prevBtn.addEventListener('click', () => this._commitSingle(-1));
    this.root.querySelector('#mdsNext').addEventListener('click', () => this._commitSingle(1));
    this.root.querySelector('#mdsMultiOk').addEventListener('click', () => this._commitMulti(true));
    this.clearTargetBtn.addEventListener('click', () => {
      if (this.multiSpec) { this.onApplyMulti?.(this.multiSpec, { target_total_mm: 0 }); this.close(); }
    });
    this.swingWrap.addEventListener('click', (e) => {
      const btn = e.target.closest('.mds-swing-btn');
      if (!btn || !this.multiSpec) return;
      if (btn.dataset.dir) {
        const dir = btn.dataset.dir;
        this.swingWrap.querySelectorAll('[data-dir]').forEach((b) => b.classList.toggle('active', b === btn));
        if (this.multiSpec.swingControl) this.multiSpec.swingControl.dirValue = dir;
        this.onApplyMulti?.(this.multiSpec, { swing_dir: dir });
        return;
      }
      const mode = btn.dataset.swing;
      this.swingWrap.querySelectorAll('[data-swing]').forEach((b) => b.classList.toggle('active', b === btn));
      if (this.multiSpec.swingControl) this.multiSpec.swingControl.value = mode;
      this.onApplyMulti?.(this.multiSpec, { swing_mode: mode });
      this._renderMultiPresets(mode === 'double' ? 'door_dw' : 'door_w');
    });
    this.multiWrap.addEventListener('click', (e) => {
      const dirBtn = e.target.closest('.mds-dir-btn');
      if (dirBtn && this.multiSpec) {
        const nextAnc = dirBtn.dataset.anchor === 'right' ? 'left' : 'right';
        dirBtn.dataset.anchor = nextAnc;
        dirBtn.textContent = nextAnc === 'right' ? '→' : '←';
        dirBtn.title = nextAnc === 'right' ? 'Đang đo sang tường phải (chạm đổi tường trái)' : 'Đang đo sang tường trái (chạm đổi tường phải)';
        const field = dirBtn.closest('.mds-field');
        const lbl = field?.querySelector('.mds-lbl');
        if (lbl) lbl.textContent = nextAnc === 'right' ? 'Cách tường phải' : 'Cách tường trái';
        const refBtn = field?.querySelector('.mds-ref-btn');
        if (refBtn) {
          refBtn.dataset.anchor = nextAnc;
          const meta = refToggleMeta('horiz', refBtn.dataset.mode || 'center', nextAnc);
          refBtn.title = meta.title;
          refBtn.setAttribute('aria-label', meta.title);
          refBtn.innerHTML = meta.svg;
        }
        this.onApplyMulti?.(this.multiSpec, { anchor: nextAnc });
        return;
      }
      const btn = e.target.closest('.mds-ref-btn');
      if (!btn || !this.multiSpec) return;
      const axis = btn.dataset.axis;
      const cycle = axis === 'horiz' ? ['center', 'left', 'right'] : ['center', 'bottom', 'top'];
      const cur = btn.dataset.mode || 'center';
      const next = cycle[(cycle.indexOf(cur) + 1) % cycle.length];
      btn.dataset.mode = next;
      const anc = btn.dataset.anchor || 'left';
      const meta = refToggleMeta(axis, next, anc);
      btn.title = meta.title;
      btn.setAttribute('aria-label', meta.title);
      btn.innerHTML = meta.svg;
      if (axis === 'horiz') {
        this.onApplyMulti?.(this.multiSpec, { ref_mode: next });
      } else {
        const rk = btn.dataset.refkey || 'z_ref_mode';
        this.onApplyMulti?.(this.multiSpec, { [rk]: next });
      }
    });
    this.multiWrap.addEventListener('focusin', (e) => {
      const inp = e.target.closest('.mds-m-inp');
      if (!inp) return;
      this.activeFieldKey = inp.dataset.key;
      this._renderMultiPresets(inp.dataset.preset || inp.dataset.key);
      this.onActiveFieldChange?.({ key: inp.dataset.hl || null, is_invalid: false });
      inp.select();
    });
    this.multiWrap.addEventListener('input', (e) => {
      this._updateDiffBanner();
      const inp = e.target.closest('.mds-m-inp');
      if (!inp || !this.multiSpec) return;
      const v = Number(inp.value);
      const min = Number(inp.dataset.min), max = Number(inp.dataset.max);
      const valid = Number.isFinite(v) && v >= min && v <= max;
      inp.classList.toggle('has-err', !valid);
      this.onActiveFieldChange?.({ key: inp.dataset.hl || null, is_invalid: !valid });
      if (valid) {
        this.errEl.hidden = true;
        this.onApplyMulti?.(this.multiSpec, { [inp.dataset.key]: Math.round(v) }, { skipUndo: true });
      }
    });
    this.multiWrap.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); this._commitMulti(true); }
      else if (e.key === 'Escape') this.close();
    });
    this.root.querySelector('#mdsMinus').addEventListener('click', () => { this.inputEl.value = String(Math.max(10, (Number(this.inputEl.value) || 0) - 50)); this._commitSingle(0); });
    this.root.querySelector('#mdsPlus').addEventListener('click', () => { this.inputEl.value = String((Number(this.inputEl.value) || 0) + 50); this._commitSingle(0); });
    this.presetsEl.addEventListener('click', (e) => {
      const btn = e.target.closest('.mds-chip');
      if (!btn) return;
      if (this.multiSpec) {
        const inp = this.multiWrap.querySelector(`[data-key="${this.activeFieldKey}"]`);
        if (inp) { inp.value = btn.dataset.val; this._updateDiffBanner(); this._commitMulti(false); }
        return;
      }
      this.inputEl.value = btn.dataset.val;
      this._commitSingle(1);
    });
    this.inputEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); this._commitSingle(1); }
      else if (e.key === 'Escape') this.close();
    });
  }
}
