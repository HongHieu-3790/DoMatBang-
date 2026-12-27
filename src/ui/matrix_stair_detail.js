import { computeUnderLandingClear, computeLandingSpanSum } from '../data/townhouse_stair.js';

const fmt = (v, suffix = '') => (v === null || v === undefined ? '___' : `${v}${suffix}`);

export function buildLandingPlanDetailSvg(d) {
  const spanSum = computeLandingSpanSum(d);
  const wLabel = d.landing_width_mm !== null ? String(d.landing_width_mm) : (spanSum !== null ? `${spanSum}*` : '___');
  return [
    // Back wall
    `<rect x="120" y="34" width="520" height="22" fill="#1e293b" stroke="#94a3b8" stroke-width="1.8"/>`,
    `<text x="380" y="24" text-anchor="middle" fill="#cbd5e1" font-size="11" font-weight="700" font-family="monospace">Rộng tổng chiếu nghỉ: ${wLabel} (Tường hậu dày: ${fmt(d.back_wall_t_mm)})</text>`,
    // Window slot on back wall
    `<rect x="300" y="36" width="160" height="18" fill="rgba(56,189,248,0.22)" stroke="#38bdf8" stroke-width="1.6"/>`,
    `<text x="380" y="49" text-anchor="middle" fill="#bae6fd" font-size="10" font-weight="700" font-family="monospace">Cửa sổ: ${fmt(d.win_w_mm)}</text>`,
    // Corner columns
    `<rect x="120" y="56" width="38" height="38" fill="rgba(245,158,11,0.35)" stroke="#f59e0b" stroke-width="1.6"/>`,
    `<text x="112" y="79" text-anchor="end" fill="#fde68a" font-size="10" font-family="monospace">Cột T: ${fmt(d.col_left_mm)}</text>`,
    `<rect x="602" y="56" width="38" height="38" fill="rgba(245,158,11,0.35)" stroke="#f59e0b" stroke-width="1.6"/>`,
    `<text x="648" y="79" text-anchor="start" fill="#fde68a" font-size="10" font-family="monospace">Cột P: ${fmt(d.col_right_mm)}</text>`,
    // Landing slab
    `<rect x="120" y="56" width="520" height="92" fill="rgba(20,184,166,0.26)" stroke="#2dd4bf" stroke-width="2.4"/>`,
    `<text x="380" y="106" text-anchor="middle" fill="#ccfbf1" font-size="14" font-weight="800">CHIẾU NGHỈ</text>`,
    // Left / void / right strips below landing
    `<rect x="120" y="148" width="175" height="62" fill="rgba(20,184,166,0.08)" stroke="#5eead4" stroke-width="1.4" stroke-dasharray="4 3"/>`,
    `<text x="207" y="182" text-anchor="middle" fill="#99f6e4" font-size="11" font-family="monospace">Vế trái: ${fmt(d.flight_left_w_mm)}</text>`,
    `<rect x="295" y="148" width="170" height="62" fill="#020617" stroke="#64748b" stroke-width="1.4"/>`,
    `<text x="380" y="182" text-anchor="middle" fill="#94a3b8" font-size="11" font-family="monospace">Khe giữa: ${fmt(d.void_w_mm)}</text>`,
    `<rect x="465" y="148" width="175" height="62" fill="rgba(20,184,166,0.08)" stroke="#5eead4" stroke-width="1.4" stroke-dasharray="4 3"/>`,
    `<text x="552" y="182" text-anchor="middle" fill="#99f6e4" font-size="11" font-family="monospace">Vế phải: ${fmt(d.flight_right_w_mm)}</text>`,
    // Depth dim on right
    `<line x1="658" y1="56" x2="658" y2="148" stroke="#2dd4bf" stroke-width="1.8"/>`,
    `<line x1="650" y1="56" x2="666" y2="56" stroke="#2dd4bf" stroke-width="1.8"/>`,
    `<line x1="650" y1="148" x2="666" y2="148" stroke="#2dd4bf" stroke-width="1.8"/>`,
    `<text x="670" y="106" fill="#5eead4" font-size="11" font-weight="700" font-family="monospace">Sâu: ${fmt(d.landing_depth_mm)}</text>`,
    // Left/right offsets to window
    `<text x="210" y="72" text-anchor="middle" fill="#7dd3fc" font-size="10" font-family="monospace">Trái: ${fmt(d.win_left_mm)}</text>`,
    `<text x="550" y="72" text-anchor="middle" fill="#7dd3fc" font-size="10" font-family="monospace">Phải: ${fmt(d.win_right_mm)}</text>`
  ].join('');
}

