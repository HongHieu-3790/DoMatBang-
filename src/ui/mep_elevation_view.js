import { createModule } from '../state/schema.js';
import { compileRoom, sideRealLen } from '../logic/compiler.js';
import { expandModuleToPrimitives, OVERLAY_MODULE_TYPES } from '../logic/module_registry.js';
import {
  MEP_TYPES, resolveMepSpan, mepHorizSymbol, mepVertSymbol,
  getSocketHeights, addSocketHeight, removeSocketHeight,
  placeMepOnElevation, updateMepPosOnElevation
} from '../logic/mep_geom.js';
import { buildMultiEditSpec, applyMultiEditValues } from './direct_edit.js';
import { InlineMepBar } from './inline_mep_bar.js';
import { escapeHtml } from './chrome.js';
import { buildInfiniteMepStripSvg } from './mep_elevation_strip.js';

const TOOL_LABELS = {
  socket: 'Ổ cắm',
  switch: 'Công tắc',
  plumbing: 'Ống nước',
  ac_unit: 'Điều hòa'
};

const TOOL_COLORS = {
  socket: '#5b21b6',
  switch: '#92400e',
  plumbing: '#1d4ed8',
  ac_unit: '#0369a1'
};

const MONO_FONT = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

function renderMepIconSvg(type, x, y, color) {
  if (type === 'socket') {
    return `<rect x="${x - 10}" y="${y - 8}" width="20" height="16" rx="3" fill="#ffffff" stroke="${color}" stroke-width="2"/>` +
      `<circle cx="${x - 4}" cy="${y}" r="2" fill="${color}"/><circle cx="${x + 4}" cy="${y}" r="2" fill="${color}"/>`;
  }
  if (type === 'switch') {
    return `<circle cx="${x}" cy="${y}" r="9" fill="#ffffff" stroke="${color}" stroke-width="2"/>` +
      `<path d="M${x - 4} ${y + 4} L${x + 5} ${y - 5} M${x + 5} ${y - 5} L${x + 1} ${y - 5} M${x + 5} ${y - 5} L${x + 5} ${y - 1}" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round"/>`;
  }
  if (type === 'plumbing') {
    return `<circle cx="${x}" cy="${y}" r="9" fill="#ffffff" stroke="${color}" stroke-width="2"/>` +
      `<circle cx="${x}" cy="${y}" r="4" fill="${color}"/>`;
  }
  return `<rect x="${x - 16}" y="${y - 7}" width="32" height="14" rx="3" fill="#ffffff" stroke="${color}" stroke-width="2"/>` +
    `<line x1="${x - 11}" y1="${y + 2}" x2="${x + 11}" y2="${y + 2}" stroke="${color}" stroke-width="1.8"/>`;
}

function renderSvgPill(cx, cy, w, h, text, color, attrs = '', bg = '#ffffff', fg = null) {
  const txtFill = fg || color;
  return `<g class="mev-pill" ${attrs}>` +
    `<rect x="${(cx - w / 2).toFixed(1)}" y="${(cy - h / 2).toFixed(1)}" width="${w}" height="${h}" rx="4" fill="${bg}" stroke="${color}" stroke-width="1.25"/>` +
    `<text x="${cx.toFixed(1)}" y="${(cy + 0.5).toFixed(1)}" text-anchor="middle" dominant-baseline="central" font-family="${MONO_FONT}" font-size="10.5" font-weight="800" fill="${txtFill}">${escapeHtml(text)}</text>` +
    `</g>`;
}

/**
 * Interactive multi-wall MEP Elevation view (`Chiếu đứng các diện tường`).
 * Syncs 2-way with the 2D floorplan through DocStore (`mep_change`).
 */
export class MepElevationView {
  /** @param {HTMLElement} hostEl @param {{ store: any, getCanvasView: () => any, setArmedTool: (t: string|null) => void, toast: (m: string, err?: boolean) => void }} opts */
  constructor(hostEl, opts) {
    this.hostEl = hostEl;
    this.store = opts.store;
    this.getCanvasView = opts.getCanvasView;
    this.setArmedToolExternal = opts.setArmedTool;
    this.toast = opts.toast || (() => {});

    this.visible = false;
    this.armedTool = null;
    this.focusedSideId = null;
    this.planHidden = false;
    this.stripMode = true;
    this.stripZp = { zoom: 1, panX: 0, panY: 0 };
    this._drag = null;
    this._hiTimer = null;

    this.hostEl.innerHTML = `
      <div class="mev-toolbar">
        <div class="mev-group">
          <button type="button" class="mev-tool" data-mev-arm="socket" title="Đặt ổ cắm trực tiếp lên diện tường">＋ Ổ cắm</button>
          <button type="button" class="mev-tool" data-mev-arm="switch" title="Đặt công tắc trực tiếp lên diện tường">＋ Công tắc</button>
          <button type="button" class="mev-tool" data-mev-arm="plumbing" title="Đặt ống nước trực tiếp lên diện tường">＋ Ống nước</button>
          <button type="button" class="mev-tool" data-mev-arm="ac_unit" title="Đặt điều hòa trực tiếp lên diện tường">＋ Điều hòa</button>
          <button type="button" class="mev-tool mev-tool-done" id="mevArmDone" hidden>Xong</button>
        </div>
        <div class="mev-group">
          <div class="mev-group" id="mevWallTabs"></div>
          <button type="button" class="mev-plan-btn active" id="mevToggleStrip" title="Chuyển giữa dải trải dài vô cực và dạng thẻ lưới">Dải vô cực</button>
          <button type="button" class="mev-plan-btn" id="mevTogglePlan" title="Ẩn/hiện mặt bằng 2D">Ẩn mặt bằng</button>
        </div>
      </div>
      <div class="mev-hint" id="mevHint">Kéo thả biểu tượng để dời (X, Z) • Chạm số để sửa • Chạm ký tự đổi chuẩn đo</div>
      <div class="mev-body" id="mevBody">
        <div class="mev-grid" id="mevGrid"></div>
      </div>
    `;

    this.wallTabsEl = this.hostEl.querySelector('#mevWallTabs');
    this.hintEl = this.hostEl.querySelector('#mevHint');
    this.doneBtn = this.hostEl.querySelector('#mevArmDone');
    this.toggleStripBtn = this.hostEl.querySelector('#mevToggleStrip');
    this.togglePlanBtn = this.hostEl.querySelector('#mevTogglePlan');
    if (this.toggleStripBtn) {
      this.toggleStripBtn.addEventListener('click', () => {
        this.stripMode = !this.stripMode;
        this.toggleStripBtn.classList.toggle('active', this.stripMode);
        this.toggleStripBtn.textContent = this.stripMode ? 'Dải vô cực' : 'Dạng lưới';
        this.refresh();
      });
    }
    this.bodyEl = this.hostEl.querySelector('#mevBody');
    this.gridEl = this.hostEl.querySelector('#mevGrid');

    // Mount InlineMepBar on non-scrolling hostEl so coordinates stay accurate at any scroll offset
    this.inlineMep = new InlineMepBar(this.hostEl, {
      onPatch: (spec, patch, patchOpts) => {
        const room = this.store.activeRoom;
        if (!room) return;
        if (!patchOpts?.skipUndo) this.store.pushUndo();
        if (applyMultiEditValues(room, spec, patch)) {
          compileRoom(room);
          this.store.scheduleSave();
          this.store.emit('mep_change');
        }
      },
      onDelete: (spec, field, delKind) => {
        const room = this.store.activeRoom;
        if (!room || !spec?.sideId || !spec?.modId) return;
        const side = room.wall_sides.find((s) => s.id === spec.sideId);
        if (!side) return;
        if (delKind === 'device') {
          const idx = side.modules.findIndex((m) => m.id === spec.modId && MEP_TYPES.has(m.type));
          if (idx >= 0) {
            this.store.pushUndo();
            side.modules.splice(idx, 1);
            compileRoom(room);
            this.store.scheduleSave();
            this.store.emit('mep_change');
            this.toast('Đã xóa thiết bị');
          }
        } else if (delKind === 'row') {
          const mod = side.modules.find((m) => m.id === spec.modId && m.type === 'socket');
          if (mod && removeSocketHeight(mod, field.key)) {
            this.store.pushUndo();
            compileRoom(room);
            this.store.scheduleSave();
            this.store.emit('mep_change');
            this.toast('Đã xóa hàng cao độ');
          }
        }
      }
    });

    this._bind();
  }

