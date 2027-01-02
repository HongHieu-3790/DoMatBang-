/**
 * Inline numeric dimension editor and infinite pan/pinch-zoom bindings
 * for MatrixStairPlan.
 */

/**
 * @param {any} plan MatrixStairPlan instance
 * @param {string} sk
 * @param {Element} targetEl
 */
export function openStairFieldInput(plan, sk, targetEl) {
  if (!targetEl || !plan.stage) return;
  plan._closeInline?.();
  const cRect = plan.stage.getBoundingClientRect();
  const tRect = targetEl.getBoundingClientRect();
  const w = Math.max(88, Math.min(126, Math.round(tRect.width) + 22));
  const h = 34;
  const cx = (tRect.left - cRect.left) + tRect.width / 2;
  const cy = (tRect.top - cRect.top) + tRect.height / 2;
  const left = Math.max(6, Math.min(cRect.width - w - 6, cx - w / 2));
  const top = Math.max(6, Math.min(cRect.height - h - 6, cy - h / 2));

  const inp = document.createElement('input');
  inp.type = 'number';
  inp.inputMode = 'numeric';
  inp.className = 'inline-dim-input';
  inp.placeholder = 'mm';
  inp.value = plan.data[sk] === null ? '' : String(plan.data[sk]);
  inp.style.width = `${w}px`;
  inp.style.height = `${h}px`;
  inp.style.left = `${Math.round(left)}px`;
  inp.style.top = `${Math.round(top)}px`;
  plan.stage.appendChild(inp);

  let closed = false;
  const finish = (save) => {
    if (closed) return;
    closed = true;
    plan._closeInline = null;
    if (save) {
      const raw = inp.value.trim();
      plan.data[sk] = raw === '' ? null : (Number.isFinite(Number(raw)) && Number(raw) > 0 ? Math.round(Number(raw)) : null);
      plan._persist(true);
      plan.render();
    }
    inp.remove();
  };
  plan._closeInline = () => finish(true);
  inp.addEventListener('pointerdown', (ev) => ev.stopPropagation());
  inp.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') { ev.preventDefault(); finish(true); }
    else if (ev.key === 'Escape') { ev.preventDefault(); finish(false); }
  });
  inp.addEventListener('blur', () => finish(true));
  try { inp.focus({ preventScroll: true }); inp.select(); } catch (_) {}
}

/** @param {any} plan MatrixStairPlan instance */
export function bindStairPanZoom(plan) {
  plan.sheetSvg?.addEventListener('wheel', (e) => {
    e.preventDefault();
    plan._zoomAt(e.deltaY > 0 ? 1.12 : 0.89, e.clientX, e.clientY);
  }, { passive: false });

  plan.sheetSvg?.addEventListener('pointerdown', (e) => {
    plan._pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (plan._pointers.size === 1) {
      plan._panStart = { x: e.clientX, y: e.clientY, vbX: plan._vb.x, vbY: plan._vb.y };
      plan._didPan = false;
    } else if (plan._pointers.size === 2) {
      const pts = [...plan._pointers.values()];
      plan._pinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      plan._panStart = null;
    }
  });

  plan.sheetSvg?.addEventListener('pointermove', (e) => {
    if (!plan._pointers.has(e.pointerId)) return;
    plan._pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (plan._pointers.size === 2) {
      const pts = [...plan._pointers.values()];
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      if (plan._pinchDist > 8 && dist > 8) {
        const midX = (pts[0].x + pts[1].x) / 2;
        const midY = (pts[0].y + pts[1].y) / 2;
        plan._zoomAt(plan._pinchDist / dist, midX, midY);
        plan._didPan = true;
      }
      plan._pinchDist = dist;
      return;
    }
    if (!plan._panStart) return;
    const dxPx = e.clientX - plan._panStart.x;
    const dyPx = e.clientY - plan._panStart.y;
    if (!plan._didPan && Math.hypot(dxPx, dyPx) < 5) return;
    plan._didPan = true;
    plan.stage?.classList.add('panning');
    const rect = plan.sheetSvg.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      const unitsPerPx = Math.max(plan._vb.w / rect.width, plan._vb.h / rect.height);
      plan._vb.x = plan._panStart.vbX - dxPx * unitsPerPx;
      plan._vb.y = plan._panStart.vbY - dyPx * unitsPerPx;
      plan._applyViewBox();
    }
  });

  const onPointerEnd = (e) => {
    plan._pointers.delete(e.pointerId);
    if (plan._pointers.size < 2) plan._pinchDist = 0;
    if (plan._pointers.size === 0) {
      plan._panStart = null;
      plan.stage?.classList.remove('panning');
    }
  };
  plan.sheetSvg?.addEventListener('pointerup', onPointerEnd);
  plan.sheetSvg?.addEventListener('pointercancel', onPointerEnd);
}
