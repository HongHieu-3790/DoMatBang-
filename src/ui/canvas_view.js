import { polygonBounds } from '../logic/geometry.js';
import { drawRoomScene } from './canvas_draw.js';
import { CanvasSceneCache, buildComprehensiveDimQueue } from './canvas_scene_cache.js';
import { StaticGeometryLayer } from './canvas_static_layer.js';
import { DynamicOverlayLayer } from './canvas_dynamic_layer.js';

export class CanvasView {
  constructor(canvas, opts) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.store = opts.store;
    this.onOpenDimQueue = opts.onOpenDimQueue;
    this.onDirectAction = opts.onDirectAction;
    this.onCanvasPlace = opts.onCanvasPlace;
    this.onMoveCos = opts.onMoveCos;
    this.onStatus = opts.onStatus;

    this.sceneCache = new CanvasSceneCache();
    this.staticLayer = new StaticGeometryLayer();
    this.dynamicLayer = new DynamicOverlayLayer();
    this.activeLayer = 'arch';
    this.activeModId = null;
    this.activeHighlight = { key: null, is_invalid: false };
    this.pendingDims = new Map();
    this.pendingRev = 0;
    this._rect = null;
    this.hoverId = null;
    this.armedTool = null;
    this.zoom = 1;
    this.pan = { x: 0, y: 0 };
    this.dpr = 1;
    this.dirty = true; this.rafId = null; this.isInteracting = false; this._settleTimer = null; this._lastBufZoom = null; this._lastBufPan = { x: 0, y: 0 };
    this._layerProxy = {
      drawOrBlit: (ctx, state, renderOverlayFn) => {
        const dl = this.dynamicLayer;
        if (this.isInteracting && dl.buf && dl.sig && this._lastBufZoom) {
          const { w, h, zoom, pan } = state, k = zoom / this._lastBufZoom, cx = w / 2, cy = h / 2;
          ctx.drawImage(dl.buf, cx + pan.x - (cx + this._lastBufPan.x) * k, cy + pan.y - (cy + this._lastBufPan.y) * k, w * k, h * k);
          return { hitTargets: dl.baseHits, cornerAnchors: dl.cornerAnchors };
        }
        const out = dl.drawOrBlit(ctx, state, renderOverlayFn);
        this._lastBufZoom = state.zoom; this._lastBufPan = { x: dl.originPan.x, y: dl.originPan.y };
        return out;
      }
    };
    this.hitTargets = [];
    this.cornerAnchors = [];
    this.lastFrameMs = 0;
    this._lastStatusSig = '';
    this.pointers = new Map();
    this.pinchCtx = null;
    this.panCtx = null;
    this.tapCtx = null;
    this.cosDragCtx = null;
    this.viewFit = { sc: 0.1, ox: 40, oy: 40 };
    this._mepCollector = null;
    this._furnDrawer = null;
    this._diagDrawer = null;
    this._crossDimCollector = null;
    this._mepPromise = null;
    this._furnPromise = null;
    this._diagPromise = null;
    this._crossDimPromise = null;

