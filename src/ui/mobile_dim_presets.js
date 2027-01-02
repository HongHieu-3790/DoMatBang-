export const SHEET_PRESETS = {
  wall_door: [750, 810, 900, 1000, 1200],
  door_double: [1200, 1400, 1600, 1800],
  window: [800, 1000, 1200, 1500, 1800],
  column: [200, 220, 250, 300],
  height_cos: [2200, 2600, 2700, 2800, 3000],
  beam_w: [150, 200, 220, 300, 400],
  beam_h: [2200, 2400, 2500, 2600],
  curtain_w: [150, 180, 200, 250],
  step_d: [50, 100, 120, 150, 200]
};

export function presetsFor(key) {
  if (key === 'door_dw') return SHEET_PRESETS.door_double;
  if (key === 'win_w') return SHEET_PRESETS.window;
  if (key === 'r1_mm' || key === 'r2_mm' || key === 'r3_mm') return SHEET_PRESETS.column;
  if (key === 'beam_w') return SHEET_PRESETS.beam_w;
  if (key === 'beam_h') return SHEET_PRESETS.beam_h;
  if (key === 'curtain_w') return SHEET_PRESETS.curtain_w;
  if (key === 'depth_mm') return SHEET_PRESETS.step_d;
  if (key === 'door_h' || key === 'cos_mm' || key === 'win_c1' || key === 'win_c2') return SHEET_PRESETS.height_cos;
  return SHEET_PRESETS.wall_door;
}

export const MOBILE_DIM_SHEET_HTML = `
  <div class="mds-head">
    <div class="mds-crumb" id="mdsCrumb">—</div>
    <button type="button" class="mds-close" id="mdsClose" aria-label="Đóng">✕</button>
  </div>
  <div id="mdsSingleWrap">
    <div class="mds-input-row">
      <button type="button" class="mds-step" id="mdsMinus">−50</button>
      <input type="number" id="mdsInput" class="mds-input" inputmode="numeric" step="10" aria-label="Kích thước mm">
      <button type="button" class="mds-step" id="mdsPlus">+50</button>
    </div>
  </div>
  <div id="mdsSwingWrap" class="mds-swing-bar" hidden></div>
  <div id="mdsMultiWrap" class="mds-multi-grid" hidden></div>
  <div id="mdsDiffPill" class="mds-diff-pill" hidden></div>
  <div class="mds-err" id="mdsErr" hidden></div>
  <div class="mds-presets" id="mdsPresets"></div>
  <div class="mds-nav" id="mdsNavSingle">
    <button type="button" class="mds-nav-btn" id="mdsPrev">◀ Đoạn trước</button>
    <button type="button" class="mds-nav-btn mds-next" id="mdsNext">Đoạn sau ➔</button>
  </div>
  <div class="mds-nav" id="mdsNavMulti" hidden>
    <button type="button" class="mds-nav-btn" id="mdsClearTarget" hidden>Xóa đối chiếu</button>
    <button type="button" class="mds-nav-btn isb-del" id="mdsDeleteBtn" hidden>✕ Xóa</button>
    <button type="button" class="mds-nav-btn mds-next" id="mdsMultiOk">Lưu & Đóng ✓</button>
  </div>`;

export function renderSwingButtonsHtml(swingControl) {
  const modeHtml = swingControl.options.map((o) =>
    `<button type="button" class="mds-swing-btn${o.value === swingControl.value ? ' active' : ''}" data-swing="${o.value}">${o.label}</button>`
  ).join('');
  const dirHtml = Array.isArray(swingControl.dirOptions)
    ? swingControl.dirOptions.map((o) =>
      `<button type="button" class="mds-swing-btn${o.value === (swingControl.dirValue || 'in') ? ' active' : ''}" data-dir="${o.value}">${o.label}</button>`
    ).join('')
    : '';
  return modeHtml + dirHtml;
}