export function buildLandingFrontElevSvg(d) {
  const clearH = computeUnderLandingClear(d);
  return [
    // Floor datum & ceiling
    `<line x1="50" y1="226" x2="710" y2="226" stroke="#cbd5e1" stroke-width="2.4"/>`,
    `<text x="56" y="242" fill="#94a3b8" font-size="10.5" font-family="monospace">Sàn hiện trạng</text>`,
    `<line x1="120" y1="28" x2="640" y2="28" stroke="#64748b" stroke-width="1.5" stroke-dasharray="6 4"/>`,
    `<text x="646" y="32" fill="#94a3b8" font-size="10.5" font-family="monospace">Trần</text>`,
    // Beam drop at top
    `<rect x="120" y="28" width="520" height="22" fill="rgba(99,102,241,0.28)" stroke="#818cf8" stroke-width="1.5" stroke-dasharray="5 3"/>`,
    `<text x="380" y="43" text-anchor="middle" fill="#c7d2fe" font-size="10.5" font-family="monospace">Đáy dầm trên: ${fmt(d.beam_bottom_mm)}</text>`,
    // Back wall outline
    `<rect x="120" y="50" width="520" height="176" fill="rgba(30,41,59,0.55)" stroke="#64748b" stroke-width="1.6"/>`,
    // Window opening on landing wall
    `<rect x="295" y="66" width="170" height="54" fill="rgba(56,189,248,0.18)" stroke="#38bdf8" stroke-width="2"/>`,
    `<text x="380" y="96" text-anchor="middle" fill="#bae6fd" font-size="11" font-weight="700" font-family="monospace">Cửa: ${fmt(d.win_w_mm)} × ${fmt(d.win_h_mm)}</text>`,
    `<text x="208" y="96" text-anchor="middle" fill="#7dd3fc" font-size="10" font-family="monospace">Trái: ${fmt(d.win_left_mm)}</text>`,
    `<text x="552" y="96" text-anchor="middle" fill="#7dd3fc" font-size="10" font-family="monospace">Phải: ${fmt(d.win_right_mm)}</text>`,
    // Sill height
    `<line x1="278" y1="120" x2="278" y2="144" stroke="#38bdf8" stroke-width="1.6"/>`,
    `<text x="272" y="135" text-anchor="end" fill="#7dd3fc" font-size="10" font-family="monospace">Bậu: ${fmt(d.win_sill_mm)}</text>`,
    // Landing slab (front face)
    `<rect x="120" y="144" width="520" height="22" fill="rgba(20,184,166,0.38)" stroke="#2dd4bf" stroke-width="2.4"/>`,
    `<text x="380" y="159" text-anchor="middle" fill="#ccfbf1" font-size="12" font-weight="800">CHIẾU NGHỈ • Rộng ${fmt(d.landing_width_mm)} • Dày ${fmt(d.landing_thick_mm)}</text>`,
    // Clear height under landing
    `<text x="380" y="200" text-anchor="middle" fill="#34d399" font-size="12" font-weight="700" font-family="monospace">Thông thủy gầm: ${fmt(clearH)}</text>`,
    // Right dim: landing height & floor height
    `<line x1="656" y1="144" x2="656" y2="226" stroke="#f59e0b" stroke-width="1.8"/>`,
    `<text x="664" y="188" fill="#fde68a" font-size="10.5" font-weight="700" font-family="monospace">Cao độ: ${fmt(d.landing_height_mm)}</text>`,
    `<line x1="102" y1="28" x2="102" y2="226" stroke="#94a3b8" stroke-width="1.6"/>`,
    `<text x="95" y="132" text-anchor="end" fill="#cbd5e1" font-size="10.5" font-family="monospace">Cao tầng: ${fmt(d.floor_height_mm)}</text>`
  ].join('');
}

