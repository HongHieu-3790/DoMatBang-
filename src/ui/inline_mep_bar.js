import { refToggleMeta } from './mobile_dim_presets.js';

/**
 * Floating inline MEP editor placed directly over the clicked pill on Canvas 2D.
 * - Clicking a NUMBER pill opens only the pure numeric input right over it.
 * - Clicking an ICON pill opens the reference-mode SVG toggle (+ ←/→ for horizontal).
 * - Zero confirm button: clicking outside, Enter, or Escape closes immediately.
 */
export class InlineMepBar {
  /** @param {HTMLElement} host @param {{ onPatch: (spec: any, patch: Record<string, any>, opts?: any) => void, onDelete?: (spec: any, field: any, delKind: 'device'|'row') => void, onHighlight?: (hl: { key: string | null, is_invalid: boolean } | null) => void }} opts */
  constructor(host, opts) {
    this.host = host;
    this.onPatch = opts.onPatch;
    this.onDelete = opts.onDelete;
    this.onHighlight = opts.onHighlight;
    this.spec = null;
    this.field = null;
    this.delKind = null;
    this.isOpen = false;
    this._onDocPointerDown = (e) => {
      if (this.isOpen && !this.el.contains(e.target)) this.close();
    };

    const wrap = document.createElement('div');
    wrap.className = 'inline-mep-bar';
    wrap.hidden = true;
    wrap.innerHTML = `
      <button type="button" class="imb-ref" aria-label="Đổi chuẩn đo"></button>
      <button type="button" class="imb-dir" hidden aria-label="Đổi hướng tường"></button>
      <button type="button" class="imb-del" hidden aria-label="Xóa">✕</button>
      <input type="number" class="imb-inp" inputmode="numeric" aria-label="Nhập kích thước mm">
    `;
    this.el = wrap;
    this.refBtn = wrap.querySelector('.imb-ref');
    this.dirBtn = wrap.querySelector('.imb-dir');
    this.delBtn = wrap.querySelector('.imb-del');
    this.inp = wrap.querySelector('.imb-inp');
    this.host.appendChild(wrap);
    this._bind();
  }

  /** @param {any} spec @param {string} focusKey @param {{ cx: number, cy: number }} box @param {'icon'|'num'} part */
  open(spec, focusKey, box, part = 'num') {
    if (!spec || !Array.isArray(spec.fields) || !box) return;
    const field = spec.fields.find((f) => f.key === focusKey) || spec.fields[0];
    this.spec = spec;
    this.field = field;
    this.isOpen = true;
    this._undoPushed = false;

    const rt = field.refToggle;
    const isHoriz = rt?.axis === 'horiz';
    const showIcons = part === 'icon' && Boolean(rt);
    const showNum = part === 'num' || !rt;
    const canDelRow = !isHoriz && field.key !== 'c1_mm' && field.key !== 'z_mm';
    this.delKind = showIcons ? (isHoriz ? 'device' : canDelRow ? 'row' : null) : null;

    this.refBtn.hidden = !showIcons;
    this.dirBtn.hidden = !(showIcons && isHoriz);
    this.delBtn.hidden = !this.delKind;
    if (this.delKind === 'device') {
      this.delBtn.title = 'Xóa thiết bị này';
      this.delBtn.setAttribute('aria-label', 'Xóa thiết bị này');
    } else if (this.delKind === 'row') {
      this.delBtn.title = 'Xóa hàng cao độ này';
      this.delBtn.setAttribute('aria-label', 'Xóa hàng cao độ này');
    }
    this.inp.hidden = !showNum;
    if (rt && showIcons) {
      const anc = rt.anchor || 'left';
      this._syncRefBtn(rt.axis, rt.mode || 'center', anc);
      if (isHoriz) this._syncDirBtn(anc);
    }

    this.inp.value = String(Number(field.value) || 0);
    this.inp.min = String(field.min ?? 0);
    this.inp.max = String(field.max ?? 30000);
    this.inp.classList.remove('has-err');
    this.el.style.visibility = 'hidden';
    this.el.hidden = false;

    const hostW = this.host.clientWidth || 800;
    const hostH = this.host.clientHeight || 500;
    const estW = showIcons ? (isHoriz ? 114 : (this.delKind ? 82 : 48)) : 88;
    const barW = this.el.offsetWidth || estW;
    const barH = this.el.offsetHeight || 44;
    const left = Math.max(8, Math.min(hostW - barW - 8, box.cx - barW / 2));
    const top = Math.max(8, Math.min(hostH - barH - 8, box.cy - barH / 2));
    this.el.style.left = `${Math.round(left)}px`;
    this.el.style.top = `${Math.round(top)}px`;
    this.el.style.visibility = '';

    this.onHighlight?.({ key: field.highlightKey || null, is_invalid: false });
    if (showNum) {
      // Focus synchronously inside the user tap gesture so mobile OS opens the numeric keyboard
      try {
        this.inp.focus({ preventScroll: true });
        this.inp.select();
      } catch (_) {}
    }
    setTimeout(() => document.addEventListener('pointerdown', this._onDocPointerDown, true), 0);
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    document.removeEventListener('pointerdown', this._onDocPointerDown, true);
    this.spec = null;
    this.field = null;
    this.el.hidden = true;
    this.inp.classList.remove('has-err');
    this.onHighlight?.(null);
  }