  setVisible(flag) {
    this.visible = Boolean(flag);
    if (!this.visible) {
      this.inlineMep.close();
      this._endDrag(true);
      return;
    }
    this.refresh();
  }

  setArmedTool(tool) {
    this.armedTool = MEP_TYPES.has(tool) ? tool : null;
    this.hostEl.querySelectorAll('[data-mev-arm]').forEach((b) => {
      b.classList.toggle('active', b.dataset.mevArm === this.armedTool);
    });
    if (this.doneBtn) this.doneBtn.hidden = !this.armedTool;
    if (this.hintEl) {
      this.hintEl.classList.toggle('is-armed', Boolean(this.armedTool));
      this.hintEl.textContent = this.armedTool
        ? `Chạm vào diện tường để đặt ${TOOL_LABELS[this.armedTool] || this.armedTool} (snap 10mm) • Nhấn Xong hoặc Esc để dừng`
        : 'Kéo thả biểu tượng để dời (X, Z) • Chạm số để sửa • Chạm ký tự đổi chuẩn đo';
    }
    this.gridEl.querySelectorAll('.mev-svg').forEach((svg) => {
      svg.classList.toggle('is-armed', Boolean(this.armedTool));
      if (!this.armedTool) {
        const g = svg.querySelector('.mev-ghost');
        if (g) g.style.display = 'none';
      }
    });
  }

  focusWall(sideId) {
    this.focusedSideId = sideId || null;
    this.inlineMep.close();
    this.refresh();
  }

  highlightWall(sideId) {
    if (!this.visible || !sideId) return;
    if (this.focusedSideId && this.focusedSideId !== sideId) {
      this.focusedSideId = sideId;
      this.refresh();
    }
    const card = this.gridEl.querySelector(`.mev-card[data-side-id="${sideId}"]`);
    if (!card) return;
    card.scrollIntoView({ behavior: 'smooth', block: 'center' });
    this.gridEl.querySelectorAll('.mev-card.is-hi').forEach((el) => el.classList.remove('is-hi'));
    card.classList.add('is-hi');
    if (this._hiTimer) clearTimeout(this._hiTimer);
    this._hiTimer = setTimeout(() => card.classList.remove('is-hi'), 1400);
  }

  refresh() {
    if (!this.visible) return;
    const room = this.store.activeRoom;
    if (!room) {
      this.gridEl.innerHTML = '<div class="mev-empty">Chưa có phòng nào đang mở</div>';
      return;
    }
    const sides = room.wall_sides || [];
    if (this.focusedSideId && !sides.some((s) => s.id === this.focusedSideId)) {
      this.focusedSideId = null;
    }

    this.wallTabsEl.innerHTML =
      `<button type="button" class="mev-wtab${!this.focusedSideId ? ' active' : ''}" data-mev-wall="">Tất cả (${sides.length})</button>` +
      sides.map((s) =>
        `<button type="button" class="mev-wtab${this.focusedSideId === s.id ? ' active' : ''}" data-mev-wall="${escapeHtml(s.id)}">${escapeHtml(s.name)}</button>`
      ).join('');

    const visibleSides = this.focusedSideId ? sides.filter((s) => s.id === this.focusedSideId) : sides;
    const isSingle = visibleSides.length === 1;
    this.gridEl.classList.toggle('is-single', isSingle);

    if (!visibleSides.length) {
      this.gridEl.innerHTML = '<div class="mev-empty">Phòng chưa có diện tường nào</div>';
      return;
    }

    if (this.stripMode) {
      const res = compileRoom(room);
      const built = buildInfiniteMepStripSvg({ room, res, focusedSideId: this.focusedSideId, zp: this.stripZp, armedTool: this.armedTool });
      this.gridEl.classList.add('is-strip');
      this.gridEl.innerHTML = `<div class="mev-strip-wrap">${built.svg}</div>`;
      this._bindStripInteractions(room, built);
      return;
    }
    this.gridEl.classList.remove('is-strip');
    this.gridEl.innerHTML = visibleSides.map((side) => this._buildWallCard(room, side, isSingle)).join('');
  }

