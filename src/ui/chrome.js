import { MODULE_CATALOG } from '../data/catalog.js';

export function renderRoomTabs(el, store, onToast) {
  const doc = store.doc;
  el.innerHTML = doc.rooms.map((r) => {
    const active = r.id === doc.active_room_id ? ' active' : '';
    const del = doc.rooms.length > 1 ? `<span class="rtab-x" data-del="${r.id}" title="Xóa tab">✕</span>` : '';
    return `<button type="button" class="rtab${active}" data-room="${r.id}">${r.name}${del}</button>`;
  }).join('') + `<button type="button" class="rtab" data-add="new" title="Thêm phòng">+ Phòng</button><button type="button" class="rtab" data-add="dup" title="Nhân bản phòng">⧉</button>`;

  el.onclick = (e) => {
    const del = e.target.closest('[data-del]');
    if (del) {
      e.stopPropagation();
      if (store.deleteRoom(del.dataset.del)) onToast('Đã xóa phòng');
      return;
    }
    const add = e.target.closest('[data-add]');
    if (add) {
      store.addRoom(add.dataset.add === 'dup');
      return;
    }
    const tab = e.target.closest('[data-room]');
    if (tab) store.switchRoom(tab.dataset.room);
  };
}

export function renderDock(el, onPick) {
  el.innerHTML = MODULE_CATALOG.map((item) => `
    <button type="button" class="dock-item" data-type="${item.type}" title="${item.label}">
      <svg viewBox="0 0 46 28" width="38" height="22">${item.svg}</svg>
      <span>${item.short}</span>
    </button>`).join('');
  el.addEventListener('click', (e) => {
    const btn = e.target.closest('.dock-item');
    if (btn) onPick(btn.dataset.type);
  });
}

let toastTimer = null;
export function showToast(el, msg, err = false) {
  el.textContent = msg;
  el.classList.toggle('err', Boolean(err));
  el.classList.add('show');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}
