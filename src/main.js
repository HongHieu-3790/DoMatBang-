import { DocStore } from './state/store.js';
import { createModule } from './state/schema.js';
import { compileRoom } from './logic/compiler.js';
import { MatrixView } from './ui/matrix_view.js';
import { CanvasView } from './ui/canvas_view.js';
import { RapidKeypad } from './ui/rapid_keypad.js';
import { MobileDimSheet } from './ui/mobile_dim_sheet.js';
import { InlineDimInput } from './ui/inline_dim_input.js';
import { InlineMepBar } from './ui/inline_mep_bar.js';
import { buildMultiEditSpec, applyMultiEditValues } from './ui/direct_edit.js';
import { ExportView } from './ui/export_view.js';
import { renderRoomTabs, showToast } from './ui/chrome.js';
import { bindAppControls } from './ui/app_bindings.js';
import { MEP_TYPES, addSocketHeight, removeSocketHeight, placeMepOnSide } from './ui/canvas_mep.js';

const store = new DocStore();
const toastEl = document.getElementById('toast');
const toast = (msg, err = false) => showToast(toastEl, msg, err);

const errBanner = document.getElementById('errBanner');
const errText = document.getElementById('errText');
const statusPill = document.getElementById('statusPill');
const zoomVal = document.getElementById('canvasZoomVal');
const dockEl = document.getElementById('dock');
const moreMenu = document.getElementById('moreMenu');

const applyDimEdit = (item, val, opts = {}) => {
  const room = store.activeRoom;
  if (!room) return;
  if (item.special === 'room_cos') {
    const oldCos = Number(room.default_cos_mm) || 2800;
    const nextCos = Math.max(1500, Math.min(6000, val));
    if (!opts.skipUndo) store.pushUndo();
    room.default_cos_mm = nextCos;
    room.cos_confirmed = true;
    for (const s of room.wall_sides) {
      if (!s.cos_mm || s.cos_mm === oldCos) s.cos_mm = nextCos;
    }
    compileRoom(room); store.scheduleSave(); canvasView.markDirty();
    return;
  }
  if (item.special === 'corner_diag') {
    const cd = (room.corner_diags || []).find((d) => d.id === item.diagId);
    if (!cd) return;
    if (!opts.skipUndo) store.pushUndo();
    cd.diag_mm = (val > 0 && val < 2000) ? Math.round(val) : null;
    store.scheduleSave(); canvasView.markDirty();
    return;
  }
  if (item.special === 'cos_marker') {
    const cm = (room.cos_markers || []).find((m) => m.id === item.markerId);
    if (!cm) return;
    if (!opts.skipUndo) store.pushUndo();
    cm.z_mm = Math.max(1500, Math.min(6000, val));
    store.scheduleSave(); canvasView.markDirty();
    return;
  }
  if (item.special === 'total_diff') {
    const side = room.wall_sides.find((s) => s.id === item.sideId);
    if (!side) return;
    if (!opts.skipUndo) store.pushUndo();
    const nextVal = Math.max(0, val);
    const nonOverlay = side.modules.filter((m) => m.type !== 'beam' && m.type !== 'curtain_box' && m.type !== 'socket' && m.type !== 'plumbing' && m.type !== 'ac_unit');
    if (nextVal > 0 && nonOverlay.length === 1 && nonOverlay[0].type === 'wall') {
      nonOverlay[0].width_mm = Math.max(50, nextVal);
      side.target_total_mm = 0;
    } else {
      side.target_total_mm = nextVal;
    }
    compileRoom(room); store.scheduleSave(); canvasView.markDirty();
    return;
  }
  if (item.special === 'col_free') {
    const fc = (room.columns_free || []).find((c) => c.id === item.colId);
    if (!fc) return;
    if (!opts.skipUndo) store.pushUndo();
    fc[item.field] = Math.max(100, Math.min(1200, val));
    compileRoom(room); store.scheduleSave(); canvasView.markDirty();
    return;
  }
  const side = room.wall_sides.find((s) => s.id === item.sideId);
  const mod = side?.modules.find((m) => m.id === item.modId);
  if (!mod) return;
  if (!opts.skipUndo) store.pushUndo();
  if (item.field === 'net_clear_mm' && mod.type === 'curtain_box') {
    const span = Number(item.curtainSpanMm) || 0;
    if (span > 0) mod.width_mm = Math.max(50, Math.min(800, Math.round(span - val)));
  } else {
    mod[item.field] = item.field === 'depth_mm' ? val : Math.max(50, val);
  }
  compileRoom(room); store.scheduleSave(); canvasView.markDirty();
};