  _bindStripInteractions(room, built) {
    const svg = this.gridEl.querySelector('.mev-strip-svg');
    if (!svg) return;
    svg.addEventListener('wheel', (ev) => {
      ev.preventDefault();
      this.stripZp.zoom = Math.max(0.25, Math.min(6, this.stripZp.zoom * (ev.deltaY < 0 ? 1.15 : 0.87)));
      this.refresh();
    }, { passive: false });
    let panStart = null;
    svg.addEventListener('pointerdown', (ev) => {
      if (ev.target.closest('.mev-plan-wall, .mev-strip-item') || this.armedTool) return;
      panStart = { x: ev.clientX, y: ev.clientY, px: this.stripZp.panX, py: this.stripZp.panY };
    });
    svg.addEventListener('pointermove', (ev) => {
      if (!panStart) return;
      this.stripZp.panX = panStart.px + (ev.clientX - panStart.x);
      this.stripZp.panY = panStart.py + (ev.clientY - panStart.y);
      const z = Math.max(0.25, Math.min(6, this.stripZp.zoom || 1));
      const vw = built.baseW / z, vh = built.baseH / z;
      svg.setAttribute('viewBox', `${((built.baseW - vw) / 2 - this.stripZp.panX / z).toFixed(1)} ${((built.baseH - vh) / 2 - this.stripZp.panY / z).toFixed(1)} ${vw.toFixed(1)} ${vh.toFixed(1)}`);
    });
    svg.addEventListener('pointerup', () => { panStart = null; });
    svg.addEventListener('pointerleave', () => { panStart = null; });
    svg.querySelectorAll('.mev-plan-wall').forEach((ln) => {
      ln.addEventListener('click', () => {
        const sid = ln.dataset.sideId;
        this.focusedSideId = this.focusedSideId === sid ? null : sid;
        this.refresh();
      });
    });
    svg.querySelectorAll('.mev-strip-wall').forEach((wg) => {
      wg.addEventListener('click', (ev) => {
        if (!this.armedTool) return;
        const rect = svg.getBoundingClientRect();
        const vb = svg.viewBox.baseVal;
        const sx = vb.x + ((ev.clientX - rect.left) / Math.max(1, rect.width)) * vb.width;
        const sy = vb.y + ((ev.clientY - rect.top) / Math.max(1, rect.height)) * vb.height;
        const wx = Number(wg.dataset.wallX), wy = Number(wg.dataset.wallY);
        const wLen = Number(wg.dataset.wallLen), wCos = Number(wg.dataset.wallCos), sc = Number(wg.dataset.scale);
        const ccw = wg.dataset.ccw === '1';
        const rawOff = (sx - wx) / sc;
        const offMm = Math.max(0, Math.min(wLen, Math.round((ccw ? (wLen - rawOff) : rawOff) / 10) * 10));
        const zMm = Math.max(0, Math.min(wCos, Math.round((wCos - (sy - wy) / sc) / 10) * 10));
        const side = room.wall_sides.find((s) => s.id === wg.dataset.sideId);
        if (!side) return;
        this.store.pushUndo();
        const mod = createModule(this.armedTool, wCos, { offset_mm: offMm, z_mm: zMm, c1_mm: zMm });
        side.modules.push(mod);
        compileRoom(room);
        this.store.scheduleSave();
        this.store.emit('mep_change');
        this.toast(`Đã đặt ${TOOL_LABELS[this.armedTool] || this.armedTool} (X=${offMm}, Z=${zMm})`);
      });
    });
  }

  _buildWallCard(room, side, isSingle) {
    const L = Math.max(500, sideRealLen(side));
    const H = Math.max(1500, Number(side.cos_mm) || Number(room.default_cos_mm) || 2800);
    const mepCount = (side.modules || []).filter((m) => MEP_TYPES.has(m.type)).length;
    const svg = this._buildWallSvg(room, side, L, H, isSingle);
    return `
      <article class="mev-card" data-side-id="${escapeHtml(side.id)}">
        <div class="mev-card-head">
          <div class="mev-card-title">
            <span class="mev-badge">Tường ${escapeHtml(side.name)}</span>
            <span class="mev-dims">L=${Math.round(L)} × H=${Math.round(H)}</span>
            <span class="mev-count">${mepCount} TB</span>
          </div>
          <button type="button" class="mev-zoom-btn" data-zoom-side="${escapeHtml(side.id)}" title="${isSingle ? 'Xem tất cả tường' : 'Phóng to tường này'}">${isSingle ? '⊞ Tất cả' : '⤢'}</button>
        </div>
        ${svg}
      </article>
    `;
  }

