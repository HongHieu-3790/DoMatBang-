const fmt = (v) => (v === null || v === undefined ? '___' : String(v));

function dimLineH(x1, x2, y, extY, val, sk, color = '#5eead4', w = 60) {
  const mx = (x1 + x2) / 2;
  const ly = extY < y ? y + 14 : y - 7;
  return [
    `<line x1="${x1}" y1="${extY}" x2="${x1}" y2="${y}" stroke="${color}" stroke-width="1.2" opacity="0.55" stroke-dasharray="3 3"/>`,
    `<line x1="${x2}" y1="${extY}" x2="${x2}" y2="${y}" stroke="${color}" stroke-width="1.2" opacity="0.55" stroke-dasharray="3 3"/>`,
    `<line x1="${x1}" y1="${y}" x2="${x2}" y2="${y}" stroke="${color}" stroke-width="1.7"/>`,
    `<line x1="${x1 - 4}" y1="${y + 4}" x2="${x1 + 4}" y2="${y - 4}" stroke="${color}" stroke-width="1.7"/>`,
    `<line x1="${x2 - 4}" y1="${y + 4}" x2="${x2 + 4}" y2="${y - 4}" stroke="${color}" stroke-width="1.7"/>`,
    `<g class="mx-dim-tap" data-edit-sk="${sk}" style="cursor:pointer">`,
    `<rect x="${Math.round(mx - w / 2)}" y="${ly - 12}" width="${w}" height="16" rx="4" fill="#0f172a" stroke="${color}" stroke-width="1.1"/>`,
    `<text x="${mx}" y="${ly}" text-anchor="middle" fill="${color}" font-size="10.5" font-weight="700" font-family="monospace">${val}</text>`,
    `</g>`
  ].join('');
}

function dimLineV(y1, y2, x, extX, val, sk, side = 'left', color = '#f59e0b', drawExt = true, w = 56) {
  const my = (y1 + y2) / 2;
  const tx = side === 'right' ? x + 13 : side === 'center' ? x : x - 13;
  const ext = drawExt ? [
    `<line x1="${extX}" y1="${y1}" x2="${x}" y2="${y1}" stroke="${color}" stroke-width="1.2" opacity="0.55" stroke-dasharray="3 3"/>`,
    `<line x1="${extX}" y1="${y2}" x2="${x}" y2="${y2}" stroke="${color}" stroke-width="1.2" opacity="0.55" stroke-dasharray="3 3"/>`,
    `<line x1="${x}" y1="${y1}" x2="${x}" y2="${y2}" stroke="${color}" stroke-width="1.7"/>`,
    `<line x1="${x - 4}" y1="${y1 + 4}" x2="${x + 4}" y2="${y1 - 4}" stroke="${color}" stroke-width="1.7"/>`,
    `<line x1="${x - 4}" y1="${y2 + 4}" x2="${x + 4}" y2="${y2 - 4}" stroke="${color}" stroke-width="1.7"/>`
  ].join('') : '';
  return [
    ext,
    `<g class="mx-dim-tap" data-edit-sk="${sk}" transform="translate(${tx},${my}) rotate(-90)" style="cursor:pointer">`,
    `<rect x="${Math.round(-w / 2)}" y="-9" width="${w}" height="18" rx="4" fill="#0f172a" stroke="${color}" stroke-width="1.1"/>`,
    `<text x="0" y="4" text-anchor="middle" fill="${color}" font-size="10.5" font-weight="700" font-family="monospace">${val}</text>`,
    `</g>`
  ].join('');
}

function dimSlopeBadge(x1, y1, x2, y2, val, sk, offset = -15, color = '#38bdf8', textColor = '#7dd3fc', w = 60) {
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  let ang = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
  if (ang > 90) ang -= 180;
  if (ang < -90) ang += 180;
  return [
    `<g class="mx-dim-tap" data-edit-sk="${sk}" transform="translate(${mx},${my}) rotate(${ang.toFixed(1)}) translate(0,${offset})" style="cursor:pointer">`,
    `<rect x="${Math.round(-w / 2)}" y="-9" width="${w}" height="18" rx="4" fill="#0f172a" stroke="${color}" stroke-width="1.2"/>`,
    `<text x="0" y="4" text-anchor="middle" fill="${textColor}" font-size="10.5" font-weight="700" font-family="monospace">${val}</text>`,
    `</g>`
  ].join('');
}

