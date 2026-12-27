import {
  TOWNHOUSE_STAIR_SPEC as SPEC,
  createDefaultStairLanding,
  normalizeStairLanding,
  computeUnderLandingClear
} from '../data/townhouse_stair.js';
import {
  buildLandingPlanDetailSvg,
  buildLandingFrontElevSvg,
  buildLandingSideElevSvg,
  buildDetailFieldsHtml
} from './matrix_stair_detail.js';

const fmt = (v, suffix = '') => (v === null || v === undefined ? '___' : `${v}${suffix}`);

export function buildStairPlanHtml() {
  return `
    <div class="mx-stair-wrap" id="mxStairWrap" hidden>
      <div class="mx-custom-hint">
        Mặt bằng nhà phố + cầu thang (bỏ 2 WC &amp; thang máy). Bản bổ chi tiết <b>chiếu nghỉ</b> để trống toàn bộ số đo thực tế.
      </div>
      <div class="mx-stair-scroll">
        <section class="mx-stair-card">
          <div class="mx-stair-card-head">
            <strong>1. Mặt bằng tầng &amp; Cầu thang (trục 1–6)</strong>
            <label class="mx-stair-toggle">
              <input type="checkbox" id="mxStairShowExcl">
              <span>Hiện 3 vùng gạch chéo</span>
            </label>
          </div>
          <svg id="mxStairPlanSvg" class="mx-stair-svg" viewBox="-1200 -700 18900 4900" preserveAspectRatio="xMidYMid meet"></svg>
        </section>

        <section class="mx-stair-card">
          <div class="mx-stair-card-head">
            <strong>2. Mặt bằng bổ chi tiết khu Chiếu nghỉ</strong>
            <span class="mx-stair-badge" id="mxStairClearBadge">Gầm: ___</span>
          </div>
          <svg id="mxStairDetailPlanSvg" class="mx-stair-svg mx-stair-elev-svg" viewBox="0 0 760 228" preserveAspectRatio="xMidYMid meet"></svg>
        </section>

        <section class="mx-stair-card">
          <div class="mx-stair-card-head">
            <strong>3. Mặt đứng chiếu nghỉ (nhìn thẳng tường hậu)</strong>
          </div>
          <svg id="mxStairFrontElevSvg" class="mx-stair-svg mx-stair-elev-svg" viewBox="0 0 760 256" preserveAspectRatio="xMidYMid meet"></svg>
        </section>

        <section class="mx-stair-card">
          <div class="mx-stair-card-head">
            <strong>4. Mặt cắt / Mặt bên chiếu nghỉ (nhìn ngang)</strong>
          </div>
          <svg id="mxStairElevSvg" class="mx-stair-svg mx-stair-elev-svg" viewBox="0 0 760 264" preserveAspectRatio="xMidYMid meet"></svg>
        </section>

        <section class="mx-stair-card">
          <div class="mx-stair-card-head">
            <strong>5. Bảng điền thông số đo đạc chiếu nghỉ</strong>
          </div>
          ${buildDetailFieldsHtml()}
        </section>
      </div>
      <div class="mx-custom-bar">
        <button type="button" class="btn-ghost" id="mxStairResetBtn">Đặt lại số đo</button>
        <button type="button" class="btn-primary" id="mxStairSaveBtn">Lưu chiếu nghỉ</button>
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
    this.detailPlanSvg = root.querySelector('#mxStairDetailPlanSvg');
    this.frontElevSvg = root.querySelector('#mxStairFrontElevSvg');
    this.elevSvg = root.querySelector('#mxStairElevSvg');
    this.exclChk = root.querySelector('#mxStairShowExcl');
    this.noteInp = root.querySelector('#mxStairNote');
    this.clearBadge = root.querySelector('#mxStairClearBadge');
    this.showExcluded = false;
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
    if (!silent) this.onToast?.('Đã lưu thông số chiếu nghỉ', false);
  }

  show() {
    this.data = this._loadFromStore();
    this.wrap.hidden = false;
    this._syncInputs();
    this.render();
  }

  hide() {
    this.wrap.hidden = true;
  }

  _syncInputs() {
    this.wrap.querySelectorAll('input[data-sk]').forEach((inp) => {
      const k = inp.dataset.sk;
      inp.value = this.data[k] === null ? '' : String(this.data[k]);
    });
    if (this.noteInp) this.noteInp.value = this.data.note || '';
  }

  _bind() {
    this.exclChk?.addEventListener('change', () => {
      this.showExcluded = Boolean(this.exclChk.checked);
      this.renderPlan();
    });
    this.wrap.querySelectorAll('input[data-sk]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const k = inp.dataset.sk;
        const raw = inp.value.trim();
        this.data[k] = raw === '' ? null : (Number.isFinite(Number(raw)) && Number(raw) > 0 ? Math.round(Number(raw)) : null);
        this.renderDetails();
      });
      inp.addEventListener('change', () => this._persist(true));
    });
    this.noteInp?.addEventListener('input', () => {
      this.data.note = this.noteInp.value;
    });
    this.noteInp?.addEventListener('change', () => this._persist(true));
    this.wrap.querySelector('#mxStairResetBtn')?.addEventListener('click', () => {
      this.data = createDefaultStairLanding();
      this._syncInputs();
      this._persist(true);
      this.renderDetails();
      this.onToast?.('Đã đặt lại số đo chiếu nghỉ về trống', false);
    });
    this.wrap.querySelector('#mxStairSaveBtn')?.addEventListener('click', () => {
      this._persist(false);
    });
  }

  render() {
    this._syncInputs();
    this.renderPlan();
    this.renderDetails();
  }

  renderDetails() {
    const clearH = computeUnderLandingClear(this.data);
    this.clearBadge.textContent = `Gầm: ${fmt(clearH, ' mm')}`;
    this.detailPlanSvg.innerHTML = buildLandingPlanDetailSvg(this.data);
    this.frontElevSvg.innerHTML = buildLandingFrontElevSvg(this.data);
    this.elevSvg.innerHTML = buildLandingSideElevSvg(this.data);
  }

  renderPlan() {
    const W = SPEC.total_len_mm - SPEC.wall_t_mm;
    const H = 3340;
    const st = SPEC.stair;
    const wt = SPEC.wall_t_mm;
    const parts = [];

    for (const ax of SPEC.axes_x) {
      parts.push(`<line x1="${ax.x}" y1="-420" x2="${ax.x}" y2="${H + 260}" stroke="#334155" stroke-width="26" stroke-dasharray="140 100"/>`);
      parts.push(`<circle cx="${ax.x}" cy="-500" r="190" fill="#0f172a" stroke="#64748b" stroke-width="26"/>`);
      parts.push(`<text x="${ax.x}" y="-430" text-anchor="middle" fill="#cbd5e1" font-size="210" font-weight="700">${ax.label}</text>`);
    }

    parts.push(`<rect x="${-SPEC.overhang_left_mm}" y="0" width="${SPEC.overhang_left_mm}" height="${H}" fill="rgba(148,163,184,0.08)" stroke="#64748b" stroke-width="26" stroke-dasharray="100 80"/>`);
    parts.push(`<text x="${-SPEC.overhang_left_mm / 2}" y="${H / 2 + 70}" text-anchor="middle" fill="#94a3b8" font-size="200">900</text>`);
    parts.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="#0f172a" stroke="#e2e8f0" stroke-width="${wt}"/>`);

    if (this.showExcluded) {
      for (const z of SPEC.excluded_zones) {
        parts.push(`<rect x="${z.x}" y="${z.y}" width="${z.w}" height="${z.h}" fill="rgba(239,68,68,0.12)" stroke="#ef4444" stroke-width="28" stroke-dasharray="120 80"/>`);
        parts.push(`<line x1="${z.x}" y1="${z.y}" x2="${z.x + z.w}" y2="${z.y + z.h}" stroke="#ef4444" stroke-width="32"/>`);
        parts.push(`<line x1="${z.x + z.w}" y1="${z.y}" x2="${z.x}" y2="${z.y + z.h}" stroke="#ef4444" stroke-width="32"/>`);
        parts.push(`<text x="${z.x + z.w / 2}" y="${z.y + z.h / 2 + 70}" text-anchor="middle" fill="#fca5a5" font-size="185" font-weight="700">${z.label}</text>`);
      }
    }

    const sy = wt;
    const sh = H - wt - SPEC.corridor_right_mm;
    const landH = st.landing_depth_mm;
    parts.push(`<rect x="${st.x_start}" y="${sy}" width="${st.width_mm}" height="${sh}" fill="rgba(20,184,166,0.10)" stroke="#14b8a6" stroke-width="38"/>`);
    parts.push(`<rect x="${st.x_start}" y="${sy}" width="${st.width_mm}" height="${landH}" fill="rgba(20,184,166,0.34)" stroke="#2dd4bf" stroke-width="36"/>`);
    parts.push(`<text x="${st.x_start + st.width_mm / 2}" y="${sy + landH / 2 + 75}" text-anchor="middle" fill="#ccfbf1" font-size="220" font-weight="800">CHIẾU NGHỈ</text>`);

    const flY = sy + landH;
    const flH = sh - landH;
    const voidX = st.x_start + st.flight_w_mm;
    const rightFlX = voidX + st.void_w_mm;
    const rightFlW = st.x_start + st.width_mm - rightFlX;
    parts.push(`<rect x="${voidX}" y="${flY}" width="${st.void_w_mm}" height="${flH}" fill="#020617" stroke="#64748b" stroke-width="24"/>`);
    parts.push(`<text x="${voidX + st.void_w_mm / 2}" y="${flY + flH / 2 + 65}" text-anchor="middle" fill="#94a3b8" font-size="175">960</text>`);
    for (let i = 1; i <= 5; i++) {
      const ty = flY + (flH * i) / 6;
      parts.push(`<line x1="${st.x_start}" y1="${ty}" x2="${st.x_start + st.flight_w_mm}" y2="${ty}" stroke="#5eead4" stroke-width="20"/>`);
      parts.push(`<line x1="${rightFlX}" y1="${ty}" x2="${rightFlX + rightFlW}" y2="${ty}" stroke="#5eead4" stroke-width="20"/>`);
    }

    const colS = 220;
    for (const ax of SPEC.axes_x) {
      parts.push(`<rect x="${ax.x - colS / 2}" y="-30" width="${colS}" height="${colS}" fill="#f59e0b" rx="20"/>`);
      parts.push(`<rect x="${ax.x - colS / 2}" y="${H - colS + 30}" width="${colS}" height="${colS}" fill="#f59e0b" rx="20"/>`);
    }

    parts.push(`<line x1="0" y1="${H + 460}" x2="${W}" y2="${H + 460}" stroke="#94a3b8" stroke-width="28"/>`);
    parts.push(`<text x="${W / 2}" y="${H + 740}" text-anchor="middle" fill="#e2e8f0" font-size="230" font-weight="700">Tổng ${SPEC.total_len_mm} mm • Ô thang ${st.width_mm} mm</text>`);
    parts.push(`<text x="1900" y="${H / 2 + 90}" text-anchor="middle" fill="#64748b" font-size="240" font-weight="600">${SPEC.left_clear_w_mm} × ${SPEC.left_len_mm}</text>`);
    parts.push(`<text x="13500" y="${H / 2 + 90}" text-anchor="middle" fill="#64748b" font-size="240" font-weight="600">${SPEC.right_clear_w_mm} × ${SPEC.right_len_mm}</text>`);

    this.planSvg.innerHTML = parts.join('');
  }
}
