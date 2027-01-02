/**
 * Pointer, pinch-zoom, wheel-at-cursor, and Cos-marker drag bindings for CanvasView.
 */
export function bindCanvasInput(view) {
  const getRect = (refresh = false) => {
    if (refresh || !view._rect) view._rect = view.canvas.getBoundingClientRect();
    return view._rect;
  };
  const toCanvasPt = (e, rect) => {
    const sx = rect.width > 0 && view.cssW ? view.cssW / rect.width : 1;
    const sy = rect.height > 0 && view.cssH ? view.cssH / rect.height : 1;
    return [(e.clientX - rect.left) * sx, (e.clientY - rect.top) * sy];
  };
  getRect(true);
  window.addEventListener('resize', () => { view.resize(); getRect(true); });

  view.canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const rect = getRect(false);
    const [px, py] = toCanvasPt(e, rect);
    view.zoomBy(e.deltaY < 0 ? 1.12 : 1 / 1.12, px, py);
  }, { passive: false });

  view.canvas.addEventListener('pointerdown', (e) => {
    const rect = getRect(true);
    if (rect.width >= 2 && rect.height >= 2 && (Math.abs(rect.width - (view.cssW || 0)) >= 1 || Math.abs(rect.height - (view.cssH || 0)) >= 1)) {
      view.resize();
      view.render();
    }
    const [px, py] = toCanvasPt(e, rect);
    try { view.canvas.setPointerCapture(e.pointerId); } catch (_) {}
    view.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (view.pointers.size >= 2) {
      const [p0, p1] = [...view.pointers.values()];
      const mx = (p0.x + p1.x) / 2 - rect.left, my = (p0.y + p1.y) / 2 - rect.top;
      const w = view.cssW || 800, h = view.cssH || 500;
      view.pinchCtx = {
        dist: Math.hypot(p1.x - p0.x, p1.y - p0.y) || 1,
        zoom: view.zoom,
        u0: (mx - w / 2 - view.pan.x) / view.zoom,
        v0: (my - h / 2 - view.pan.y) / view.zoom
      };
      view.panCtx = null; view.cosDragCtx = null; view.tapCtx = null;
      return;
    }

    const hit = view._hitTest(px, py);
    if (!view.armedTool && hit && hit.kind === 'cos_marker') {
      view.cosDragCtx = { id: hit.id, startX: e.clientX, startY: e.clientY, moved: false, marker: hit.marker, hit: hit.hit };
      view.tapCtx = null; view.panCtx = null;
      return;
    }
    view.panCtx = { x: e.clientX, y: e.clientY, origPan: { ...view.pan }, dragging: false };
    view.tapCtx = { hit, px, py, moved: false, pointerId: e.pointerId };
  });

  view.canvas.addEventListener('pointermove', (e) => {
    const rect = getRect(false);
    const [px, py] = toCanvasPt(e, rect);
    if (!view.pointers.has(e.pointerId)) {
      const hit = view._hitTest(px, py);
      const nextHover = hit?.kind === 'dim' ? hit.id : null;
      if (nextHover !== view.hoverId) { view.hoverId = nextHover; view.markDirty(); }
      view.canvas.style.cursor = view.armedTool ? 'crosshair' : (hit?.cursor || 'grab');
      return;
    }
    view.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (view.pinchCtx && view.pointers.size >= 2) {
      const [p0, p1] = [...view.pointers.values()];
      const dist = Math.hypot(p1.x - p0.x, p1.y - p0.y) || 1;
      const mx = (p0.x + p1.x) / 2 - rect.left, my = (p0.y + p1.y) / 2 - rect.top;
      const w = view.cssW || 800, h = view.cssH || 500;
      view.zoom = Math.max(0.35, Math.min(5, view.pinchCtx.zoom * (dist / view.pinchCtx.dist)));
      view.pan.x = mx - w / 2 - view.pinchCtx.u0 * view.zoom;
      view.pan.y = my - h / 2 - view.pinchCtx.v0 * view.zoom;
      return view.markDirty();
    }

    if (view.cosDragCtx) {
      if (Math.hypot(e.clientX - view.cosDragCtx.startX, e.clientY - view.cosDragCtx.startY) > 6) view.cosDragCtx.moved = true;
      if (view.cosDragCtx.moved) {
        const [wx, wy] = view.s2w(px, py);
        view.onMoveCos?.(view.cosDragCtx.id, Math.round(wx), Math.round(wy));
      }
      return;
    }

    if (!view.panCtx) return;
    const dx = e.clientX - view.panCtx.x, dy = e.clientY - view.panCtx.y;
    if (!view.panCtx.dragging) {
      if (Math.hypot(dx, dy) < 6) return;
      view.panCtx.dragging = true;
      if (view.tapCtx) view.tapCtx.moved = true;
    }
    view.pan.x = view.panCtx.origPan.x + dx;
    view.pan.y = view.panCtx.origPan.y + dy;
    view.markDirty();
  });

  const endPtr = (e, isCancel = false) => {
    if (view.cosDragCtx) {
      if (!isCancel && !view.cosDragCtx.moved) view.onDirectAction?.({ kind: 'cos_marker', id: view.cosDragCtx.id, marker: view.cosDragCtx.marker, hit: view.cosDragCtx.hit });
      view.cosDragCtx = null;
    }
    view.pointers.delete(e.pointerId);
    if (view.pinchCtx) {
      if (view.pointers.size < 2) {
        view.pinchCtx = null;
        if (view.pointers.size === 1) {
          const [rem] = view.pointers.values();
          view.panCtx = { x: rem.x, y: rem.y, origPan: { ...view.pan }, dragging: true };
        } else view.panCtx = null;
      }
      view.tapCtx = null;
      return;
    }
    if (view.pointers.size === 0) {
      const tap = view.tapCtx;
      view.tapCtx = null; view.panCtx = null;
      if (!isCancel && tap && !tap.moved && tap.pointerId === e.pointerId) view._handleTap(tap);
    }
  };

  view.canvas.addEventListener('pointerup', (e) => endPtr(e, false));
  view.canvas.addEventListener('pointercancel', (e) => endPtr(e, true));
  view.canvas.addEventListener('lostpointercapture', (e) => endPtr(e, true));
}
