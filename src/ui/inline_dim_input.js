/**
 * Floating inline <input> placed directly over a clicked CAD dimension number on Canvas 2D.
 * Stages typed values without distorting the polygon until the user clicks "Cập nhật tỷ lệ".
 */
export class InlineDimInput {
  /** @param {HTMLElement} host @param {{ onStage: (item: any, val: number, hlKey: string | null) => void, onHighlight?: (hl: { key: string | null, is_invalid: boolean } | null) => void }} opts */
  constructor(host, opts) {
    this.host = host;
    this.onStage = opts.onStage;
    this.onHighlight = opts.onHighlight;
    this.item = null;
    this.hlKey = null;
    this.origVal = 0;
    this.isOpen = false;

    const el = document.createElement('input');
    el.type = 'number';
    el.inputMode = 'numeric';
    el.className = 'inline-dim-input';
    el.hidden = true;
    el.setAttribute('aria-label', 'Nhập kích thước trực tiếp');
    this.el = el;
    this.host.appendChild(el);
    this._bind();
  }

  /** @param {any} item @param {{ cx: number, cy: number, half_w?: number }} box */
  open(item, box) {
    if (!item || !box) return;
    this.item = item;
    this.origVal = Number(item.value) || 0;
    this.isOpen = true;

    const hostW = this.host.clientWidth || 800;
    const hostH = this.host.clientHeight || 500;
    const w = Math.max(84, Math.min(132, (box.half_w || 40) * 2 + 12));
    const h = 34;
    const left = Math.max(6, Math.min(hostW - w - 6, box.cx - w / 2));
    const top = Math.max(6, Math.min(hostH - h - 6, box.cy - h / 2));

    this.el.style.width = `${Math.round(w)}px`;
    this.el.style.height = `${h}px`;
    this.el.style.left = `${Math.round(left)}px`;
    this.el.style.top = `${Math.round(top)}px`;
    this.el.value = item.allowBlankOpen ? '' : String(this.origVal);
    this.el.placeholder = item.placeholder || '';
    this.el.classList.remove('has-err');
    this.el.hidden = false;

    const hlKey = item.hlKey || (item.modId ? `${item.type || 'wall'}:${item.modId}:${item.field}` : null);
    this.hlKey = hlKey;
    this.onHighlight?.({ key: hlKey, is_invalid: false });

    requestAnimationFrame(() => {
      if (!this.isOpen) return;
      this.el.focus({ preventScroll: true });
      this.el.select();
    });
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.item = null;
    this.el.hidden = true;
    this.el.classList.remove('has-err');
    this.onHighlight?.(null);
  }

  _minVal() {
    if (this.item?.min !== undefined) return Number(this.item.min);
    return this.item?.field === 'depth_mm' ? 10 : 50;
  }

  _maxVal() {
    return this.item?.max !== undefined ? Number(this.item.max) : 30000;
  }

  _validateOnly() {
    if (!this.item) return false;
    const v = Number(this.el.value);
    const valid = Number.isFinite(v) && v >= this._minVal() && v <= this._maxVal();
    this.el.classList.toggle('has-err', !valid);
    this.onHighlight?.({ key: this.hlKey, is_invalid: !valid });
    return valid;
  }

  _commitAndClose() {
    if (!this.item) return;
    const item = this.item;
    const hlKey = this.hlKey;
    const valid = this._validateOnly();
    const rounded = Math.round(Number(this.el.value));
    this.close();
    if (valid && rounded !== this.origVal) {
      this.onStage?.(item, rounded, hlKey);
    }
  }

  _bind() {
    this.el.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.el.addEventListener('input', () => this._validateOnly());
    this.el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); this._commitAndClose(); }
      else if (e.key === 'Escape') { e.preventDefault(); this.close(); }
    });
    this.el.addEventListener('blur', () => {
      if (this.isOpen) this._commitAndClose();
    });
  }
}
