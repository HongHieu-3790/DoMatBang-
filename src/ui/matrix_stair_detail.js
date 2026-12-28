const fmt = (v, suffix = '') => (v === null || v === undefined ? '___' : `${v}${suffix}`);

function dimLineH(x1, x2, y, extY, label, sk, color = '#5eead4') {
  const mx = (x1 + x2) / 2;
  const ly = extY < y ? y - 8 : y + 15;
  return [
    `<line x1="${x1}" y1="${extY}" x2="${x1}" y2="${y}" stroke="${color}" stroke-width="1.2" opacity="0.55" stroke-dasharray="3 3"/>`,
    `<line x1="${x2}" y1="${extY}" x2="${x2}" y2="${y}" stroke="${color}" stroke-width="1.2" opacity="0.55" stroke-dasharray="3 3"/>`,
    `<line x1="${x1}" y1="${y}" x2="${x2}" y2="${y}" stroke="${color}" stroke-width="1.8"/>`,
    `<line x1="${x1 - 4}" y1="${y + 4}" x2="${x1 + 4}" y2="${y - 4}" stroke="${color}" stroke-width="1.8"/>`,
    `<line x1="${x2 - 4}" y1="${y + 4}" x2="${x2 + 4}" y2="${y - 4}" stroke="${color}" stroke-width="1.8"/>`,
    `<g class="mx-dim-tap" data-edit-sk="${sk}" style="cursor:pointer">`,
    `<rect x="${mx - 48}" y="${ly - 13}" width="96" height="17" rx="4" fill="#0f172a" stroke="${color}" stroke-width="1.1"/>`,
    `<text x="${mx}" y="${ly - 1}" text-anchor="middle" fill="${color}" font-size="10.5" font-weight="700" font-family="monospace">${label}</text>`,
    `</g>`
  ].join('');
}

function dimLineV(y1, y2, x, extX, label, sk, alignRight = false, color = '#f59e0b') {
  const my = (y1 + y2) / 2;
  const tx = alignRight ? x + 8 : x - 8;
  const anchor = alignRight ? 'start' : 'end';
  const rx = alignRight ? tx - 2 : tx - 90;
  return [
    `<line x1="${extX}" y1="${y1}" x2="${x}" y2="${y1}" stroke="${color}" stroke-width="1.2" opacity="0.55" stroke-dasharray="3 3"/>`,
    `<line x1="${extX}" y1="${y2}" x2="${x}" y2="${y2}" stroke="${color}" stroke-width="1.2" opacity="0.55" stroke-dasharray="3 3"/>`,
    `<line x1="${x}" y1="${y1}" x2="${x}" y2="${y2}" stroke="${color}" stroke-width="1.8"/>`,
    `<line x1="${x - 4}" y1="${y1 + 4}" x2="${x + 4}" y2="${y1 - 4}" stroke="${color}" stroke-width="1.8"/>`,
    `<line x1="${x - 4}" y1="${y2 + 4}" x2="${x + 4}" y2="${y2 - 4}" stroke="${color}" stroke-width="1.8"/>`,
    `<g class="mx-dim-tap" data-edit-sk="${sk}" style="cursor:pointer">`,
    `<rect x="${rx}" y="${my - 9}" width="92" height="18" rx="4" fill="#0f172a" stroke="${color}" stroke-width="1.1"/>`,
    `<text x="${alignRight ? rx + 46 : rx + 46}" y="${my + 4}" text-anchor="middle" fill="${color}" font-size="10.5" font-weight="700" font-family="monospace">${label}</text>`,
    `</g>`
  ].join('');
}

function dimSlopeBadge(x1, y1, x2, y2, label, sk, dx = 0, dy = -12) {
  const mx = (x1 + x2) / 2 + dx;
  const my = (y1 + y2) / 2 + dy;
  return [
    `<g class="mx-dim-tap" data-edit-sk="${sk}" style="cursor:pointer">`,
    `<rect x="${mx - 54}" y="${my - 10}" width="108" height="20" rx="4" fill="#0f172a" stroke="#38bdf8" stroke-width="1.2"/>`,
    `<text x="${mx}" y="${my + 4}" text-anchor="middle" fill="#7dd3fc" font-size="10.5" font-weight="700" font-family="monospace">${label}</text>`,
    `</g>`
  ].join('');
}

/**
 * Profile A — Under-stair front elevation (pentagon: tall vertical wall on right,
 * flat top segment, angled top-left slope down to shorter vertical wall, flat floor).
 * Mirrors horizontally when flipped=true.
 */