const isMobileDimMode = () => window.innerWidth <= 680 || window.matchMedia('(pointer: coarse)').matches;

const keypad = new RapidKeypad(document.getElementById('rapidBar'), { onApply: applyDimEdit });
const mobileSheet = new MobileDimSheet(document.getElementById('mobileDimSheet'), {
  onApply: applyDimEdit,
  onApplyMulti: (spec, values, opts = {}) => {
    const room = store.activeRoom;
    if (!room) return;
    if (!opts.skipUndo) store.pushUndo();
    applyMultiEditValues(room, spec, values);
    compileRoom(room); store.scheduleSave(); canvasView.markDirty();
  },
  onActiveFieldChange: (hl) => canvasView.setActiveHighlight(hl),
  onFocusItem: (item) => canvasView.focusItem(item, Math.round(window.innerHeight * 0.42)),
  onClose: () => { canvasView.activeModId = null; canvasView.setActiveHighlight(null); }
});

const pendingDims = new Map();
const canvasHost = document.getElementById('mainCanvas').parentElement;
const applyScaleBar = document.createElement('div');
applyScaleBar.id = 'applyScaleBar';
applyScaleBar.className = 'apply-scale-bar';
applyScaleBar.hidden = true;
applyScaleBar.innerHTML = '<button type="button" class="asb-btn asb-apply" id="asbApply">Cập nhật tỷ lệ (0)</button><button type="button" class="asb-btn asb-cancel" id="asbCancel">Hủy</button>';
canvasHost.appendChild(applyScaleBar);

const syncPendingBar = () => {
  const n = pendingDims.size;
  applyScaleBar.hidden = n === 0;
  document.getElementById('asbApply').textContent = `Cập nhật tỷ lệ (${n})`;
  canvasView.setPendingDims(pendingDims);
};

document.getElementById('asbApply').addEventListener('click', () => {
  if (pendingDims.size === 0) return;
  const room = store.activeRoom;
  if (!room) return;
  store.pushUndo();
  for (const [key, entry] of pendingDims.entries()) {
    applyDimEdit(entry.item, entry.value, { skipUndo: true });
    if (room.confirmed_dims && typeof room.confirmed_dims === 'object') room.confirmed_dims[key] = true;
  }
  pendingDims.clear();
  syncPendingBar();
  canvasView.fitView();
  toast('Đã cập nhật tỷ lệ mặt bằng');
});

document.getElementById('asbCancel').addEventListener('click', () => {
  pendingDims.clear();
  syncPendingBar();
});

