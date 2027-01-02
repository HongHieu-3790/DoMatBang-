import { createModule, MIN_STEP_DEPTH_MM, MAX_STEP_DEPTH_MM } from '../state/schema.js';
import { compileRoom } from '../logic/compiler.js';
import { clampIntMm } from '../logic/module_registry.js';
import { buildMultiEditSpec } from './direct_edit.js';
import { MEP_TYPES, addSocketHeight, placeMepOnSide } from '../logic/mep_geom.js';

let _pendingRev = 0;
let _syncingPending = false;

export function getPendingCount(store) {
  return store?.getPendingMap(store.doc.active_room_id)?.size || 0;
}

export function syncPendingDom(store, canvasView, { emit = true, bumpRev = false } = {}) {
  if (_syncingPending || !store) return;
  _syncingPending = true;
  try {
    const map = store.getPendingMap(store.doc.active_room_id);
    const n = map.size;
    if (bumpRev) _pendingRev += 1;
    const bar = document.getElementById('applyScaleBar');
    if (bar) bar.hidden = n === 0;
    const asbApply = document.getElementById('asbApply');
    if (asbApply) asbApply.textContent = `Cập nhật tỷ lệ (${n})`;
    const btnScale = document.getElementById('btnScale');
    if (btnScale) {
      btnScale.classList.toggle('has-pending', n > 0);
      const lbl = btnScale.querySelector('.lbl');
      if (lbl) lbl.textContent = n > 0 ? `Tỉ lệ (${n})` : 'Tỉ lệ';
    }
    canvasView?.setPendingDims(map, _pendingRev);
    if (emit) store.emit('pending_change');
  } finally {
    _syncingPending = false;
  }
}

export function applyPendingScale(store, canvasView, toast) {
  if (!store) return { applied: 0 };
  const map = store.getPendingMap(store.doc.active_room_id);
  if (!map || map.size === 0) return { applied: 0 };
  const room = store.activeRoom;
  if (!room) return { applied: 0 };
  store.pushUndo();
  let count = 0;
  for (const [key, entry] of map.entries()) {
    if (applyDimEdit(store, canvasView, entry.item, entry.value, { skipUndo: true, deferCompile: true })) {
      count += 1;
    }
    if (room.confirmed_dims && typeof room.confirmed_dims === 'object') room.confirmed_dims[key] = true;
  }
  store.clearPendingDrafts(room.id);
  compileRoom(room);
  store.scheduleSave();
  syncPendingDom(store, canvasView, { emit: true, bumpRev: true });
  canvasView?.fitView();
  store.emit('scale_applied');
  toast?.('Đã cập nhật tỉ lệ mặt bằng');
  return { applied: count };
}

export function discardPendingScale(store, canvasView) {
  if (!store) return;
  store.clearPendingDrafts(store.doc.active_room_id);
  syncPendingDom(store, canvasView, { emit: true, bumpRev: true });
}

