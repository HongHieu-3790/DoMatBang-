/**
 * Floating inline <input> placed directly over a clicked CAD dimension number on Canvas 2D.
 * Stages typed values without distorting the polygon until the user clicks "Cập nhật tỷ lệ".
 */
export class InlineDimInput {
  /** @param {HTMLElement} host @param {{ onStage: (item: any, val: number, hlKey: string | null) => void, onSwing?: (item: any, mode: string, kind?: string) => void, onDelete?: (item: any) => void, onHighlight?: (hl: { key: string | null, is_invalid: boolean } | null) => void }} opts */
  constructor(host, opts) {
    this.host = host;
    this.onStage = opts.onStage;
    this.onSwing = opts.onSwing;
    this.onDelete = opts.onDelete;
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

    const swingBar = document.createElement('div');
    swingBar.className = 'inline-swing-bar';
    swingBar.hidden = true;
    this.swingBar = swingBar;
    this.host.appendChild(swingBar);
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

    if (item.swingControl) {
      const sc = item.swingControl;
      const modeHtml = sc.options.map((o) =>
        `<button type="button" class="isb-btn${o.value === sc.value ? ' active' : ''}" data-swing="${o.value}">${o.label}</button>`
      ).join('');
      const dirHtml = Array.isArray(sc.dirOptions)
        ? `<div class="isb-dir-row">${sc.dirOptions.map((o) =>
          `<button type="button" class="isb-btn${o.value === (sc.dirValue || 'in') ? ' active' : ''}" data-dir="${o.value}">${o.label}</button>`
        ).join('')}</div>`
        : '';
      this.swingBar.innerHTML = `<div class="isb-mode-row">${modeHtml}</div>${dirHtml}`;
      const barW = 248, barH = dirHtml ? 80 : 42;
      const bLeft = Math.max(6, Math.min(hostW - barW - 6, box.cx - barW / 2));
      const bTop = top + h + 6 + barH <= hostH - 6 ? top + h + 6 : Math.max(6, top - barH - 6);
      this.swingBar.style.left = `${Math.round(bLeft)}px`;
      this.swingBar.style.top = `${Math.round(bTop)}px`;
      this.swingBar.hidden = false;
    } else if (item.deleteLabel) {
      this.swingBar.innerHTML = `<button type="button" class="isb-btn isb-del" data-del="1">✕ ${item.deleteLabel}</button>`;
      const barW = 140, barH = 40;
      const bLeft = Math.max(6, Math.min(hostW - barW - 6, box.cx - barW / 2));
      const bTop = top + h + 6 + barH <= hostH - 6 ? top + h + 6 : Math.max(6, top - barH - 6);
      this.swingBar.style.left = `${Math.round(bLeft)}px`;
      this.swingBar.style.top = `${Math.round(bTop)}px`;
      this.swingBar.hidden = false;
    } else {
      this.swingBar.hidden = true;
    }

    const hlKey = item.hlKey || (item.modId ? `${item.type || 'wall'}:${item.modId}:${item.field}` : null);
    this.hlKey = hlKey;
    this.onHighlight?.({ key: hlKey, is_invalid: false });

    // Focus synchronously inside the user tap gesture so mobile OS opens the numeric keyboard
    try {
      this.el.focus({ preventScroll: true });
      this.el.select();
    } catch (_) {}
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.item = null;
    this.el.hidden = true;
    this.el.classList.remove('has-err');
    this.swingBar.hidden = true;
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
    this.swingBar.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      const btn = e.target.closest('.isb-btn');
      if (!btn || !this.item) return;
      e.preventDefault();
      if (btn.dataset.del) {
        const it = this.item;
        this.close();
        this.onDelete?.(it);
        return;
      }
      if (btn.dataset.dir) {
        const dir = btn.dataset.dir;
        this.swingBar.querySelectorAll('[data-dir]').forEach((b) => b.classList.toggle('active', b === btn));
        if (this.item.swingControl) this.item.swingControl.dirValue = dir;
        this.onSwing?.(this.item, dir, 'dir');
        return;
      }
      const mode = btn.dataset.swing;
      this.swingBar.querySelectorAll('[data-swing]').forEach((b) => b.classList.toggle('active', b === btn));
      if (this.item.swingControl) this.item.swingControl.value = mode;
      this.onSwing?.(this.item, mode, 'mode');
    });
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
