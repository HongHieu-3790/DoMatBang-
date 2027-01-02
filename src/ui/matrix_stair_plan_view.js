import { computeTownhouseChecks } from '../data/townhouse_stair.js';
import {
  buildUnderStairElevAGroup,
  buildUnderStairElevBGroup
} from './matrix_stair_detail.js';

const fmt = (v) => (v === null || v === undefined ? '___' : String(v));

export const CAM_PRESETS = {
  all:   { x: -20, y: -16, w: 2220, h: 1120 },
  plan:  { x: 640, y: 400, w: 1550, h: 680 },
  elevA: { x: 870, y: 12,  w: 840,  h: 365 },
  elevB: { x: 8,   y: 422, w: 624,  h: 365 }
};

function pill(x, y, label, sk, stroke, color, w = 112, h = 24, fs = 10.5) {
  return [
    `<g class="mx-dim-tap" data-edit-sk="${sk}" style="cursor:pointer">`,
    `<rect x="${Math.round(x - w / 2)}" y="${Math.round(y - h / 2)}" width="${w}" height="${h}" rx="5" fill="#0f172a" stroke="${stroke}" stroke-width="1.3"/>`,
    `<text x="${Math.round(x)}" y="${Math.round(y + fs * 0.35)}" text-anchor="middle" fill="${color}" font-size="${fs}" font-weight="700" font-family="monospace">${label}</text>`,
    `</g>`
  ].join('');
}

export function buildStairPlanHtml() {
  return `
    <div class="mx-stair-wrap" id="mxStairWrap" hidden style="display:none;flex-direction:column;height:100%;min-height:0">
      <div class="mx-stair-stage" id="mxStairStage">
        <div class="mx-stair-hud-top">
          <div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;pointer-events:auto;background:rgba(15,23,42,0.88);border:1px solid rgba(100,116,139,0.35);border-radius:10px;padding:4px 8px;font-size:10.5px;color:#cbd5e1">
            <span style="display:inline-flex;align-items:center;gap:3px"><span style="width:7px;height:7px;border-radius:50%;background:#ef4444"></span>Tổng</span>
            <span style="display:inline-flex;align-items:center;gap:3px"><span style="width:7px;height:7px;border-radius:50%;background:#38bdf8"></span>Cos/Dầm</span>
            <span style="display:inline-flex;align-items:center;gap:3px"><span style="width:7px;height:7px;border-radius:50%;background:#22c55e"></span>Rộng</span>
            <span id="mxStairDiagChip" style="padding:1px 7px;border-radius:999px;font-weight:600;color:#94a3b8;background:rgba(51,65,85,0.45);border:1px solid rgba(100,116,139,0.35)"></span>
          </div>
          <div class="mx-stair-xf-group" role="group" aria-label="Xoay và lật mặt bằng nhà phố" style="pointer-events:auto;display:flex;align-items:center;gap:4px;background:rgba(15,23,42,0.88);border:1px solid rgba(100,116,139,0.35);border-radius:10px;padding:3px">
            <button type="button" class="mx-xf-btn" id="mxStairRotBtn" title="Xoay 90°" aria-label="Xoay 90 độ">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-3.2-6.9"/><polyline points="21 3 21 9 15 9"/><rect x="8.5" y="10" width="7" height="6" rx="1" fill="rgba(20,184,166,0.28)" stroke="#14b8a6" stroke-width="1.6"/></svg>
            </button>
            <button type="button" class="mx-xf-btn" id="mxStairFlipXBtn" title="Lật trái / phải" aria-label="Lật trái phải">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="3" x2="12" y2="21" stroke-dasharray="2 2"/><polygon points="4,17 9,7 9,17" fill="rgba(20,184,166,0.35)" stroke="#14b8a6"/><polygon points="20,17 15,7 15,17" fill="none" stroke="currentColor"/></svg>
            </button>
            <button type="button" class="mx-xf-btn" id="mxStairFlipYBtn" title="Lật trên / dưới" aria-label="Lật trên dưới">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="3" y1="12" x2="21" y2="12" stroke-dasharray="2 2"/><polygon points="7,4 17,9 7,9" fill="rgba(20,184,166,0.35)" stroke="#14b8a6"/><polygon points="7,20 17,15 7,15" fill="none" stroke="currentColor"/></svg>
            </button>
            <span class="mx-stair-badge" id="mxStairDirBadge" style="font-size:10px">Thuận</span>
          </div>
        </div>

        <svg id="mxStairSheetSvg" class="mx-stair-sheet-svg" viewBox="-20 -16 2220 1120" preserveAspectRatio="xMidYMid meet"></svg>

        <div class="mx-stair-cam-bar" role="group" aria-label="Chuyển vùng bản vẽ">
          <button type="button" class="mx-xf-btn" data-cam="all">Toàn cảnh</button>
          <button type="button" class="mx-xf-btn" data-cam="plan">Mặt bằng T1</button>
          <button type="button" class="mx-xf-btn" data-cam="elevA">Mặt cắt A-A</button>
          <button type="button" class="mx-xf-btn" data-cam="elevB">Vế thang B-B</button>
        </div>

        <div class="mx-stair-zoom-bar" role="group" aria-label="Thu phóng bản vẽ">
          <button type="button" class="mx-xf-btn" id="mxStairZoomOutBtn" aria-label="Thu nhỏ">−</button>
          <span id="mxStairZoomPct" style="min-width:42px;text-align:center;font-size:11px;font-weight:700;color:#cbd5e1;font-family:monospace">100%</span>
          <button type="button" class="mx-xf-btn" id="mxStairZoomInBtn" aria-label="Phóng to">+</button>
          <button type="button" class="mx-xf-btn" id="mxStairZoomFitBtn">Vừa</button>
        </div>
      </div>

      <label class="mx-stair-note-bar">
        <span>Ghi chú</span>
        <input type="text" id="mxStairNote" placeholder="Ổ điện, đèn, ống nước, mép thang máy...">
      </label>

      <div class="mx-custom-bar">
        <button type="button" class="btn-ghost" id="mxStairResetBtn">Đặt lại</button>
        <button type="button" class="btn-ghost" id="mxStairSaveBtn">Lưu</button>
        <button type="button" class="btn-primary" id="mxStairCreateRoomBtn">＋ Tạo mặt bằng T1</button>
      </div>
    </div>`;
}