export function buildLandingSideElevSvg(d) {
  const clearH = computeUnderLandingClear(d);
  const floorY = 224, topY = 30, landY = 128, landH = 22, x0 = 150, landW = 280, wallX = x0 + landW;
  return [
    `<line x1="40" y1="${floorY}" x2="720" y2="${floorY}" stroke="#cbd5e1" stroke-width="2.4"/>`,
    `<text x="50" y="${floorY + 17}" fill="#94a3b8" font-size="10.5" font-family="monospace">Sàn hiện trạng</text>`,
    `<line x1="110" y1="${topY}" x2="660" y2="${topY}" stroke="#475569" stroke-width="1.5" stroke-dasharray="6 4"/>`,
    `<text x="666" y="${topY + 4}" fill="#94a3b8" font-size="10.5" font-family="monospace">Trần</text>`,
    // Back wall
    `<rect x="${wallX}" y="${topY}" width="20" height="${floorY - topY}" fill="#1e293b" stroke="#64748b" stroke-width="1.5"/>`,
    `<text x="${wallX + 10}" y="${topY - 6}" text-anchor="middle" fill="#94a3b8" font-size="10" font-family="monospace">Tường ${fmt(d.back_wall_t_mm)}</text>`,
    // Upper beam
    `<rect x="${wallX - 42}" y="${topY}" width="42" height="20" fill="rgba(99,102,241,0.3)" stroke="#818cf8" stroke-width="1.4" stroke-dasharray="4 3"/>`,
    `<text x="${wallX - 48}" y="${topY + 14}" text-anchor="end" fill="#c7d2fe" font-size="10" font-family="monospace">Đáy dầm: ${fmt(d.beam_bottom_mm)}</text>`,
    // Landing slab
    `<rect x="${x0}" y="${landY}" width="${landW}" height="${landH}" fill="rgba(20,184,166,0.38)" stroke="#2dd4bf" stroke-width="2.4" rx="2"/>`,
    `<text x="${x0 + landW / 2}" y="${landY + 15}" text-anchor="middle" fill="#ccfbf1" font-size="12" font-weight="800">CHIẾU NGHỈ</text>`,
    // Faint flight guides
    `<line x1="${x0}" y1="${landY + landH}" x2="${x0 - 80}" y2="${floorY}" stroke="#334155" stroke-width="1.6" stroke-dasharray="5 5"/>`,
    `<line x1="${x0}" y1="${landY}" x2="${x0 + 130}" y2="${topY}" stroke="#334155" stroke-width="1.6" stroke-dasharray="5 5"/>`,
    // Landing depth
    `<line x1="${x0}" y1="${landY - 18}" x2="${wallX}" y2="${landY - 18}" stroke="#2dd4bf" stroke-width="1.6"/>`,
    `<text x="${x0 + landW / 2}" y="${landY - 24}" text-anchor="middle" fill="#5eead4" font-size="11.5" font-weight="700" font-family="monospace">Sâu: ${fmt(d.landing_depth_mm)}</text>`,
    // Height from floor
    `<line x1="${wallX + 60}" y1="${landY}" x2="${wallX + 60}" y2="${floorY}" stroke="#f59e0b" stroke-width="1.8"/>`,
    `<line x1="${wallX + 52}" y1="${landY}" x2="${wallX + 68}" y2="${landY}" stroke="#f59e0b" stroke-width="1.8"/>`,
    `<line x1="${wallX + 52}" y1="${floorY}" x2="${wallX + 68}" y2="${floorY}" stroke="#f59e0b" stroke-width="1.8"/>`,
    `<text x="${wallX + 74}" y="${(landY + floorY) / 2 + 4}" fill="#fde68a" font-size="11.5" font-weight="700" font-family="monospace">Cao độ: ${fmt(d.landing_height_mm)}</text>`,
    // Slab thickness
    `<line x1="${x0 - 16}" y1="${landY}" x2="${x0 - 16}" y2="${landY + landH}" stroke="#38bdf8" stroke-width="1.8"/>`,
    `<text x="${x0 - 22}" y="${landY + 15}" text-anchor="end" fill="#7dd3fc" font-size="11" font-weight="700" font-family="monospace">Dày: ${fmt(d.landing_thick_mm)}</text>`,
    // Clear height under landing
    `<text x="${x0 + landW / 2}" y="${(landY + landH + floorY) / 2 + 4}" text-anchor="middle" fill="#34d399" font-size="11.5" font-weight="700" font-family="monospace">Thông thủy gầm: ${fmt(clearH)}</text>`,
    // Floor height
    `<line x1="${wallX + 195}" y1="${topY}" x2="${wallX + 195}" y2="${floorY}" stroke="#94a3b8" stroke-width="1.6"/>`,
    `<text x="${wallX + 205}" y="${(topY + floorY) / 2 + 4}" fill="#cbd5e1" font-size="11" font-family="monospace">Cao tầng: ${fmt(d.floor_height_mm)}</text>`
  ].join('');
}