  _buildWallSvg(room, side, L, H, isSingle) {
    const maxW = isSingle ? 760 : 440;
    const maxH = isSingle ? 400 : 255;
    const scale = Math.min(maxW / L, maxH / H);
    const padL = 74, padR = 38, padT = 44, padB = 40;
    const wallW = L * scale;
    const wallH = H * scale;
    const vbW = Math.round(padL + wallW + padR);
    const vbH = Math.round(padT + wallH + padB);
    const ux = (mm) => padL + mm * scale;
    const zy = (mm) => padT + (H - mm) * scale;
    const patId = `mevHatch_${escapeHtml(side.id)}`;
    const arrowId = `mevArr_${escapeHtml(side.id)}`;

    const parts = [];
    parts.push(`<defs>
      <pattern id="${patId}" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <rect width="8" height="8" fill="#fef3c7"/>
        <line x1="0" y1="0" x2="0" y2="8" stroke="#b45309" stroke-width="1.6"/>
      </pattern>
      <marker id="${arrowId}" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
        <path d="M0 1 L7 4 L0 7 z" fill="#0284c7"/>
      </marker>
    </defs>`);

    // 1. Wall interior background & 500mm gridlines
    parts.push(`<rect x="${padL}" y="${padT}" width="${wallW.toFixed(1)}" height="${wallH.toFixed(1)}" fill="#ffffff" stroke="#334155" stroke-width="1.6"/>`);
    const gridLines = [];
    for (let gx = 500; gx < L; gx += 500) {
      const x = ux(gx).toFixed(1);
      gridLines.push(`M${x} ${padT} V${(padT + wallH).toFixed(1)}`);
    }
    for (let gz = 500; gz < H; gz += 500) {
      const y = zy(gz).toFixed(1);
      gridLines.push(`M${padL} ${y} H${(padL + wallW).toFixed(1)}`);
    }
    if (gridLines.length) {
      parts.push(`<path d="${gridLines.join(' ')}" stroke="#e2e8f0" stroke-width="0.9" fill="none"/>`);
    }

    // Floor baseline z=0 with dashed extensions
    const flY = zy(0).toFixed(1);
    parts.push(`<line x1="${padL - 22}" y1="${flY}" x2="${padL}" y2="${flY}" stroke="#94a3b8" stroke-width="1" stroke-dasharray="3 3"/>`);
    parts.push(`<line x1="${(padL + wallW).toFixed(1)}" y1="${flY}" x2="${(padL + wallW + 22).toFixed(1)}" y2="${flY}" stroke="#94a3b8" stroke-width="1" stroke-dasharray="3 3"/>`);
    parts.push(`<line x1="${padL}" y1="${flY}" x2="${(padL + wallW).toFixed(1)}" y2="${flY}" stroke="#0f172a" stroke-width="2.2"/>`);

    // 2. Outer CAD dimensions (top L, left H)
    const dimTopY = padT - 20;
    const midX = padL + wallW / 2;
    parts.push(`<line x1="${padL}" y1="${dimTopY}" x2="${padL}" y2="${padT - 3}" stroke="#0284c7" stroke-width="0.9"/>`);
    parts.push(`<line x1="${(padL + wallW).toFixed(1)}" y1="${dimTopY}" x2="${(padL + wallW).toFixed(1)}" y2="${padT - 3}" stroke="#0284c7" stroke-width="0.9"/>`);
    parts.push(`<line x1="${padL}" y1="${dimTopY}" x2="${(padL + wallW).toFixed(1)}" y2="${dimTopY}" stroke="#0284c7" stroke-width="1.2" marker-start="url(#${arrowId})" marker-end="url(#${arrowId})"/>`);
    const lTxt = `L=${Math.round(L)}`;
    const lW = Math.max(58, lTxt.length * 7.6 + 14);
    parts.push(`<rect x="${(midX - lW / 2).toFixed(1)}" y="${(dimTopY - 10).toFixed(1)}" width="${lW}" height="20" rx="4" fill="#ffffff" stroke="#0284c7" stroke-width="1.2"/>`);
    parts.push(`<text x="${midX.toFixed(1)}" y="${dimTopY + 0.5}" text-anchor="middle" dominant-baseline="central" font-family="${MONO_FONT}" font-size="11" font-weight="800" fill="#0369a1">${lTxt}</text>`);

    const dimLeftX = padL - 28;
    const midY = padT + wallH / 2;
    parts.push(`<line x1="${dimLeftX}" y1="${padT}" x2="${padL - 3}" y2="${padT}" stroke="#0284c7" stroke-width="0.9"/>`);
    parts.push(`<line x1="${dimLeftX}" y1="${(padT + wallH).toFixed(1)}" x2="${padL - 3}" y2="${(padT + wallH).toFixed(1)}" stroke="#0284c7" stroke-width="0.9"/>`);
    parts.push(`<line x1="${dimLeftX}" y1="${padT}" x2="${dimLeftX}" y2="${(padT + wallH).toFixed(1)}" stroke="#0284c7" stroke-width="1.2" marker-start="url(#${arrowId})" marker-end="url(#${arrowId})"/>`);
    const hTxt = `H=${Math.round(H)}`;
    const hW = Math.max(52, hTxt.length * 6.8 + 10);
    const hPillX = Math.max(4, Math.min(padL - hW - 4, dimLeftX - hW / 2));
    parts.push(`<rect x="${hPillX.toFixed(1)}" y="${(midY - 10).toFixed(1)}" width="${hW}" height="20" rx="4" fill="#ffffff" stroke="#0284c7" stroke-width="1.2"/>`);
    parts.push(`<text x="${(hPillX + hW / 2).toFixed(1)}" y="${midY + 0.5}" text-anchor="middle" dominant-baseline="central" font-family="${MONO_FONT}" font-size="10.5" font-weight="800" fill="#0369a1">${hTxt}</text>`);

    // 3. Architectural modules + sub-segment widths
    let cursor = 0;
    const subSegs = [];
    for (const rawMod of side.modules || []) {
      if (OVERLAY_MODULE_TYPES.has(rawMod.type)) {
        if (rawMod.type === 'beam') {
          const botH = Math.max(1000, Math.min(H - 10, Number(rawMod.bottom_height_mm) || 2400));
          const bh = Math.max(8, (H - botH) * scale);
          parts.push(`<rect x="${padL}" y="${padT}" width="${wallW.toFixed(1)}" height="${bh.toFixed(1)}" fill="rgba(79,70,229,0.14)" stroke="#3730a3" stroke-width="1.2" stroke-dasharray="6 3"/>`);
          parts.push(`<text x="${(padL + wallW / 2).toFixed(1)}" y="${(padT + bh / 2 + 1).toFixed(1)}" text-anchor="middle" dominant-baseline="central" font-family="${MONO_FONT}" font-size="10" font-weight="700" fill="#312e81">Dầm ${Math.round(Number(rawMod.width_mm) || 220)} • đáy ${Math.round(botH)}</text>`);
        } else if (rawMod.type === 'curtain_box') {
          const ch = Math.max(10, Math.min(wallH * 0.25, (Number(rawMod.depth_mm) || 150) * scale));
          parts.push(`<rect x="${padL}" y="${padT}" width="${wallW.toFixed(1)}" height="${ch.toFixed(1)}" fill="rgba(13,148,136,0.2)" stroke="#065f46" stroke-width="1.2"/>`);
          parts.push(`<text x="${(padL + 6).toFixed(1)}" y="${(padT + ch / 2 + 1).toFixed(1)}" dominant-baseline="central" font-family="${MONO_FONT}" font-size="9.5" font-weight="700" fill="#064e3b">Hốc rèm ${Math.round(Number(rawMod.width_mm) || 200)}×${Math.round(Number(rawMod.depth_mm) || 150)}</text>`);
        }
        continue;
      }
      for (const m of expandModuleToPrimitives(rawMod, H)) {
        const mlen = m.type === 'col_single' ? Math.max(0, Number(m.r1_mm) || 0) : Math.max(0, Number(m.width_mm) || 0);
        if (mlen <= 0) continue;
        const x0 = ux(cursor);
        const mw = mlen * scale;
        subSegs.push({ start: cursor, end: cursor + mlen, len: mlen });
        if (m.type === 'door') {
          const doorH = Math.max(500, Math.min(H, Number(m.c1_mm) || 2200));
          const y0 = zy(doorH);
          const dh = doorH * scale;
          parts.push(`<rect x="${x0.toFixed(1)}" y="${y0.toFixed(1)}" width="${mw.toFixed(1)}" height="${dh.toFixed(1)}" fill="#e0f2fe" stroke="#0284c7" stroke-width="1.4"/>`);
          const sw = m.swing_mode || 'left';
          if (sw === 'double') {
            parts.push(`<path d="M${x0.toFixed(1)} ${y0.toFixed(1)} L${(x0 + mw / 2).toFixed(1)} ${(y0 + dh / 2).toFixed(1)} L${x0.toFixed(1)} ${(y0 + dh).toFixed(1)} M${(x0 + mw).toFixed(1)} ${y0.toFixed(1)} L${(x0 + mw / 2).toFixed(1)} ${(y0 + dh / 2).toFixed(1)} L${(x0 + mw).toFixed(1)} ${(y0 + dh).toFixed(1)}" fill="none" stroke="#0284c7" stroke-width="1" stroke-dasharray="4 3"/>`);
          } else if (sw === 'sliding') {
            parts.push(`<line x1="${(x0 + mw / 2).toFixed(1)}" y1="${y0.toFixed(1)}" x2="${(x0 + mw / 2).toFixed(1)}" y2="${(y0 + dh).toFixed(1)}" stroke="#0284c7" stroke-width="1.1" stroke-dasharray="4 3"/>`);
          } else if (sw === 'right') {
            parts.push(`<path d="M${(x0 + mw).toFixed(1)} ${y0.toFixed(1)} L${x0.toFixed(1)} ${(y0 + dh / 2).toFixed(1)} L${(x0 + mw).toFixed(1)} ${(y0 + dh).toFixed(1)}" fill="none" stroke="#0284c7" stroke-width="1" stroke-dasharray="4 3"/>`);
          } else {
            parts.push(`<path d="M${x0.toFixed(1)} ${y0.toFixed(1)} L${(x0 + mw).toFixed(1)} ${(y0 + dh / 2).toFixed(1)} L${x0.toFixed(1)} ${(y0 + dh).toFixed(1)}" fill="none" stroke="#0284c7" stroke-width="1" stroke-dasharray="4 3"/>`);
          }
          if (mw >= 32) {
            parts.push(`<text x="${(x0 + mw / 2).toFixed(1)}" y="${(y0 + dh / 2).toFixed(1)}" text-anchor="middle" dominant-baseline="central" font-family="${MONO_FONT}" font-size="10" font-weight="800" fill="#0369a1">${Math.round(mlen)}×${Math.round(doorH)}</text>`);
          }
        } else if (m.type === 'window') {
          const c1 = Math.max(0, Number(m.c1_mm) || 900);
          const c2 = Math.max(100, Number(m.c2_mm) || 1400);
          const y0 = zy(Math.min(H, c1 + c2));
          const wh = Math.max(6, (Math.min(H, c1 + c2) - c1) * scale);
          parts.push(`<rect x="${x0.toFixed(1)}" y="${y0.toFixed(1)}" width="${mw.toFixed(1)}" height="${wh.toFixed(1)}" fill="#e0f2fe" stroke="#0284c7" stroke-width="1.4"/>`);
          if (mw > 10 && wh > 10) {
            parts.push(`<rect x="${(x0 + 4).toFixed(1)}" y="${(y0 + 4).toFixed(1)}" width="${(mw - 8).toFixed(1)}" height="${(wh - 8).toFixed(1)}" fill="none" stroke="#38bdf8" stroke-width="0.9"/>`);
          }
          if (mw >= 36 && wh >= 30) {
            parts.push(`<text x="${(x0 + mw / 2).toFixed(1)}" y="${(y0 + wh / 2 - 7).toFixed(1)}" text-anchor="middle" dominant-baseline="central" font-family="${MONO_FONT}" font-size="10" font-weight="800" fill="#0369a1">${Math.round(mlen)}</text>`);
            parts.push(`<text x="${(x0 + mw / 2).toFixed(1)}" y="${(y0 + wh / 2 + 7).toFixed(1)}" text-anchor="middle" dominant-baseline="central" font-family="${MONO_FONT}" font-size="9" font-weight="700" fill="#0284c7">C1:${Math.round(c1)} C2:${Math.round(c2)}</text>`);
          }
        } else if (m.type === 'col_single') {
          parts.push(`<rect x="${x0.toFixed(1)}" y="${padT}" width="${mw.toFixed(1)}" height="${wallH.toFixed(1)}" fill="url(#${patId})" stroke="#b45309" stroke-width="1.3"/>`);
        } else if (m.type === 'wall_step') {
          parts.push(`<rect x="${x0.toFixed(1)}" y="${padT}" width="${mw.toFixed(1)}" height="${wallH.toFixed(1)}" fill="rgba(20,184,166,0.12)" stroke="#0f766e" stroke-width="1" stroke-dasharray="5 3"/>`);
        }
        cursor += mlen;
      }
    }

    if (subSegs.length > 1) {
      const subY = padT + wallH + 18;
      for (const ss of subSegs) {
        const sx0 = ux(ss.start), sx1 = ux(ss.end), sw = sx1 - sx0;
        parts.push(`<line x1="${sx0.toFixed(1)}" y1="${(padT + wallH + 4).toFixed(1)}" x2="${sx0.toFixed(1)}" y2="${(subY + 6).toFixed(1)}" stroke="#94a3b8" stroke-width="0.8"/>`);
        parts.push(`<line x1="${sx1.toFixed(1)}" y1="${(padT + wallH + 4).toFixed(1)}" x2="${sx1.toFixed(1)}" y2="${(subY + 6).toFixed(1)}" stroke="#94a3b8" stroke-width="0.8"/>`);
        parts.push(`<line x1="${sx0.toFixed(1)}" y1="${subY}" x2="${sx1.toFixed(1)}" y2="${subY}" stroke="#64748b" stroke-width="0.9"/>`);
        if (sw >= 22) {
          parts.push(`<text x="${((sx0 + sx1) / 2).toFixed(1)}" y="${subY + 12}" text-anchor="middle" font-family="${MONO_FONT}" font-size="9.5" font-weight="700" fill="#475569">${Math.round(ss.len)}</text>`);
        }
      }
    }

    // 4. Interactive MEP devices at exact (X, Z)
    const mepItems = (side.modules || []).filter((m) => MEP_TYPES.has(m.type));
    for (const m of mepItems) {
      const color = TOOL_COLORS[m.type] || '#5b21b6';
      const span = resolveMepSpan(side, { len: L }, m);
      const offKey = m.type === 'ac_unit' ? 'r1_mm' : 'offset_mm';
      const offRaw = Math.max(0, Number(m[offKey]) || 0);
      const clamped = Math.min(span.len, offRaw);
      const distMm = m.anchor === 'right'
        ? Math.max(span.start, span.end - clamped)
        : Math.min(span.end, span.start + clamped);
      const devX = ux(distMm);
      const edgeX = ux(m.anchor === 'right' ? span.end : span.start);
      const hSym = mepHorizSymbol(m);
      const sideRight = devX + 94 < padL + wallW + padR - 4;
      const dirSign = sideRight ? 1 : -1;

      const baseAttrs = `data-side-id="${escapeHtml(side.id)}" data-mod-id="${escapeHtml(m.id)}"`;
      const heights = m.type === 'socket'
        ? getSocketHeights(m)
        : [{ idx: 1, key: 'z_mm', refKey: 'z_ref_mode', mm: Math.round(Number(m.z_mm) || 0), refMode: m.z_ref_mode || 'center' }];

      const primaryZ = Math.max(0, Math.min(H, Number(heights[0]?.mm) || 0));
      const primaryY = zy(primaryZ);

      // Vertical reference axis from floor z=0 to topmost point
      const maxZ = heights.reduce((acc, h) => Math.max(acc, Math.min(H, Number(h.mm) || 0)), 0);
      parts.push(`<line x1="${devX.toFixed(1)}" y1="${zy(0).toFixed(1)}" x2="${devX.toFixed(1)}" y2="${zy(maxZ).toFixed(1)}" stroke="${color}" stroke-width="1" stroke-dasharray="3 2" opacity="0.65"/>`);

      // Horizontal leader line to anchor edge + editable pills
      parts.push(`<line x1="${edgeX.toFixed(1)}" y1="${primaryY.toFixed(1)}" x2="${devX.toFixed(1)}" y2="${primaryY.toFixed(1)}" stroke="${color}" stroke-width="1.1" stroke-dasharray="4 2" opacity="0.8"/>`);
      const hMidX = (edgeX + devX) / 2;
      const hLabelY = Math.max(padT + 14, Math.min(padT + wallH - 12, primaryY - 18));
      const hIconX = hMidX - 20;
      const hNumX = hMidX + 21;
      parts.push(renderSvgPill(hIconX, hLabelY, 34, 17, hSym, color, `data-mep-act="edit" data-mep-part="icon" data-field="${offKey}" ${baseAttrs}`));
      parts.push(renderSvgPill(hNumX, hLabelY, 44, 17, String(Math.round(offRaw)), color, `data-mep-act="edit" data-mep-part="num" data-field="${offKey}" ${baseAttrs}`));

      // Draw each height point (socket can have C1, C2, ...)
      heights.forEach((h, hIdx) => {
        const hz = Math.max(0, Math.min(H, Number(h.mm) || 0));
        const hy = zy(hz);
        parts.push(`<g class="mev-drag" data-mep-drag="1" data-height-key="${escapeHtml(h.key)}" ${baseAttrs}>` +
          renderMepIconSvg(m.type, devX, hy, color) +
          `</g>`);

        const pillBaseX = devX + dirSign * 42;
        const vIconTxt = m.type === 'socket' ? `C${h.idx}${mepVertSymbol(h.refMode)}` : mepVertSymbol(h.refMode);
        const vNumTxt = h.mm > 0 ? String(Math.round(h.mm)) : (m.type === 'socket' ? '—' : '0');
        const iX = sideRight ? pillBaseX - 18 : pillBaseX + 18;
        const nX = sideRight ? pillBaseX + 22 : pillBaseX - 22;
        const clampedY = Math.max(padT + 12, Math.min(padT + wallH - 12, hy));
        parts.push(renderSvgPill(iX, clampedY, 34, 17, vIconTxt, color, `data-mep-act="edit" data-mep-part="icon" data-field="${escapeHtml(h.key)}" ${baseAttrs}`));
        parts.push(renderSvgPill(nX, clampedY, 42, 17, vNumTxt, color, `data-mep-act="edit" data-mep-part="num" data-field="${escapeHtml(h.key)}" ${baseAttrs}`));

        if (hIdx === 0) {
          const btnY = Math.max(padT + 12, Math.min(padT + wallH - 12, clampedY + 18));
          if (m.type === 'socket') {
            parts.push(renderSvgPill(sideRight ? devX + 24 : devX - 24, btnY, 24, 15, '+C', '#065f46', `data-mep-act="add_c" ${baseAttrs}`, '#ecfdf5'));
            parts.push(renderSvgPill(sideRight ? devX + 51 : devX - 51, btnY, 20, 15, '×', '#991b1b', `data-mep-act="del_dev" ${baseAttrs}`, '#fef2f2'));
          } else {
            parts.push(renderSvgPill(sideRight ? devX + 22 : devX - 22, btnY, 20, 15, '×', '#991b1b', `data-mep-act="del_dev" ${baseAttrs}`, '#fef2f2'));
          }
        }
      });
    }

    // 5. Ghost placement crosshair (hidden until armed hover or drag)
    parts.push(`<g class="mev-ghost" style="display:none;pointer-events:none">
      <line class="mev-gx" x1="${padL}" y1="0" x2="${(padL + wallW).toFixed(1)}" y2="0" stroke="#0d9488" stroke-width="1" stroke-dasharray="4 3"/>
      <line class="mev-gy" x1="0" y1="${padT}" x2="0" y2="${(padT + wallH).toFixed(1)}" stroke="#0d9488" stroke-width="1" stroke-dasharray="4 3"/>
      <circle class="mev-gdot" cx="0" cy="0" r="6" fill="rgba(20,184,166,0.35)" stroke="#0f766e" stroke-width="1.8"/>
      <rect class="mev-gbg" x="0" y="0" width="112" height="19" rx="4" fill="#0f172a"/>
      <text class="mev-gtxt" x="0" y="0" text-anchor="middle" dominant-baseline="central" font-family="${MONO_FONT}" font-size="10" font-weight="800" fill="#5eead4"></text>
    </g>`);

    return `<svg class="mev-svg${this.armedTool ? ' is-armed' : ''}" data-side-id="${escapeHtml(side.id)}" data-l="${L}" data-h="${H}" data-pad-l="${padL}" data-pad-t="${padT}" data-scale="${scale.toFixed(6)}" viewBox="0 0 ${vbW} ${vbH}" role="img" aria-label="Chiếu đứng Tường ${escapeHtml(side.name)}">${parts.join('')}</svg>`;
  }

