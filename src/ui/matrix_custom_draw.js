const GRID_MM = 200;
const VW = 7200;
const VH = 4600;
const WALL_NAMES = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

export function buildCustomDrawHtml() {
  return `
    <div class="mx-custom-wrap" id="mxCustomWrap" hidden>
      <div class="mx-custom-hint" id="mxCustomHint">Chạm lưới để vẽ nhanh (mặc định khóa vuông góc 90°) hoặc bấm công cụ dựng sẵn bên dưới.</div>
      <div class="mx-custom-stage">
        <svg id="mxCustomSvg" class="mx-custom-svg" viewBox="0 0 ${VW} ${VH}" preserveAspectRatio="xMidYMid meet">
          <g id="mxCdGrid"></g>
          <g id="mxCdScene"></g>
          <g id="mxCdPreview"></g>
        </svg>
      </div>
      <div class="mx-custom-tools" role="toolbar" aria-label="Công cụ vẽ nhanh">
        <button type="button" class="mx-tool active" data-cdtool="ortho" title="Khóa vuông góc 90°" aria-label="Vuông góc"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M5 19h14M12 19V5M12 15h4v4"/></svg></button>
        <button type="button" class="mx-tool" data-cdtool="free" title="Chấm điểm tự do theo lưới" aria-label="Tự do"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M5 19L19 5M14 5h5v5"/><circle cx="5" cy="19" r="2" fill="currentColor"/></svg></button>
        <button type="button" class="mx-tool" data-cdtool="rect" title="Chạm 2 góc vẽ hình vuông/chữ nhật" aria-label="Hình vuông"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linejoin="round"><rect x="4" y="6" width="16" height="12" rx="1" stroke-dasharray="3 2"/><circle cx="4" cy="6" r="1.8" fill="currentColor"/><circle cx="20" cy="18" r="1.8" fill="currentColor"/></svg></button>
        <button type="button" class="mx-tool" data-cdpreset="line" title="Dựng nhanh tường thẳng 3.6m" aria-label="Thẳng"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M4 12h16"/><circle cx="4" cy="12" r="2" fill="currentColor"/><circle cx="20" cy="12" r="2" fill="currentColor"/></svg></button>
        <button type="button" class="mx-tool" data-cdpreset="lshape" title="Dựng nhanh góc L vuông" aria-label="Góc L"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 5h14v14"/></svg></button>
        <button type="button" class="mx-tool" data-cdpreset="ushape" title="Dựng nhanh chữ U 3 mặt" aria-label="Chữ U"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 5h12v14H6"/></svg></button>
        <button type="button" class="mx-tool" data-cdpreset="box" title="Dựng nhanh phòng vuông/chữ nhật kín" aria-label="Phòng kín"><svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"><rect x="4" y="5" width="16" height="14" rx="1"/></svg></button>
      </div>
      <div class="mx-custom-bar">
        <button type="button" class="btn-ghost" data-cd="undo">Hoàn tác</button>
        <button type="button" class="btn-ghost" data-cd="clear">Xóa hết</button>
        <button type="button" class="btn-ghost" data-cd="toggle-close" id="mxCdCloseBtn">Đóng kín</button>
        <button type="button" class="btn-primary" data-cd="apply" id="mxCdApplyBtn">✓ Áp dụng sang Ma trận</button>
      </div>
    </div>`;
}

export class MatrixCustomDraw {
  /** @param {HTMLElement} root @param {{ onApply: (poly: Array<[number, number]>, open: boolean) => void, onToast: (msg: string, err?: boolean) => void }} opts */
  constructor(root, opts) {
    this.root = root;
    this.onApply = opts.onApply;
    this.onToast = opts.onToast;
    this.wrap = root.querySelector('#mxCustomWrap');
    this.svg = root.querySelector('#mxCustomSvg');
    this.hint = root.querySelector('#mxCustomHint');
    this.closeBtn = root.querySelector('#mxCdCloseBtn');
    this.applyBtn = root.querySelector('#mxCdApplyBtn');
    this.pts = [];
    this.hoverPt = null;
    this.closed = false;
    this.tool = 'ortho';
    this.rectStart = null;
    this._previewRaf = null;
    this.gridLayer = this.svg.querySelector('#mxCdGrid');
    this.sceneLayer = this.svg.querySelector('#mxCdScene');
    this.previewLayer = this.svg.querySelector('#mxCdPreview');
    if (this.gridLayer) this.gridLayer.innerHTML = this._gridMarkup();
    this._bind();
    this.render();
  }