  _syncRefBtn(axis, mode, anchor) {
    const meta = refToggleMeta(axis, mode, anchor);
    this.refBtn.dataset.axis = axis;
    this.refBtn.dataset.mode = mode;
    this.refBtn.dataset.anchor = anchor;
    this.refBtn.title = meta.title;
    this.refBtn.setAttribute('aria-label', meta.title);
    this.refBtn.innerHTML = meta.svg;
  }

  _syncDirBtn(anchor) {
    this.dirBtn.dataset.anchor = anchor;
    this.dirBtn.textContent = anchor === 'right' ? '→' : '←';
    this.dirBtn.title = anchor === 'right' ? 'Đang đo sang tường phải (chạm đổi tường trái)' : 'Đang đo sang tường trái (chạm đổi tường phải)';
  }

  _bind() {
    this.el.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.refBtn.addEventListener('click', () => {
      if (!this.spec || !this.field?.refToggle) return;
      const rt = this.field.refToggle;
      const cycle = rt.axis === 'horiz' ? ['center', 'left', 'right'] : ['center', 'bottom', 'top'];
      const cur = this.refBtn.dataset.mode || 'center';
      const next = cycle[(cycle.indexOf(cur) + 1) % cycle.length];
      rt.mode = next;
      const anc = this.refBtn.dataset.anchor || 'left';
      this._syncRefBtn(rt.axis, next, anc);
      if (rt.axis === 'horiz') this.onPatch?.(this.spec, { ref_mode: next });
      else this.onPatch?.(this.spec, { [rt.key || 'z_ref_mode']: next });
    });
    this.dirBtn.addEventListener('click', () => {
      if (!this.spec || !this.field?.refToggle) return;
      const nextAnc = this.dirBtn.dataset.anchor === 'right' ? 'left' : 'right';
      this.field.refToggle.anchor = nextAnc;
      this._syncDirBtn(nextAnc);
      this._syncRefBtn('horiz', this.refBtn.dataset.mode || 'center', nextAnc);
      this.onPatch?.(this.spec, { anchor: nextAnc });
    });
    this.delBtn.addEventListener('click', () => {
      if (!this.spec || !this.field || !this.delKind) return;
      const s = this.spec, f = this.field, k = this.delKind;
      this.close();
      this.onDelete?.(s, f, k);
    });
    this.inp.addEventListener('input', () => {
      if (!this.spec || !this.field) return;
      const v = Number(this.inp.value);
      const min = Number(this.field.min ?? 0);
      const max = Number(this.field.max ?? 30000);
      const valid = Number.isFinite(v) && v >= min && v <= max;
      this.inp.classList.toggle('has-err', !valid);
      this.onHighlight?.({ key: this.field.highlightKey || null, is_invalid: !valid });
      if (valid) {
        const rounded = Math.round(v);
        this.field.value = rounded;
        const skipUndo = this._undoPushed;
        this._undoPushed = true;
        this.onPatch?.(this.spec, { [this.field.key]: rounded }, { skipUndo });
      }
    });
    this.inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); this.close(); }
    });
  }
}
