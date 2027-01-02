import { createModule } from '../state/schema.js';
import { createSafeFreeColumn, compileRoom } from '../logic/compiler.js';
import { MODULE_CATALOG } from '../data/catalog.js';
import { escapeHtml } from './chrome.js';
import { ensureCss } from './lazy_css.js';
import { applyPendingScale, discardPendingScale, getPendingCount } from './app_actions.js';

function renderDock(el, onPick) {
  el.innerHTML = MODULE_CATALOG.map((item) => `
    <button type="button" class="dock-item" data-type="${escapeHtml(item.type)}" title="${escapeHtml(item.label)}">
      <svg viewBox="0 0 46 28" width="38" height="22">${item.svg}</svg>
      <span>${escapeHtml(item.short)}</span>
    </button>`).join('');
  el.addEventListener('click', (e) => {
    const btn = e.target.closest('.dock-item');
    if (btn) onPick(btn.dataset.type);
  });
}

/** Wires toolbar, dock, error banner, layer/zoom/nav tabs, armed tools, print/DXF & keyboard shortcuts. */
export function bindAppControls(ctx) {
  const { store, canvasView, openMatrix, openGuide, dockEl, moreMenu, toast, openDimEditor, setArmedTool, switchView } = ctx;

  renderDock(dockEl, (type) => {
    const room = store.activeRoom;
    if (!room) return;
    store.pushUndo();
    if (type === 'col_single') {
      room.columns_free.push(createSafeFreeColumn(room, 'mid'));
      toast('Đã thêm cột giữa phòng (MID) an toàn');
    } else if (type === 'free_wall') {
      const res = compileRoom(room);
      const [cx, cy] = res.safeInteriorPt || [1000, 1000];
      room.free_walls = room.free_walls || [];
      room.free_walls.push({ id: `FW${Date.now().toString(36)}`, x1: cx - 600, y1: cy, x2: cx + 600, y2: cy, thickness_mm: 110, cos_mm: room.default_cos_mm || 2800 });
      toast('Đã thêm tường rời trong lòng phòng');
    } else {
      room.wall_sides[0].modules.push(createModule(type, room.wall_sides[0].cos_mm));
      toast(`Đã thêm ${type} vào cạnh A`);
    }
    compileRoom(room);
    store.scheduleSave();
    canvasView.markDirty();
  });

  document.getElementById('btnMatrix')?.addEventListener('click', () => openMatrix());
  document.getElementById('btnGuide')?.addEventListener('click', () => openGuide());
  document.getElementById('actGuideMore')?.addEventListener('click', () => { moreMenu.classList.remove('open'); openGuide(); });
  document.getElementById('actPrintA4')?.addEventListener('click', async () => {
    moreMenu.classList.remove('open');
    await ensureCss('./src/ui/styles/export_print.css');
    const { printRoomA4 } = await import('../adapters/print_a4_adapter.js');
    const res = printRoomA4(store.doc, store.activeRoom, document.getElementById('printSheetHost'));
    if (res) toast(`Sẵn sàng in 1 trang A4 (${res.orientation})`);
  });
  document.getElementById('actExportDxf')?.addEventListener('click', async () => {
    moreMenu.classList.remove('open');
    const room = store.activeRoom;
    if (!room) return;
    const { buildRoomDxf } = await import('../adapters/dxf_adapter.js');
    const dxf = buildRoomDxf(store.doc, room);
    const blob = new Blob([dxf], { type: 'application/dxf' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `${(room.name || 'mat-bang').replace(/[^\p{L}\p{N}_-]+/gu, '_')}.dxf`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    toast('Đã xuất bản vẽ DXF (1:1 mm)');
  });
  document.getElementById('btnFeedback')?.addEventListener('click', async () => {
    await switchView('export');
    setTimeout(() => {
      const msgEl = document.getElementById('fbMsg');
      if (msgEl) { msgEl.closest('.card')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); msgEl.focus(); }
    }, 60);
  });
  document.getElementById('btnDock').addEventListener('click', () => dockEl.classList.toggle('open'));
  const doApplyPending = () => applyPendingScale(store, canvasView, toast);
  const doDiscardPending = () => discardPendingScale(store, canvasView);
  const doGetPendingCount = () => getPendingCount(store);

  if (typeof window !== 'undefined') {
    window.__DMB__ = Object.assign(window.__DMB__ || {}, {
      applyPendingScale: doApplyPending,
      discardPendingScale: doDiscardPending,
      getPendingCount: doGetPendingCount
    });
  }

  document.getElementById('btnScale').addEventListener('click', () => {
    if (doGetPendingCount() > 0) doApplyPending();
    else { canvasView.fitView(); toast('Đã cập nhật tỉ lệ vừa khung'); }
  });
  document.getElementById('btnQuickSave').addEventListener('click', async () => {
    const res = await store.flushSave();
    toast(res?.ok !== false ? 'Đã lưu offline trên trình duyệt' : 'Lỗi lưu offline — hãy xuất file .json!', res?.ok === false);
  });
  document.getElementById('btnQuickSend').addEventListener('click', async () => {
    await store.flushSave();
    const { createSignedBackup } = await import('../adapters/json_backup_adapter.js');
    const safeName = (store.doc.project?.name || 'DoMatBang').replace(/[^\p{L}\p{N}_-]+/gu, '_').slice(0, 40) || 'DoMatBang';
    const fileName = `${safeName}.json`;
    const signed = await createSignedBackup(store.prepareExportDoc(false));
    const blob = new Blob([JSON.stringify(signed, null, 2)], { type: 'application/json' });
    const file = typeof File === 'function' ? new File([blob], fileName, { type: 'application/json' }) : null;
    if (file && navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ title: fileName, files: [file] }); toast('Đã mở menu gửi file JSON'); return; }
      catch (e) { if (e?.name === 'AbortError') return; }
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = fileName; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    toast(`Đã lưu & tải ${fileName} (Checksum ✓)`);
  });
  document.getElementById('btnUndo').addEventListener('click', () => { if (!store.undo()) toast('Không còn bước hoàn tác'); });
  document.getElementById('btnMore').addEventListener('click', (e) => { e.stopPropagation(); moreMenu.classList.toggle('open'); });
  document.addEventListener('click', () => moreMenu.classList.remove('open'));
  document.getElementById('actRedo').addEventListener('click', () => { if (!store.redo()) toast('Không còn bước làm lại'); });
  document.getElementById('actAddMidCol').addEventListener('click', () => {
    store.pushUndo();
    store.activeRoom.columns_free.push(createSafeFreeColumn(store.activeRoom, 'mid'));
    compileRoom(store.activeRoom);
    store.scheduleSave();
    canvasView.markDirty();
    toast('Đã thêm cột MID vào trong đa giác');
  });
  document.getElementById('actRapidWalk').addEventListener('click', () => openDimEditor(canvasView.buildDimQueue(store.activeRoom), 0));
  document.getElementById('actReset').addEventListener('click', () => { store.resetStarter(); canvasView.fitView(); toast('Đã đặt lại mẫu chuẩn'); });
  document.getElementById('errConfirmBtn')?.addEventListener('click', () => {
    const btn = document.getElementById('errConfirmBtn');
    const room = store.activeRoom;
    const gap = Number(btn?.dataset?.gap);
    if (!room || !Number.isFinite(gap)) return;
    room.confirmed_closure_gap_mm = Math.round(gap);
    store.scheduleSave();
    canvasView.sceneCache?.invalidate?.();
    canvasView.markDirty();
    toast(`Đã xác nhận độ lệch thực tế ${Math.round(gap)}mm (sẽ chỉ báo lại nếu độ lệch đổi)`);
  });
  document.getElementById('errFixBtn').addEventListener('click', () => {
    if (!store.undo()) { store.resetStarter(); canvasView.fitView(); }
    toast('Đã khôi phục bản hợp lệ gần nhất');
  });

  const furnDockEl = document.getElementById('furnQuickTools');
  let furnDock = null;
  const ensureFurnDock = () => {
    if (furnDock || !furnDockEl) return;
    import('./furniture_dock.js').then((m) => {
      if (!furnDock) furnDock = m.bindFurnitureDock(furnDockEl, { store, canvasView, toast });
      else furnDock.render();
    });
  };
  document.querySelectorAll('[data-layer]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const layer = btn.dataset.layer;
      if (furnDockEl) {
        furnDockEl.hidden = layer !== 'furn';
        if (layer === 'furn') { if (furnDock) furnDock.render(); else ensureFurnDock(); }
      }
      if (typeof ctx.setLayer === 'function') return ctx.setLayer(layer);
      document.querySelectorAll('[data-layer]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      const archQt = document.getElementById('quickTools');
      const mepQt = document.getElementById('mepQuickTools');
      if (archQt) archQt.hidden = layer !== 'arch';
      if (mepQt) mepQt.hidden = layer !== 'mep';
      setArmedTool(null);
      canvasView.setLayer(layer);
    });
  });

  document.querySelectorAll('[data-czoom]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.dataset.czoom === 'in') canvasView.zoomBy(1.2);
      else if (btn.dataset.czoom === 'out') canvasView.zoomBy(1 / 1.2);
      else canvasView.fitView();
    });
  });

  document.querySelectorAll('.nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.dataset.nav === 'matrix') openMatrix();
      else switchView(btn.dataset.nav);
    });
  });

  document.querySelectorAll('[data-arm]').forEach((btn) => {
    btn.addEventListener('click', () => setArmedTool(canvasView.armedTool === btn.dataset.arm ? null : btn.dataset.arm));
  });
  document.getElementById('qtDone')?.addEventListener('click', () => setArmedTool(null));
  document.getElementById('qtMepDone')?.addEventListener('click', () => setArmedTool(null));

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') setArmedTool(null);
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key === 'Enter' && !e.target?.classList?.contains('inline-dim-input') && doGetPendingCount() > 0) {
      e.preventDefault();
      doApplyPending();
      return;
    }
    const isZ = e.code === 'KeyZ' || e.key.toLowerCase() === 'z';
    const isY = e.code === 'KeyY' || e.key.toLowerCase() === 'y';
    if (mod && isZ && !e.shiftKey) { e.preventDefault(); store.undo(); }
    else if (mod && (isY || (isZ && e.shiftKey))) { e.preventDefault(); store.redo(); }
  });
}