/** @param {HTMLElement | null} diagChip @param {any} data */
export function renderDiagChipEl(diagChip, data) {
  if (!diagChip) return;
  const chk = computeTownhouseChecks(data);
  if (chk.hasMismatch && chk.warnings.length > 0) {
    diagChip.textContent = chk.warnings.join(' • ');
    diagChip.style.color = '#fca5a5';
    diagChip.style.background = 'rgba(239,68,68,0.16)';
    diagChip.style.borderColor = 'rgba(239,68,68,0.45)';
  } else if (
    chk.widthDiffMm !== null ||
    chk.lengthDiffMm !== null ||
    chk.cosDeltaMm !== null ||
    chk.spanSumDiffMm !== null
  ) {
    diagChip.textContent = '✓ Khớp số';
    diagChip.style.color = '#86efac';
    diagChip.style.background = 'rgba(34,197,94,0.14)';
    diagChip.style.borderColor = 'rgba(34,197,94,0.4)';
  } else {
    diagChip.textContent = 'Tự kiểm Δ';
    diagChip.style.color = '#94a3b8';
    diagChip.style.background = 'rgba(51,65,85,0.45)';
    diagChip.style.borderColor = 'rgba(100,116,139,0.35)';
  }
}

/** @param {any} d */
export function buildFloorplanGroupSvg(d) {
  const f = Boolean(d.flipped);
  const fy = Boolean(d.flipY);
  const rot = Number(d.rot) || 0;

  // Local floorplan coordinates inside 660..2160 × 440..1040 (center = 1410, 740)
  const xL = 770, xR = 2030, yT = 540, yB = 856;
  const stX1 = f ? 1680 : 1140;
  const stW = 320;
  const stX2 = stX1 + stW;
  const stY2 = 720;
  const stMidX = stX1 + stW / 2;

  const mapX = (x) => (f ? xL + xR - x : x);
  const mapRectX = (x, w) => (f ? xL + xR - (x + w) : x);
  const mapY = (y) => (fy ? yT + yB - y : y);
  const mapRectY = (y, h) => (fy ? yT + yB - (y + h) : y);

  const parts = [];
  // Card frame for Floorplan T1
  parts.push(`<rect x="656" y="438" width="1518" height="584" rx="14" fill="rgba(15,23,42,0.82)" stroke="rgba(20,184,166,0.4)" stroke-width="1.6"/>`);
  parts.push(`<text x="1415" y="462" text-anchor="middle" fill="#5eead4" font-size="13" font-weight="800" letter-spacing="0.4">1. MẶT BẰNG TẦNG 1 (T1) NHÀ PHỐ</text>`);

  // Tube house walls
  parts.push(`<rect x="${xL}" y="${yT}" width="${xR - xL}" height="${yB - yT}" fill="#0f172a" stroke="#e2e8f0" stroke-width="6"/>`);

  // L-shaped back kitchen/ceiling soffit zone
  const sofX = mapRectX(1855, 175);
  const sofY = mapRectY(yT, 190);
  parts.push(`<rect x="${sofX}" y="${sofY}" width="175" height="190" fill="rgba(56,189,248,0.10)" stroke="#38bdf8" stroke-width="1.8" stroke-dasharray="6 4"/>`);
  parts.push(pill(sofX + 87, mapY(yT + 56), `Dầm:${fmt(d.beam_soffit_mm)}`, 'beam_soffit_mm', '#38bdf8', '#7dd3fc', 98, 22, 10));

  // Entrance arrows ↑↑ on front wall
  const entX = mapX(xL);
  parts.push(`<text x="${entX + (f ? -14 : 14)}" y="${(yT + yB) / 2 + 5}" text-anchor="middle" fill="#4ade80" font-size="16" font-weight="800">${f ? '←' : '→'}</text>`);
  parts.push(`<text x="${entX + (f ? 26 : -26)}" y="${mapY(yT + 44)}" text-anchor="middle" fill="#86efac" font-size="9.5" font-weight="700">CỬA</text>`);

  // U-shaped staircase bay protruding from top (or bottom when flipY)
  const landH = 66;
  const flW = 104;
  const fl1X = stX1;
  const balX = stX1 + flW;
  const fl2X = stX2 - flW;
  const stBayY = mapRectY(yT, stY2 - yT);
  const landY = mapRectY(yT, landH);
  const balY = mapRectY(yT + landH, stY2 - yT - landH);

  parts.push(`<rect x="${stX1}" y="${stBayY}" width="${stW}" height="${stY2 - yT}" fill="rgba(20,184,166,0.12)" stroke="#14b8a6" stroke-width="2.6"/>`);
  parts.push(`<rect x="${stX1}" y="${landY}" width="${stW}" height="${landH}" fill="rgba(20,184,166,0.28)" stroke="#2dd4bf" stroke-width="2"/>`);
  parts.push(pill(stMidX, landY + landH / 2, `CN:${fmt(d.plan_landing_d_mm)}`, 'plan_landing_d_mm', '#2dd4bf', '#ccfbf1', 96, 22, 10));

  for (let i = 1; i <= 4; i++) {
    const ty = mapY(yT + landH + ((stY2 - yT - landH) * i) / 5);
    parts.push(`<line x1="${fl1X}" y1="${ty}" x2="${fl1X + flW}" y2="${ty}" stroke="#5eead4" stroke-width="1.3"/>`);
    parts.push(`<line x1="${fl2X}" y1="${ty}" x2="${fl2X + flW}" y2="${ty}" stroke="#5eead4" stroke-width="1.3"/>`);
  }
  parts.push(`<rect x="${balX}" y="${balY}" width="${stW - flW * 2}" height="${stY2 - yT - landH}" fill="#020617" stroke="#64748b" stroke-width="1.6"/>`);
  parts.push(pill(stMidX, mapY(yT + landH + 56), `LV:${fmt(d.plan_stair_balustrade_mm)}`, 'plan_stair_balustrade_mm', '#94a3b8', '#e2e8f0', 84, 21, 9.5));

  parts.push(pill(stMidX, mapY(yT - 18), `Ô:${fmt(d.plan_stair_run_mm)}`, 'plan_stair_run_mm', '#14b8a6', '#99f6e4', 94, 21, 9.5));
  parts.push(pill(stX1 + flW / 2, mapY(stY2 - 22), `Vế:${fmt(d.plan_flight_l_mm)}`, 'plan_flight_l_mm', '#5eead4', '#ccfbf1', 84, 21, 9.5));
  parts.push(pill(stX2 + 54, mapY((yT + stY2) / 2), `Sâu:${fmt(d.plan_stair_void_depth_mm)}`, 'plan_stair_void_depth_mm', '#14b8a6', '#99f6e4', 94, 21, 9.5));
  parts.push(pill(stMidX, mapY(stY2 + 20), `R:${fmt(d.plan_width_mm)}`, 'plan_width_mm', '#2dd4bf', '#ccfbf1', 88, 21, 9.5));

  const arrSign = fy ? 1 : -1;
  const arrBaseY = mapY(yT - 30);
  const arrTipY = arrBaseY + arrSign * 32;
  parts.push(`<line x1="${stMidX}" y1="${arrBaseY}" x2="${stMidX}" y2="${arrBaseY + arrSign * 24}" stroke="#ef4444" stroke-width="2.6"/>`);
  parts.push(`<polygon points="${stMidX},${arrTipY} ${stMidX - 6},${arrTipY - arrSign * 12} ${stMidX + 6},${arrTipY - arrSign * 12}" fill="#ef4444"/>`);
  parts.push(`<text x="${stMidX + 16}" y="${arrBaseY + arrSign * 14}" fill="#fca5a5" font-size="14" font-weight="800">A</text>`);

  const cutBY = mapY((yT + stY2) / 2);
  parts.push(`<line x1="${stX1 - 6}" y1="${cutBY}" x2="${stX1 - 36}" y2="${cutBY}" stroke="#f59e0b" stroke-width="2.6"/>`);
  parts.push(`<polygon points="${stX1 - 44},${cutBY} ${stX1 - 32},${cutBY - 6} ${stX1 - 32},${cutBY + 6}" fill="#f59e0b"/>`);
  parts.push(`<text x="${stX1 - 24}" y="${cutBY - 10}" text-anchor="middle" fill="#fde68a" font-size="14" font-weight="800">B</text>`);

  const topDimY = mapY(yT - 44);
  const botDimY = mapY(yB + 52);
  parts.push(`<line x1="${xL}" y1="${topDimY}" x2="${xR}" y2="${topDimY}" stroke="#ef4444" stroke-width="1.8" stroke-dasharray="8 5"/>`);
  parts.push(pill(mapX(1760), topDimY, `Tổng T:${fmt(d.plan_total_left_mm)}`, 'plan_total_left_mm', '#ef4444', '#fca5a5', 124, 23, 10));

  parts.push(`<line x1="${xL}" y1="${botDimY}" x2="${xR}" y2="${botDimY}" stroke="#ef4444" stroke-width="1.8" stroke-dasharray="8 5"/>`);
  parts.push(pill(1400, botDimY, `Tổng P:${fmt(d.plan_total_right_mm)}`, 'plan_total_right_mm', '#ef4444', '#fca5a5', 128, 23, 10));

  parts.push(pill(mapX(840), mapY(yB - 28), `Trước:${fmt(d.plan_front_w_mm)}`, 'plan_front_w_mm', '#22c55e', '#86efac', 112, 22, 10));
  parts.push(pill(mapX(1945), mapY(yB - 28), `Sau:${fmt(d.plan_back_w_mm)}`, 'plan_back_w_mm', '#22c55e', '#86efac', 102, 22, 10));

  parts.push(pill(mapX(955), mapY(yT + 96), `Cos:${fmt(d.cos_front_mm)}`, 'cos_front_mm', '#38bdf8', '#7dd3fc', 100, 22, 10));
  parts.push(pill(mapX(1655), mapY(yT + 96), `Cos:${fmt(d.cos_mid_mm)}`, 'cos_mid_mm', '#38bdf8', '#7dd3fc', 100, 22, 10));
  parts.push(`<text x="${mapX(1795)}" y="${mapY(yT + 96) + 4}" text-anchor="middle" fill="#38bdf8" font-size="10.5" font-weight="700">←|→</text>`);
  parts.push(pill(mapX(1935), mapY(yT + 146), `Cos:${fmt(d.cos_back_mm)}`, 'cos_back_mm', '#38bdf8', '#7dd3fc', 100, 22, 10));

  parts.push(`<text x="1415" y="998" text-anchor="middle" fill="#64748b" font-size="10">Kéo 1 ngón để di chuyển • Chụm 2 ngón / cuộn chuột để zoom • Chạm số ___ để nhập (mm)</text>`);

  return rot ? `<g transform="rotate(${rot} 1415 730)">${parts.join('')}</g>` : parts.join('');
}

