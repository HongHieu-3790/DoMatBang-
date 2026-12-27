import { GALLERY_SHELLS, isOpenShell } from '../data/open_shells.js';
import { SHAPE_ORDER_KEY, MIN_WALL_LEN_MM, MAX_WALL_LEN_MM, DEFAULT_STEP_DEPTH_MM } from '../state/schema.js';
import { dragSideWithClosure, transformSides } from '../logic/geometry.js';
import { compileMatrixToRoom } from '../logic/compiler.js';

export function loadShellOrder() {
  const validIds = GALLERY_SHELLS.map((s) => s.id);
  try {
    const arr = JSON.parse(localStorage.getItem(SHAPE_ORDER_KEY) || 'null');
    if (Array.isArray(arr) && arr.length > 0 && arr[0] !== 'SH_01' && arr[1] !== 'SH_01') {
      const merged = arr.filter((id) => validIds.includes(id));
      for (const id of validIds) { if (!merged.includes(id)) merged.push(id); }
      return merged;
    }
  } catch (_) {}
  return validIds;
}

export function saveShellOrder(order) {
  try { localStorage.setItem(SHAPE_ORDER_KEY, JSON.stringify(order)); } catch (_) {}
}

/** Wires all click, inspector, drag-drop, wheel, and pointer interactions for MatrixView. */
export function bindMatrixEvents(v) {
  v.root.addEventListener('click', (e) => {
    const t = e.target.closest('.mx-node-del, button, .mx-node-g, .mx-wall-pill, .mx-edge-node-btn');
    if (!t) return;
    if (t.classList.contains('mx-node-del')) {
      e.stopPropagation();
      v._pushHistory();
      if (t.dataset.delKind === 'corner') { delete v.cornerCols[t.dataset.pair]; }
      else {
        const side = t.dataset.side, slot = Number(t.dataset.slot);
        const row = v.nodes[side] || [null];
        row[slot] = null;
        v.nodes[side] = row;
        if (!row.includes('wall_step')) delete v.stepDepths[side];
      }
      v.renderSvg(); v.renderTools(); return v._syncInspector();
    }
    if (t.dataset.act === 'close') return v.close();
    if (t.dataset.mxmode) return v.setMode(t.dataset.mxmode);
    if (t.dataset.shell) return v.selectShell(t.dataset.shell);
    if (t.dataset.tool) {
      if (t.dataset.tool === 'undo') return v.undo();
      if (t.dataset.tool === 'redo') return v.redo();
      if (t.dataset.tool === 'reset') { v._pushHistory(); v._initNodes(); v.renderSvg(); v.renderTools(); v._syncInspector(); return; }
      v.activeTool = t.dataset.tool; return v.renderTools();
    }
    if (t.dataset.xf) { v.sides = transformSides(v.sides, t.dataset.xf, isOpenShell(v.shell)); v.renderSvg(); return v._syncInspector(); }
    if (t.dataset.node) return v._stepNodes(Number(t.dataset.node));
    if (t.dataset.anc) { v.anchorWall = t.dataset.anc; v.renderSvg(); return v._syncInspector(); }
    if (t.dataset.zoom === 'in') return v._zoomBy(1.2);
    if (t.dataset.zoom === 'out') return v._zoomBy(1 / 1.2);
    if (t.dataset.zoom === 'fit') { v.zoom = 1; v.pan = { x: 0, y: 0 }; return v.renderSvg(); }
    if (t.id === 'mxGenerateBtn') {
      const room = compileMatrixToRoom({ shell: v.shell, sides: v.sides, nodes: v.nodes, cornerCols: v.cornerCols, stepDepths: v.stepDepths, anchorWall: v.anchorWall, roomName: v.store.activeRoom?.name || v.shell.name_vi, roomId: v.store.activeRoom?.id });
      v.onGenerate(room); return v.close();
    }
    if (t.classList.contains('mx-node-g')) return v._handleNodeClick(t);
    if (t.classList.contains('mx-wall-pill')) { v.selectedSideIdx = Number(t.dataset.idx); v.renderSvg(); v._syncInspector(); }
  });

  v.root.querySelector('#mxInspLen').addEventListener('change', (e) => {
    const val = Number(e.target.value);
    if (!Number.isFinite(val)) return;
    const orig = v.sides.map((s) => Object.assign({}, s));
    v.sides = dragSideWithClosure(orig, v.selectedSideIdx, Math.max(MIN_WALL_LEN_MM, Math.min(MAX_WALL_LEN_MM, Math.round(val))) - orig[v.selectedSideIdx].length_mm, isOpenShell(v.shell));
    v.renderSvg(); v._syncInspector();
  });
  v.root.querySelector('#mxStepDepth').addEventListener('change', (e) => {
    const s = v.sides[v.selectedSideIdx];
    if (s && !v.setStepDepth(s.name, e.target.value)) e.target.value = String(v.stepDepths[s.name] || DEFAULT_STEP_DEPTH_MM);
  });

  v.galleryEl.addEventListener('dragstart', (e) => { const c = e.target.closest('.mx-tcard'); if (c) v.dragCardId = c.dataset.shell; });
  v.galleryEl.addEventListener('dragover', (e) => e.preventDefault());
  v.galleryEl.addEventListener('drop', (e) => {
    const c = e.target.closest('.mx-tcard');
    if (!c || !v.dragCardId || c.dataset.shell === v.dragCardId) return;
    const from = v.order.indexOf(v.dragCardId), to = v.order.indexOf(c.dataset.shell);
    if (from < 0 || to < 0) return;
    v.order.splice(from, 1); v.order.splice(to, 0, v.dragCardId);
    saveShellOrder(v.order);
    v.renderGallery(); v.dragCardId = null;
  });
  v.stage.addEventListener('wheel', (e) => { e.preventDefault(); v._zoomBy(e.deltaY < 0 ? 1.12 : 1 / 1.12); }, { passive: false });

  v.svg.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.mx-node-del, .mx-node-g, .mx-edge-node-btn, .mx-wall-pill')) return;
    try { v.svg.setPointerCapture(e.pointerId); } catch (_) {}
    v.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (v.pointers.size >= 2) {
      const [p0, p1] = [...v.pointers.values()];
      const rect = v.svg.getBoundingClientRect();
      const fx0 = ((p0.x + p1.x) / 2 - rect.left) / Math.max(1, rect.width);
      const fy0 = ((p0.y + p1.y) / 2 - rect.top) / Math.max(1, rect.height);
      const vw0 = v.baseBox.w / v.zoom, vh0 = v.baseBox.h / v.zoom;
      const sx = v.baseBox.x + (v.baseBox.w - vw0) / 2 + v.pan.x + fx0 * vw0;
      const sy = v.baseBox.y + (v.baseBox.h - vh0) / 2 + v.pan.y + fy0 * vh0;
      v.pinchCtx = { dist: Math.hypot(p1.x - p0.x, p1.y - p0.y) || 1, zoom: v.zoom, sx, sy };
      v.dragCtx = null; return;
    }
    const edge = e.target.closest('.mx-edge-hit, .mx-edge');
    if (edge) {
      const nextIdx = Number(edge.dataset.idx);
      const changed = nextIdx !== v.selectedSideIdx;
      v.selectedSideIdx = nextIdx;
      v.dragCtx = { mode: 'edge', idx: v.selectedSideIdx, startX: e.clientX, startY: e.clientY, origSides: v.sides.map((s) => Object.assign({}, s)) };
      if (changed) v.renderSvg();
      v._syncInspector();
    } else {
      v.dragCtx = { mode: 'pan', startX: e.clientX, startY: e.clientY, origPan: { ...v.pan } };
    }
  });
  v.svg.addEventListener('pointermove', (e) => {
    if (!v.pointers.has(e.pointerId)) return;
    v.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const rect = v.svg.getBoundingClientRect();
    if (v.pinchCtx && v.pointers.size >= 2) {
      const [p0, p1] = [...v.pointers.values()];
      const dist = Math.hypot(p1.x - p0.x, p1.y - p0.y) || 1;
      v.zoom = Math.max(0.6, Math.min(4, v.pinchCtx.zoom * (dist / v.pinchCtx.dist)));
      const fx = ((p0.x + p1.x) / 2 - rect.left) / Math.max(1, rect.width);
      const fy = ((p0.y + p1.y) / 2 - rect.top) / Math.max(1, rect.height);
      const vw = v.baseBox.w / v.zoom, vh = v.baseBox.h / v.zoom;
      v.pan.x = v.pinchCtx.sx - fx * vw - v.baseBox.x - (v.baseBox.w - vw) / 2;
      v.pan.y = v.pinchCtx.sy - fy * vh - v.baseBox.y - (v.baseBox.h - vh) / 2;
      v._applyViewBox(); v.root.querySelector('#mxZoomVal').textContent = `${Math.round(v.zoom * 100)}%`; return;
    }
    if (!v.dragCtx) return;
    if (v.dragCtx.mode === 'pan') {
      const pxToVb = (v.baseBox.w / v.zoom) / Math.max(1, rect.width);
      v.pan.x = v.dragCtx.origPan.x - (e.clientX - v.dragCtx.startX) * pxToVb;
      v.pan.y = v.dragCtx.origPan.y - (e.clientY - v.dragCtx.startY) * pxToVb;
      return v._applyViewBox();
    }
    const s = v.dragCtx.origSides[v.dragCtx.idx];
    const rad = (s.angle_deg * Math.PI) / 180;
    const pxDelta = (e.clientX - v.dragCtx.startX) * Math.cos(rad) + (e.clientY - v.dragCtx.startY) * Math.sin(rad);
    const vbScale = (v.baseBox.w / v.zoom) / Math.max(1, rect.width);
    v.sides = dragSideWithClosure(v.dragCtx.origSides, v.dragCtx.idx, (pxDelta * vbScale) / (v.renderMetrics?.sc || 0.1), isOpenShell(v.shell));
    v.renderSvg(); v._syncInspector();
  });
  const endPtr = (e) => {
    v.pointers.delete(e.pointerId);
    if (v.pinchCtx && v.pointers.size < 2) {
      v.pinchCtx = null;
      if (v.pointers.size === 1) {
        const [rem] = v.pointers.values();
        v.dragCtx = { mode: 'pan', startX: rem.x, startY: rem.y, origPan: { ...v.pan } };
      } else v.dragCtx = null;
    }
    if (v.pointers.size === 0) v.dragCtx = null;
  };
  v.svg.addEventListener('pointerup', endPtr);
  v.svg.addEventListener('pointercancel', endPtr);
  v.svg.addEventListener('lostpointercapture', endPtr);
}