const inlineMep = new InlineMepBar(canvasHost, {
  onPatch: (spec, patch, opts) => {
    const room = store.activeRoom;
    if (!room) return;
    if (!opts?.skipUndo) store.pushUndo();
    if (applyMultiEditValues(room, spec, patch)) { store.scheduleSave(); canvasView.markDirty(); }
  },
  onDelete: (spec, field, delKind) => {
    const room = store.activeRoom;
    if (!room || !spec?.sideId || !spec?.modId) return;
    const side = room.wall_sides.find((s) => s.id === spec.sideId);
    if (!side) return;
    if (delKind === 'device') {
      const idx = side.modules.findIndex((m) => m.id === spec.modId && MEP_TYPES.has(m.type));
      if (idx >= 0) {
        store.pushUndo();
        side.modules.splice(idx, 1);
        store.scheduleSave(); canvasView.markDirty();
        toast('Đã xóa thiết bị');
      }
    } else if (delKind === 'row') {
      const mod = side.modules.find((m) => m.id === spec.modId && m.type === 'socket');
      if (mod && removeSocketHeight(mod, field.key)) {
        store.pushUndo();
        store.scheduleSave(); canvasView.markDirty();
        toast('Đã xóa hàng cao độ');
      }
    }
  },
  onHighlight: (hl) => canvasView.setActiveHighlight(hl)
});
const inlineDim = new InlineDimInput(canvasHost, {
  onSwing: (item, val, kind = 'mode') => {
    const room = store.activeRoom;
    const side = room?.wall_sides.find((s) => s.id === item.sideId);
    const mod = side?.modules.find((m) => m.id === item.modId);
    if (!mod || mod.type !== 'door') return;
    store.pushUndo();
    if (kind === 'dir') {
      mod.swing_dir = val === 'out' ? 'out' : 'in';
      store.scheduleSave();
      canvasView.markDirty();
      toast(mod.swing_dir === 'out' ? 'Cửa mở ra ngoài' : 'Cửa mở vào trong');
      return;
    }
    mod.swing_mode = val;
    store.scheduleSave();
    canvasView.markDirty();
    const lbl = val === 'right' ? 'Cửa mở phải' : (val === 'double' ? 'Cửa đôi' : 'Cửa mở trái');
    toast(lbl);
  },
  onDelete: (item) => {
    const room = store.activeRoom;
    const side = room?.wall_sides.find((s) => s.id === item.sideId);
    if (!side) return;
    const idx = side.modules.findIndex((m) => m.id === item.modId && (m.type === 'curtain_box' || m.type === 'beam'));
    if (idx >= 0) {
      const removedType = side.modules[idx].type;
      store.pushUndo();
      side.modules.splice(idx, 1);
      compileRoom(room);
      store.scheduleSave();
      canvasView.markDirty();
      toast(removedType === 'beam' ? 'Đã xóa dầm trần' : 'Đã xóa hốc rèm');
    }
  },
  onStage: (item, val, hlKey) => {
    const key = hlKey || `${item.special || item.modId || 'k'}:${item.field}`;
    if (key.startsWith('curtain:')) {
      if (key.endsWith(':width_mm')) pendingDims.delete(key.replace(':width_mm', ':net_clear_mm'));
      else if (key.endsWith(':net_clear_mm')) pendingDims.delete(key.replace(':net_clear_mm', ':width_mm'));
    }
    pendingDims.set(key, { item: { ...item, value: val }, value: val });
    syncPendingBar();
  },
  onHighlight: (hl) => canvasView.setActiveHighlight(hl)
});

const openDimEditor = (queue, startIdx, hit = null) => {
  if (hit && hit.hit && queue[startIdx]) {
    keypad.close();
    mobileSheet.close();
    const q = queue[startIdx];
    const room = store.activeRoom;
    const isUnm = Boolean(room?.confirmed_dims && q.hlKey && !room.confirmed_dims[q.hlKey] && !pendingDims.has(q.hlKey));
    const doorSpec = q.type === 'door' ? buildMultiEditSpec(room, { kind: 'door', sideId: q.sideId, modId: q.modId }) : null;
    inlineDim.open({
      ...q,
      ...(doorSpec?.swingControl ? { swingControl: doorSpec.swingControl } : {}),
      ...(isUnm ? { allowBlankOpen: true, placeholder: 'Nhập mm' } : {})
    }, hit.hit);
    return;
  }
  inlineDim.close();
  if (isMobileDimMode()) { keypad.close(); mobileSheet.open(queue, startIdx); }
  else { mobileSheet.close(); keypad.open(queue, startIdx); }
};

const setArmedTool = (tool) => {
  canvasView.setArmedTool(tool);
  document.querySelectorAll('[data-arm]').forEach((b) => b.classList.toggle('active', b.dataset.arm === tool));
  document.getElementById('qtDone').hidden = !tool;
  const mepDone = document.getElementById('qtMepDone');
  if (mepDone) mepDone.hidden = !tool;
};