    this.resize();
    if (typeof ResizeObserver !== 'undefined' && this.canvas.parentElement) {
      this._resizeObserver = new ResizeObserver(() => this.resize());
      this._resizeObserver.observe(this.canvas.parentElement);
    }
    this.fitView();
    this._schedule();
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => { setTimeout(() => { import('./canvas_input.js').then((m) => m.bindCanvasInput(this)); }, 0); });
    }
  }

  ensureLayerReady(layer = this.activeLayer) {
    if (layer === 'furn') {
      if (this._furnDrawer) return Promise.resolve();
      if (!this._furnPromise) {
        this._furnPromise = import('./canvas_furniture_layer.js').then((m) => {
          this._furnDrawer = m.drawFurnitureLayer;
          this.dynamicLayer.invalidate();
          this.markDirty();
        });
      }
      return this._furnPromise;
    }
    if (layer !== 'mep' || this._mepCollector) return Promise.resolve();
    if (!this._mepPromise) {
      this._mepPromise = import('./canvas_mep.js').then((m) => {
        this._mepCollector = m.collectMepWallLabels;
        this.dynamicLayer.invalidate();
        this.markDirty();
      });
    }
    return this._mepPromise;
  }

  _ensureDiagLoaded() {
    if (this._diagDrawer || this._diagPromise) return;
    this._diagPromise = import('./canvas_diag.js').then((m) => {
      this._diagDrawer = m.drawCornerDiags;
      this.dynamicLayer.invalidate();
      this.markDirty();
    });
  }

  _ensureCrossDimLoaded() {
    if (this._crossDimCollector || this._crossDimPromise) return;
    this._crossDimPromise = import('./canvas_cross_dim.js').then((m) => {
      this._crossDimCollector = m.collectCurtainCrossDimLabels;
      this.dynamicLayer.invalidate();
      this.markDirty();
    });
  }

  setLayer(layer) {
    this.activeLayer = layer;
    this.staticLayer.invalidate();
    this.dynamicLayer.invalidate();
    if (layer === 'mep' || layer === 'furn') this.ensureLayerReady(layer);
    this.markDirty();
  }
  setArmedTool(tool) {
    this.armedTool = tool;
    this.canvas.style.cursor = tool ? 'crosshair' : 'grab';
    if (tool === 'diag') this._ensureDiagLoaded();
    this.markDirty();
  }
  setActiveHighlight(hl) {
    this.activeHighlight = hl && hl.key ? { key: hl.key, is_invalid: Boolean(hl.is_invalid) } : { key: null, is_invalid: false };
    this.markDirty();
  }
  setPendingDims(map, rev = null) {
    this.pendingDims = map || new Map();
    if (typeof rev === 'number') this.pendingRev = rev;
    else this.pendingRev += 1;
    this.dynamicLayer.invalidate();
    this.markDirty();
  }
  markDirty() { this.dirty = true; this._schedule(); }

  touchInteraction(ms = 120) {
    this.isInteracting = true;
    if (this._settleTimer !== null) clearTimeout(this._settleTimer);
    this._settleTimer = setTimeout(() => {
      this._settleTimer = null;
      if (this.isInteracting) {
        this.isInteracting = false;
        const sl = this.staticLayer;
        const w = this.cssW || 800, h = this.cssH || 500;
        if (!sl.sig || !sl.bufZoom || Math.abs(this.zoom - sl.bufZoom) > 1e-4 || Math.abs(this.pan.x - sl.originPan.x) >= w * 0.45 || Math.abs(this.pan.y - sl.originPan.y) >= h * 0.45) {
          sl.invalidate();
        }
        this.dynamicLayer.invalidate();
        this.markDirty();
      }
    }, ms);
  }

  _schedule() {
    if (this.rafId !== null) return;
    this.rafId = requestAnimationFrame(() => {
      this.rafId = null;
      if (this.dirty) { this.dirty = false; this.render(); }
    });
  }

  resize() {
    const rect = this.canvas.parentElement?.getBoundingClientRect();
    if (!rect || rect.width < 2 || rect.height < 2) return;
    this._rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const nextW = Math.max(1, Math.round(rect.width * dpr));
    const nextH = Math.max(1, Math.round(rect.height * dpr));
    if (
      this.canvas.width === nextW &&
      this.canvas.height === nextH &&
      this.dpr === dpr &&
      Math.abs((this.cssW || 0) - rect.width) < 0.5 &&
      Math.abs((this.cssH || 0) - rect.height) < 0.5
    ) return;
    this.dpr = dpr;
    this.canvas.width = nextW;
    this.canvas.height = nextH;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.cssW = rect.width; this.cssH = rect.height;
    this.staticLayer.invalidate();
    this.dynamicLayer.invalidate();
    this.markDirty();
  }

  fitView() {
    const room = this.store.activeRoom;
    if (!room) return;
    const cached = this.sceneCache.get(room, this.store.getRoomRevision(room.id));
    const b = polygonBounds(cached.res.poly);
    const w = this.cssW || 800, h = this.cssH || 500;
    const isMob = w <= 680;
    const maxW = Math.max(120, Math.min(w * (isMob ? 0.46 : 0.50), w - 236));
    const maxH = Math.max(120, Math.min(h * (isMob ? 0.44 : 0.48), h - 236));
    const sc = Math.max(0.012, Math.min(0.30, Math.min(maxW / Math.max(1000, b.w), maxH / Math.max(1000, b.h))));
    this.viewFit = { sc, ox: (w - b.w * sc) / 2 - b.minX * sc, oy: (h - b.h * sc) / 2 - b.minY * sc };
    this.zoom = 1; this.pan = { x: 0, y: 0 };
    this.staticLayer.invalidate();
    this.dynamicLayer.invalidate();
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
    const cached = this.sceneCache.get(room, this.store.getRoomRevision(room.id));
    const seg = cached.res.sideSegments.find((s) => s.id === item.sideId);
    if (seg) {
      const [sx, sy] = this.w2s((seg.sx + seg.ex) / 2, (seg.sy + seg.ey) / 2);
      this.pan.x += (this.cssW || 800) / 2 - sx;
      this.pan.y += Math.max(80, ((this.cssH || 500) - reserveBottomPx) / 2) - sy;
    }
    this.markDirty();
  }

  buildDimQueue(room) {
    return buildComprehensiveDimQueue(room);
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
    if (!best || best.priority >= 5) {
      const fgSlop = 12;
      let fgBest = null;
      for (const t of this.hitTargets) {
        const h = t.hit;
        if (!h || t.priority > 3) continue;
        if (Math.abs(px - h.cx) > h.half_w + fgSlop || Math.abs(py - h.cy) > h.half_h + fgSlop) continue;
        const dist = Math.hypot(px - h.cx, py - h.cy);
        if (!fgBest || t.priority < fgBest.priority || (t.priority === fgBest.priority && dist < fgBest.dist)) {
          fgBest = { ...t, dist };
        }
      }
      if (fgBest) return fgBest;
    }
    if (best) return best;
    const slop = 14;
    for (const t of this.hitTargets) {
      const h = t.hit;
      if (!h || t.priority > 4) continue;
      if (Math.abs(px - h.cx) > h.half_w + slop || Math.abs(py - h.cy) > h.half_h + slop) continue;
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
    const rev = this.store.getRoomRevision(room.id);
    const cached = this.sceneCache.get(room, rev);
    const hatchPattern = this.sceneCache.getHatchPattern(this.ctx);

    if (this.activeLayer === 'mep' && !this._mepCollector) this.ensureLayerReady('mep');
    if ((room.corner_diags?.length > 0 || this.armedTool === 'diag') && !this._diagDrawer) this._ensureDiagLoaded();
    if (cached.res.crossDims?.length > 0 && !this._crossDimCollector) this._ensureCrossDimLoaded();

    const cw = this.canvas.clientWidth;
    const ch = this.canvas.clientHeight;
    if (cw >= 2 && ch >= 2 && (Math.abs(cw - (this.cssW || 0)) >= 1 || Math.abs(ch - (this.cssH || 0)) >= 1)) {
      this.resize();
    }

    const w = this.cssW || 800, h = this.cssH || 500;
    if (this._lastBufZoom !== null && this.dynamicLayer.sig) {
      const zoomChanged = Math.abs(this.zoom - this._lastBufZoom) > 1e-4;
      const panOverflow = Math.abs(this.pan.x - this._lastBufPan.x) >= w * 0.35 || Math.abs(this.pan.y - this._lastBufPan.y) >= h * 0.35;
      if (zoomChanged || panOverflow) this.touchInteraction(120);
    }

    const drawn = drawRoomScene(this.ctx, {
      w, h, dpr: this.dpr, pan: this.pan, zoom: this.zoom, sc: this.viewFit.sc,
      isInteracting: this.isInteracting,
      activeLayer: this.activeLayer, activeModId: this.activeModId, activeHighlight: this.activeHighlight,
      pendingDims: this.pendingDims, pendingRev: this.pendingRev, hoverId: this.hoverId, armedTool: this.armedTool,
      isMobile: w <= 680, roomRev: rev, staticLayer: this.staticLayer, dynamicLayer: this._layerProxy, hatchPattern,
      room, res: cached.res, errs: cached.errs, errSides: cached.errSides, dimQueue: cached.dimQueue,
      mepCollector: this._mepCollector, furnDrawer: this._furnDrawer, diagDrawer: this._diagDrawer, crossDimCollector: this._crossDimCollector,
      w2s: (x, y) => this.w2s(x, y)
    });
    this.hitTargets = drawn.hitTargets;
    this.cornerAnchors = drawn.cornerAnchors;
    this.lastFrameMs = Number((performance.now() - t0).toFixed(2));

    const sig = `${cached.res.area_m2.toFixed(2)}:${cached.errs.length}:${Math.round(this.zoom * 100)}:${Math.round(this.lastFrameMs)}`;
    if (sig !== this._lastStatusSig) {
      this._lastStatusSig = sig;
      this.onStatus({ area: cached.res.area_m2, closedErr: cached.res.closedErrorMm, errors: cached.errs, zoom: this.zoom, frameMs: this.lastFrameMs });
    }
  }

  zoomBy(factor, anchorX = null, anchorY = null) {
    const nextZoom = Math.max(0.35, Math.min(5, this.zoom * factor));
    if (anchorX !== null && anchorY !== null) {
      const w = this.cssW || 800, h = this.cssH || 500;
      const u0 = (anchorX - w / 2 - this.pan.x) / this.zoom;
      const v0 = (anchorY - h / 2 - this.pan.y) / this.zoom;
      this.zoom = nextZoom;
      this.pan.x = anchorX - w / 2 - u0 * this.zoom;
      this.pan.y = anchorY - h / 2 - v0 * this.zoom;
    } else {
      this.zoom = nextZoom;
    }
    this.touchInteraction(120);
    this.markDirty();
  }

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
}
