import { DEFAULT_WALL_THICK_MM } from '../state/schema.js';
import { computePolyFromSides, polygonBounds, transformSides } from '../logic/geometry.js';
import { resolveLabelBoxes } from '../logic/label_layout.js';
import { buildCustomDrawHtml } from './matrix_custom_draw.js';
import { buildStairPlanHtml } from './matrix_stair_plan.js';
import {
  buildInteractiveNodes,
  computeCornerColumnCenter,
  computeWallPolygons,
  resolveSideStepDepth
} from '../logic/wall_nodes.js';

const TOOL_LABEL = { col: 'C', door: 'Đi', win: 'Sổ', wall_step: 'G', curtain: 'R', beam: 'D' };
const TOOL_COLOR = { col: '#f59e0b', door: '#d97706', win: '#0284c7', wall_step: '#14b8a6', curtain: '#0f766e', beam: '#6366f1' };

export function renderTransformPreviewSvg(sides, op, open = false) {
  const nextSides = transformSides(sides, op, open);
  const pts = computePolyFromSides(nextSides, open).pts;
  const b = polygonBounds(pts);
  const W = 34, H = 34, pad = 5;
  const bw = Math.max(800, b.w), bh = Math.max(800, b.h);
  const sc = Math.min((W - pad * 2) / bw, (H - pad * 2) / bh);
  const ox = (W - b.w * sc) / 2 - b.minX * sc;
  const oy = (H - b.h * sc) / 2 - b.minY * sc;
  const pstr = pts.map(([x, y]) => `${(x * sc + ox).toFixed(1)},${(y * sc + oy).toFixed(1)}`).join(' ');
  const shape = open
    ? `<polyline points="${pstr}" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`
    : `<polygon points="${pstr}" fill="rgba(20,184,166,0.22)" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/>`;
  return `<svg viewBox="0 0 ${W} ${H}" width="32" height="32" aria-hidden="true">${shape}</svg>`;
}

export function buildMatrixShellHtml({ d4, minWallMm, maxWallMm, minStepMm, maxStepMm, defaultStepMm }) {
  return `
      <div class="mx-shell">
        <div class="mx-top">
          <div class="mx-title-wrap">
            <strong>Ma trận mặt bằng</strong>
            <div class="mx-mode-tabs" role="tablist" aria-label="Chế độ Ma trận">
              <button type="button" class="mx-mtab active" data-mxmode="preset" role="tab" aria-selected="true">Mẫu sẵn</button>
              <button type="button" class="mx-mtab" data-mxmode="custom" role="tab" aria-selected="false">Vẽ tùy chỉnh</button>
              <button type="button" class="mx-mtab" data-mxmode="stair" role="tab" aria-selected="false">Nhà phố</button>
            </div>
          </div>
          <button type="button" class="btn-ghost" data-act="close">Đóng</button>
        </div>
        ${buildCustomDrawHtml()}
        ${buildStairPlanHtml()}
        <div class="mx-gallery" id="mxGallery" aria-label="9 mẫu hình phòng"></div>
        <div class="mx-stage" id="mxStage">
          <svg id="mxSvg" class="mx-svg" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet"></svg>
          <div class="mx-float mx-tl" role="group" aria-label="Xoay và lật hình chiếu">
            <button type="button" class="mx-xf-btn" data-xf="rot90" title="Xoay 90°" aria-label="Xoay 90 độ">
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M21 12a9 9 0 1 1-3.2-6.9"/>
                <polyline points="21 3 21 9 15 9"/>
                <rect x="8.5" y="10" width="7" height="6" rx="1" fill="rgba(20,184,166,0.28)" stroke="#14b8a6" stroke-width="1.6"/>
              </svg>
            </button>
            <button type="button" class="mx-xf-btn mx-xf-thumb" id="mxFlipXBtn" data-xf="flipX" title="Xem trước & lật trái / phải" aria-label="Lật trái phải"></button>
            <button type="button" class="mx-xf-btn mx-xf-thumb" id="mxFlipYBtn" data-xf="flipY" title="Xem trước & lật trên / dưới" aria-label="Lật trên dưới"></button>
          </div>
          <div class="mx-float mx-tr" id="mxInspector">
            <span class="mx-insp-name" id="mxInspName">A</span>
            <button type="button" data-node="-2" title="Bớt 2 node">−</button>
            <span class="mx-insp-nodes" id="mxInspNodes">3n</span>
            <button type="button" data-node="2" title="Thêm 2 node">+</button>
            <input type="number" id="mxInspLen" class="mx-insp-len" step="50" min="${minWallMm}" max="${maxWallMm}" aria-label="Chiều dài cạnh mm">
            <span class="mx-step-wrap" id="mxStepWrap" hidden>
              <label for="mxStepDepth">G</label>
              <input type="number" id="mxStepDepth" class="mx-step-inp" step="10" min="${minStepMm}" max="${maxStepMm}" value="${defaultStepMm}" aria-label="Khoảng giật cấp mm">
            </span>
          </div>
          <div class="mx-float mx-br">
            <button type="button" data-zoom="out" title="Thu nhỏ">−</button>
            <span id="mxZoomVal">100%</span>
            <button type="button" data-zoom="in" title="Phóng to">+</button>
            <button type="button" data-zoom="fit" title="Vừa khung">Vừa</button>
          </div>
        </div>
        <div class="mx-toolbar" id="mxTools" role="toolbar" aria-label="Công cụ gắn node"></div>
        <div class="mx-foot">
          <div class="mx-anchors" id="mxAnchors"></div>
          <button type="button" class="btn-primary" id="mxGenerateBtn">⚡ Tạo mặt bằng</button>
        </div>
      </div>`;
}

