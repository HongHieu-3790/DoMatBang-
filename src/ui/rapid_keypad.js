import { RAPID_PRESETS_MM } from '../data/catalog.js';

function getPresets(field) {
  if (field === 'c1_mm') return RAPID_PRESETS_MM.win_c1;
  if (field === 'c2_mm') return RAPID_PRESETS_MM.win_c2;
  if (field === 'cos_mm') return RAPID_PRESETS_MM.cos;
  if (field === 'r1_mm' || field === 'r2_mm' || field === 'r3_mm') return RAPID_PRESETS_MM.col;
  if (field === 'depth_mm') return RAPID_PRESETS_MM.step_d;
  if (field === 'door_h') return RAPID_PRESETS_MM.door_h;
  if (field === 'door_w') return RAPID_PRESETS_MM.door_w;
  if (field === 'win_w') return RAPID_PRESETS_MM.win_w;
  return [600, 900, 1200, 1500, 2200, 2800];
}

export class RapidKeypad {
  /** @param {HTMLElement} root @param {{ onApply: (item: any, value: number) => void, onCommitScale?: () => void }} opts */
  constructor(root, opts) {
    this.root = root;
    this.onApply = opts.onApply;
    this.onCommitScale = opts.onCommitScale;
    this.queue = [];
    this.idx = -1;
    this._mount();
    this._bind();
  }

  _mount() {
    this.root.innerHTML = `
      <div class="rapid-row">
        <span class="rapid-lbl" id="rkLbl">—</span>
        <input type="number" class="rapid-inp" id="rkInp" step="10" inputmode="numeric" aria-label="Giá trị mm">
        <button type="button" class="btn-primary" id="rkNext" style="height:34px;padding:0 10px">Tiếp ➔</button>
        <button type="button" class="btn-ghost" id="rkClose" style="height:34px;padding:0 8px">✕</button>
      </div>
      <div class="rapid-presets" id="rkPresets"></div>`;
    this.lbl = this.root.querySelector('#rkLbl');
    this.inp = this.root.querySelector('#rkInp');
    this.presetsEl = this.root.querySelector('#rkPresets');
  }

  /** @param {any[]} queue @param {number} startIdx */
  open(queue, startIdx = 0) {
    if (!Array.isArray(queue) || queue.length === 0) return;
    this.queue = queue;
    this.idx = Math.max(0, Math.min(queue.length - 1, startIdx));
    this.root.classList.add('open');
    this._showCurrent();
  }

  close() {
    this.root.classList.remove('open');
    this.queue = [];
    this.idx = -1;
  }

  _showCurrent() {
    const item = this.queue[this.idx];
    if (!item) return this.close();
    this.lbl.textContent = item.label;
    this.inp.value = String(item.value);
    const chips = getPresets(item.presetKey || item.field);
    this.presetsEl.innerHTML = chips.map((v) => `<button type="button" class="rapid-chip" data-val="${v}">${v}</button>`).join('');
    requestAnimationFrame(() => {
      this.inp.focus();
      this.inp.select();
    });
  }

  _commitAndStep(step = 1, commitScale = false) {
    const item = this.queue[this.idx];
    if (!item) return;
    const v = Number(this.inp.value);
    if (Number.isFinite(v)) {
      const rounded = Math.round(v);
      item.value = rounded;
      this.onApply(item, rounded);
    }
    if (commitScale) {
      this.close();
      this.onCommitScale?.();
      return;
    }
    const nextIdx = this.idx + step;
    if (nextIdx >= 0 && nextIdx < this.queue.length) {
      this.idx = nextIdx;
      this._showCurrent();
    } else {
      this.close();
    }
  }

  _bind() {
    this.root.querySelector('#rkNext').addEventListener('click', () => this._commitAndStep(1));
    this.root.querySelector('#rkClose').addEventListener('click', () => this.close());
    this.presetsEl.addEventListener('click', (e) => {
      const btn = e.target.closest('.rapid-chip');
      if (!btn) return;
      this.inp.value = btn.dataset.val;
      this._commitAndStep(1);
    });
    this.inp.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        this._commitAndStep(0, true);
      } else if (e.key === 'Enter' || (e.key === 'Tab' && !e.shiftKey)) {
        e.preventDefault();
        this._commitAndStep(1);
      } else if (e.key === 'Tab' && e.shiftKey) {
        e.preventDefault();
        this._commitAndStep(-1);
      } else if (e.key === 'Escape') {
        this.close();
      }
    });
  }
}