  show() { this.wrap.hidden = false; this.render(); }
  hide() { this.wrap.hidden = true; }
  _snap(val) { return Math.round(val / GRID_MM) * GRID_MM; }

  _clientToWorld(e) {
    const rect = this.svg.getBoundingClientRect();
    const sc = Math.min(rect.width / VW, rect.height / VH) || 1;
    const ox = (rect.width - VW * sc) / 2;
    const oy = (rect.height - VH * sc) / 2;
    const wx = (e.clientX - rect.left - ox) / sc;
    const wy = (e.clientY - rect.top - oy) / sc;
    let p = [
      Math.max(GRID_MM, Math.min(VW - GRID_MM, this._snap(wx))),
      Math.max(GRID_MM, Math.min(VH - GRID_MM, this._snap(wy)))
    ];
    if (this.tool === 'ortho' && this.pts.length > 0 && !this.closed) {
      const [lx, ly] = this.pts[this.pts.length - 1];
      if (Math.abs(p[0] - lx) >= Math.abs(p[1] - ly)) p = [p[0], ly];
      else p = [lx, p[1]];
    }
    return p;
  }

  _setTool(tool) {
    this.tool = tool;
    this.rectStart = null;
    this.wrap.querySelectorAll('[data-cdtool]').forEach((b) => {
      b.classList.toggle('active', b.dataset.cdtool === tool);
    });
    this.render();
  }

  _applyPreset(kind) {
    if (kind === 'line') { this.pts = [[1800, 2200], [5400, 2200]]; this.closed = false; }
    else if (kind === 'lshape') { this.pts = [[2000, 1200], [5000, 1200], [5000, 3600]]; this.closed = false; }
    else if (kind === 'ushape') { this.pts = [[2600, 800], [4600, 800], [4600, 3800], [2600, 3800]]; this.closed = false; }
    else if (kind === 'box') { this.pts = [[1800, 1000], [5400, 1000], [5400, 3600], [1800, 3600]]; this.closed = true; }
    this.rectStart = null;
    this.hoverPt = null;
    this.render();
  }

  _schedulePreview() {
    if (this._previewRaf !== null) return;
    this._previewRaf = requestAnimationFrame(() => {
      this._previewRaf = null;
      this._renderPreview();
    });
  }

