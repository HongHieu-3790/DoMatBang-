import { createModule } from '../state/schema.js';
import { compileRoom } from '../logic/compiler.js';
import { MEP_TYPES, removeSocketHeight } from '../logic/mep_geom.js';
import { MobileDimSheet } from './mobile_dim_sheet.js';
import { buildMultiEditSpec, applyMultiEditValues } from './direct_edit.js';
import { createPendingScaleBar, createCanvasActionHandlers } from './app_actions.js';

export function createEditorController({ store, canvasHost, getCanvasView, setArmedTool, toast }) {
  const isMobileDimMode = () => window.matchMedia('(pointer: coarse)').matches && window.innerWidth <= 680;
  const deleteEntity = (item) => {
    const room = store.activeRoom;
    if (!room || !item) return;
    if (item.special === 'cos_marker' && item.markerId) {
      const idx = (room.cos_markers || []).findIndex((m) => m.id === item.markerId);
      if (idx >= 0) {
        store.pushUndo(); room.cos_markers.splice(idx, 1);
        store.scheduleSave(); getCanvasView().markDirty(); toast('Đã xóa mốc cốt');
      }
      return;
    }
    if ((item.special === 'col_free' || item.kind === 'col_free') && item.colId) {
      const idx = (room.columns_free || []).findIndex((c) => c.id === item.colId);
      if (idx >= 0) {
        store.pushUndo(); room.columns_free.splice(idx, 1);
        compileRoom(room); store.scheduleSave(); getCanvasView().markDirty(); toast('Đã xóa cột');
      }
      return;
    }
    const side = room.wall_sides.find((s) => s.id === item.sideId);
    if (!side) return;
    const idx = side.modules.findIndex((m) => m.id === item.modId && ['curtain_box', 'beam', 'col_single', 'door', 'window'].includes(m.type));
    if (idx >= 0) {
      const mod = side.modules[idx];
      store.pushUndo();
      if (mod.type === 'col_single' || mod.type === 'door' || mod.type === 'window') {
        const w = Math.max(50, Math.round(Number(mod.type === 'col_single' ? mod.r1_mm : mod.width_mm) || 220));
        side.modules.splice(idx, 1, createModule('wall', mod.cos_mm || side.cos_mm, { width_mm: w }));
        const lbl = mod.type === 'col_single' ? 'cột' : (mod.type === 'door' ? 'cửa đi' : 'cửa sổ');
        toast(`Đã xóa ${lbl} (thay bằng tường phẳng)`);
      } else {
        side.modules.splice(idx, 1);
        toast(mod.type === 'beam' ? 'Đã xóa dầm trần' : 'Đã xóa hốc rèm');
      }
      compileRoom(room); store.scheduleSave(); getCanvasView().markDirty();
    }
  };

  const { getActivePending, syncPendingBar, applyPendingScale, discardPendingScale, getPendingCount } = createPendingScaleBar({
    canvasHost, store, getCanvasView, toast
  });

  const stagePendingDim = (item, val, hlKey = null) => {
    if (!item) return;
    const pendingDims = getActivePending();
    const key = hlKey || item.hlKey || `${item.special || item.modId || 'k'}:${item.field}`;
    if (key.startsWith('curtain:')) {
      if (key.endsWith(':width_mm')) pendingDims.delete(key.replace(':width_mm', ':net_clear_mm'));
      else if (key.endsWith(':net_clear_mm')) pendingDims.delete(key.replace(':net_clear_mm', ':width_mm'));
    }
    pendingDims.set(key, { item: { ...item, value: val }, value: val });
    syncPendingBar({ emit: true, bumpRev: true });
  };

  const hydrateQueueWithPending = (queue) => {
    const pendingDims = getActivePending();
    return (queue || []).map((q) => {
      if (q?.hlKey && pendingDims.has(q.hlKey)) return { ...q, value: pendingDims.get(q.hlKey).value };
      return q;
    });
  };

  const isNonGeomKey = (k) => k === 'swing_mode' || k === 'swing_dir' || k === 'anchor' || k === 'ref_mode' || k === 'z_ref_mode' || /_ref$/.test(k);

  const stageMultiField = (spec, key, val) => {
    const f = spec.fields?.find((x) => x.key === key);
    const hlKey = f?.highlightKey || `${spec.kind}:${spec.modId || spec.colId || spec.sideId}:${key}`;
    const item = spec.kind === 'total_diff'
      ? { special: 'total_diff', sideId: spec.sideId, field: 'target_total_mm', hlKey }
      : spec.kind === 'col_free'
        ? { special: 'col_free', colId: spec.colId, field: key, hlKey }
        : { sideId: spec.sideId, modId: spec.modId, field: key, hlKey, ...(f?.curtainSpanMm !== undefined ? { curtainSpanMm: f.curtainSpanMm } : {}) };
    stagePendingDim(item, val, hlKey);
  };

  let keypadInst = null;
  const keypad = {
    close: () => keypadInst?.close(),
    open: async (...args) => {
      if (!keypadInst) {
        const { RapidKeypad } = await import('./rapid_keypad.js');
        keypadInst = new RapidKeypad(document.getElementById('rapidBar'), {
          onApply: (item, val) => stagePendingDim(item, val, item?.hlKey),
          onCommitScale: () => applyPendingScale()
        });
      }
      keypadInst.open(...args);
    }
  };

  const mobileSheet = new MobileDimSheet(document.getElementById('mobileDimSheet'), {
    onApply: (item, val) => stagePendingDim(item, val, item?.hlKey),
    onApplyMulti: (spec, values, opts = {}) => {
      const room = store.activeRoom;
      if (!room || !spec || !values) return;
      const immediatePatch = {};
      let hasImmediate = false;
      const geomEntries = [];
      for (const [k, v] of Object.entries(values)) {
        if (isNonGeomKey(k) || spec.openAsSheet) {
          immediatePatch[k] = v;
          hasImmediate = true;
        } else {
          geomEntries.push([k, v]);
        }
      }
      if (hasImmediate) {
        if (!opts.skipUndo) store.pushUndo();
        applyMultiEditValues(room, spec, immediatePatch);
        compileRoom(room); store.scheduleSave(); getCanvasView().markDirty();
      }
      if (geomEntries.length > 0 && !opts.rollback) {
        for (const [k, v] of geomEntries) stageMultiField(spec, k, v);
      }
    },
    onDeleteMulti: deleteEntity,
    onActiveFieldChange: (hl) => getCanvasView().setActiveHighlight(hl),
    onFocusItem: (item) => getCanvasView().focusItem(item, Math.round(window.innerHeight * 0.42)),
    onClose: () => { getCanvasView().activeModId = null; getCanvasView().setActiveHighlight(null); }
  });

  let inlineMepInst = null;
  const inlineMep = {
    close: () => inlineMepInst?.close(),
    open: async (...args) => {
      if (!inlineMepInst) {
        const { InlineMepBar } = await import('./inline_mep_bar.js');
        inlineMepInst = new InlineMepBar(canvasHost, {
          onPatch: (spec, patch, opts) => {
            const room = store.activeRoom;
            if (!room) return;
            if (!opts?.skipUndo) store.pushUndo();
            if (applyMultiEditValues(room, spec, patch)) { store.scheduleSave(); getCanvasView().markDirty(); store.emit('mep_change'); }
          },
          onDelete: (spec, field, delKind) => {
            const room = store.activeRoom;
            if (!room || !spec?.sideId || !spec?.modId) return;
            const side = room.wall_sides.find((s) => s.id === spec.sideId);
            if (!side) return;
            if (delKind === 'device') {
              const idx = side.modules.findIndex((m) => m.id === spec.modId && MEP_TYPES.has(m.type));
              if (idx >= 0) { store.pushUndo(); side.modules.splice(idx, 1); store.scheduleSave(); getCanvasView().markDirty(); store.emit('mep_change'); toast('Đã xóa thiết bị'); }
            } else if (delKind === 'row') {
              const mod = side.modules.find((m) => m.id === spec.modId && m.type === 'socket');
              if (mod && removeSocketHeight(mod, field.key)) { store.pushUndo(); store.scheduleSave(); getCanvasView().markDirty(); store.emit('mep_change'); toast('Đã xóa hàng cao độ'); }
            }
          },
          onHighlight: (hl) => getCanvasView().setActiveHighlight(hl)
        });
      }
      inlineMepInst.open(...args);
    }
  };

  let inlineDimInst = null;
  const inlineDim = {
    close: () => inlineDimInst?.close(),
    open: async (...args) => {
      if (!inlineDimInst) {
        const { InlineDimInput } = await import('./inline_dim_input.js');
        inlineDimInst = new InlineDimInput(canvasHost, {
          onSwing: (item, val, kind = 'mode') => {
            const room = store.activeRoom;
            const side = room?.wall_sides.find((s) => s.id === item.sideId);
            const mod = side?.modules.find((m) => m.id === item.modId);
            if (!mod || (mod.type !== 'door' && !/^combo_00[4-7]$/.test(mod.type))) return;
            store.pushUndo();
            if (kind === 'dir') {
              mod.swing_dir = val === 'out' ? 'out' : 'in';
              store.scheduleSave(); getCanvasView().markDirty();
              toast(mod.swing_dir === 'out' ? 'Cửa mở ra ngoài' : 'Cửa mở vào trong');
              return;
            }
            mod.swing_mode = val;
            store.scheduleSave(); getCanvasView().markDirty();
            toast(val === 'right' ? 'Cửa mở phải' : (val === 'double' ? 'Cửa đôi' : 'Cửa mở trái'));
          },
          onDelete: deleteEntity,
          onCommitScale: () => applyPendingScale(),
          onAdvance: (queue, nextIdx) => {
            if (!queue[nextIdx]) return;
            const cv = getCanvasView();
            const nextItem = queue[nextIdx];
            const rawHit = cv.hitTargets.find((t) => (t.kind === 'dim' && t.qIdx === nextIdx) || (nextItem.hlKey && t.hlKey === nextItem.hlKey)) || null;
            let shiftX = 0, shiftY = 0;
            if (rawHit?.hit) {
              const pad = 48;
              const w = cv.cssW || 800, h = cv.cssH || 500;
              const { cx, cy } = rawHit.hit;
              if (cx < pad || cx > w - pad || cy < pad + 36 || cy > h - pad - 48) {
                shiftX = w / 2 - cx;
                shiftY = h / 2 - cy;
                cv.pan.x += shiftX;
                cv.pan.y += shiftY;
                cv.markDirty();
              }
            }
            const shiftedHit = rawHit && (shiftX !== 0 || shiftY !== 0)
              ? { ...rawHit, hit: { ...rawHit.hit, cx: rawHit.hit.cx + shiftX, cy: rawHit.hit.cy + shiftY } }
              : rawHit;
            requestAnimationFrame(() => {
              openDimEditor(queue, nextIdx, shiftedHit || null);
            });
          },
          onStage: stagePendingDim,
          onHighlight: (hl) => getCanvasView().setActiveHighlight(hl)
        });
      }
      inlineDimInst.open(...args);
    }
  };

  const openDimEditor = (queue, startIdx, hit = null) => {
    const hydratedQueue = hydrateQueueWithPending(queue);
    if (isMobileDimMode()) {
      inlineDim.close(); keypad.close(); mobileSheet.open(hydratedQueue, startIdx);
      return;
    }
    if (hit && hit.hit && hydratedQueue[startIdx]) {
      keypad.close(); mobileSheet.close();
      const q = hydratedQueue[startIdx];
      const room = store.activeRoom;
      const pendingDims = getActivePending();
      const alwaysShownField = q.field === 'c1_mm' || q.field === 'c2_mm' || q.field === 'door_h_mm' || q.field === 'win_c1_mm' || q.field === 'win_c2_mm';
      const isUnm = !alwaysShownField && Boolean(room?.confirmed_dims && q.hlKey && !room.confirmed_dims[q.hlKey] && !pendingDims.has(q.hlKey));
      const doorSpec = q.type === 'door' ? buildMultiEditSpec(room, { kind: 'door', sideId: q.sideId, modId: q.modId }) : null;
      const sideMod = room?.wall_sides.find((s) => s.id === q.sideId)?.modules.find((m) => m.id === q.modId);
      const delMap = { col_single: 'Xóa cột', beam: 'Xóa dầm', curtain_box: 'Xóa hốc rèm', door: 'Xóa cửa đi', window: 'Xóa cửa sổ' };
      const delLbl = delMap[sideMod?.type] || '';
      inlineDim.open({
        ...q,
        ...(doorSpec?.swingControl ? { swingControl: doorSpec.swingControl } : {}),
        ...(delLbl ? { deleteLabel: delLbl } : {}),
        ...(isUnm ? { allowBlankOpen: true, placeholder: 'Nhập mm' } : {})
      }, hit.hit, hydratedQueue, startIdx);
      return;
    }
    inlineDim.close(); mobileSheet.close(); keypad.open(hydratedQueue, startIdx);
  };

  const { handleDirectAction, handleCanvasPlaceCos } = createCanvasActionHandlers({
    store, getCanvasView, keypad, mobileSheet, inlineDim, inlineMep,
    getActivePending, setArmedTool, openDimEditor, toast
  });

  const closeInlineEditors = () => {
    inlineDim.close();
    inlineMep.close();
    syncPendingBar({ emit: false });
  };

  if (typeof window !== 'undefined') {
    window.__DMB__ = Object.assign(window.__DMB__ || {}, {
      applyPendingScale,
      discardPendingScale,
      getPendingCount
    });
  }

  return {
    mobileSheet, openDimEditor, handleDirectAction, handleCanvasPlaceCos,
    closeInlineEditors, syncPendingBar, applyPendingScale, discardPendingScale, getPendingCount
  };
}