const handleDirectAction = (hit) => {
  const room = store.activeRoom;
  if (!room || !hit) return;
  if (MEP_TYPES.has(hit.armedTool)) {
    store.pushUndo();
    const res = compileRoom(room);
    const placed = placeMepOnSide(room, hit, createModule, res.sideSegments);
    if (!placed) return;
    compileRoom(room); store.scheduleSave(); canvasView.markDirty();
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
    const item = {
      special: 'room_cos', sideName: 'Trần', field: 'cos_mm', min: 1500, max: 6000,
      value: room.cos_confirmed ? (Number(room.default_cos_mm) || 0) : 0,
      allowBlankOpen: !room.cos_confirmed,
      placeholder: 'Nhập cos trần',
      hlKey: 'room:cos:default_cos_mm'
    };
    return hit.hit ? inlineDim.open(item, hit.hit) : openDimEditor([item], 0);
  }
  if (hit.kind === 'corner_diag_del') {
    room.corner_diags = (room.corner_diags || []).filter((d) => d.id !== hit.id);
    store.pushUndo(); store.scheduleSave(); canvasView.markDirty();
    return;
  }
  if (hit.kind === 'corner_diag' && hit.diag) {
    const d = hit.diag;
    const item = {
      special: 'corner_diag', diagId: d.id, sideName: (d.edges || []).join('-'),
      field: 'diag_mm', min: 100, max: 1999,
      value: Number(d.diag_mm) || 0,
      allowBlankOpen: !d.diag_mm,
      placeholder: 'Đường chéo (mm)',
      hlKey: `corner_diag:${d.id}:diag_mm`
    };
    return hit.hit ? inlineDim.open(item, hit.hit) : openDimEditor([item], 0);
  }
  if (hit.kind === 'cos_marker' && hit.marker) {
    const item = { special: 'cos_marker', markerId: hit.marker.id, sideName: hit.marker.label, field: 'cos_mm', min: 1500, max: 6000, value: hit.marker.z_mm, hlKey: `cos_marker:${hit.marker.id}:z_mm` };
    return hit.hit ? inlineDim.open(item, hit.hit) : openDimEditor([item], 0);
  }
  if (hit.kind === 'overlay' && hit.mepPart === 'del_dev') {
    const side = room.wall_sides.find((s) => s.id === hit.sideId);
    const idx = side ? side.modules.findIndex((m) => m.id === hit.modId && MEP_TYPES.has(m.type)) : -1;
    if (idx >= 0) {
      store.pushUndo();
      side.modules.splice(idx, 1);
      inlineMep.close();
      store.scheduleSave(); canvasView.markDirty();
      toast('Đã xóa thiết bị');
    }
    return;
  }
  if (hit.kind === 'overlay' && hit.mepPart === 'add_c') {
    const side = room.wall_sides.find((s) => s.id === hit.sideId);
    const mod = side?.modules.find((m) => m.id === hit.modId);
    if (mod) { store.pushUndo(); addSocketHeight(mod); store.scheduleSave(); canvasView.markDirty(); }
    return;
  }
  const multiSpec = buildMultiEditSpec(room, hit);
  if (multiSpec && multiSpec.openAsSheet && hit.hit) {
    keypad.close(); mobileSheet.close(); inlineDim.close();
    return inlineMep.open(multiSpec, hit.initialFocusField || multiSpec.initialFocusField, hit.hit, hit.mepPart || 'num');
  }
  if (multiSpec && multiSpec.openAsSheet) { inlineDim.close(); inlineMep.close(); return mobileSheet.openMulti(multiSpec); }
  inlineMep.close();
  if (multiSpec && hit.hit) {
    keypad.close();
    mobileSheet.close();
    const f = multiSpec.fields.find((x) => x.key === (hit.initialFocusField || multiSpec.initialFocusField)) || multiSpec.fields[0];
    const hlKey = f.highlightKey;
    const isUnm = Boolean(room?.confirmed_dims && hlKey && !room.confirmed_dims[hlKey] && !pendingDims.has(hlKey));
    const inlineItem = multiSpec.kind === 'total_diff'
      ? { special: 'total_diff', sideId: multiSpec.sideId, field: 'target_total_mm', min: 0, max: 30000, value: f.value, hlKey, ...(isUnm ? { allowBlankOpen: true, placeholder: 'Nhập mm' } : {}) }
      : multiSpec.kind === 'col_free'
        ? { special: 'col_free', colId: multiSpec.colId, field: f.key, min: f.min, max: f.max, value: f.value, hlKey, ...(isUnm ? { allowBlankOpen: true, placeholder: 'Nhập mm' } : {}) }
        : { sideId: multiSpec.sideId, modId: multiSpec.modId, field: f.key, min: f.min, max: f.max, value: f.value, hlKey, ...(f.curtainSpanMm !== undefined ? { curtainSpanMm: f.curtainSpanMm } : {}), ...(multiSpec.swingControl ? { swingControl: multiSpec.swingControl } : {}), ...(hlKey?.startsWith('curtain:') ? { deleteLabel: 'Xóa hốc rèm' } : (hlKey?.startsWith('beam:') ? { deleteLabel: 'Xóa dầm' } : {})), ...(isUnm ? { allowBlankOpen: true, placeholder: 'Nhập mm' } : {}) };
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
      store.scheduleSave(); canvasView.markDirty();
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
  store.scheduleSave(); canvasView.markDirty();
  openDimEditor([{ special: 'cos_marker', markerId: cm.id, sideName: cm.label, field: 'cos_mm', presetKey: 'cos_mm', label: `Cos ${cm.label}`, value: cm.z_mm }], 0);
};

const canvasView = new CanvasView(document.getElementById('mainCanvas'), {
  store,
  onOpenDimQueue: openDimEditor,
  onDirectAction: handleDirectAction,
  onCanvasPlace: handleCanvasPlaceCos,
  onMoveCos: (id, wx, wy) => {
    const cm = (store.activeRoom?.cos_markers || []).find((m) => m.id === id);
    if (!cm) return;
    cm.x = wx; cm.y = wy; store.scheduleSave(); canvasView.markDirty();
  },
  onStatus: (info) => {
    statusPill.textContent = `${info.area.toFixed(2)} m² • ${info.errors.length} lỗi • ${info.frameMs}ms`;
    zoomVal.textContent = `${Math.round(info.zoom * 100)}%`;
    if (info.errors.length > 0) {
      errText.textContent = `${info.errors[0].error_code}: ${info.errors[0].actual} (chuẩn ${info.errors[0].expected})`;
      errBanner.classList.add('open');
    } else {
      errBanner.classList.remove('open');
    }
  }
});

const matrixView = new MatrixView(document.getElementById('matrixModal'), {
  store,
  onToast: toast,
  onClose: () => {},
  onGenerate: (room) => {
    store.replaceActiveRoom(room, 'matrix');
    canvasView.fitView();
    switchView('draw');
    toast('Đã tạo mặt bằng từ Ma trận');
  }
});

const exportView = new ExportView(document.getElementById('viewExport'), {
  store,
  onToast: toast,
  onImported: () => {
    canvasView.fitView();
    switchView('draw');
  }
});

function switchView(name) {
  document.getElementById('viewDraw').classList.toggle('active', name === 'draw');
  document.getElementById('viewExport').classList.toggle('active', name === 'export');
  document.querySelectorAll('.nav-btn').forEach((b) => b.classList.toggle('active', b.dataset.nav === name));
  if (name === 'export') exportView.refresh();
  if (name === 'draw') { canvasView.resize(); canvasView.markDirty(); }
}

renderRoomTabs(document.getElementById('roomTabs'), store, toast);
store.subscribe(() => {
  renderRoomTabs(document.getElementById('roomTabs'), store, toast);
  canvasView.markDirty();
  if (document.getElementById('viewExport').classList.contains('active')) exportView.refresh();
});

bindAppControls({ store, canvasView, matrixView, dockEl, moreMenu, toast, openDimEditor, setArmedTool, switchView });

// Expose minimal debug handle for automated Shift-Left E2E assertions
window.__DMB__ = { store, matrixView, canvasView, mobileSheet, openDimEditor };

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
