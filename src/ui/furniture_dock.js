import {
  FURN_CATALOG,
  addFurnitureToRoom,
  removeFurnitureFromRoom,
  buildBedroomPreset,
  buildKitchenPreset
} from '../logic/furniture_layout.js';
import { escapeHtml } from './chrome.js';

/**
 * Compact floating dock for Công năng 2D inside DoMatBang (#furnQuickTools).
 * Syncs directly to room.cabinets[] and triggers redraw + save.
 */
export function bindFurnitureDock(hostEl, { store, canvasView, toast }) {
  if (!hostEl) return null;
  let activeFurnId = null;

  const render = () => {
    const room = store.activeRoom;
    const count = Array.isArray(room?.cabinets) ? room.cabinets.length : 0;
    const btns = FURN_CATALOG.slice(0, 6).map((c) =>
      `<button type="button" class="qt-btn" data-furn-add="${escapeHtml(c.code)}" title="${escapeHtml(c.name)} (${c.w}×${c.d})">+ ${escapeHtml(c.code)}</button>`
    ).join('');
    hostEl.innerHTML = `
      ${btns}
      <button type="button" class="qt-btn" data-furn-preset="bedroom" title="Chia nhanh phòng ngủ chuẩn liên kết">PN mẫu</button>
      <button type="button" class="qt-btn" data-furn-preset="kitchen_I" title="Bếp chữ I (Tủ lạnh, Lò, MRB, Chậu/Giá bát, Bếp/Hút mùi)">Bếp I</button>
      <button type="button" class="qt-btn" data-furn-preset="kitchen_L" title="Bếp chữ L (Góc L, Tủ lạnh, Lò, MRB)">Bếp L</button>
      <button type="button" class="qt-btn" data-furn-preset="kitchen_U" title="Bếp chữ U (2 góc L)">Bếp U</button>
      ${count ? `<button type="button" class="qt-btn" data-furn-clear="1" title="Xóa toàn bộ đồ nội thất 2D">Xóa (${count})</button>` : ''}
    `;
  };

  hostEl.addEventListener('click', (e) => {
    const room = store.activeRoom;
    if (!room) return;
    const addBtn = e.target.closest('[data-furn-add]');
    const preBtn = e.target.closest('[data-furn-preset]');
    const clrBtn = e.target.closest('[data-furn-clear]');
    if (!addBtn && !preBtn && !clrBtn) return;

    store.pushUndo();
    if (addBtn) {
      const code = addBtn.dataset.furnAdd;
      const offset = 100 + ((room.cabinets?.length || 0) * 650) % 2600;
      const item = addFurnitureToRoom(room, code, room.wall_sides?.[0]?.id, offset);
      activeFurnId = item.id;
      toast(`Đã thêm ${item.name} (${item.width_mm}×${item.depth_mm})`);
    } else if (preBtn) {
      const p = preBtn.dataset.furnPreset;
      if (p === 'bedroom') { buildBedroomPreset(room); toast('Đã chia nhanh Phòng ngủ (tự bật liên kết Tab/Tủ/Giường)'); }
      else if (p === 'kitchen_I') { buildKitchenPreset(room, 'I'); toast('Đã chia nhanh Tủ bếp chữ I'); }
      else if (p === 'kitchen_L') { buildKitchenPreset(room, 'L'); toast('Đã chia nhanh Tủ bếp chữ L'); }
      else if (p === 'kitchen_U') { buildKitchenPreset(room, 'U'); toast('Đã chia nhanh Tủ bếp chữ U'); }
    } else if (clrBtn) {
      room.cabinets = [];
      activeFurnId = null;
      toast('Đã xóa công năng 2D');
    }
    store.scheduleSave();
    render();
    canvasView.markDirty();
  });

  render();
  return { render, getActiveFurnId: () => activeFurnId, removeById: (id) => removeFurnitureFromRoom(store.activeRoom, id) };
}
