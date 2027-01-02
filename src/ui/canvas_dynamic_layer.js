/**
 * Offscreen Dynamic Overlay & Label Layer:
 * Caches solved 2D base labels + leader lines + hitTargets in an offscreen canvas buffer.
 * hoverId & activeHighlight are intentionally excluded from _makeSig so hover/selection draws
 * in a tiny <0.05ms top pass without re-running buildCadDimensions or resolveCanvasLabels.
 */
export class DynamicOverlayLayer {
  constructor() {
    this.buf = typeof document !== 'undefined' ? document.createElement('canvas') : null;
    this.bctx = this.buf ? this.buf.getContext('2d') : null;
    this.sig = null;
    this.originPan = { x: 0, y: 0 };
    this.baseHits = [];
    this.cornerAnchors = [];
  }

  invalidate() { this.sig = null; }

  _makeSig(state) {
    const pRev = state.pendingRev ?? 0;
    const pSize = state.pendingDims?.size || 0;
    return `${state.room.id}:${state.roomRev}:${state.activeLayer}:${state.w}x${state.h}:${state.dpr}:${state.zoom.toFixed(4)}:${state.sc.toFixed(5)}:${state.armedTool || ''}:${pRev}:${pSize}:${state.activeModId || ''}`;
  }

  drawOrBlit(ctx, state, renderOverlayFn) {
    const { w, h, dpr, pan } = state;
    if (!this.buf || !this.bctx) return renderOverlayFn(ctx);

    const nextSig = this._makeSig(state);
    const dx = pan.x - this.originPan.x;
    const dy = pan.y - this.originPan.y;
    const canBlit = this.sig === nextSig && Math.abs(dx) < w * 0.35 && Math.abs(dy) < h * 0.35;

    if (!canBlit) {
      const pw = Math.max(1, Math.round(w * dpr));
      const ph = Math.max(1, Math.round(h * dpr));
      if (this.buf.width !== pw || this.buf.height !== ph) {
        this.buf.width = pw;
        this.buf.height = ph;
      }
      this.bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.bctx.clearRect(0, 0, w, h);
      const out = renderOverlayFn(this.bctx);
      this.baseHits = out.hitTargets;
      this.cornerAnchors = out.cornerAnchors;
      this.sig = nextSig;
      this.originPan = { x: pan.x, y: pan.y };
      ctx.drawImage(this.buf, 0, 0, w, h);
      return out;
    }

    ctx.drawImage(this.buf, dx, dy, w, h);
    const shifted = new Array(this.baseHits.length);
    for (let i = 0; i < this.baseHits.length; i++) {
      const t = this.baseHits[i];
      shifted[i] = t.hit
        ? { ...t, hit: { cx: t.hit.cx + dx, cy: t.hit.cy + dy, half_w: t.hit.half_w, half_h: t.hit.half_h } }
        : t;
    }
    return { hitTargets: shifted, cornerAnchors: this.cornerAnchors };
  }
}