export function buildDetailFieldsHtml() {
  const numField = (k, label) => `<label><span>${label}</span><input type="number" data-sk="${k}" placeholder="___" min="1" max="20000" step="10" inputmode="numeric"></label>`;
  return `
    <div class="mx-stair-fields-group">
      <div class="mx-stair-sub">Bổ chi tiết mặt bằng chiếu nghỉ (mm)</div>
      <div class="mx-stair-fields">
        ${numField('landing_width_mm', 'Rộng tổng chiếu nghỉ')}
        ${numField('landing_depth_mm', 'Sâu chiếu nghỉ')}
        ${numField('flight_left_w_mm', 'Rộng vế trái')}
        ${numField('void_w_mm', 'Khe giữa / giếng')}
        ${numField('flight_right_w_mm', 'Rộng vế phải')}
        ${numField('back_wall_t_mm', 'Dày tường hậu')}
        ${numField('col_left_mm', 'Cột / dầm góc trái')}
        ${numField('col_right_mm', 'Cột / dầm góc phải')}
      </div>
    </div>
    <div class="mx-stair-fields-group">
      <div class="mx-stair-sub">Mặt đứng &amp; Mặt bên chiếu nghỉ (mm)</div>
      <div class="mx-stair-fields">
        ${numField('landing_height_mm', 'Cao độ mặt chiếu nghỉ')}
        ${numField('landing_thick_mm', 'Dày bản chiếu nghỉ')}
        ${numField('floor_height_mm', 'Cao tầng (sàn→trần)')}
        ${numField('beam_bottom_mm', 'Đáy dầm trên')}
        ${numField('win_w_mm', 'Rộng cửa sổ')}
        ${numField('win_h_mm', 'Cao cửa sổ')}
        ${numField('win_sill_mm', 'Bậu cửa (từ chiếu nghỉ)')}
        ${numField('win_left_mm', 'Cửa cách mép trái')}
        ${numField('win_right_mm', 'Cửa cách mép phải')}
      </div>
    </div>
    <label class="mx-stair-note"><span>Ghi chú hiện trường (ổ điện / đèn / ống nước...)</span><input type="text" id="mxStairNote" placeholder="Để trống nếu chưa có..."></label>`;
}