export function refToggleMeta(axis, mode, anchor = 'left') {
  if (axis === 'horiz') {
    const dirArrow = anchor === 'right'
      ? '<line x1="4" y1="23" x2="21" y2="23"/><polyline points="17.5,20 22.5,23 17.5,26"/>'
      : '<line x1="24" y1="23" x2="7" y2="23"/><polyline points="10.5,20 5.5,23 10.5,26"/>';
    const dirTxt = anchor === 'right' ? 'sang tường phải' : 'sang tường trái';
    if (mode === 'left') {
      return {
        title: `Từ mép trái ${dirTxt} (chạm đổi tim/mép)`,
        svg: `<svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="22" height="14" rx="2"/><line x1="7" y1="6" x2="7" y2="14"/><line x1="7" y1="10" x2="19" y2="10"/><polyline points="15.5,7 20,10 15.5,13"/>${dirArrow}</svg>`
      };
    }
    if (mode === 'right') {
      return {
        title: `Từ mép phải ${dirTxt} (chạm đổi tim/mép)`,
        svg: `<svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="22" height="14" rx="2"/><line x1="21" y1="6" x2="21" y2="14"/><line x1="21" y1="10" x2="9" y2="10"/><polyline points="12.5,7 8,10 12.5,13"/>${dirArrow}</svg>`
      };
    }
    return {
      title: `Từ tim ${dirTxt} (chạm đổi tim/mép)`,
      svg: `<svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="22" height="14" rx="2"/><circle cx="14" cy="10" r="2.2" fill="currentColor" stroke="none"/>${dirArrow}</svg>`
    };
  }
  if (mode === 'bottom') {
    return {
      title: 'Từ mép dưới xuống sàn (chạm đổi tim/mép)',
      svg: '<svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="2.5" width="18" height="16.5" rx="1.5"/><line x1="8.5" y1="7" x2="19.5" y2="7"/><line x1="8.5" y1="13" x2="19.5" y2="13"/><line x1="14" y1="13" x2="14" y2="21"/><polygon points="10,20.5 14,27 18,20.5" fill="currentColor" stroke="none"/></svg>'
    };
  }
  if (mode === 'top') {
    return {
      title: 'Từ mép trên xuống sàn (chạm đổi tim/mép)',
      svg: '<svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="2.5" width="18" height="16.5" rx="1.5"/><line x1="8.5" y1="7" x2="19.5" y2="7"/><line x1="8.5" y1="13" x2="19.5" y2="13"/><line x1="14" y1="7" x2="14" y2="21"/><polygon points="10,20.5 14,27 18,20.5" fill="currentColor" stroke="none"/></svg>'
    };
  }
  return {
    title: 'Từ tim xuống sàn (chạm đổi tim/mép)',
    svg: '<svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="2.5" width="18" height="16.5" rx="1.5"/><line x1="8.5" y1="7" x2="19.5" y2="7"/><line x1="8.5" y1="13" x2="19.5" y2="13"/><circle cx="14" cy="10" r="1.9" fill="currentColor" stroke="none"/><line x1="14" y1="10" x2="14" y2="21"/><polygon points="10,20.5 14,27 18,20.5" fill="currentColor" stroke="none"/></svg>'
  };
}

export function renderMultiFieldsHtml(fields) {
  return fields.map((f) => {
    const inp = `<input type="number" class="mds-input mds-m-inp" data-key="${f.key}" data-hl="${f.highlightKey || ''}" data-preset="${f.presetKey || f.key}" data-min="${f.min ?? 0}" data-max="${f.max ?? 30000}" inputmode="numeric" value="${f.value}">`;
    if (f.refToggle) {
      const anc = f.refToggle.anchor || 'left';
      const m = refToggleMeta(f.refToggle.axis, f.refToggle.mode, anc);
      const dirBtn = f.refToggle.axis === 'horiz'
        ? `<button type="button" class="mds-dir-btn" data-anchor="${anc}" title="${anc === 'right' ? 'Đang đo sang tường phải (chạm đổi tường trái)' : 'Đang đo sang tường trái (chạm đổi tường phải)'}">${anc === 'right' ? '→' : '←'}</button>`
        : '';
      return `<div class="mds-field"><span class="mds-lbl">${f.label}</span><div class="mds-ref-row"><button type="button" class="mds-ref-btn" data-axis="${f.refToggle.axis}" data-refkey="${f.refToggle.key || ''}" data-mode="${f.refToggle.mode}" data-anchor="${anc}" title="${m.title}" aria-label="${m.title}">${m.svg}</button>${dirBtn}${inp}</div></div>`;
    }
    return `<label class="mds-field"><span>${f.label}</span>${inp}</label>`;
  }).join('');
}

export function renderPresetsHtml(key) {
  return presetsFor(key).map((v) => `<button type="button" class="mds-chip" data-val="${v}">${v}</button>`).join('');
}

export function buildDiffBannerContent(multiSpec, targetVal) {
  if (!multiSpec || (!multiSpec.compareTotalMm && !multiSpec.note)) return { hidden: true };
  if (multiSpec.compareTotalMm) {
    const target = Number(targetVal) || 0;
    const sum = multiSpec.compareTotalMm;
    const delta = sum - target;
    const ok = target > 0 && delta === 0;
    return {
      hidden: false,
      html: target > 0
        ? `Tổng máy cộng: <b>${sum}</b> • Chênh lệch Δ: <b class="${ok ? 'ok' : 'err'}">${delta === 0 ? '0 mm ✓' : `${delta > 0 ? '+' : ''}${delta} mm`}</b>`
        : `Tổng máy cộng: <b>${sum} mm</b> — nhập số thực đo để đối chiếu Δ`
    };
  }
  return { hidden: false, text: multiSpec.note };
}

export function handleMultiRefToggleClick(e, multiSpec, onApplyMulti) {
  const dirBtn = e.target.closest('.mds-dir-btn');
  if (dirBtn && multiSpec) {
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
    onApplyMulti?.(multiSpec, { anchor: nextAnc });
    return true;
  }
  const btn = e.target.closest('.mds-ref-btn');
  if (!btn || !multiSpec) return false;
  const axis = btn.dataset.axis;
  const cycle = axis === 'horiz' ? ['center', 'left', 'right'] : ['center', 'bottom', 'top'];
  const cur = btn.dataset.mode || 'center';
  const next = cycle[(cycle.indexOf(cur) + 1) % cycle.length];
  btn.dataset.mode = next;
  const meta = refToggleMeta(axis, next, btn.dataset.anchor || 'left');
  btn.title = meta.title;
  btn.setAttribute('aria-label', meta.title);
  btn.innerHTML = meta.svg;
  if (axis === 'horiz') onApplyMulti?.(multiSpec, { ref_mode: next });
  else onApplyMulti?.(multiSpec, { [btn.dataset.refkey || 'z_ref_mode']: next });
  return true;
}
