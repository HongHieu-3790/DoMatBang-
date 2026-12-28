import { createModule } from '../state/schema.js';
import { createSafeFreeColumn, compileRoom } from '../logic/compiler.js';
import { renderDock } from './chrome.js';
import { openGuideModal } from './guide_modal.js';

/** Wires toolbar, dock, error banner, layer/zoom/nav tabs, armed tools, and keyboard shortcuts. */
export function bindAppControls(ctx) {
  const { store, canvasView, matrixView, dockEl, moreMenu, toast, openDimEditor, setArmedTool, switchView } = ctx;

  renderDock(dockEl, (type) => {
    const room = store.activeRoom;
    if (!room) return;
    store.pushUndo();
    if (type === 'col_single') {
      room.columns_free.push(createSafeFreeColumn(room, 'mid'));
      toast('Đã thêm cột giữa phòng (MID) an toàn');
    } else {
      room.wall_sides[0].modules.push(createModule(type, room.wall_sides[0].cos_mm));
      toast(`Đã thêm ${type} vào cạnh A`);
    }
    compileRoom(room);
    store.scheduleSave();
    canvasView.markDirty();
  });

  document.getElementById('btnMatrix')?.addEventListener('click', () => matrixView.open());
  document.getElementById('btnGuide')?.addEventListener('click', () => openGuideModal());
  document.getElementById('btnFeedback')?.addEventListener('click', () => {
    switchView('export');
    setTimeout(() => {
      const msgEl = document.getElementById('fbMsg');
      if (msgEl) {
        msgEl.closest('.card')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        msgEl.focus();
      }
    }, 60);
  });
  document.getElementById('btnDock').addEventListener('click', () => dockEl.classList.toggle('open'));
  document.getElementById('btnScale').addEventListener('click', () => { canvasView.fitView(); toast('Đã cập nhật tỉ lệ vừa khung'); });
  document.getElementById('btnQuickSave').addEventListener('click', () => {
    store.flushSave();
    toast('Đã lưu trên trình duyệt — mở lại vẽ tiếp ngay');
  });
  document.getElementById('btnQuickSend').addEventListener('click', async () => {
    store.flushSave();
    const safeName = (store.doc.project?.name || 'DoMatBang').replace(/[^\p{L}\p{N}_-]+/gu, '_').slice(0, 40) || 'DoMatBang';
    const fileName = `${safeName}.json`;
    const jsonText = JSON.stringify(store.doc, null, 2);
    const blob = new Blob([jsonText], { type: 'application/json' });
    const file = typeof File === 'function' ? new File([blob], fileName, { type: 'application/json' }) : null;
    if (file && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ title: fileName, files: [file] });
        toast('Đã mở menu gửi file JSON');
        return;
      } catch (e) {
        if (e?.name === 'AbortError') return;
      }
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = fileName; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast(`Đã lưu & tải ${fileName} để gửi Zalo / iMessage`);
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

  document.getElementById('errFixBtn').addEventListener('click', () => {
    if (!store.undo()) { store.resetStarter(); canvasView.fitView(); }
    toast('Đã khôi phục bản hợp lệ gần nhất');
  });

  document.querySelectorAll('[data-layer]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-layer]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      const layer = btn.dataset.layer;
      const archQt = document.getElementById('quickTools');
      const mepQt = document.getElementById('mepQuickTools');
      if (archQt) archQt.hidden = layer === 'mep';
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
      if (btn.dataset.nav === 'matrix') matrixView.open();
      else switchView(btn.dataset.nav);
    });
  });

  document.querySelectorAll('[data-arm]').forEach((btn) => {
    btn.addEventListener('click', () => setArmedTool(canvasView.armedTool === btn.dataset.arm ? null : btn.dataset.arm));
  });
  document.getElementById('qtDone').addEventListener('click', () => setArmedTool(null));

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') setArmedTool(null);
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) { e.preventDefault(); store.undo(); }
    if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) { e.preventDefault(); store.redo(); }
  });
}
