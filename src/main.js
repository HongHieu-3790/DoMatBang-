import { DocStore } from './state/store.js';
import { CanvasView } from './ui/canvas_view.js';
import { renderRoomTabs, showToast } from './ui/chrome.js';
import { ensureCss } from './ui/lazy_css.js';

const store = new DocStore();
const toastEl = document.getElementById('toast');
const toast = (msg, err = false) => showToast(toastEl, msg, err);

const errBanner = document.getElementById('errBanner');
const errText = document.getElementById('errText');
const statusPill = document.getElementById('statusPill');
const saveBadge = document.getElementById('saveBadge');
const zoomVal = document.getElementById('canvasZoomVal');
const dockEl = document.getElementById('dock');
const moreMenu = document.getElementById('moreMenu');
const canvasHost = document.getElementById('mainCanvas').parentElement;

const syncSaveBadge = () => {
  if (!saveBadge) return;
  const st = store.saveStatus;
  saveBadge.classList.toggle('is-err', st.state === 'error');
  if (st.state === 'error') saveBadge.textContent = '⚠ Lỗi lưu đĩa!';
  else if (st.state === 'saving') saveBadge.textContent = '⏳ Đang lưu...';
  else {
    const t = st.savedAt ? new Date(st.savedAt).toTimeString().slice(0, 8) : '';
    saveBadge.textContent = `✓ Đã lưu offline${t ? ' • ' + t : ''}`;
  }
};

let canvasView;
let editorCtrl = null;
let editorPromise = null;
let matrixViewInstance = null;
let exportViewInstance = null;
let mepElevView = null;
let mepElevPromise = null;

const getCanvasView = () => canvasView;

const setArmedTool = (tool) => {
  canvasView.setArmedTool(tool);
  mepElevView?.setArmedTool(tool);
  document.querySelectorAll('[data-arm]').forEach((b) => b.classList.toggle('active', b.dataset.arm === tool));
  document.getElementById('qtDone').hidden = !tool;
  const mepDone = document.getElementById('qtMepDone');
  if (mepDone) mepDone.hidden = !tool;
};

async function ensureMepElev() {
  if (mepElevView) return mepElevView;
  if (!mepElevPromise) {
    mepElevPromise = Promise.all([
      ensureCss('./src/ui/styles/mep_elevation.css'),
      import('./ui/mep_elevation_view.js')
    ]).then(([, mod]) => {
      mepElevView = new mod.MepElevationView(document.getElementById('mepElevPane'), {
        store, getCanvasView, setArmedTool, toast
      });
      if (window.__DMB__) window.__DMB__.mepElevView = mepElevView;
      return mepElevView;
    });
  }
  return mepElevPromise;
}

async function setLayer(layer) {
  document.querySelectorAll('[data-layer]').forEach((b) => b.classList.toggle('active', b.dataset.layer === layer));
  const archQt = document.getElementById('quickTools');
  const mepQt = document.getElementById('mepQuickTools');
  const viewDraw = document.getElementById('viewDraw');
  const elevPane = document.getElementById('mepElevPane');
  if (archQt) archQt.hidden = layer === 'mep';
  if (mepQt) mepQt.hidden = layer !== 'mep';
  if (viewDraw) {
    viewDraw.classList.toggle('mep-split', layer === 'mep');
    if (layer !== 'mep') viewDraw.classList.remove('mep-plan-hidden');
  }
  if (elevPane) elevPane.hidden = layer !== 'mep';
  setArmedTool(null);
  canvasView.setLayer(layer);
  if (layer === 'mep') {
    const mv = await ensureMepElev();
    mv.setVisible(true);
  } else {
    mepElevView?.setVisible(false);
  }
  requestAnimationFrame(() => { canvasView.resize(); canvasView.fitView(); });
}

async function ensureEditors() {
  if (editorCtrl) return editorCtrl;
  if (!editorPromise) {
    editorPromise = Promise.all([
      ensureCss('./src/ui/styles/editors.css'),
      import('./ui/editor_controller.js')
    ]).then(([, mod]) => {
      editorCtrl = mod.createEditorController({ store, canvasHost, getCanvasView, setArmedTool, toast });
      if (window.__DMB__) window.__DMB__.mobileSheet = editorCtrl.mobileSheet;
      return editorCtrl;
    });
  }
  return editorPromise;
}

const openDimEditor = async (queue, startIdx, hit = null) => {
  const ed = await ensureEditors();
  ed.openDimEditor(queue, startIdx, hit);
};