  _svgEventToWallMm(svg, e) {
    const rect = svg.getBoundingClientRect();
    const vb = svg.viewBox.baseVal;
    const vbW = vb?.width || rect.width || 1;
    const vbH = vb?.height || rect.height || 1;
    const sx = ((e.clientX - rect.left) / (rect.width || 1)) * vbW;
    const sy = ((e.clientY - rect.top) / (rect.height || 1)) * vbH;
    const L = Number(svg.dataset.l) || 1000;
    const H = Number(svg.dataset.h) || 2800;
    const padL = Number(svg.dataset.padL) || 0;
    const padT = Number(svg.dataset.padT) || 0;
    const scale = Number(svg.dataset.scale) || 0.1;
    const rawU = (sx - padL) / scale;
    const rawZ = H - (sy - padT) / scale;
    const inside = rawU >= -200 && rawU <= L + 200 && rawZ >= -200 && rawZ <= H + 200;
    return {
      uMm: Math.round(Math.max(0, Math.min(L, rawU)) / 10) * 10,
      zMm: Math.round(Math.max(0, Math.min(H, rawZ)) / 10) * 10,
      sx: padL + Math.max(0, Math.min(L, rawU)) * scale,
      sy: padT + (H - Math.max(0, Math.min(H, rawZ))) * scale,
      vbW,
      vbH,
      inside
    };
  }

