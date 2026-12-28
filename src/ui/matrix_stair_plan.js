import {
  TOWNHOUSE_STAIR_SPEC as SPEC,
  createDefaultStairLanding,
  normalizeStairLanding
} from '../data/townhouse_stair.js';
import {
  buildUnderStairElevASvg,
  buildUnderStairElevBSvg
} from './matrix_stair_detail.js';

const fmt = (v) => (v === null || v === undefined ? '___' : String(v));

export function buildStairPlanHtml() {
  return `
    <div class="mx-stair-wrap" id="mxStairWrap" hidden>
      <div class="mx-custom-hint">
        Chạm thẳng vào số <code>___</code> trên bản vẽ để nhập đo đạc (mm). Dùng nút xoay / lật ở góc phải để khớp hướng nhà.
      </div>
      <div class="mx-stair-scroll">
        <section class="mx-stair-card mx-stair-sheet">
          <div class="mx-stair-card-head">
            <strong>1. Mặt bằng tầng &amp; Cầu thang (trục 1–6)</strong>
            <div class="mx-stair-xf-group" role="group" aria-label="Xoay và lật mặt bằng nhà phố">
              <button type="button" class="mx-xf-btn" id="mxStairRotBtn" title="Xoay 90°" aria-label="Xoay 90 độ">
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-3.2-6.9"/><polyline points="21 3 21 9 15 9"/><rect x="8.5" y="10" width="7" height="6" rx="1" fill="rgba(20,184,166,0.28)" stroke="#14b8a6" stroke-width="1.6"/></svg>
              </button>
              <button type="button" class="mx-xf-btn" id="mxStairFlipXBtn" title="Lật trái / phải" aria-label="Lật trái phải">
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="3" x2="12" y2="21" stroke-dasharray="2 2"/><polygon points="4,17 9,7 9,17" fill="rgba(20,184,166,0.35)" stroke="#14b8a6"/><polygon points="20,17 15,7 15,17" fill="none" stroke="currentColor"/></svg>
              </button>
              <button type="button" class="mx-xf-btn" id="mxStairFlipYBtn" title="Lật trên / dưới" aria-label="Lật trên dưới">
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="3" y1="12" x2="21" y2="12" stroke-dasharray="2 2"/><polygon points="7,4 17,9 7,9" fill="rgba(20,184,166,0.35)" stroke="#14b8a6"/><polygon points="7,20 17,15 7,15" fill="none" stroke="currentColor"/></svg>
              </button>
            </div>
          </div>
          <svg id="mxStairPlanSvg" class="mx-stair-svg" viewBox="-1200 -700 18900 5000" preserveAspectRatio="xMidYMid meet"></svg>

          <div class="mx-stair-pair">
            <div class="mx-stair-subcard mx-stair-subcard-a">
              <div class="mx-stair-card-head">
                <strong>2. Mặt đứng A — Gầm cầu thang</strong>
                <span class="mx-stair-badge" id="mxStairDirBadge">Thuận</span>
              </div>
              <svg id="mxStairElevASvg" class="mx-stair-svg mx-stair-elev-svg" viewBox="0 0 760 264" preserveAspectRatio="xMidYMid meet"></svg>
            </div>

            <div class="mx-stair-subcard mx-stair-subcard-b">
              <div class="mx-stair-card-head">
                <strong>3. Mặt đứng B — Vế đối diện</strong>
              </div>
              <svg id="mxStairElevBSvg" class="mx-stair-svg mx-stair-elev-svg" viewBox="0 0 760 256" preserveAspectRatio="xMidYMid meet"></svg>
            </div>
          </div>

          <label class="mx-stair-note"><span>Ghi chú hiện trường</span><input type="text" id="mxStairNote" placeholder="Ổ điện, đèn, ống nước... (để trống nếu chưa có)"></label>
        </section>
      </div>
      <div class="mx-custom-bar">
        <button type="button" class="btn-ghost" id="mxStairResetBtn">Đặt lại số đo</button>
        <button type="button" class="btn-primary" id="mxStairSaveBtn">Lưu thông số</button>
      </div>
    </div>`;
}