canvasView = new CanvasView(document.getElementById('mainCanvas'), {
  store,
  onOpenDimQueue: openDimEditor,
  onDirectAction: async (hit) => {
    if (hit?.kind === 'mep_wall_badge') {
      const mv = await ensureMepElev();
      mv.highlightWall(hit.sideId);
      return;
    }
    return (await ensureEditors()).handleDirectAction(hit);
  },
  onCanvasPlace: async (wx, wy, anchors, mode) => (await ensureEditors()).handleCanvasPlaceCos(wx, wy, anchors, mode),
  onMoveCos: (id, wx, wy) => {
    const cm = (store.activeRoom?.cos_markers || []).find((m) => m.id === id);
    if (!cm) return;
    cm.x = wx; cm.y = wy; store.scheduleSave(); canvasView.markDirty();
  },
  onStatus: (info) => {
    statusPill.textContent = `${info.area.toFixed(2)} m² • ${info.errors.length} lỗi • ${info.frameMs}ms`;
    zoomVal.textContent = `${Math.round(info.zoom * 100)}%`;
    const wasOpen = errBanner.classList.contains('open');
    const nextOpen = info.errors.length > 0;
    const confirmBtn = document.getElementById('errConfirmBtn');
    if (nextOpen) {
      const e0 = info.errors[0];
      if (e0.error_code === 'ERR_POLY_OPEN') {
        const gapVal = Math.round(Number(e0.actual) || 0);
        errText.textContent = `Tường lệch kín ${gapVal}mm (ngưỡng chuẩn ${e0.expected})`;
        if (confirmBtn) {
          confirmBtn.hidden = false;
          confirmBtn.textContent = `Xác nhận lệch ${gapVal}mm`;
          confirmBtn.dataset.gap = String(gapVal);
        }
      } else {
        errText.textContent = `${e0.error_code}: ${e0.actual} (chuẩn ${e0.expected})`;
        if (confirmBtn) confirmBtn.hidden = true;
      }
      errBanner.classList.add('open');
    } else {
      errBanner.classList.remove('open');
      if (confirmBtn) confirmBtn.hidden = true;
    }
    if (wasOpen !== nextOpen) canvasView.resize();
  }
});

async function ensureMatrixView() {
  if (!matrixViewInstance) {
    await ensureCss('./src/ui/styles/matrix.css');
    const { MatrixView } = await import('./ui/matrix_view.js');
    matrixViewInstance = new MatrixView(document.getElementById('matrixModal'), {
      store, onToast: toast, onClose: () => {},
      onGenerate: (room) => { store.replaceActiveRoom(room, 'matrix'); canvasView.fitView(); switchView('draw'); toast('Đã tạo mặt bằng từ Ma trận'); }
    });
    window.__DMB__.matrixView = matrixViewInstance;
  }
  return matrixViewInstance;
}

async function ensureExportView() {
  if (!exportViewInstance) {
    await ensureCss('./src/ui/styles/export_print.css');
    const { ExportView } = await import('./ui/export_view.js');
    exportViewInstance = new ExportView(document.getElementById('viewExport'), {
      store, onToast: toast, onImported: () => { canvasView.fitView(); switchView('draw'); }
    });
    window.__DMB__.exportView = exportViewInstance;
  }
  return exportViewInstance;
}

async function openMatrix() { (await ensureMatrixView()).open(); }
async function openGuide() {
  await ensureCss('./src/ui/styles/matrix.css');
  const { openGuideModal } = await import('./ui/guide_modal.js');
  openGuideModal();
}

async function switchView(name) {
  document.getElementById('viewDraw').classList.toggle('active', name === 'draw');
  document.getElementById('viewExport').classList.toggle('active', name === 'export');
  document.querySelectorAll('.nav-btn').forEach((b) => b.classList.toggle('active', b.dataset.nav === name));
  if (name === 'export') (await ensureExportView()).refresh();
  if (name === 'draw') { canvasView.resize(); canvasView.markDirty(); }
}

renderRoomTabs(document.getElementById('roomTabs'), store, toast);
syncSaveBadge();
store.subscribe((_doc, reason) => {
  syncSaveBadge();
  if (reason === 'storage_error') {
    toast(`Lỗi lưu offline: ${store.saveStatus.error || 'Đầy bộ nhớ'} — Hãy xuất .json sao lưu ngay!`, true);
    return;
  }
  if (reason === 'saved' || reason === 'pending_change') return;
  if (reason === 'mep_change') {
    canvasView.markDirty();
    mepElevView?.refresh();
    return;
  }
  editorCtrl?.closeInlineEditors();
  renderRoomTabs(document.getElementById('roomTabs'), store, toast);
  canvasView.markDirty();
  if (mepElevView?.visible) mepElevView.refresh();
  if (reason === 'hydrated' || reason === 'switch') canvasView.fitView();
  if (exportViewInstance && document.getElementById('viewExport').classList.contains('active')) exportViewInstance.refresh();
});

const readyControls = new Promise((resolve) => {
  requestAnimationFrame(() => {
    setTimeout(() => {
      import('./ui/app_bindings.js').then(({ bindAppControls }) => {
        bindAppControls({ store, canvasView, openMatrix, openGuide, dockEl, moreMenu, toast, openDimEditor, setArmedTool, setLayer, switchView });
        resolve();
      });
    }, 0);
  });
});

window.__DMB__ = { store, canvasView, mobileSheet: null, openDimEditor, ensureEditors, ensureMatrixView, ensureExportView, readyControls, matrixView: null, exportView: null };

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    setTimeout(() => navigator.serviceWorker.register('./sw.js').catch(() => {}), 2000);
  }, { once: true });
}
