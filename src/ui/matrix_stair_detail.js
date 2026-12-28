const fmt = (v) => (v === null || v === undefined ? '___' : String(v));

function dimLineH(x1, x2, y, extY, val, sk, color = '#5eead4') {
  const mx = (x1 + x2) / 2;
  const ly = extY < y ? y - 7 : y + 14;
  return [
    `<line x1="${x1}" y1="${extY}" x2="${x1}" y2="${y}" stroke="${color}" stroke-width="1.2" opacity="0.55" stroke-dasharray="3 3"/>`,
    `<line x1="${x2}" y1="${extY}" x2="${x2}" y2="${y}" stroke="${color}" stroke-width="1.2" opacity="0.55" stroke-dasharray="3 3"/>`,
    `<line x1="${x1}" y1="${y}" x2="${x2}" y2="${y}" stroke="${color}" stroke-width="1.8"/>`,
    `<line x1="${x1 - 4}" y1="${y + 4}" x2="${x1 + 4}" y2="${y - 4}" stroke="${color}" stroke-width="1.8"/>`,
    `<line x1="${x2 - 4}" y1="${y + 4}" x2="${x2 + 4}" y2="${y - 4}" stroke="${color}" stroke-width="1.8"/>`,
    `<g class="mx-dim-tap" data-edit-sk="${sk}" style="cursor:pointer">`,
    `<rect x="${mx - 30}" y="${ly - 12}" width="60" height="16" rx="4" fill="#0f172a" stroke="${color}" stroke-width="1.1"/>`,
    `<text x="${mx}" y="${ly}" text-anchor="middle" fill="${color}" font-size="11" font-weight="700" font-family="monospace">${val}</text>`,
    `</g>`
  ].join('');
}

function dimLineV(y1, y2, x, extX, val, sk, side = 'left', color = '#f59e0b', drawExt = true) {
  const my = (y1 + y2) / 2;
  const tx = side === 'right' ? x + 13 : side === 'center' ? x : x - 13;
  const ext = drawExt ? [
    `<line x1="${extX}" y1="${y1}" x2="${x}" y2="${y1}" stroke="${color}" stroke-width="1.2" opacity="0.55" stroke-dasharray="3 3"/>`,
    `<line x1="${extX}" y1="${y2}" x2="${x}" y2="${y2}" stroke="${color}" stroke-width="1.2" opacity="0.55" stroke-dasharray="3 3"/>`,
    `<line x1="${x}" y1="${y1}" x2="${x}" y2="${y2}" stroke="${color}" stroke-width="1.8"/>`,
    `<line x1="${x - 4}" y1="${y1 + 4}" x2="${x + 4}" y2="${y1 - 4}" stroke="${color}" stroke-width="1.8"/>`,
    `<line x1="${x - 4}" y1="${y2 + 4}" x2="${x + 4}" y2="${y2 - 4}" stroke="${color}" stroke-width="1.8"/>`
  ].join('') : '';
  return [
    ext,
    `<g class="mx-dim-tap" data-edit-sk="${sk}" transform="translate(${tx},${my}) rotate(-90)" style="cursor:pointer">`,
    `<rect x="-28" y="-9" width="56" height="18" rx="4" fill="#0f172a" stroke="${color}" stroke-width="1.1"/>`,
    `<text x="0" y="4" text-anchor="middle" fill="${color}" font-size="11" font-weight="700" font-family="monospace">${val}</text>`,
    `</g>`
  ].join('');
}

function dimSlopeBadge(x1, y1, x2, y2, val, sk, offset = -14) {
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  let ang = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
  if (ang > 90) ang -= 180;
  if (ang < -90) ang += 180;
  return [
    `<g class="mx-dim-tap" data-edit-sk="${sk}" transform="translate(${mx},${my}) rotate(${ang.toFixed(1)}) translate(0,${offset})" style="cursor:pointer">`,
    `<rect x="-30" y="-9" width="60" height="18" rx="4" fill="#0f172a" stroke="#38bdf8" stroke-width="1.2"/>`,
    `<text x="0" y="4" text-anchor="middle" fill="#7dd3fc" font-size="11" font-weight="700" font-family="monospace">${val}</text>`,
    `</g>`
  ].join('');
}

/**
 * Profile A — Under-stair front elevation (pentagon: tall vertical wall on right,
 * flat top segment, angled top-left slope down to shorter vertical wall, flat floor).
 * All dim labels show only numeric values / "___" and align along their own axis.
 */