  _bind() {
    this.svg.addEventListener('pointermove', (e) => {
      if (this.closed) return;
      this.hoverPt = this._clientToWorld(e);
      this._schedulePreview();
    });
    this.svg.addEventListener('pointerleave', () => {
      this.hoverPt = null;
      this._schedulePreview();
    });
    this.svg.addEventListener('pointerdown', (e) => {
      const p = this._clientToWorld(e);
      if (this.tool === 'rect') {
        if (!this.rectStart) { this.pts = []; this.closed = false; this.rectStart = p; return this.render(); }
        const [x1, y1] = this.rectStart;
        const [x2, y2] = p;
        if (Math.abs(x2 - x1) < GRID_MM || Math.abs(y2 - y1) < GRID_MM) {
          return this.onToast?.('Hai góc phải cách nhau ít nhất 200mm', true);
        }
        const lx = Math.min(x1, x2), rx = Math.max(x1, x2);
        const ty = Math.min(y1, y2), by = Math.max(y1, y2);
        this.pts = [[lx, ty], [rx, ty], [rx, by], [lx, by]];
        this.closed = true;
        this.rectStart = null;
        this.hoverPt = null;
        return this.render();
      }
      if (this.closed) return;
      if (this.pts.length >= 3) {
        const [fx, fy] = this.pts[0];
        if (Math.hypot(p[0] - fx, p[1] - fy) <= GRID_MM * 1.4) {
          this.closed = true;
          this.hoverPt = null;
          return this.render();
        }
      }
      const last = this.pts[this.pts.length - 1];
      if (last && last[0] === p[0] && last[1] === p[1]) return;
      if (this.pts.length >= WALL_NAMES.length) return this.onToast?.('Đã đạt tối đa 26 đỉnh', true);
      this.pts.push(p);
      this.render();
    });
    this.wrap.addEventListener('click', (e) => {
      const tb = e.target.closest('button[data-cdtool]');
      if (tb) return this._setTool(tb.dataset.cdtool);
      const pb = e.target.closest('button[data-cdpreset]');
      if (pb) return this._applyPreset(pb.dataset.cdpreset);
      const btn = e.target.closest('button[data-cd]');
      if (!btn) return;
      const act = btn.dataset.cd;
      if (act === 'undo') {
        if (this.rectStart) this.rectStart = null;
        else if (this.closed) this.closed = false;
        else this.pts.pop();
        this.render();
      } else if (act === 'clear') {
        this.pts = []; this.closed = false; this.rectStart = null; this.hoverPt = null; this.render();
      } else if (act === 'toggle-close') {
        if (this.pts.length < 3) return this.onToast?.('Cần ít nhất 3 điểm để đóng kín phòng', true);
        this.closed = !this.closed; this.hoverPt = null; this.render();
      } else if (act === 'apply') {
        if (this.pts.length < 2) return this.onToast?.('Chấm ít nhất 2 điểm để tạo 1 cạnh tường', true);
        const open = !this.closed;
        if (!open && this.pts.length < 3) return this.onToast?.('Phòng kín cần ít nhất 3 điểm', true);
        const minX = Math.min(...this.pts.map((p) => p[0]));
        const minY = Math.min(...this.pts.map((p) => p[1]));
        this.onApply(this.pts.map(([x, y]) => [x - minX, y - minY]), open);
      }
    });
  }

  _gridMarkup() {
    let lines = '';
    for (let x = 0; x <= VW; x += GRID_MM) {
      const m = x % 1000 === 0;
      lines += `<line x1="${x}" y1="0" x2="${x}" y2="${VH}" stroke="${m ? '#1e293b' : '#111c30'}" stroke-width="${m ? 14 : 7}"/>`;
    }
    for (let y = 0; y <= VH; y += GRID_MM) {
      const m = y % 1000 === 0;
      lines += `<line x1="0" y1="${y}" x2="${VW}" y2="${y}" stroke="${m ? '#1e293b' : '#111c30'}" stroke-width="${m ? 14 : 7}"/>`;
    }
    return lines;
  }

  _renderPreview() {
    let preview = '';
    if (this.tool === 'rect' && this.rectStart && this.hoverPt) {
      const [x1, y1] = this.rectStart, [x2, y2] = this.hoverPt;
      const lx = Math.min(x1, x2), ty = Math.min(y1, y2);
      const w = Math.abs(x2 - x1), h = Math.abs(y2 - y1);
      if (w >= GRID_MM && h >= GRID_MM) {
        preview = `<rect x="${lx}" y="${ty}" width="${w}" height="${h}" fill="rgba(245,158,11,0.14)" stroke="#f59e0b" stroke-width="32" stroke-dasharray="90 70"/>` +
          `<text x="${lx + w / 2}" y="${ty + h / 2}" text-anchor="middle" fill="#fde68a" font-size="160" font-weight="700">${w} × ${h} mm</text>`;
      }
    } else if (!this.closed && this.pts.length > 0 && this.hoverPt) {
      const [lx, ly] = this.pts[this.pts.length - 1], [hx, hy] = this.hoverPt;
      const len = Math.round(Math.hypot(hx - lx, hy - ly));
      if (len >= GRID_MM) {
        preview = `<line x1="${lx}" y1="${ly}" x2="${hx}" y2="${hy}" stroke="#f59e0b" stroke-width="30" stroke-dasharray="90 70"/>` +
          `<text x="${(lx + hx) / 2}" y="${(ly + hy) / 2 - 120}" text-anchor="middle" fill="#fde68a" font-size="145" font-weight="700">${len}mm</text>`;
      }
    }
    const cursor = !this.closed && this.hoverPt ? `<circle cx="${this.hoverPt[0]}" cy="${this.hoverPt[1]}" r="75" fill="rgba(245,158,11,0.45)" stroke="#f59e0b" stroke-width="18"/>` : '';
    if (this.previewLayer) this.previewLayer.innerHTML = `${preview}${cursor}`;
  }