export function applyDimEdit(store, canvasView, item, rawVal, opts = {}) {
  const room = store.activeRoom;
  if (!room || !item) return false;
  const val = Number(rawVal);
  if (!Number.isFinite(val)) return false;
  const finish = (needCompile = true) => {
    if (!opts.deferCompile) {
      if (needCompile) compileRoom(room);
      store.scheduleSave();
      canvasView?.markDirty();
    }
    return true;
  };

  if (item.special === 'room_cos') {
    const oldCos = Number(room.default_cos_mm) || 2800;
    const nextCos = clampIntMm(val, 1500, 6000, oldCos);
    if (!opts.skipUndo) store.pushUndo();
    room.default_cos_mm = nextCos;
    room.cos_confirmed = true;
    for (const s of room.wall_sides) {
      if (!s.cos_mm || s.cos_mm === oldCos) s.cos_mm = nextCos;
    }
    return finish(true);
  }
  if (item.special === 'corner_diag') {
    const cd = (room.corner_diags || []).find((d) => d.id === item.diagId);
    if (!cd) return false;
    if (!opts.skipUndo) store.pushUndo();
    cd.diag_mm = (val > 0 && val < 2000) ? Math.round(val) : null;
    return finish(false);
  }
  if (item.special === 'cos_marker') {
    const cm = (room.cos_markers || []).find((m) => m.id === item.markerId);
    if (!cm) return false;
    if (!opts.skipUndo) store.pushUndo();
    cm.z_mm = clampIntMm(val, 1500, 6000, 2800);
    return finish(false);
  }
  if (item.special === 'total_diff') {
    const side = room.wall_sides.find((s) => s.id === item.sideId);
    if (!side) return false;
    if (!opts.skipUndo) store.pushUndo();
    const nextVal = clampIntMm(val, 0, 100000, 0);
    const nonOverlay = side.modules.filter((m) => !['beam', 'curtain_box', 'socket', 'switch', 'plumbing', 'ac_unit'].includes(m.type));
    if (nextVal > 0 && nonOverlay.length === 1 && nonOverlay[0].type === 'wall') {
      nonOverlay[0].width_mm = clampIntMm(nextVal, 50, 50000, 1500);
      side.target_total_mm = 0;
    } else {
      side.target_total_mm = nextVal;
    }
    return finish(true);
  }
  if (item.special === 'col_free') {
    const fc = (room.columns_free || []).find((c) => c.id === item.colId);
    if (!fc) return false;
    if (!opts.skipUndo) store.pushUndo();
    fc[item.field] = clampIntMm(val, 100, 1200, 220);
    return finish(true);
  }
  const side = room.wall_sides.find((s) => s.id === item.sideId);
  const mod = side?.modules.find((m) => m.id === item.modId);
  if (!mod) return false;
  if (!opts.skipUndo) store.pushUndo();
  if (item.field === 'net_clear_mm' && mod.type === 'curtain_box') {
    const span = Number(item.curtainSpanMm) || 0;
    if (span > 0) mod.width_mm = clampIntMm(span - val, 50, 800, 200);
  } else if (item.field === 'depth_mm') {
    mod.depth_mm = clampIntMm(val, MIN_STEP_DEPTH_MM, MAX_STEP_DEPTH_MM, 50);
  } else if (mod.type === 'col_single' && (item.field === 'r2_mm' || item.field === 'r3_mm')) {
    mod[item.field] = clampIntMm(val, 100, 1200, 220);
  } else {
    mod[item.field] = clampIntMm(val, (item.field === 'c1_mm' || item.field === 'win_c1_mm') ? 0 : 50, 50000, 1000);
  }
  return finish(true);
}

export function createPendingScaleBar({ canvasHost, store, getCanvasView, toast }) {
  let applyScaleBar = document.getElementById('applyScaleBar');
  if (!applyScaleBar) {
    applyScaleBar = document.createElement('div');
    applyScaleBar.id = 'applyScaleBar';
    applyScaleBar.className = 'apply-scale-bar';
    applyScaleBar.hidden = true;
    applyScaleBar.innerHTML = '<button type="button" class="asb-btn asb-apply" id="asbApply">Cập nhật tỷ lệ (0)</button><button type="button" class="asb-btn asb-cancel" id="asbCancel">Hủy</button>';
    canvasHost.appendChild(applyScaleBar);
  }

  const getActivePending = () => store.getPendingMap(store.doc.active_room_id);

  const syncPendingBar = ({ emit = true, bumpRev = false } = {}) => {
    syncPendingDom(store, getCanvasView(), { emit, bumpRev });
  };

  const commitScale = () => applyPendingScale(store, getCanvasView(), toast);
  const cancelScale = () => discardPendingScale(store, getCanvasView());

  document.getElementById('asbApply')?.addEventListener('click', commitScale);
  document.getElementById('asbCancel')?.addEventListener('click', cancelScale);

  return { getActivePending, syncPendingBar, applyPendingScale: commitScale, discardPendingScale: cancelScale, getPendingCount: () => getPendingCount(store) };
}