export function buildUnderStairElevASvg(d, flipped = false) {
  const mapX = (x) => (flipped ? 760 - x : x);
  const xL = mapX(220), xMid = mapX(400), xR = mapX(540);
  const yBot = 212, yLow = 122, yTop = 44;
  const pts = `${xL},${yBot} ${xL},${yLow} ${xMid},${yTop} ${xR},${yTop} ${xR},${yBot}`;
  const isLeftLow = !flipped;
  const xDimLeft = Math.min(xL, xR) - 24;
  const xDimRight = Math.max(xL, xR) + 24;
  const leftKey = isLeftLow ? 'a_left_mm' : 'a_right_mm';
  const leftLbl = isLeftLow ? `Cao T: ${fmt(d.a_left_mm)}` : `Cao P: ${fmt(d.a_right_mm)}`;
  const leftY1 = isLeftLow ? yLow : yTop;
  const rightKey = isLeftLow ? 'a_right_mm' : 'a_left_mm';
  const rightLbl = isLeftLow ? `Cao P: ${fmt(d.a_right_mm)}` : `Cao T: ${fmt(d.a_left_mm)}`;
  const rightY1 = isLeftLow ? yTop : yLow;
  const cx = (xL + xR) / 2;

  return [
    `<line x1="60" y1="${yBot}" x2="700" y2="${yBot}" stroke="#475569" stroke-width="2"/>`,
    `<polygon points="${pts}" fill="rgba(239,68,68,0.10)" stroke="#ef4444" stroke-width="3" stroke-linejoin="round"/>`,
    // Vertical split line from bend point down to floor (flight | landing)
    `<line x1="${xMid}" y1="${yTop}" x2="${xMid}" y2="${yBot}" stroke="#ef4444" stroke-width="2.2" stroke-dasharray="6 4"/>`,
    // Highlight slope underside of stair
    `<line x1="${xL}" y1="${yLow}" x2="${xMid}" y2="${yTop}" stroke="#38bdf8" stroke-width="3.2" stroke-dasharray="6 3"/>`,
    `<text x="${cx}" y="${(yBot + yLow) / 2 + 4}" text-anchor="middle" fill="#fca5a5" font-size="20" font-weight="800">A</text>`,
    `<g class="mx-dim-tap" data-edit-sk="a_depth_mm" style="cursor:pointer">`,
    `<text x="${cx}" y="${(yBot + yLow) / 2 + 24}" text-anchor="middle" fill="#94a3b8" font-size="11" font-family="monospace">Sâu: ${fmt(d.a_depth_mm)}</text>`,
    `</g>`,
    dimLineH(Math.min(xL, xR), Math.max(xL, xR), yBot + 28, yBot, `Đáy: ${fmt(d.a_bottom_mm)}`, 'a_bottom_mm', '#2dd4bf'),
    dimLineH(Math.min(xMid, xR), Math.max(xMid, xR), yTop - 16, yTop, `Đỉnh: ${fmt(d.a_top_mm)}`, 'a_top_mm', '#5eead4'),
    dimLineV(leftY1, yBot, xDimLeft, Math.min(xL, xR), leftLbl, leftKey, false, '#f59e0b'),
    dimLineV(rightY1, yBot, xDimRight, Math.max(xL, xR), rightLbl, rightKey, true, '#f59e0b'),
    dimSlopeBadge(xL, yLow, xMid, yTop, `Chéo: ${fmt(d.a_slope_mm)}`, 'a_slope_mm', flipped ? 36 : -36, -14)
  ].join('');
}

/**
 * Profile B — Secondary under-stair elevation (pentagon: tall vertical wall on left,
 * short flat top, angled top-right slope down to shorter right wall, flat floor).
 * Mirrors horizontally when flipped=true.
 */