/** @param {any} data */
export function renderStairSheetSvg(data) {
  const f = Boolean(data.flipped);
  const out = [];

  // Subtle orthographic projection guide lines linking Floorplan T1 to A-A (above) and B-B (left)
  out.push(`<line x1="1140" y1="346" x2="1140" y2="540" stroke="rgba(239,68,68,0.28)" stroke-width="1.6" stroke-dasharray="6 5"/>`);
  out.push(`<line x1="1460" y1="346" x2="1460" y2="540" stroke="rgba(239,68,68,0.28)" stroke-width="1.6" stroke-dasharray="6 5"/>`);
  out.push(`<line x1="596" y1="540" x2="1140" y2="540" stroke="rgba(245,158,11,0.26)" stroke-width="1.6" stroke-dasharray="6 5"/>`);
  out.push(`<line x1="596" y1="720" x2="1140" y2="720" stroke="rgba(245,158,11,0.26)" stroke-width="1.6" stroke-dasharray="6 5"/>`);

  // 2. Mặt cắt A-A directly ABOVE the staircase
  out.push(`<g transform="translate(910, 40)">${buildUnderStairElevAGroup(data, f)}</g>`);

  // 3. Mặt cắt B-B directly LEFT of the entrance / stair
  out.push(`<g transform="translate(40, 450)">${buildUnderStairElevBGroup(data, f)}</g>`);

  // 1. Mặt bằng T1 Nhà phố (center-right)
  out.push(buildFloorplanGroupSvg(data));

  return out.join('');
}