/**
 * Mặt cắt A-A — Gầm cầu thang & mép thang máy.
 * Local coordinate box: 0..760 × 0..310.
 */
export function buildUnderStairElevAGroup(d, flipped = false) {
  const mapX = (x) => (flipped ? 760 - x : x);
  const xL = mapX(92);
  const xMid1 = mapX(200);
  const xDiv = mapX(310);
  const xSlopeEnd = mapX(468);
  const xR = mapX(610);
  const xTM = mapX(682);

  const yBot = 248;
  const yKick = 232;
  const yWing = 152;
  const yTop = 76;

  const isRightMain = !flipped;
  const leftWingPts = `${xL},${yBot} ${xL},${yKick} ${xMid1},${yWing} ${xDiv},${yWing} ${xDiv},${yBot}`;
  const mainBayPts = `${xDiv},${yBot} ${xDiv},${yWing} ${xSlopeEnd},${yTop} ${xR},${yTop} ${xR},${yBot}`;

  const xRightDim = isRightMain ? xR + 26 : xR - 26;
  const tmEdgeMid = (xR + xTM) / 2;
  const tmDropX = isRightMain ? xTM + 22 : xTM - 22;
  const kickPillX = isRightMain ? 48 : 712;
  const kickTickX = isRightMain ? xL - 10 : xL + 10;
  const mainBayCx = (xDiv + xR) / 2;

  return [
    `<rect x="4" y="4" width="752" height="302" rx="12" fill="rgba(15,23,42,0.82)" stroke="rgba(239,68,68,0.45)" stroke-width="1.6"/>`,
    `<text x="380" y="24" text-anchor="middle" fill="#fca5a5" font-size="12.5" font-weight="800" letter-spacing="0.4">MẶT CẮT A-A (GẦM CẦU THANG &amp; MÉP THANG MÁY)</text>`,
    `<line x1="20" y1="${yBot}" x2="740" y2="${yBot}" stroke="#475569" stroke-width="2"/>`,

    // Left secondary wing (vế chiếu nghỉ)
    `<polygon points="${leftWingPts}" fill="rgba(245,158,11,0.10)" stroke="#f59e0b" stroke-width="2.4" stroke-linejoin="round"/>`,
    `<line x1="${xL}" y1="${yKick}" x2="${xMid1}" y2="${yWing}" stroke="#38bdf8" stroke-width="3" stroke-dasharray="6 3"/>`,

    // Right main bay (khoang gầm chính)
    `<polygon points="${mainBayPts}" fill="rgba(239,68,68,0.11)" stroke="#ef4444" stroke-width="2.8" stroke-linejoin="round"/>`,
    `<line x1="${xDiv}" y1="${yWing}" x2="${xSlopeEnd}" y2="${yTop}" stroke="#38bdf8" stroke-width="3.2" stroke-dasharray="6 3"/>`,

    // Inner vertical divider line
    `<line x1="${xDiv}" y1="${yWing}" x2="${xDiv}" y2="${yBot}" stroke="#ef4444" stroke-width="2.2" stroke-dasharray="6 4"/>`,

    // Vertical dashed cyan reference line "mép thang máy"
    `<line x1="${xTM}" y1="${yTop - 10}" x2="${xTM}" y2="${yBot}" stroke="#22d3ee" stroke-width="2" stroke-dasharray="5 4"/>`,
    `<text x="${xTM}" y="${yTop - 16}" text-anchor="middle" fill="#67e8f9" font-size="10" font-weight="700">mép thang máy</text>`,

    // Horizontal offset from right tall wall to "mép thang máy"
    `<line x1="${xR}" y1="${yTop + 18}" x2="${xTM}" y2="${yTop + 18}" stroke="#22d3ee" stroke-width="1.5"/>`,
    `<line x1="${xR}" y1="${yTop + 14}" x2="${xR}" y2="${yTop + 22}" stroke="#22d3ee" stroke-width="1.5"/>`,
    `<line x1="${xTM}" y1="${yTop + 14}" x2="${xTM}" y2="${yTop + 22}" stroke="#22d3ee" stroke-width="1.5"/>`,
    `<g class="mx-dim-tap" data-edit-sk="a_elev_edge_dist_mm" style="cursor:pointer">`,
    `<rect x="${Math.round(tmEdgeMid - 27)}" y="${yTop + 8}" width="54" height="16" rx="4" fill="#0f172a" stroke="#22d3ee" stroke-width="1.1"/>`,
    `<text x="${Math.round(tmEdgeMid)}" y="${yTop + 20}" text-anchor="middle" fill="#67e8f9" font-size="10" font-weight="700" font-family="monospace">${fmt(d.a_elev_edge_dist_mm)}</text>`,
    `</g>`,

    // Down arrow ↓ height at "mép thang máy"
    `<polygon points="${xTM},${yBot - 2} ${xTM - 4},${yBot - 10} ${xTM + 4},${yBot - 10}" fill="#22d3ee"/>`,
    `<g class="mx-dim-tap" data-edit-sk="a_elev_drop_mm" transform="translate(${tmDropX},${Math.round((yTop + 34 + yBot) / 2)}) rotate(-90)" style="cursor:pointer">`,
    `<rect x="-32" y="-9" width="64" height="18" rx="4" fill="#0f172a" stroke="#22d3ee" stroke-width="1.1"/>`,
    `<text x="0" y="4" text-anchor="middle" fill="#67e8f9" font-size="10" font-weight="700" font-family="monospace">↓${fmt(d.a_elev_drop_mm)}</text>`,
    `</g>`,

    // Bottom-left kick offset (gờ chân bậc)
    `<line x1="${xL}" y1="${yKick}" x2="${kickTickX}" y2="${yKick}" stroke="#a78bfa" stroke-width="1.4"/>`,
    `<line x1="${kickTickX}" y1="${yKick}" x2="${kickTickX}" y2="${yBot}" stroke="#a78bfa" stroke-width="1.4" stroke-dasharray="2 2"/>`,
    `<g class="mx-dim-tap" data-edit-sk="a_kick_mm" style="cursor:pointer">`,
    `<rect x="${kickPillX - 36}" y="${yBot - 20}" width="72" height="17" rx="4" fill="#0f172a" stroke="#a78bfa" stroke-width="1.1"/>`,
    `<text x="${kickPillX}" y="${yBot - 8}" text-anchor="middle" fill="#ddd6fe" font-size="9.5" font-weight="700" font-family="monospace">Chân:${fmt(d.a_kick_mm)}</text>`,
    `</g>`,

    // Main bay dimensions
    dimLineH(Math.min(xDiv, xR), Math.max(xDiv, xR), yBot + 26, yBot, fmt(d.a_bottom_mm), 'a_bottom_mm', '#2dd4bf', 64),
    dimLineH(Math.min(xSlopeEnd, xR), Math.max(xSlopeEnd, xR), yTop - 16, yTop, fmt(d.a_top_mm), 'a_top_mm', '#5eead4', 58),
    dimLineV(yTop, yBot, xRightDim, xR, fmt(d.a_right_mm), 'a_right_mm', isRightMain ? 'right' : 'left', '#f59e0b', true, 56),
    dimLineV(yWing, yBot, xDiv, xDiv, fmt(d.a_inner_h_mm), 'a_inner_h_mm', 'center', '#fca5a5', false, 54),
    dimSlopeBadge(xDiv, yWing, xSlopeEnd, yTop, fmt(d.a_slope_mm), 'a_slope_mm', -15, '#38bdf8', '#7dd3fc', 60),

    // Left secondary wing dimensions
    dimLineH(Math.min(xL, xDiv), Math.max(xL, xDiv), yBot + 26, yBot, fmt(d.a_run2_mm), 'a_run2_mm', '#fbbf24', 60),
    dimLineH(Math.min(xMid1, xDiv), Math.max(xMid1, xDiv), yWing - 16, yWing, fmt(d.a_flat2_mm), 'a_flat2_mm', '#fde68a', 54),
    dimSlopeBadge(xL, yKick, xMid1, yWing, fmt(d.a_slope2_mm), 'a_slope2_mm', -15, '#38bdf8', '#7dd3fc', 58),

    // Depth label inside right main bay
    `<g class="mx-dim-tap" data-edit-sk="a_depth_mm" style="cursor:pointer">`,
    `<text x="${mainBayCx}" y="${yBot - 8}" text-anchor="middle" fill="#94a3b8" font-size="10" font-family="monospace">Sâu: ${fmt(d.a_depth_mm)}</text>`,
    `</g>`,
    `<text x="${isRightMain ? xDiv + 46 : xDiv - 46}" y="${yBot - 28}" text-anchor="middle" fill="#fca5a5" font-size="15" font-weight="800" opacity="0.65">A</text>`
  ].join('');
}

