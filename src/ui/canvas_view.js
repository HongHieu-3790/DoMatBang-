import { compileRoom } from '../logic/compiler.js';
import { polygonBounds } from '../logic/geometry.js';
import { validateRoomInvariants } from '../logic/invariants.js';
import { drawRoomScene } from './canvas_draw.js';

export class CanvasView {
  /** @param {HTMLCanvasElement} canvas @param {{ store: any, onOpenDimQueue: (queue: any[], startIdx: number) => void, onDirectAction: (hit: any) => void, onCanvasPlace: (wx: number, wy: number, cornerAnchors: any[]) => void, onMoveCos: (id: string, wx: number, wy: number) => void, onStatus: (info: any) => void }} opts */
  constructor(canvas, opts) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.store = opts.store;
    this.onOpenDimQueue = opts.onOpenDimQueue;
    this.onDirectAction = opts.onDirectAction;
    this.onCanvasPlace = opts.onCanvasPlace;
    this.onMoveCos = opts.onMoveCos;
    this.onStatus = opts.onStatus;

    this.activeLayer = 'arch';
    this.activeModId = null;
    this.activeHighlight = { key: null, is_invalid: false };
    this.pendingDims = new Map();
    this.hoverId = null;
    this.armedTool = null; // 'cos' | 'beam' | 'curtain_box' | null
    this.zoom = 1;
    this.pan = { x: 0, y: 0 };
    this.dirty = true;
    this.rafId = null;
    this.hitTargets = [];
    this.cornerAnchors = [];
    this.lastFrameMs = 0;
    this.pointers = new Map();
    this.pinchCtx = null;
    this.panCtx = null;
    this.tapCtx = null;
    this.cosDragCtx = null;
    this.viewFit = { sc: 0.1, ox: 40, oy: 40 };