  _updateGhost(svg, pt, labelText = null) {
    const g = svg.querySelector('.mev-ghost');
    if (!g) return;
    if (!pt || !pt.inside) { g.style.display = 'none'; return; }
    g.style.display = '';
    const gx = g.querySelector('.mev-gx');
    const gy = g.querySelector('.mev-gy');
    const dot = g.querySelector('.mev-gdot');
    const bg = g.querySelector('.mev-gbg');
    const txt = g.querySelector('.mev-gtxt');
    gx.setAttribute('y1', pt.sy.toFixed(1));
    gx.setAttribute('y2', pt.sy.toFixed(1));
    gy.setAttribute('x1', pt.sx.toFixed(1));
    gy.setAttribute('x2', pt.sx.toFixed(1));
    dot.setAttribute('cx', pt.sx.toFixed(1));
    dot.setAttribute('cy', pt.sy.toFixed(1));
    const tStr = labelText || `← ${pt.uMm} • Z:${pt.zMm}`;
    const bw = Math.max(96, tStr.length * 6.8 + 12);
    const bx = Math.max(4, Math.min(pt.vbW - bw - 4, pt.sx - bw / 2));
    const by = pt.sy - 28 >= 4 ? pt.sy - 28 : pt.sy + 12;
    bg.setAttribute('x', bx.toFixed(1));
    bg.setAttribute('y', by.toFixed(1));
    bg.setAttribute('width', String(Math.round(bw)));
    txt.setAttribute('x', (bx + bw / 2).toFixed(1));
    txt.setAttribute('y', (by + 9.5).toFixed(1));
    txt.textContent = tStr;
  }

