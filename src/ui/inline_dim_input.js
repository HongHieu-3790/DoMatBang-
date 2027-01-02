/**
 * Safe recursive-descent arithmetic expression evaluator for dimension inputs.
 * Supports +, -, *, /, parentheses, unary +/- and decimals. Never uses eval().
 * @param {string | number} raw
 * @returns {number}
 */
export function evalSafeDimExpr(raw) {
  const s = String(raw ?? '').trim().replace(/\s+/g, '');
  if (!s || !/^[0-9+\-*/().]+$/.test(s)) return NaN;
  let pos = 0;
  const peek = () => s[pos];
  const parseExpr = () => {
    let left = parseTerm();
    while (peek() === '+' || peek() === '-') {
      const op = s[pos++];
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  };
  const parseTerm = () => {
    let left = parseFactor();
    while (peek() === '*' || peek() === '/') {
      const op = s[pos++];
      const right = parseFactor();
      if (op === '/') {
        if (right === 0) return NaN;
        left /= right;
      } else {
        left *= right;
      }
    }
    return left;
  };
  const parseFactor = () => {
    const ch = peek();
    if (ch === '+') { pos++; return parseFactor(); }
    if (ch === '-') { pos++; return -parseFactor(); }
    if (ch === '(') {
      pos++;
      const v = parseExpr();
      if (peek() !== ')') return NaN;
      pos++;
      return v;
    }
    const start = pos;
    let seenDot = false;
    while (pos < s.length) {
      const c = s[pos];
      if (c >= '0' && c <= '9') pos++;
      else if (c === '.' && !seenDot) { seenDot = true; pos++; }
      else break;
    }
    if (pos === start) return NaN;
    const num = Number(s.slice(start, pos));
    return Number.isFinite(num) ? num : NaN;
  };
  const val = parseExpr();
  if (pos !== s.length || !Number.isFinite(val)) return NaN;
  return val;
}

/**
 * Floating inline <input> placed directly over a clicked CAD dimension number on Canvas 2D.
 * Stages typed values without distorting the polygon until the user commits scale.
 */
export class InlineDimInput {
  /** @param {HTMLElement} host @param {{ onStage: (item: any, val: number, hlKey: string | null) => void, onCommitScale?: () => void, onAdvance?: (queue: any[], nextIdx: number) => void, onSwing?: (item: any, mode: string, kind?: string) => void, onDelete?: (item: any) => void, onHighlight?: (hl: { key: string | null, is_invalid: boolean } | null) => void }} opts */
  constructor(host, opts) {
    this.host = host;
    this.onStage = opts.onStage;
    this.onCommitScale = opts.onCommitScale;
    this.onAdvance = opts.onAdvance;
    this.onSwing = opts.onSwing;
    this.onDelete = opts.onDelete;
    this.onHighlight = opts.onHighlight;
    this.item = null;
    this.hlKey = null;
    this.origVal = 0;
    this.isOpen = false;
    this._queue = null;
    this._qIdx = -1;

    const caption = document.createElement('div');
    caption.className = 'inline-dim-caption';
    caption.hidden = true;
    caption.innerHTML = '<span class="idc-title"></span><span class="idc-eval" hidden></span><span class="idc-hint">Enter/Tab: tiếp • Ctrl+Enter: Cập nhật tỉ lệ</span>';
    this.caption = caption;
    this.capTitle = caption.querySelector('.idc-title');
    this.capEval = caption.querySelector('.idc-eval');
    this.host.appendChild(caption);

    const el = document.createElement('input');
    el.type = 'text';
    el.inputMode = 'decimal';
    el.autocomplete = 'off';
    el.spellcheck = false;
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

  _buildCaptionTitle(item) {
    const parts = [];
    if (item.sideName) parts.push(String(item.sideName).startsWith('Cạnh') || item.special === 'room_cos' ? item.sideName : `Cạnh ${item.sideName}`);
    if (item.label) parts.push(item.label);
    return parts.length > 0 ? parts.join(' • ') : 'Kích thước (mm)';
  }

  /** @param {any} item @param {{ cx: number, cy: number, half_w?: number }} box */
  open(item, box, queue = null, qIdx = -1) {
    if (!item || !box) return;
    if (this.isOpen && this.item) this._commitAndClose(0);

    this.item = item;
    this._queue = Array.isArray(queue) ? queue : null;
    this._qIdx = qIdx;
    this.origVal = Number(item.value) || 0;
    this.isOpen = true;

    const hostW = this.host.clientWidth || 800;
    const hostH = this.host.clientHeight || 500;
    const w = Math.max(108, Math.min(168, (box.half_w || 46) * 2 + 24));
    const h = 38;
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

    this.capTitle.textContent = this._buildCaptionTitle(item);
    this.capEval.hidden = true;
    this.capEval.classList.remove('is-err');
    this.capEval.textContent = '';
    this.caption.hidden = false;
    const capH = this.caption.offsetHeight || 24;
    const capW = this.caption.offsetWidth || 240;
    const capBelow = top - capH - 5 < 6;
    const capTop = capBelow ? Math.min(hostH - capH - 6, top + h + 5) : Math.max(6, top - capH - 5);
    const capLeft = Math.max(6, Math.min(hostW - capW - 6, box.cx - capW / 2));
    this.caption.style.left = `${Math.round(capLeft)}px`;
    this.caption.style.top = `${Math.round(capTop)}px`;

    const placeSwingBar = () => {
      this.swingBar.style.visibility = 'hidden';
      this.swingBar.hidden = false;
      const barW = this.swingBar.offsetWidth || 256;
      const barH = this.swingBar.offsetHeight || 180;
      const topEdge = Math.min(top, capTop);
      const botEdge = Math.max(top + h, capTop + capH);
      let bLeft = Math.max(6, Math.min(hostW - barW - 6, box.cx - barW / 2));
      let bTop;
      if (botEdge + 8 + barH <= hostH - 6) {
        bTop = botEdge + 8;
      } else if (topEdge - 8 - barH >= 6) {
        bTop = topEdge - 8 - barH;
      } else {
        const rightSpace = hostW - (left + w + 8) - 6;
        const leftSpace = (left - 8) - 6;
        if (rightSpace >= barW) bLeft = left + w + 8;
        else if (leftSpace >= barW) bLeft = left - barW - 8;
        else bLeft = rightSpace >= leftSpace ? Math.max(6, hostW - barW - 6) : 6;
        bTop = Math.max(6, Math.min(hostH - barH - 6, box.cy - barH / 2));
      }
      this.swingBar.style.left = `${Math.round(bLeft)}px`;
      this.swingBar.style.top = `${Math.round(bTop)}px`;
      this.swingBar.style.visibility = '';
    };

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
      const delHtml = item.deleteLabel
        ? `<button type="button" class="isb-btn isb-del" data-del="1">✕ ${item.deleteLabel}</button>`
        : '';
      this.swingBar.innerHTML = `<div class="isb-mode-row">${modeHtml}</div>${dirHtml}${delHtml}`;
      placeSwingBar();
    } else if (item.deleteLabel) {
      this.swingBar.innerHTML = `<button type="button" class="isb-btn isb-del" data-del="1">✕ ${item.deleteLabel}</button>`;
      placeSwingBar();
    } else {
      this.swingBar.hidden = true;
    }

    const hlKey = item.hlKey || (item.modId ? `${item.type || 'wall'}:${item.modId}:${item.field}` : null);
    this.hlKey = hlKey;
    this.onHighlight?.({ key: hlKey, is_invalid: false });

    // Focus synchronously inside user gesture so desktop & mobile immediately accept typing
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
    this.caption.hidden = true;
    this.capEval.hidden = true;
    this.capEval.classList.remove('is-err');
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

  _parseCurrent() {
    return evalSafeDimExpr(this.el.value);
  }

  _validateOnly() {
    if (!this.item) return false;
    const raw = this.el.value.trim();
    if (!raw && this.item.allowBlankOpen) {
      this.el.classList.remove('has-err');
      this.capEval.hidden = true;
      this.capEval.classList.remove('is-err');
      this.onHighlight?.({ key: this.hlKey, is_invalid: false });
      return false;
    }
    const v = this._parseCurrent();
    const minV = this._minVal();
    const maxV = this._maxVal();
    const valid = Number.isFinite(v) && v >= minV && v <= maxV;
    this.el.classList.toggle('has-err', !valid);
    const hasOp = /[+\-*/()]/.test(raw);
    if (raw && !valid) {
      this.capEval.textContent = Number.isFinite(v) ? `Phạm vi ${minV}–${maxV} mm` : 'Biểu thức lỗi';
      this.capEval.classList.add('is-err');
      this.capEval.hidden = false;
    } else if (hasOp && Number.isFinite(v)) {
      this.capEval.textContent = `= ${Math.round(v)} mm`;
      this.capEval.classList.remove('is-err');
      this.capEval.hidden = false;
    } else {
      this.capEval.classList.remove('is-err');
      this.capEval.hidden = true;
    }
    this.onHighlight?.({ key: this.hlKey, is_invalid: !valid });
    return valid;
  }

  _commitAndClose(advanceStep = 0, commitScale = false) {
    if (!this.item) return;
    const item = this.item;
    const hlKey = this.hlKey;
    const queue = this._queue;
    const qIdx = this._qIdx;
    const origVal = this.origVal;
    const raw = this.el.value.trim();
    const parsed = this._parseCurrent();
    const valid = raw.length > 0 && Number.isFinite(parsed) && parsed >= this._minVal() && parsed <= this._maxVal();
    const rounded = Math.round(parsed);
    this.close();
    if (valid && (rounded !== origVal || item.allowBlankOpen)) {
      this.onStage?.(item, rounded, hlKey);
    }
    if (commitScale) {
      this.onCommitScale?.();
      return;
    }
    if (advanceStep !== 0 && queue && qIdx >= 0) {
      const nextIdx = qIdx + advanceStep;
      if (nextIdx >= 0 && nextIdx < queue.length) {
        this.onAdvance?.(queue, nextIdx);
      }
    }
  }

  _bind() {
    this.el.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.caption.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.el.addEventListener('wheel', (e) => {
      e.preventDefault();
      e.stopPropagation();
    }, { passive: false });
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
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        if (this.el.value.trim().length > 0 && !this._validateOnly()) {
          try { this.el.focus({ preventScroll: true }); this.el.select(); } catch (_) {}
          return;
        }
        this._commitAndClose(0, true);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (this.el.value.trim().length > 0 && !this._validateOnly()) {
          try { this.el.focus({ preventScroll: true }); this.el.select(); } catch (_) {}
          return;
        }
        this._commitAndClose(1);
      } else if (e.key === 'Tab' && !e.shiftKey) {
        e.preventDefault();
        this._commitAndClose(1);
      } else if (e.key === 'Tab' && e.shiftKey) {
        e.preventDefault();
        this._commitAndClose(-1);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        this.close();
      }
    });
    this.el.addEventListener('blur', () => {
      if (this.isOpen) this._commitAndClose(0);
    });
  }
}