    this._bindEvents();
    this.resize();
    this.fitView();
    this._schedule();
  }

  setLayer(layer) { this.activeLayer = layer; this.markDirty(); }
  setArmedTool(tool) { this.armedTool = tool; this.canvas.style.cursor = tool ? 'crosshair' : 'grab'; this.markDirty(); }
  setActiveHighlight(hl) {
    this.activeHighlight = hl && hl.key ? { key: hl.key, is_invalid: Boolean(hl.is_invalid) } : { key: null, is_invalid: false };
    this.markDirty();
  }
  setPendingDims(map) { this.pendingDims = map || new Map(); this.markDirty(); }
  markDirty() { this.dirty = true; this._schedule(); }

  _schedule() {
    if (this.rafId !== null) return;
    this.rafId = requestAnimationFrame(() => {
      this.rafId = null;
      if (this.dirty) { this.dirty = false; this.render(); }
    });
  }

  resize() {
    const rect = this.canvas.parentElement?.getBoundingClientRect();
    if (!rect) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.max(1, Math.round(rect.width * dpr));
    this.canvas.height = Math.max(1, Math.round(rect.height * dpr));
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.cssW = rect.width; this.cssH = rect.height;
    this.markDirty();
  }

  fitView() {
    const room = this.store.activeRoom;
    if (!room) return;
    const b = polygonBounds(compileRoom(room).poly);
    const w = this.cssW || 800, h = this.cssH || 500;
    const isMob = w <= 680;
    const maxW = Math.max(120, Math.min(w * (isMob ? 0.46 : 0.50), w - 236));
    const maxH = Math.max(120, Math.min(h * (isMob ? 0.44 : 0.48), h - 236));
    const sc = Math.max(0.012, Math.min(0.30, Math.min(maxW / Math.max(1000, b.w), maxH / Math.max(1000, b.h))));
    this.viewFit = { sc, ox: (w - b.w * sc) / 2 - b.minX * sc, oy: (h - b.h * sc) / 2 - b.minY * sc };
    this.zoom = 1; this.pan = { x: 0, y: 0 };
    this.markDirty();
  }
  fitViewWithReadableText() { this.fitView(); }

  w2s(wx, wy) {
    const w = this.cssW || 800, h = this.cssH || 500;
    const sx0 = wx * this.viewFit.sc + this.viewFit.ox;
    const sy0 = wy * this.viewFit.sc + this.viewFit.oy;
    return [(sx0 - w / 2) * this.zoom + w / 2 + this.pan.x, (sy0 - h / 2) * this.zoom + h / 2 + this.pan.y];
  }

  s2w(sx, sy) {
    const w = this.cssW || 800, h = this.cssH || 500;
    const sx0 = (sx - this.pan.x - w / 2) / this.zoom + w / 2;
    const sy0 = (sy - this.pan.y - h / 2) / this.zoom + h / 2;
    return [(sx0 - this.viewFit.ox) / this.viewFit.sc, (sy0 - this.viewFit.oy) / this.viewFit.sc];
  }

  focusItem(item, reserveBottomPx = 0) {
    const room = this.store.activeRoom;
    if (!room || !item) return;
    this.activeModId = item.modId || null;
    const seg = compileRoom(room).sideSegments.find((s) => s.id === item.sideId);
    if (seg) {
      const [sx, sy] = this.w2s((seg.sx + seg.ex) / 2, (seg.sy + seg.ey) / 2);
      this.pan.x += (this.cssW || 800) / 2 - sx;
      this.pan.y += Math.max(80, ((this.cssH || 500) - reserveBottomPx) / 2) - sy;
    }
    this.markDirty();
  }

  buildDimQueue(room) {
    const q = [];
    for (const s of room.wall_sides) {
      for (const m of s.modules) {
        if (m.type === 'wall') q.push({ sideId: s.id, sideName: s.name, modId: m.id, type: 'wall', field: 'width_mm', presetKey: 'width_mm', label: 'Tường', value: m.width_mm });
        else if (m.type === 'door') {
          q.push({ sideId: s.id, sideName: s.name, modId: m.id, type: 'door', field: 'width_mm', presetKey: 'door_w', label: 'Rộng cửa đi', value: m.width_mm });
          q.push({ sideId: s.id, sideName: s.name, modId: m.id, type: 'door', field: 'c1_mm', presetKey: 'door_h', label: 'Cao cửa đi C', value: m.c1_mm || 2200 });
        } else if (m.type === 'window') {
          q.push({ sideId: s.id, sideName: s.name, modId: m.id, type: 'window', field: 'width_mm', presetKey: 'win_w', label: 'Rộng cửa sổ', value: m.width_mm });
          q.push({ sideId: s.id, sideName: s.name, modId: m.id, type: 'window', field: 'c1_mm', presetKey: 'win_c1', label: 'Bệ cửa sổ C1', value: m.c1_mm || 900 });
          q.push({ sideId: s.id, sideName: s.name, modId: m.id, type: 'window', field: 'c2_mm', presetKey: 'win_c2', label: 'Cao cửa sổ C2', value: m.c2_mm || 1400 });
        } else if (m.type === 'wall_step') {
          q.push({ sideId: s.id, sideName: s.name, modId: m.id, type: 'wall_step', field: 'width_mm', presetKey: 'step_w', label: 'Giật dài', value: m.width_mm });
          q.push({ sideId: s.id, sideName: s.name, modId: m.id, type: 'wall_step', field: 'depth_mm', presetKey: 'depth_mm', label: 'Giật sâu', value: m.depth_mm });
        } else if (m.type === 'col_single') {
          q.push({ sideId: s.id, sideName: s.name, modId: m.id, type: 'col_single', field: 'r1_mm', presetKey: 'r1_mm', label: 'Cột R1', value: m.r1_mm });
          q.push({ sideId: s.id, sideName: s.name, modId: m.id, type: 'col_single', field: 'r2_mm', presetKey: 'r2_mm', label: 'Cột R2', value: m.r2_mm });
        }
      }
    }
    return q;
  }

  _hitTest(px, py) {
    let best = null;
    for (const t of this.hitTargets) {
      const h = t.hit;
      if (!h || Math.abs(px - h.cx) > h.half_w || Math.abs(py - h.cy) > h.half_h) continue;
      const dist = Math.hypot(px - h.cx, py - h.cy);
      if (!best || t.priority < best.priority || (t.priority === best.priority && dist < best.dist)) {
        best = { ...t, dist };
      }
    }
    return best;
  }

  render() {
    const t0 = performance.now();
    const room = this.store.activeRoom;
    if (!room) return;
    const res = compileRoom(room);
    const errs = validateRoomInvariants(room);
    const drawn = drawRoomScene(this.ctx, {
      w: this.cssW || 800, h: this.cssH || 500, pan: this.pan, zoom: this.zoom, sc: this.viewFit.sc,
      activeLayer: this.activeLayer, activeModId: this.activeModId, activeHighlight: this.activeHighlight, pendingDims: this.pendingDims, hoverId: this.hoverId,
      armedTool: this.armedTool, isMobile: (this.cssW || 800) <= 680,
      room, res, errs, dimQueue: this.buildDimQueue(room), w2s: (x, y) => this.w2s(x, y)
    });
    this.hitTargets = drawn.hitTargets;
    this.cornerAnchors = drawn.cornerAnchors;
    this.lastFrameMs = Number((performance.now() - t0).toFixed(2));
    this.onStatus({ area: res.area_m2, closedErr: res.closedErrorMm, errors: errs, zoom: this.zoom, frameMs: this.lastFrameMs });
  }

  zoomBy(factor) { this.zoom = Math.max(0.35, Math.min(5, this.zoom * factor)); this.markDirty(); }

  _handleTap(tap) {
    const { hit, px, py } = tap;
    if (this.armedTool === 'cos' || this.armedTool === 'diag') {
      const [wx, wy] = this.s2w(px, py);
      return this.onCanvasPlace?.(wx, wy, this.cornerAnchors, this.armedTool);
    }
    if (this.armedTool && ['beam', 'curtain_box', 'socket', 'switch', 'plumbing', 'ac_unit'].includes(this.armedTool)) {
      if (hit && hit.sideId) return this.onDirectAction?.({ ...hit, armedTool: this.armedTool, worldPt: this.s2w(px, py) });
    }
    if (!hit) return;
    if (hit.kind === 'dim') return this.onOpenDimQueue(this.buildDimQueue(this.store.activeRoom), hit.qIdx, hit);
    return this.onDirectAction?.(hit);
  }

  _bindEvents() {
    window.addEventListener('resize', () => this.resize());
    this.canvas.addEventListener('wheel', (e) => { e.preventDefault(); this.zoomBy(e.deltaY < 0 ? 1.12 : 1 / 1.12); }, { passive: false });

    this.canvas.addEventListener('pointerdown', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const px = e.clientX - rect.left, py = e.clientY - rect.top;
      try { this.canvas.setPointerCapture(e.pointerId); } catch (_) {}
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pointers.size >= 2) {
        const [p0, p1] = [...this.pointers.values()];
        const mx = (p0.x + p1.x) / 2 - rect.left, my = (p0.y + p1.y) / 2 - rect.top;
        const w = this.cssW || 800, h = this.cssH || 500;
        this.pinchCtx = {
          dist: Math.hypot(p1.x - p0.x, p1.y - p0.y) || 1,
          zoom: this.zoom,
          u0: (mx - w / 2 - this.pan.x) / this.zoom,
          v0: (my - h / 2 - this.pan.y) / this.zoom
        };
        this.panCtx = null; this.cosDragCtx = null; this.tapCtx = null; return;
      }
      const hit = this._hitTest(px, py);
      if (!this.armedTool && hit && hit.kind === 'cos_marker') {
        this.cosDragCtx = { id: hit.id, startX: e.clientX, startY: e.clientY, moved: false, marker: hit.marker };
        this.tapCtx = null; this.panCtx = null; return;
      }
      this.panCtx = { x: e.clientX, y: e.clientY, origPan: { ...this.pan }, dragging: false };
      this.tapCtx = { hit, px, py, moved: false, pointerId: e.pointerId };
    });

    this.canvas.addEventListener('pointermove', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const px = e.clientX - rect.left, py = e.clientY - rect.top;
      if (!this.pointers.has(e.pointerId)) {
        const hit = this._hitTest(px, py);
        const nextHover = hit?.kind === 'dim' ? hit.id : null;
        if (nextHover !== this.hoverId) { this.hoverId = nextHover; this.markDirty(); }
        this.canvas.style.cursor = this.armedTool ? 'crosshair' : (hit?.cursor || 'grab');
        return;
      }
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pinchCtx && this.pointers.size >= 2) {
        const [p0, p1] = [...this.pointers.values()];
        const dist = Math.hypot(p1.x - p0.x, p1.y - p0.y) || 1;
        const mx = (p0.x + p1.x) / 2 - rect.left, my = (p0.y + p1.y) / 2 - rect.top;
        const w = this.cssW || 800, h = this.cssH || 500;
        this.zoom = Math.max(0.35, Math.min(5, this.pinchCtx.zoom * (dist / this.pinchCtx.dist)));
        this.pan.x = mx - w / 2 - this.pinchCtx.u0 * this.zoom;
        this.pan.y = my - h / 2 - this.pinchCtx.v0 * this.zoom;
        return this.markDirty();
      }
      if (this.cosDragCtx) {
        if (Math.hypot(e.clientX - this.cosDragCtx.startX, e.clientY - this.cosDragCtx.startY) > 6) this.cosDragCtx.moved = true;
        if (this.cosDragCtx.moved) {
          const [wx, wy] = this.s2w(px, py);
          this.onMoveCos?.(this.cosDragCtx.id, Math.round(wx), Math.round(wy));
        }
        return;
      }
      if (!this.panCtx) return;
      const dx = e.clientX - this.panCtx.x, dy = e.clientY - this.panCtx.y;
      if (!this.panCtx.dragging) {
        if (Math.hypot(dx, dy) < 6) return;
        this.panCtx.dragging = true;
        if (this.tapCtx) this.tapCtx.moved = true;
      }
      this.pan.x = this.panCtx.origPan.x + dx;
      this.pan.y = this.panCtx.origPan.y + dy;
      this.markDirty();
    });

    const endPtr = (e, isCancel = false) => {
      if (this.cosDragCtx) {
        if (!isCancel && !this.cosDragCtx.moved) this.onDirectAction?.({ kind: 'cos_marker', id: this.cosDragCtx.id, marker: this.cosDragCtx.marker });
        this.cosDragCtx = null;
      }
      this.pointers.delete(e.pointerId);
      if (this.pinchCtx) {
        if (this.pointers.size < 2) {
          this.pinchCtx = null;
          if (this.pointers.size === 1) {
            const [rem] = this.pointers.values();
            this.panCtx = { x: rem.x, y: rem.y, origPan: { ...this.pan }, dragging: true };
          } else this.panCtx = null;
        }
        this.tapCtx = null; return;
      }
      if (this.pointers.size === 0) {
        const tap = this.tapCtx;
        this.tapCtx = null; this.panCtx = null;
        if (!isCancel && tap && !tap.moved && tap.pointerId === e.pointerId) this._handleTap(tap);
      }
    };
    this.canvas.addEventListener('pointerup', (e) => endPtr(e, false));
    this.canvas.addEventListener('pointercancel', (e) => endPtr(e, true));
    this.canvas.addEventListener('lostpointercapture', (e) => endPtr(e, true));
  }
}