export function createCanvasActionHandlers({
  store, getCanvasView, keypad, mobileSheet, inlineDim, inlineMep,
  getActivePending, setArmedTool, openDimEditor, toast
}) {
  const handleDirectAction = (hit) => {
    const room = store.activeRoom;
    const canvasView = getCanvasView();
    if (!room || !hit) return;
    if (MEP_TYPES.has(hit.armedTool)) {
      store.pushUndo();
      const res = compileRoom(room);
      const placed = placeMepOnSide(room, hit, createModule, res.sideSegments);
      if (!placed) return;
      compileRoom(room); store.scheduleSave(); canvasView.markDirty(); store.emit('mep_change');
      setArmedTool(null);
      return;
    }
    if (hit.armedTool === 'beam' || hit.armedTool === 'curtain_box') {
      const side = room.wall_sides.find((s) => s.id === hit.sideId);
      if (!side) return;
      store.pushUndo();
      const added = createModule(hit.armedTool, room.default_cos_mm || side.cos_mm);
      side.modules.push(added);
      compileRoom(room); store.scheduleSave(); canvasView.markDirty();
      setArmedTool(null);
      const spec = buildMultiEditSpec(room, { kind: 'overlay', sideId: side.id, modId: added.id });
      if (spec) mobileSheet.openMulti(spec);
      return;
    }
    if (hit.kind === 'room_cos') {
      const hlKey = 'room:cos:default_cos_mm';
      const pending = getActivePending()?.get?.(hlKey);
      const item = {
        special: 'room_cos', sideName: 'Trần', field: 'cos_mm', min: 1500, max: 6000,
        value: pending ? pending.value : (room.cos_confirmed ? (Number(room.default_cos_mm) || 0) : 0),
        allowBlankOpen: !pending && !room.cos_confirmed, placeholder: 'Nhập cos trần', hlKey
      };
      return hit.hit ? inlineDim.open(item, hit.hit) : openDimEditor([item], 0);
    }
    if (hit.kind === 'corner_diag_del') {
      store.pushUndo();
      room.corner_diags = (room.corner_diags || []).filter((d) => d.id !== hit.id);
      store.scheduleSave(); canvasView.markDirty();
      return;
    }
    if (hit.kind === 'corner_diag' && hit.diag) {
      const d = hit.diag;
      const hlKey = `corner_diag:${d.id}:diag_mm`;
      const pending = getActivePending()?.get?.(hlKey);
      const item = {
        special: 'corner_diag', diagId: d.id, sideName: (d.edges || []).join('-'),
        field: 'diag_mm', min: 100, max: 1999,
        value: pending ? pending.value : (Number(d.diag_mm) || 0), allowBlankOpen: !pending && !d.diag_mm,
        placeholder: 'Đường chéo (mm)', hlKey
      };
      return hit.hit ? inlineDim.open(item, hit.hit) : openDimEditor([item], 0);
    }
    if (hit.kind === 'cos_marker' && hit.marker) {
      const hlKey = `cos_marker:${hit.marker.id}:z_mm`;
      const pending = getActivePending()?.get?.(hlKey);
      const item = { special: 'cos_marker', markerId: hit.marker.id, sideName: hit.marker.label, field: 'cos_mm', min: 1500, max: 6000, value: pending ? pending.value : hit.marker.z_mm, hlKey, deleteLabel: 'Xóa cốt' };
      return hit.hit ? inlineDim.open(item, hit.hit) : openDimEditor([item], 0);
    }
    if (hit.kind === 'overlay' && hit.mepPart === 'del_dev') {
      const side = room.wall_sides.find((s) => s.id === hit.sideId);
      const idx = side ? side.modules.findIndex((m) => m.id === hit.modId && MEP_TYPES.has(m.type)) : -1;
      if (idx >= 0) {
        store.pushUndo();
        side.modules.splice(idx, 1);
        inlineMep.close();
        store.scheduleSave(); canvasView.markDirty(); store.emit('mep_change');
        toast('Đã xóa thiết bị');
      }
      return;
    }
    if (hit.kind === 'overlay' && hit.mepPart === 'add_c') {
      const side = room.wall_sides.find((s) => s.id === hit.sideId);
      const mod = side?.modules.find((m) => m.id === hit.modId);
      if (mod) { store.pushUndo(); addSocketHeight(mod); store.scheduleSave(); canvasView.markDirty(); store.emit('mep_change'); }
      return;
    }
    const multiSpec = buildMultiEditSpec(room, hit);
    if (multiSpec && !multiSpec.openAsSheet) {
      const pendingDims = getActivePending();
      for (const f of multiSpec.fields) {
        if (f.highlightKey && pendingDims?.has?.(f.highlightKey)) {
          f.value = pendingDims.get(f.highlightKey).value;
        }
      }
    }
    if (multiSpec && multiSpec.openAsSheet && hit.hit) {
      keypad.close(); mobileSheet.close(); inlineDim.close();
      return inlineMep.open(multiSpec, hit.initialFocusField || multiSpec.initialFocusField, hit.hit, hit.mepPart || 'num');
    }
    if (multiSpec && multiSpec.openAsSheet) { inlineDim.close(); inlineMep.close(); return mobileSheet.openMulti(multiSpec); }
    inlineMep.close();
    if (multiSpec && hit.hit) {
      keypad.close();
      mobileSheet.close();
      const pendingDims = getActivePending();
      const f = multiSpec.fields.find((x) => x.key === (hit.initialFocusField || multiSpec.initialFocusField)) || multiSpec.fields[0];
      const hlKey = f.highlightKey;
      const alwaysShownField = f.key === 'c1_mm' || f.key === 'c2_mm' || f.key === 'door_h_mm' || f.key === 'win_c1_mm' || f.key === 'win_c2_mm';
      const isUnm = !alwaysShownField && Boolean(room?.confirmed_dims && hlKey && !room.confirmed_dims[hlKey] && !pendingDims.has(hlKey));
      const sideName = hit.sideName || '';
      const inlineItem = multiSpec.kind === 'total_diff'
        ? { special: 'total_diff', sideId: multiSpec.sideId, sideName, label: f.label, field: 'target_total_mm', min: 0, max: 30000, value: f.value, hlKey, ...(isUnm ? { allowBlankOpen: true, placeholder: 'Nhập mm' } : {}) }
        : multiSpec.kind === 'col_free'
          ? { special: 'col_free', colId: multiSpec.colId, sideName, label: f.label, field: f.key, min: f.min, max: f.max, value: f.value, hlKey, ...(multiSpec.deleteLabel ? { deleteLabel: multiSpec.deleteLabel } : {}), ...(isUnm ? { allowBlankOpen: true, placeholder: 'Nhập mm' } : {}) }
          : { sideId: multiSpec.sideId, modId: multiSpec.modId, sideName, label: f.label, field: f.key, min: f.min, max: f.max, value: f.value, hlKey, ...(f.curtainSpanMm !== undefined ? { curtainSpanMm: f.curtainSpanMm } : {}), ...(multiSpec.swingControl ? { swingControl: multiSpec.swingControl } : {}), ...(multiSpec.deleteLabel ? { deleteLabel: multiSpec.deleteLabel } : {}), ...(isUnm ? { allowBlankOpen: true, placeholder: 'Nhập mm' } : {}) };
      return inlineDim.open(inlineItem, hit.hit);
    }
    if (multiSpec) return mobileSheet.openMulti(multiSpec);
  };

  const handleCanvasPlaceCos = (wx, wy, cornerAnchors = [], mode = 'cos') => {
    const room = store.activeRoom;
    if (!room) return;
    let snap = null;
    let minD = mode === 'diag' ? 900 : 350;
    for (const ca of cornerAnchors) {
      const d = Math.hypot(wx - ca.vertex[0], wy - ca.vertex[1]);
      if (d <= minD) { minD = d; snap = ca; }
    }
    if (mode === 'diag') {
      if (!snap || !Array.isArray(snap.edges) || snap.edges.length < 2) return toast('Chạm gần 1 góc tường để thêm tam giác 1m×1m');
      room.corner_diags = room.corner_diags || [];
      const key = snap.edges.slice().sort().join('-');
      let cd = room.corner_diags.find((d) => (d.edges || []).slice().sort().join('-') === key);
      if (!cd) {
        cd = { id: 'DG' + Date.now().toString(36), edges: snap.edges.slice(0, 2), leg_mm: 1000, diag_mm: null };
        store.pushUndo();
        room.corner_diags.push(cd);
        store.scheduleSave(); getCanvasView().markDirty();
      }
      setArmedTool(null);
      return openDimEditor([{
        special: 'corner_diag', diagId: cd.id, sideName: key, field: 'diag_mm',
        min: 100, max: 1999, value: Number(cd.diag_mm) || 0, allowBlankOpen: !cd.diag_mm,
        placeholder: 'Đường chéo (mm)', hlKey: `corner_diag:${cd.id}:diag_mm`
      }], 0);
    }
    room.cos_markers = room.cos_markers || [];
    const label = snap ? snap.label : `Cos ${room.cos_markers.length + 1}`;
    const x = snap ? snap.snapX : Math.round(wx);
    const y = snap ? snap.snapY : Math.round(wy);
    const cm = { id: 'CM' + Date.now().toString(36), label, x, y, z_mm: room.default_cos_mm || 2800 };
    store.pushUndo();
    room.cos_markers.push(cm);
    const cv = getCanvasView();
    store.scheduleSave(); cv.markDirty(); cv.render();
    const hitTarget = cv.hitTargets.find((t) => t.kind === 'cos_marker' && t.id === cm.id);
    const [sx, sy] = cv.w2s(cm.x, cm.y);
    const box = hitTarget?.hit || { cx: sx, cy: sy - 22, half_w: 44, half_h: 12 };
    inlineDim.open({ special: 'cos_marker', markerId: cm.id, sideName: cm.label, field: 'cos_mm', min: 1500, max: 6000, value: cm.z_mm, hlKey: `cos_marker:${cm.id}:z_mm`, deleteLabel: 'Xóa cốt' }, box);
  };

  return { handleDirectAction, handleCanvasPlaceCos };
}