  _bind() {
    // Toolbar events
    this.hostEl.querySelectorAll('[data-mev-arm]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = this.armedTool === btn.dataset.mevArm ? null : btn.dataset.mevArm;
        this.setArmedToolExternal?.(next);
      });
    });
    this.doneBtn?.addEventListener('click', () => this.setArmedToolExternal?.(null));
    this.togglePlanBtn?.addEventListener('click', () => {
      this.planHidden = !this.planHidden;
      const viewDraw = document.getElementById('viewDraw');
      viewDraw?.classList.toggle('mep-plan-hidden', this.planHidden);
      this.togglePlanBtn.textContent = this.planHidden ? 'Hiện mặt bằng' : 'Ẩn mặt bằng';
      this.togglePlanBtn.classList.toggle('active', this.planHidden);
      requestAnimationFrame(() => {
        const cv = this.getCanvasView?.();
        if (!this.planHidden && cv) { cv.resize(); cv.fitView(); }
      });
    });
    this.wallTabsEl.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-mev-wall]');
      if (!btn) return;
      this.focusWall(btn.dataset.mevWall || null);
    });
    this.bodyEl.addEventListener('scroll', () => this.inlineMep.close(), { passive: true });

    // Card header zoom button
    this.bodyEl.addEventListener('click', (e) => {
      const zBtn = e.target.closest('[data-zoom-side]');
      if (!zBtn) return;
      const id = zBtn.dataset.zoomSide;
      this.focusWall(this.focusedSideId === id ? null : id);
    });

    // Ghost crosshair on armed hover
    this.bodyEl.addEventListener('pointermove', (e) => {
      if (this._drag || !this.armedTool) return;
      const svg = e.target.closest('.mev-svg');
      if (!svg) return;
      const pt = this._svgEventToWallMm(svg, e);
      this._updateGhost(svg, pt);
    });
    this.bodyEl.addEventListener('pointerleave', () => {
      this.gridEl.querySelectorAll('.mev-ghost').forEach((g) => { g.style.display = 'none'; });
    });

    // Delegated pointerdown for armed placement, pill edit, add_c, del_dev, and icon drag
    this.bodyEl.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      const room = this.store.activeRoom;
      if (!room) return;

      const actEl = e.target.closest('[data-mep-act]');
      if (actEl && !this.armedTool) {
        e.stopPropagation();
        e.preventDefault();
        const act = actEl.dataset.mepAct;
        const sideId = actEl.dataset.sideId;
        const modId = actEl.dataset.modId;
        const side = room.wall_sides.find((s) => s.id === sideId);
        const mod = side?.modules.find((m) => m.id === modId);
        if (!side || !mod) return;

        if (act === 'del_dev') {
          const idx = side.modules.findIndex((m) => m.id === modId && MEP_TYPES.has(m.type));
          if (idx >= 0) {
            this.inlineMep.close();
            this.store.pushUndo();
            side.modules.splice(idx, 1);
            compileRoom(room);
            this.store.scheduleSave();
            this.store.emit('mep_change');
            this.toast('Đã xóa thiết bị');
          }
          return;
        }
        if (act === 'add_c' && mod.type === 'socket') {
          this.store.pushUndo();
          const newIdx = addSocketHeight(mod);
          compileRoom(room);
          this.store.scheduleSave();
          this.store.emit('mep_change');
          const newKey = newIdx === 2 ? 'c2_mm' : (newIdx === 3 ? 'c3_mm' : `extra_${newIdx - 4}`);
          requestAnimationFrame(() => {
            const newPill = this.gridEl.querySelector(`[data-mep-act="edit"][data-mep-part="num"][data-side-id="${sideId}"][data-mod-id="${modId}"][data-field="${newKey}"]`);
            if (newPill) {
              const pr = newPill.getBoundingClientRect();
              const hr = this.hostEl.getBoundingClientRect();
              const spec = buildMultiEditSpec(room, { kind: 'overlay', sideId, modId, initialFocusField: newKey });
              if (spec) this.inlineMep.open(spec, newKey, { cx: pr.left - hr.left + pr.width / 2, cy: pr.top - hr.top + pr.height / 2 }, 'num');
            }
          });
          return;
        }
        if (act === 'edit') {
          const field = actEl.dataset.field;
          const part = actEl.dataset.mepPart || 'num';
          const spec = buildMultiEditSpec(room, { kind: 'overlay', sideId, modId, initialFocusField: field });
          if (!spec) return;
          const pr = actEl.getBoundingClientRect();
          const hr = this.hostEl.getBoundingClientRect();
          this.inlineMep.open(spec, field, { cx: pr.left - hr.left + pr.width / 2, cy: pr.top - hr.top + pr.height / 2 }, part);
          return;
        }
      }

      const dragEl = e.target.closest('[data-mep-drag="1"]');
      if (dragEl && !this.armedTool) {
        const svg = dragEl.closest('.mev-svg');
        if (!svg) return;
        e.stopPropagation();
        e.preventDefault();
        this.inlineMep.close();
        this._drag = {
          svg,
          el: dragEl,
          sideId: dragEl.dataset.sideId,
          modId: dragEl.dataset.modId,
          heightKey: dragEl.dataset.heightKey || null,
          startX: e.clientX,
          startY: e.clientY,
          startPt: this._svgEventToWallMm(svg, e),
          moved: false,
          undoPushed: false,
          pointerId: e.pointerId
        };
        window.addEventListener('pointermove', this._onDragMove);
        window.addEventListener('pointerup', this._onDragUp);
        window.addEventListener('pointercancel', this._onDragCancel);
        return;
      }

      if (this.armedTool) {
        const svg = e.target.closest('.mev-svg');
        if (!svg) return;
        e.stopPropagation();
        e.preventDefault();
        const sideId = svg.dataset.sideId;
        const pt = this._svgEventToWallMm(svg, e);
        this.store.pushUndo();
        const placed = placeMepOnElevation(room, { sideId, armedTool: this.armedTool, uMm: pt.uMm, zMm: pt.zMm }, createModule);
        if (placed) {
          compileRoom(room);
          this.store.scheduleSave();
          this.store.emit('mep_change');
          const xVal = placed.added.type === 'ac_unit' ? placed.added.r1_mm : placed.added.offset_mm;
          this.toast(`Đã đặt ${TOOL_LABELS[this.armedTool] || this.armedTool} trên Tường ${placed.side.name} (X=${xVal}, Z=${placed.added.z_mm})`);
        }
      }
    });

    this._onDragMove = (e) => {
      const d = this._drag;
      if (!d || e.pointerId !== d.pointerId) return;
      if (!d.moved && Math.hypot(e.clientX - d.startX, e.clientY - d.startY) <= 4) return;
      d.moved = true;
      const room = this.store.activeRoom;
      const side = room?.wall_sides?.find((s) => s.id === d.sideId);
      const mod = side?.modules?.find((m) => m.id === d.modId);
      if (!side || !mod) return;
      if (!d.undoPushed) {
        this.store.pushUndo();
        d.undoPushed = true;
      }
      const pt = this._svgEventToWallMm(d.svg, e);
      updateMepPosOnElevation(side, mod, pt.uMm, pt.zMm, d.heightKey, room.default_cos_mm || 2800);
      const dx = pt.sx - d.startPt.sx;
      const dy = pt.sy - d.startPt.sy;
      d.el.setAttribute('transform', `translate(${dx.toFixed(1)}, ${dy.toFixed(1)})`);
      const xVal = mod.type === 'ac_unit' ? mod.r1_mm : mod.offset_mm;
      this._updateGhost(d.svg, pt, `X=${xVal} • Z:${pt.zMm}`);
    };

    this._onDragUp = (e) => {
      if (!this._drag || e.pointerId !== this._drag.pointerId) return;
      this._endDrag(false);
    };
    this._onDragCancel = (e) => {
      if (!this._drag || e.pointerId !== this._drag.pointerId) return;
      this._endDrag(true);
    };
  }

  _endDrag(cancelled) {
    const d = this._drag;
    if (!d) return;
    this._drag = null;
    window.removeEventListener('pointermove', this._onDragMove);
    window.removeEventListener('pointerup', this._onDragUp);
    window.removeEventListener('pointercancel', this._onDragCancel);
    const g = d.svg?.querySelector?.('.mev-ghost');
    if (g) g.style.display = 'none';
    if (d.moved && !cancelled) {
      const room = this.store.activeRoom;
      if (room) {
        compileRoom(room);
        this.store.scheduleSave();
        this.store.emit('mep_change');
      }
    } else if (d.el) {
      d.el.removeAttribute('transform');
    }
  }
}