export function buildUnderStairElevBSvg(d, flipped = false) {
  const mapX = (x) => (flipped ? 760 - x : x);
  const xL = mapX(220), xMid = mapX(360), xR = mapX(540);
  const yBot = 204, yLow = 136, yTop = 62;
  const pts = `${xL},${yBot} ${xL},${yTop} ${xMid},${yTop} ${xR},${yLow} ${xR},${yBot}`;
  const isLeftTall = !flipped;
  const xDimLeft = Math.min(xL, xR) - 24;
  const xDimRight = Math.max(xL, xR) + 24;
  const leftKey = isLeftTall ? 'b_left_mm' : 'b_right_mm';
  const leftLbl = isLeftTall ? `Cao T: ${fmt(d.b_left_mm)}` : `Cao P: ${fmt(d.b_right_mm)}`;
  const leftY1 = isLeftTall ? yTop : yLow;
  const rightKey = isLeftTall ? 'b_right_mm' : 'b_left_mm';
  const rightLbl = isLeftTall ? `Cao P: ${fmt(d.b_right_mm)}` : `Cao T: ${fmt(d.b_left_mm)}`;
  const rightY1 = isLeftTall ? yLow : yTop;
  const cx = (xL + xR) / 2;

  return [
    `<line x1="60" y1="${yBot}" x2="700" y2="${yBot}" stroke="#475569" stroke-width="2"/>`,
    `<polygon points="${pts}" fill="rgba(245,158,11,0.14)" stroke="#f59e0b" stroke-width="3" stroke-linejoin="round"/>`,
    `<line x1="${xMid}" y1="${yTop}" x2="${xMid}" y2="${yBot}" stroke="#f59e0b" stroke-width="2.2" stroke-dasharray="6 4"/>`,
    `<line x1="${xMid}" y1="${yTop}" x2="${xR}" y2="${yLow}" stroke="#38bdf8" stroke-width="3.2" stroke-dasharray="6 3"/>`,
    `<text x="${cx}" y="${(yBot + yLow) / 2 + 4}" text-anchor="middle" fill="#fde68a" font-size="20" font-weight="800">B</text>`,
    `<g class="mx-dim-tap" data-edit-sk="b_depth_mm" style="cursor:pointer">`,
    `<text x="${cx}" y="${(yBot + yLow) / 2 + 24}" text-anchor="middle" fill="#94a3b8" font-size="11" font-family="monospace">Sâu: ${fmt(d.b_depth_mm)}</text>`,
    `</g>`,
    dimLineH(Math.min(xL, xR), Math.max(xL, xR), yBot + 28, yBot, `Đáy: ${fmt(d.b_bottom_mm)}`, 'b_bottom_mm', '#2dd4bf'),
    dimLineH(Math.min(xL, xMid), Math.max(xL, xMid), yTop - 16, yTop, `Đỉnh: ${fmt(d.b_top_mm)}`, 'b_top_mm', '#5eead4'),
    dimLineV(leftY1, yBot, xDimLeft, Math.min(xL, xR), leftLbl, leftKey, false, '#f59e0b'),
    dimLineV(rightY1, yBot, xDimRight, Math.max(xL, xR), rightLbl, rightKey, true, '#f59e0b'),
    dimSlopeBadge(xMid, yTop, xR, yLow, `Chéo: ${fmt(d.b_slope_mm)}`, 'b_slope_mm', flipped ? -36 : 36, -14)
  ].join('');
}

export function buildDetailFieldsHtml() {
  const numField = (k, label) => `<label><span>${label}</span><input type="number" data-sk="${k}" placeholder="___" min="1" max="20000" step="10" inputmode="numeric"></label>`;
  return `
    <div class="mx-stair-fields-group">
      <div class="mx-stair-sub">Mặt bằng ô thang (mm)</div>
      <div class="mx-stair-fields">
        ${numField('plan_width_mm', 'Rộng tổng ô thang')}
        ${numField('plan_depth_mm', 'Sâu tổng ô thang')}
        ${numField('plan_landing_d_mm', 'Sâu chiếu nghỉ')}
        ${numField('plan_flight_l_mm', 'Rộng vế trái')}
        ${numField('plan_void_mm', 'Khe giữa / giếng')}
        ${numField('plan_flight_r_mm', 'Rộng vế phải')}
      </div>
    </div>
    <div class="mx-stair-fields-group">
      <div class="mx-stair-sub">Mặt đứng A — Gầm cầu thang vế chính (mm)</div>
      <div class="mx-stair-fields">
        ${numField('a_bottom_mm', 'Đáy ngang A')}
        ${numField('a_left_mm', 'Cao tường trái A')}
        ${numField('a_right_mm', 'Cao tường phải A')}
        ${numField('a_top_mm', 'Đỉnh ngang A')}
        ${numField('a_slope_mm', 'Cạnh chéo A')}
        ${numField('a_depth_mm', 'Sâu / rộng lòng A')}
      </div>
    </div>
    <div class="mx-stair-fields-group">
      <div class="mx-stair-sub">Mặt đứng B — Gầm cầu thang vế phụ (mm)</div>
      <div class="mx-stair-fields">
        ${numField('b_bottom_mm', 'Đáy ngang B')}
        ${numField('b_left_mm', 'Cao tường trái B')}
        ${numField('b_right_mm', 'Cao tường phải B')}
        ${numField('b_top_mm', 'Đỉnh ngang B')}
        ${numField('b_slope_mm', 'Cạnh chéo B')}
        ${numField('b_depth_mm', 'Sâu / rộng lòng B')}
      </div>
    </div>
    <label class="mx-stair-note"><span>Ghi chú hiện trường (ổ điện / đèn / ống nước...)</span><input type="text" id="mxStairNote" placeholder="Để trống nếu chưa có..."></label>`;
}