  render() {
    const segCount = this.closed ? this.pts.length : Math.max(0, this.pts.length - 1);
    const pstr = this.pts.map(([x, y]) => `${x},${y}`).join(' ');
    const shape = this.closed && this.pts.length >= 3
      ? `<polygon points="${pstr}" fill="rgba(20,184,166,0.14)" stroke="#14b8a6" stroke-width="46" stroke-linejoin="round"/>`
      : this.pts.length >= 2
        ? `<polyline points="${pstr}" fill="none" stroke="#14b8a6" stroke-width="46" stroke-linecap="round" stroke-linejoin="round"/>`
        : '';

    let labels = '';
    for (let i = 0; i < segCount; i++) {
      const p1 = this.pts[i], p2 = this.pts[(i + 1) % this.pts.length];
      const dx = p2[0] - p1[0], dy = p2[1] - p1[1];
      const len = Math.round(Math.hypot(dx, dy));
      const nx = len > 0 ? dy / len : 0;
      const ny = len > 0 ? -dx / len : -1;
      const lx = (p1[0] + p2[0]) / 2 + nx * 360;
      const ly = (p1[1] + p2[1]) / 2 + ny * 360;
      labels += `<g transform="translate(${lx.toFixed(0)},${ly.toFixed(0)})" pointer-events="none"><rect x="-360" y="-120" width="720" height="240" rx="60" fill="#0f172a" stroke="#14b8a6" stroke-width="14"/><text y="45" text-anchor="middle" fill="#f8fafc" font-size="135" font-weight="700">${WALL_NAMES[i]} ${(len / 1000).toFixed(2)}m</text></g>`;
    }

    const dots = this.pts.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i === 0 ? 105 : 80}" fill="${i === 0 ? '#f59e0b' : '#14b8a6'}" stroke="#0f172a" stroke-width="24"/>`).join('');
    const rectDot = this.rectStart ? `<circle cx="${this.rectStart[0]}" cy="${this.rectStart[1]}" r="105" fill="#f59e0b" stroke="#0f172a" stroke-width="24"/>` : '';

    if (this.sceneLayer) this.sceneLayer.innerHTML = `${shape}${labels}${dots}${rectDot}`;
    this._renderPreview();
    this.closeBtn.textContent = this.closed ? 'Mở hở' : 'Đóng kín';
    this.applyBtn.disabled = this.pts.length < 2;
    this.hint.textContent = this.tool === 'rect'
      ? (this.rectStart ? 'Chạm góc đối diện để chốt hình vuông / chữ nhật.' : 'Chế độ Hình vuông: chạm góc thứ nhất trên lưới.')
      : this.pts.length === 0
        ? `Chạm lưới để đặt điểm đầu (snap ${GRID_MM}mm, ${this.tool === 'ortho' ? 'khóa 90°' : 'tự do'}) hoặc bấm dựng nhanh bên dưới.`
        : this.closed
          ? `Phòng kín ${this.pts.length} cạnh — bấm "Áp dụng sang Ma trận" để gắn cột/cửa.`
          : `${this.pts.length} điểm (${segCount} cạnh) — chấm tiếp, chạm điểm vàng đầu để đóng kín, hoặc áp dụng dạng hở.`;
  }
}