export class MatrixStairPlan {
  /** @param {HTMLElement} root @param {{ store: any, onToast?: (msg: string, err?: boolean) => void }} opts */
  constructor(root, opts) {
    this.root = root;
    this.store = opts.store;
    this.onToast = opts.onToast;
    this.wrap = root.querySelector('#mxStairWrap');
    this.planSvg = root.querySelector('#mxStairPlanSvg');
    this.elevASvg = root.querySelector('#mxStairElevASvg');
    this.elevBSvg = root.querySelector('#mxStairElevBSvg');
    this.rotBtn = root.querySelector('#mxStairRotBtn');
    this.flipXBtn = root.querySelector('#mxStairFlipXBtn');
    this.flipYBtn = root.querySelector('#mxStairFlipYBtn');
    this.dirBadge = root.querySelector('#mxStairDirBadge');
    this.noteInp = root.querySelector('#mxStairNote');
    this._closeInline = null;
    this.data = this._loadFromStore();
    this._bind();
    this.render();
  }

  _loadFromStore() {
    return normalizeStairLanding(this.store?.doc?.townhouse_stair);
  }

  _persist(silent = true) {
    if (!this.store?.doc) return;
    this.store.doc.townhouse_stair = { ...this.data };
    this.store.scheduleSave?.();
    if (!silent) this.onToast?.('Đã lưu thông số mặt bằng & gầm cầu thang', false);
  }

  show() {
    this.data = this._loadFromStore();
    this.wrap.hidden = false;
    this._syncMeta();
    this.render();
  }