/**
 * Mặt cắt B-B — Vế thang nhìn từ cửa vào (kèm mặt gấp 3D chiếu nghỉ).
 * Local coordinate box: 0..560 × 0..310.
 */
export function buildUnderStairElevBGroup(d, flipped = false) {
  const mapX = (x) => (flipped ? 560 - x : x);
  const xL = mapX(92);
  const xFlat = mapX(184);
  const xR = mapX(348);
  const dx3d = flipped ? -116 : 116;
  const xFlatBack = xFlat + dx3d;
  const xRBack = xR + dx3d;

  const yBot = 248;
  const yKick = 232;
  const yTop = 92;
  const dy3d = -34;
  const yTopBack = yTop + dy3d;
  const yKickBack = yKick + dy3d;

  const isLeftWall = !flipped;
  const frontPts = `${xL},${yBot} ${xL},${yTop} ${xFlat},${yTop} ${xR},${yKick} ${xR},${yBot}`;
  const soffit3dPts = `${xFlat},${yTop} ${xFlatBack},${yTopBack} ${xRBack},${yKickBack} ${xR},${yKick}`;
  const leftDimX = isLeftWall ? xL - 28 : xL + 28;
  const kickPillX = isLeftWall ? xR + 46 : xR - 46;
  const soffitCx = (xFlat + xR + xFlatBack + xRBack) / 4;
  const soffitCy = (yTop + yKick + yTopBack + yKickBack) / 4;

  return [
    `<rect x="4" y="4" width="552" height="302" rx="12" fill="rgba(15,23,42,0.82)" stroke="rgba(245,158,11,0.45)" stroke-width="1.6"/>`,
    `<text x="280" y="24" text-anchor="middle" fill="#fde68a" font-size="12.5" font-weight="800" letter-spacing="0.4">MẶT CẮT B-B (VẾ THANG NHÌN TỪ CỬA VÀO)</text>`,
    `<line x1="20" y1="${yBot}" x2="540" y2="${yBot}" stroke="#475569" stroke-width="2"/>`,

    // 3D folded top soffit parallelogram
    `<polygon points="${soffit3dPts}" fill="rgba(56,189,248,0.14)" stroke="#38bdf8" stroke-width="2" stroke-linejoin="round"/>`,
    `<line x1="${xFlat}" y1="${yTop}" x2="${xFlatBack}" y2="${yTopBack}" stroke="#38bdf8" stroke-width="2" stroke-dasharray="5 3"/>`,
    `<line x1="${xR}" y1="${yKick}" x2="${xRBack}" y2="${yKickBack}" stroke="#38bdf8" stroke-width="2" stroke-dasharray="5 3"/>`,

    // Front stair elevation
    `<polygon points="${frontPts}" fill="rgba(245,158,11,0.14)" stroke="#f59e0b" stroke-width="2.6" stroke-linejoin="round"/>`,
    `<line x1="${xFlat}" y1="${yTop}" x2="${xR}" y2="${yKick}" stroke="#38bdf8" stroke-width="3" stroke-dasharray="6 3"/>`,

    // Dimensions
    dimLineV(yTop, yBot, leftDimX, xL, fmt(d.b_left_mm), 'b_left_mm', isLeftWall ? 'left' : 'right', '#f59e0b', true, 56),
    dimLineH(Math.min(xL, xFlat), Math.max(xL, xFlat), yTop - 16, yTop, fmt(d.b_top_mm), 'b_top_mm', '#5eead4', 56),
    dimLineH(Math.min(xL, xR), Math.max(xL, xR), yBot + 26, yBot, fmt(d.b_bottom_mm), 'b_bottom_mm', '#2dd4bf', 66),
    dimSlopeBadge(xFlat, yTop, xR, yKick, fmt(d.b_slope_mm), 'b_slope_mm', 14, '#38bdf8', '#7dd3fc', 60),

    // 3D soffit slope/depth pill
    `<g class="mx-dim-tap" data-edit-sk="b_soffit_slope_mm" style="cursor:pointer">`,
    `<rect x="${Math.round(soffitCx - 38)}" y="${Math.round(soffitCy - 10)}" width="76" height="19" rx="4" fill="#0f172a" stroke="#38bdf8" stroke-width="1.2"/>`,
    `<text x="${Math.round(soffitCx)}" y="${Math.round(soffitCy + 3)}" text-anchor="middle" fill="#7dd3fc" font-size="10" font-weight="700" font-family="monospace">3D:${fmt(d.b_soffit_slope_mm)}</text>`,
    `</g>`,

    // Bottom-right kick pill (gờ chân vế thang)
    `<line x1="${xR}" y1="${yKick}" x2="${isLeftWall ? xR + 10 : xR - 10}" y2="${yKick}" stroke="#a78bfa" stroke-width="1.4"/>`,
    `<line x1="${isLeftWall ? xR + 10 : xR - 10}" y1="${yKick}" x2="${isLeftWall ? xR + 10 : xR - 10}" y2="${yBot}" stroke="#a78bfa" stroke-width="1.4" stroke-dasharray="2 2"/>`,
    `<g class="mx-dim-tap" data-edit-sk="b_kick_mm" style="cursor:pointer">`,
    `<rect x="${kickPillX - 36}" y="${yBot - 20}" width="72" height="17" rx="4" fill="#0f172a" stroke="#a78bfa" stroke-width="1.1"/>`,
    `<text x="${kickPillX}" y="${yBot - 8}" text-anchor="middle" fill="#ddd6fe" font-size="9.5" font-weight="700" font-family="monospace">Chân:${fmt(d.b_kick_mm)}</text>`,
    `</g>`,

    `<g class="mx-dim-tap" data-edit-sk="b_depth_mm" style="cursor:pointer">`,
    `<text x="${Math.round((xL + xR) / 2)}" y="${yBot - 8}" text-anchor="middle" fill="#94a3b8" font-size="10" font-family="monospace">Sâu: ${fmt(d.b_depth_mm)}</text>`,
    `</g>`,
    `<text x="${isLeftWall ? xL + 36 : xL - 36}" y="${yBot - 28}" text-anchor="middle" fill="#fde68a" font-size="15" font-weight="800" opacity="0.65">B</text>`
  ].join('');
}

/** Thin backward-compatible wrappers */
export function buildUnderStairElevASvg(d, flipped = false) {
  return buildUnderStairElevAGroup(d, flipped);
}

export function buildUnderStairElevBSvg(d, flipped = false) {
  return buildUnderStairElevBGroup(d, flipped);
}