export function buildUnderStairElevASvg(d, flipped = false) {
  const mapX = (x) => (flipped ? 760 - x : x);
  const xL = mapX(210), xMid = mapX(400), xR = mapX(550);
  const yBot = 212, yLow = 122, yTop = 44;
  const pts = `${xL},${yBot} ${xL},${yLow} ${xMid},${yTop} ${xR},${yTop} ${xR},${yBot}`;
  const isLeftLow = !flipped;
  const xMin = Math.min(xL, xR), xMax = Math.max(xL, xR);
  const leftKey = isLeftLow ? 'a_left_mm' : 'a_right_mm';
  const leftVal = fmt(isLeftLow ? d.a_left_mm : d.a_right_mm);
  const leftY1 = isLeftLow ? yLow : yTop;
  const rightKey = isLeftLow ? 'a_right_mm' : 'a_left_mm';
  const rightVal = fmt(isLeftLow ? d.a_right_mm : d.a_left_mm);
  const rightY1 = isLeftLow ? yTop : yLow;
  const cx = (xL + xR) / 2;

  return [
    `<line x1="60" y1="${yBot}" x2="700" y2="${yBot}" stroke="#475569" stroke-width="2"/>`,
    `<polygon points="${pts}" fill="rgba(239,68,68,0.10)" stroke="#ef4444" stroke-width="3" stroke-linejoin="round"/>`,
    // Middle vertical divider line + clickable dim badge (cos trong / ngoài)
    `<line x1="${xMid}" y1="${yTop}" x2="${xMid}" y2="${yBot}" stroke="#ef4444" stroke-width="2.2" stroke-dasharray="6 4"/>`,
    `<line x1="${xL}" y1="${yLow}" x2="${xMid}" y2="${yTop}" stroke="#38bdf8" stroke-width="3.2" stroke-dasharray="6 3"/>`,
    `<text x="${flipped ? xMid + 68 : xMid - 68}" y="${yBot - 22}" text-anchor="middle" fill="#fca5a5" font-size="18" font-weight="800">A</text>`,
    dimLineH(xMin, xMax, yBot + 26, yBot, fmt(d.a_bottom_mm), 'a_bottom_mm', '#2dd4bf'),
    dimLineH(Math.min(xMid, xR), Math.max(xMid, xR), yTop - 16, yTop, fmt(d.a_top_mm), 'a_top_mm', '#5eead4'),
    dimLineV(leftY1, yBot, xMin - 24, xMin, leftVal, leftKey, 'left', '#f59e0b'),
    dimLineV(rightY1, yBot, xMax + 24, xMax, rightVal, rightKey, 'right', '#f59e0b'),
    dimLineV(yTop, yBot, xMid, xMid, fmt(d.a_mid_mm), 'a_mid_mm', 'center', '#fca5a5', false),
    dimSlopeBadge(xL, yLow, xMid, yTop, fmt(d.a_slope_mm), 'a_slope_mm', -15),
    `<g class="mx-dim-tap" data-edit-sk="a_depth_mm" style="cursor:pointer">`,
    `<text x="${cx}" y="${yBot - 6}" text-anchor="middle" fill="#94a3b8" font-size="10.5" font-family="monospace">Sâu: ${fmt(d.a_depth_mm)}</text>`,
    `</g>`
  ].join('');
}

/**
 * Profile B — Secondary under-stair elevation (amber/gold accent, distinct from A).
 * All dim labels show only numeric values / "___" and align along their own axis.
 */
export function buildUnderStairElevBSvg(d, flipped = false) {
  const mapX = (x) => (flipped ? 760 - x : x);
  const xL = mapX(210), xMid = mapX(360), xR = mapX(550);
  const yBot = 204, yLow = 136, yTop = 62;
  const pts = `${xL},${yBot} ${xL},${yTop} ${xMid},${yTop} ${xR},${yLow} ${xR},${yBot}`;
  const isLeftTall = !flipped;
  const xMin = Math.min(xL, xR), xMax = Math.max(xL, xR);
  const leftKey = isLeftTall ? 'b_left_mm' : 'b_right_mm';
  const leftVal = fmt(isLeftTall ? d.b_left_mm : d.b_right_mm);
  const leftY1 = isLeftTall ? yTop : yLow;
  const rightKey = isLeftTall ? 'b_right_mm' : 'b_left_mm';
  const rightVal = fmt(isLeftTall ? d.b_right_mm : d.b_left_mm);
  const rightY1 = isLeftTall ? yLow : yTop;
  const cx = (xL + xR) / 2;

  return [
    `<line x1="60" y1="${yBot}" x2="700" y2="${yBot}" stroke="#475569" stroke-width="2"/>`,
    `<polygon points="${pts}" fill="rgba(245,158,11,0.14)" stroke="#f59e0b" stroke-width="3" stroke-linejoin="round"/>`,
    // Middle vertical divider line + clickable dim badge (cos trong / ngoài)
    `<line x1="${xMid}" y1="${yTop}" x2="${xMid}" y2="${yBot}" stroke="#f59e0b" stroke-width="2.2" stroke-dasharray="6 4"/>`,
    `<line x1="${xMid}" y1="${yTop}" x2="${xR}" y2="${yLow}" stroke="#38bdf8" stroke-width="3.2" stroke-dasharray="6 3"/>`,
    `<text x="${flipped ? xMid - 68 : xMid + 68}" y="${yBot - 22}" text-anchor="middle" fill="#fde68a" font-size="18" font-weight="800">B</text>`,
    dimLineH(xMin, xMax, yBot + 26, yBot, fmt(d.b_bottom_mm), 'b_bottom_mm', '#2dd4bf'),
    dimLineH(Math.min(xL, xMid), Math.max(xL, xMid), yTop - 16, yTop, fmt(d.b_top_mm), 'b_top_mm', '#5eead4'),
    dimLineV(leftY1, yBot, xMin - 24, xMin, leftVal, leftKey, 'left', '#f59e0b'),
    dimLineV(rightY1, yBot, xMax + 24, xMax, rightVal, rightKey, 'right', '#f59e0b'),
    dimLineV(yTop, yBot, xMid, xMid, fmt(d.b_mid_mm), 'b_mid_mm', 'center', '#fde68a', false),
    dimSlopeBadge(xMid, yTop, xR, yLow, fmt(d.b_slope_mm), 'b_slope_mm', -15),
    `<g class="mx-dim-tap" data-edit-sk="b_depth_mm" style="cursor:pointer">`,
    `<text x="${cx}" y="${yBot - 6}" text-anchor="middle" fill="#94a3b8" font-size="10.5" font-family="monospace">Sâu: ${fmt(d.b_depth_mm)}</text>`,
    `</g>`
  ].join('');
}