  hide() {
    this._closeInline?.();
    this.wrap.hidden = true;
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

  _focusField(sk, targetEl) {
    if (!targetEl || !this.wrap) return;
    const card = targetEl.closest('.mx-stair-subcard') || targetEl.closest('.mx-stair-card') || this.wrap;
    card.style.position = 'relative';
    this._closeInline?.();
    const cRect = card.getBoundingClientRect();
    const tRect = targetEl.getBoundingClientRect();
    const w = Math.max(88, Math.min(126, Math.round(tRect.width) + 20));
    const h = 34;
    const cx = (tRect.left - cRect.left) + tRect.width / 2;
    const cy = (tRect.top - cRect.top) + tRect.height / 2;
    const left = Math.max(6, Math.min(cRect.width - w - 6, cx - w / 2));
    const top = Math.max(6, Math.min(cRect.height - h - 6, cy - h / 2));

    const inp = document.createElement('input');
    inp.type = 'number';
    inp.inputMode = 'numeric';
    inp.className = 'inline-dim-input';
    inp.placeholder = 'mm';
    inp.value = this.data[sk] === null ? '' : String(this.data[sk]);
    inp.style.width = `${w}px`;
    inp.style.height = `${h}px`;
    inp.style.left = `${Math.round(left)}px`;
    inp.style.top = `${Math.round(top)}px`;
    card.appendChild(inp);

    let closed = false;
    const finish = (save) => {
      if (closed) return;
      closed = true;
      this._closeInline = null;
      if (save) {
        const raw = inp.value.trim();
        this.data[sk] = raw === '' ? null : (Number.isFinite(Number(raw)) && Number(raw) > 0 ? Math.round(Number(raw)) : null);
        this._persist(true);
        this.renderPlan();
        this.renderDetails();
      }
      inp.remove();
    };
    this._closeInline = () => finish(true);
    inp.addEventListener('pointerdown', (ev) => ev.stopPropagation());
    inp.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') { ev.preventDefault(); finish(true); }
      else if (ev.key === 'Escape') { ev.preventDefault(); finish(false); }
    });
    inp.addEventListener('blur', () => finish(true));
    try { inp.focus({ preventScroll: true }); inp.select(); } catch (_) {}
  }

  _bind() {
    this.rotBtn?.addEventListener('click', () => {
      this.data.rot = ((Number(this.data.rot) || 0) + 90) % 360;
      this._syncMeta();
      this._persist(true);
      this.renderPlan();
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
      this.renderPlan();
    });
    const onSvgTap = (e) => {
      const target = e.target.closest('[data-edit-sk]');
      if (target) this._focusField(target.dataset.editSk, target);
    };
    this.planSvg?.addEventListener('click', onSvgTap);
    this.elevASvg?.addEventListener('click', onSvgTap);
    this.elevBSvg?.addEventListener('click', onSvgTap);

    this.noteInp?.addEventListener('input', () => { this.data.note = this.noteInp.value; });
    this.noteInp?.addEventListener('change', () => this._persist(true));
    this.wrap.querySelector('#mxStairResetBtn')?.addEventListener('click', () => {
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
    this.wrap.querySelector('#mxStairSaveBtn')?.addEventListener('click', () => this._persist(false));
  }

  render() {
    this._syncMeta();
    this.renderPlan();
    this.renderDetails();
  }

  renderDetails() {
    const f = Boolean(this.data.flipped);
    this.elevASvg.innerHTML = buildUnderStairElevASvg(this.data, f);
    this.elevBSvg.innerHTML = buildUnderStairElevBSvg(this.data, f);
  }

  renderPlan() {
    const W = SPEC.total_len_mm - SPEC.wall_t_mm;
    const H = 3340;
    const st = SPEC.stair;
    const wt = SPEC.wall_t_mm;
    const f = Boolean(this.data.flipped);
    const fy = Boolean(this.data.flipY);
    const rot = Number(this.data.rot) || 0;
    const mapX = (x) => (f ? W - x : x);
    const mapRect = (x, w) => (f ? W - (x + w) : x);
    const parts = [];

    for (const ax of SPEC.axes_x) {
      const axX = mapX(ax.x);
      parts.push(`<line x1="${axX}" y1="-420" x2="${axX}" y2="${H + 260}" stroke="#334155" stroke-width="26" stroke-dasharray="140 100"/>`);
      parts.push(`<circle cx="${axX}" cy="-500" r="190" fill="#0f172a" stroke="#64748b" stroke-width="26"/>`);
      parts.push(`<text x="${axX}" y="-430" text-anchor="middle" fill="#cbd5e1" font-size="210" font-weight="700">${ax.label}</text>`);
    }

    const ovX = f ? W : -SPEC.overhang_left_mm;
    parts.push(`<rect x="${ovX}" y="0" width="${SPEC.overhang_left_mm}" height="${H}" fill="rgba(148,163,184,0.08)" stroke="#64748b" stroke-width="26" stroke-dasharray="100 80"/>`);
    parts.push(`<text x="${ovX + SPEC.overhang_left_mm / 2}" y="${H / 2 + 70}" text-anchor="middle" fill="#94a3b8" font-size="200">900</text>`);
    parts.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="#0f172a" stroke="#e2e8f0" stroke-width="${wt}"/>`);

    const sy = wt;
    const sh = H - wt - SPEC.corridor_right_mm;
    const landH = st.landing_depth_mm;
    const stX = mapRect(st.x_start, st.width_mm);
    parts.push(`<rect x="${stX}" y="${sy}" width="${st.width_mm}" height="${sh}" fill="rgba(20,184,166,0.10)" stroke="#14b8a6" stroke-width="38"/>`);
    parts.push(`<rect x="${stX}" y="${sy}" width="${st.width_mm}" height="${landH}" fill="rgba(20,184,166,0.34)" stroke="#2dd4bf" stroke-width="36"/>`);
    parts.push(`<text x="${stX + st.width_mm / 2}" y="${sy + landH / 2 + 75}" text-anchor="middle" fill="#ccfbf1" font-size="210" font-weight="800" data-edit-sk="plan_landing_d_mm" style="cursor:pointer">${fmt(this.data.plan_landing_d_mm)}</text>`);

    const flY = sy + landH;
    const flH = sh - landH;
    const leftFlX = mapRect(st.x_start, st.flight_w_mm);
    const voidX = mapRect(st.x_start + st.flight_w_mm, st.void_w_mm);
    const rightFlW = st.width_mm - st.flight_w_mm - st.void_w_mm;
    const rightFlX = mapRect(st.x_start + st.flight_w_mm + st.void_w_mm, rightFlW);

    parts.push(`<rect x="${voidX}" y="${flY}" width="${st.void_w_mm}" height="${flH}" fill="#020617" stroke="#64748b" stroke-width="24"/>`);
    parts.push(`<text x="${voidX + st.void_w_mm / 2}" y="${flY + flH / 2 + 65}" text-anchor="middle" fill="#94a3b8" font-size="165" data-edit-sk="plan_void_mm" style="cursor:pointer">${fmt(this.data.plan_void_mm)}</text>`);
    for (let i = 1; i <= 5; i++) {
      const ty = flY + (flH * i) / 6;
      parts.push(`<line x1="${leftFlX}" y1="${ty}" x2="${leftFlX + st.flight_w_mm}" y2="${ty}" stroke="#5eead4" stroke-width="20"/>`);
      parts.push(`<line x1="${rightFlX}" y1="${ty}" x2="${rightFlX + rightFlW}" y2="${ty}" stroke="#5eead4" stroke-width="20"/>`);
    }
    const boxAX = f ? leftFlX : voidX;
    const boxAW = f ? (st.flight_w_mm + st.void_w_mm) : (st.void_w_mm + rightFlW);
    parts.push(`<rect x="${boxAX}" y="${sy}" width="${boxAW}" height="${sh}" fill="rgba(239,68,68,0.12)" stroke="#ef4444" stroke-width="46"/>`);
    parts.push(`<text x="${boxAX + boxAW / 2}" y="${sy + sh + 340}" text-anchor="middle" fill="#fca5a5" font-size="250" font-weight="800">A</text>`);
    const boxBX = f ? rightFlX : leftFlX;
    const boxBW = f ? rightFlW : st.flight_w_mm;
    parts.push(`<rect x="${boxBX}" y="${flY}" width="${boxBW}" height="${flH}" fill="rgba(245,158,11,0.16)" stroke="#f59e0b" stroke-width="42"/>`);
    parts.push(`<text x="${boxBX + boxBW / 2}" y="${flY + flH + 340}" text-anchor="middle" fill="#fde68a" font-size="250" font-weight="800">B</text>`);

    parts.push(`<text x="${leftFlX + st.flight_w_mm / 2}" y="${flY + flH / 2 + 65}" text-anchor="middle" fill="#ccfbf1" font-size="155" font-weight="700" data-edit-sk="${f ? 'plan_flight_r_mm' : 'plan_flight_l_mm'}" style="cursor:pointer">${fmt(f ? this.data.plan_flight_r_mm : this.data.plan_flight_l_mm)}</text>`);
    parts.push(`<text x="${rightFlX + rightFlW / 2}" y="${flY + flH / 2 + 65}" text-anchor="middle" fill="#ccfbf1" font-size="155" font-weight="700" data-edit-sk="${f ? 'plan_flight_l_mm' : 'plan_flight_r_mm'}" style="cursor:pointer">${fmt(f ? this.data.plan_flight_l_mm : this.data.plan_flight_r_mm)}</text>`);

    const colS = 220;
    for (const ax of SPEC.axes_x) {
      const axX = mapX(ax.x);
      parts.push(`<rect x="${axX - colS / 2}" y="-30" width="${colS}" height="${colS}" fill="#f59e0b" rx="20"/>`);
      parts.push(`<rect x="${axX - colS / 2}" y="${H - colS + 30}" width="${colS}" height="${colS}" fill="#f59e0b" rx="20"/>`);
    }

    parts.push(`<line x1="0" y1="${H + 460}" x2="${W}" y2="${H + 460}" stroke="#94a3b8" stroke-width="28"/>`);
    parts.push(`<text x="${W / 2}" y="${H + 780}" text-anchor="middle" fill="#e2e8f0" font-size="230" font-weight="700" data-edit-sk="plan_width_mm" style="cursor:pointer">${SPEC.total_len_mm} • ${fmt(this.data.plan_width_mm)} • ${fmt(this.data.plan_depth_mm)}</text>`);
    parts.push(`<text x="${f ? 13500 : 1900}" y="${H / 2 + 90}" text-anchor="middle" fill="#64748b" font-size="240" font-weight="600">${SPEC.left_clear_w_mm} × ${SPEC.left_len_mm}</text>`);
    parts.push(`<text x="${f ? 1900 : 13500}" y="${H / 2 + 90}" text-anchor="middle" fill="#64748b" font-size="240" font-weight="600">${SPEC.right_clear_w_mm} × ${SPEC.right_len_mm}</text>`);

    const isVert = rot === 90 || rot === 270;
    this.planSvg.setAttribute('viewBox', isVert ? '5800 -6600 5000 18900' : '-1200 -700 18900 5000');
    const cx = W / 2, cy = H / 2;
    const tf = [];
    if (rot) tf.push(`rotate(${rot} ${cx} ${cy})`);
    if (fy) tf.push(`translate(0 ${H}) scale(1 -1)`);
    this.planSvg.innerHTML = tf.length ? `<g transform="${tf.join(' ')}">${parts.join('')}</g>` : parts.join('');
  }
}