/**
 * Builds crisp non-scaling SVG markup for the Matrix modal:
 * - Solid closed wall polygons that auto-expand inward by step_depth_mm
 * - Default 3 '+' nodes per edge (deduplicated corners + interior slots)
 * - Top z-index layer for '+' nodes so orange highlight & labels never obscure them
 * @param {{ sides: any[], nodes: Record<string, any[]>, cornerCols?: Record<string, boolean>, stepDepths?: Record<string, number>, selectedSideIdx: number, anchorWall: string, zoom: number }} state
 */
export function buildMatrixSvgContent(state) {
  const { sides, nodes, cornerCols = {}, stepDepths = {}, selectedSideIdx, anchorWall, zoom, open = false } = state;
  const poly = computePolyFromSides(sides, open);
  const b = polygonBounds(poly.pts);
  const pad = 96;
  const W = 720;
  const H = 460;
  const sc = Math.min((W - pad * 2) / Math.max(800, b.w), (H - pad * 2) / Math.max(800, b.h));
  const ox = (W - b.w * sc) / 2 - b.minX * sc;
  const oy = (H - b.h * sc) / 2 - b.minY * sc;
  const toSvg = (x, y) => [x * sc + ox, y * sc + oy];

  const inv = Math.max(0.45, Math.min(1.4, 1 / Math.sqrt(zoom)));
  const nodeR = Number((10 * inv).toFixed(2));
  const hitR = Number(Math.max(13, 14 * inv).toFixed(2));
  const fontSz = Number((10.5 * inv).toFixed(2));
  const wallStr = poly.pts.map(([x, y]) => {
    const [sx, sy] = toSvg(x, y);
    return `${sx.toFixed(1)},${sy.toFixed(1)}`;
  }).join(' ');

  const stepDepthBySide = {};
  for (const s of sides) stepDepthBySide[s.name] = resolveSideStepDepth(nodes, stepDepths, s.name);
  const wallPolys = computeWallPolygons(sides, poly.pts, DEFAULT_WALL_THICK_MM, stepDepthBySide, open);
  const { cornerNodes, edgeNodes } = buildInteractiveNodes(sides, poly.pts, nodes, 1, open);

  const wallPolyMarkup = [];
  const edgeMarkup = [];
  const labelBoxes = [];
  const obstacles = [];
  const colMarkup = [];
  const nodeMarkup = [];

  for (let i = 0; i < sides.length; i++) {
    const s = sides[i];
    const wp = wallPolys[i];
    const isSel = i === selectedSideIdx;
    const isAnc = s.name === anchorWall;
    const hasStep = wp.stepDepthMm > 0;
    const polyPts = wp.points.map(([x, y]) => {
      const [sx, sy] = toSvg(x, y);
      return `${sx.toFixed(1)},${sy.toFixed(1)}`;
    }).join(' ');
    const wallFill = hasStep ? '#164e63' : '#334155';
    const wallStroke = hasStep ? '#14b8a6' : '#64748b';
    wallPolyMarkup.push(
      `<polygon class="mx-wall-poly" data-testid="wall-segment-${s.name}" data-edge="${s.name}" data-base-thick="${wp.baseThicknessMm}" data-step-depth="${wp.stepDepthMm}" data-effective-thick="${wp.effectiveThicknessMm}" points="${polyPts}" fill="${wallFill}" stroke="${wallStroke}" stroke-width="${(1.2 * inv).toFixed(2)}" stroke-linejoin="miter"/>`
    );

    const p1 = poly.pts[i];
    const p2 = open ? poly.pts[i + 1] : poly.pts[(i + 1) % sides.length];
    const [x1, y1] = toSvg(p1[0], p1[1]);
    const [x2, y2] = toSvg(p2[0], p2[1]);
    const dx = x2 - x1, dy = y2 - y1;
    const outNx = -wp.inwardNormal[0];
    const outNy = -wp.inwardNormal[1];
    const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;

    if (isAnc || isSel) {
      const stroke = isAnc ? '#f59e0b' : '#14b8a6';
      edgeMarkup.push(`<line class="mx-edge" data-idx="${i}" x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${stroke}" stroke-width="${(3.2 * inv).toFixed(2)}" stroke-linecap="round" pointer-events="none"/>`);
    }
    edgeMarkup.push(`<line class="mx-edge-hit" data-idx="${i}" x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="transparent" stroke-width="${Math.max(24, 28 * inv)}"/>`);

    const pillW = Math.max(24, Math.round(28 * inv));
    const pillH = Math.max(18, Math.round(20 * inv));
    const pillOffset = (28 + Math.min(18, wp.baseThicknessMm * sc * 0.6)) * inv;
    labelBoxes.push({
      id: s.name,
      x: mx + outNx * pillOffset - pillW / 2,
      y: my + outNy * pillOffset - pillH / 2,
      w: pillW,
      h: pillH,
      tx: dx,
      ty: dy,
      nx: outNx,
      ny: outNy,
      sideIdx: i,
      lenMm: s.length_mm,
      stepDepthMm: wp.stepDepthMm,
      isAnc
    });
  }

  for (const cn of cornerNodes) {
    const [px, py] = toSvg(cn.x_mm, cn.y_mm);
    const hasCol = Boolean(cornerCols[cn.pairKey]);
    if (hasCol) {
      const [cx, cy] = computeCornerColumnCenter(cn, wallPolys, 220);
      const [scx, scy] = toSvg(cx, cy);
      const cw = Math.max(8, 220 * sc);
      colMarkup.push(`<rect class="mx-corner-col" data-testid="col-corner-${cn.pairKey}" x="${(scx - cw / 2).toFixed(1)}" y="${(scy - cw / 2).toFixed(1)}" width="${cw.toFixed(1)}" height="${cw.toFixed(1)}" fill="#f59e0b" fill-opacity="0.88" stroke="#fef3c7" stroke-width="${(1.4 * inv).toFixed(2)}" pointer-events="none"/>`);
    }
    const fill = hasCol ? '#f59e0b' : '#0f172a';
    const strokeC = hasCol ? '#fef3c7' : '#94a3b8';
    const txt = hasCol ? 'C' : '+';
    const delBadge = hasCol
      ? `<g class="mx-node-del" data-del-kind="corner" data-pair="${cn.pairKey}" transform="translate(${(nodeR * 0.76).toFixed(1)},${(-nodeR * 0.76).toFixed(1)})" role="button" aria-label="Xóa cột góc" style="cursor:pointer"><circle r="${(Math.max(8, 8.5 * inv)).toFixed(1)}" fill="transparent"/><circle r="${(5.8 * inv).toFixed(1)}" fill="#ef4444" stroke="#0f172a" stroke-width="${(1.1 * inv).toFixed(1)}"/><text y="${(fontSz * 0.25).toFixed(2)}" text-anchor="middle" fill="#fff" font-size="${(fontSz * 0.92).toFixed(2)}" font-weight="900" pointer-events="none">−</text></g>`
      : '';
    nodeMarkup.push(
      `<g class="mx-node-g mx-node-corner" data-testid="${cn.testId}" data-kind="corner" data-pair="${cn.pairKey}" data-edges="${cn.edge_ids.join(',')}" transform="translate(${px.toFixed(1)},${py.toFixed(1)})"><circle class="mx-node-hit" r="${hitR}" fill="transparent"/><circle class="mx-node-vis" r="${nodeR}" fill="${fill}" stroke="${strokeC}" stroke-width="${(1.6 * inv).toFixed(2)}"/><text y="${(fontSz * 0.36).toFixed(2)}" text-anchor="middle" fill="${hasCol ? '#0f172a' : '#f8fafc'}" font-size="${fontSz}" font-weight="700" pointer-events="none">${txt}</text>${delBadge}</g>`
    );
    obstacles.push({ id: cn.id, x: px - nodeR - 2, y: py - nodeR - 2, w: (nodeR + 2) * 2, h: (nodeR + 2) * 2 });
  }

  for (const en of edgeNodes) {
    const [px, py] = toSvg(en.x_mm, en.y_mm);
    const val = en.value;
    const fill = val ? TOOL_COLOR[val] : '#0f172a';
    const strokeC = val ? '#f8fafc' : '#64748b';
    const txt = val ? TOOL_LABEL[val] : '+';
    const delBadge = val
      ? `<g class="mx-node-del" data-del-kind="edge" data-side="${en.edge_name}" data-slot="${en.slot}" transform="translate(${(nodeR * 0.76).toFixed(1)},${(-nodeR * 0.76).toFixed(1)})" role="button" aria-label="Xóa ${TOOL_LABEL[val]}" style="cursor:pointer"><circle r="${(Math.max(8, 8.5 * inv)).toFixed(1)}" fill="transparent"/><circle r="${(5.8 * inv).toFixed(1)}" fill="#ef4444" stroke="#0f172a" stroke-width="${(1.1 * inv).toFixed(1)}"/><text y="${(fontSz * 0.25).toFixed(2)}" text-anchor="middle" fill="#fff" font-size="${(fontSz * 0.92).toFixed(2)}" font-weight="900" pointer-events="none">−</text></g>`
      : '';
    nodeMarkup.push(
      `<g class="mx-node-g mx-node-edge" data-testid="${en.testId}" data-kind="edge" data-side="${en.edge_name}" data-slot="${en.slot}" transform="translate(${px.toFixed(1)},${py.toFixed(1)})"><circle class="mx-node-hit" r="${hitR}" fill="transparent"/><circle class="mx-node-vis" r="${nodeR}" fill="${fill}" stroke="${strokeC}" stroke-width="${(1.6 * inv).toFixed(2)}"/><text y="${(fontSz * 0.36).toFixed(2)}" text-anchor="middle" fill="#f8fafc" font-size="${fontSz}" font-weight="700" pointer-events="none">${txt}</text>${delBadge}</g>`
    );
    obstacles.push({ id: en.id, x: px - nodeR - 2, y: py - nodeR - 2, w: (nodeR + 2) * 2, h: (nodeR + 2) * 2 });
  }

  const resolved = resolveLabelBoxes(labelBoxes, obstacles, { x: 8, y: 8, w: W - 16, h: H - 16 }, 4);
  let edgeStepMarkup = '';
  const pillMarkup = resolved.map((rb, idx) => {
    const meta = labelBoxes[idx];
    const isSel = meta.sideIdx === selectedSideIdx;
    const bg = meta.isAnc ? '#f59e0b' : isSel ? '#14b8a6' : '#1e293b';
    const fg = meta.isAnc || isSel ? '#0f172a' : '#e2e8f0';
    if (isSel) {
      const btnR = Number((10 * inv).toFixed(2));
      const gap = Number((4 * inv).toFixed(2));
      const padEdge = btnR + 6;
      const cy = Math.max(padEdge, Math.min(H - padEdge, rb.y + rb.h / 2));
      const lx = Math.max(padEdge, rb.x - gap - btnR);
      const rx = Math.min(W - padEdge, rb.x + rb.w + gap + btnR);
      const innerLen = (nodes[meta.id] || [null]).length;
      const canSub = innerLen > 1;
      const canAdd = innerLen < 9;
      const accent = meta.isAnc ? '#f59e0b' : '#14b8a6';
      const mkBtn = (x, delta, sym, ok, label) =>
        `<g class="mx-edge-node-btn${ok ? '' : ' is-disabled'}" data-node="${delta}" data-side="${meta.id}" data-testid="edge-node-${delta < 0 ? 'minus' : 'plus'}-${meta.id}" role="button" aria-label="${label}" transform="translate(${x.toFixed(1)},${cy.toFixed(1)})" style="cursor:${ok ? 'pointer' : 'not-allowed'};opacity:${ok ? '1' : '0.38'}">` +
        `<circle class="mx-node-hit" r="${hitR}" fill="transparent"/>` +
        `<circle r="${btnR}" fill="#0f172a" stroke="${accent}" stroke-width="${(1.8 * inv).toFixed(2)}"/>` +
        `<text y="${(fontSz * 0.36).toFixed(2)}" text-anchor="middle" fill="#f8fafc" font-size="${Number((13 * inv).toFixed(2))}" font-weight="800" pointer-events="none">${sym}</text></g>`;
      edgeStepMarkup =
        mkBtn(lx, -2, '−', canSub, `Bớt 2 node cạnh ${meta.id}`) +
        mkBtn(rx, 2, '+', canAdd, `Thêm 2 node cạnh ${meta.id}`);
    }
    return `<g class="mx-wall-pill" data-idx="${meta.sideIdx}" transform="translate(${rb.x.toFixed(1)},${rb.y.toFixed(1)})"><rect width="${rb.w.toFixed(1)}" height="${rb.h.toFixed(1)}" rx="6" fill="${bg}" stroke="#475569" stroke-width="0.9"/><text x="${(rb.w / 2).toFixed(1)}" y="${(rb.h * 0.67).toFixed(1)}" text-anchor="middle" fill="${fg}" font-size="${Number((10.5 * inv).toFixed(2))}" font-weight="800">${meta.id}</text></g>`;
  }).join('');

  const errWarn = !open && poly.closedErrorMm > 2
    ? `<text x="16" y="24" fill="#ef4444" font-size="12" font-weight="700">Lệch kín: ${Math.round(poly.closedErrorMm)}mm</text>`
    : '';
  const baseShape = open
    ? `<polyline points="${wallStr}" fill="none" stroke="rgba(20,184,166,0.35)" stroke-width="${(3 * inv).toFixed(2)}" stroke-linecap="round" stroke-linejoin="round"/>`
    : `<polygon points="${wallStr}" fill="rgba(20,184,166,0.08)" stroke="none"/>`;

  // Layer order: interior fill -> solid wall polygons -> corner columns -> highlight edges -> pills -> TOP '+' nodes -> selected edge -/+
  return {
    metrics: { sc, ox, oy, W, H },
    baseBox: { x: 0, y: 0, w: W, h: H },
    cornerNodes,
    edgeNodes,
    wallPolys,
    html: `${baseShape}${wallPolyMarkup.join('')}${colMarkup.join('')}${edgeMarkup.join('')}${pillMarkup}${nodeMarkup.join('')}${edgeStepMarkup}${errWarn}`
  };
}
