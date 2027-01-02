export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function renderRoomTabs(el, store, onToast) {
  const doc = store.doc;
  el.innerHTML = doc.rooms.map((r) => {
    const isAct = r.id === doc.active_room_id;
    const active = isAct ? ' active' : '';
    const safeId = escapeHtml(r.id);
    const safeName = escapeHtml(r.name);
    const ren = isAct ? `<span class="rtab-ren" data-rename="${safeId}" title="Đổi tên phòng">✎</span>` : '';
    const del = doc.rooms.length > 1 ? `<span class="rtab-x" data-del="${safeId}" title="Xóa tab">✕</span>` : '';
    return `<div role="button" tabindex="0" class="rtab${active}" data-room="${safeId}"><span class="rtab-name">${safeName}</span>${ren}${del}</div>`;
  }).join('') + `<button type="button" class="rtab" data-add="new" title="Thêm phòng">+ Phòng</button><button type="button" class="rtab" data-add="dup" title="Nhân bản phòng">⧉</button>`;

  el.onclick = (e) => {
    if (e.target.closest('.rtab-inp')) return;
    const ren = e.target.closest('[data-rename]');
    if (ren) {
      e.stopPropagation();
      const room = doc.rooms.find((r) => r.id === ren.dataset.rename);
      const tab = ren.closest('[data-room]');
      if (!room || !tab || tab.querySelector('.rtab-inp')) return;
      const inp = document.createElement('input');
      inp.type = 'text';
      inp.className = 'rtab-inp';
      inp.value = room.name || '';
      inp.maxLength = 40;
      inp.setAttribute('aria-label', 'Tên phòng');
      tab.replaceChildren(inp);
      let done = false;
      const finish = (save) => {
        if (done) return;
        done = true;
        const next = inp.value.trim();
        if (save && next && next !== room.name) {
          store.pushUndo(room.id);
          room.name = next;
          store.flushSave();
          onToast(`Đã đổi tên: ${next}`);
        }
        store.emit('rename');
      };
      inp.addEventListener('keydown', (ev) => {
        ev.stopPropagation();
        if (ev.key === 'Enter') { ev.preventDefault(); finish(true); }
        else if (ev.key === 'Escape') { ev.preventDefault(); finish(false); }
      });
      inp.addEventListener('keyup', (ev) => { ev.stopPropagation(); });
      inp.addEventListener('blur', () => finish(true));
      try { inp.focus(); inp.select(); } catch (_) {}
      return;
    }
    const del = e.target.closest('[data-del]');
    if (del) {
      e.stopPropagation();
      if (store.deleteRoom(del.dataset.del)) onToast('Đã xóa phòng (Ctrl+Z để hoàn tác)');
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

let toastTimer = null;
export function showToast(el, msg, err = false) {
  el.textContent = msg;
  el.classList.toggle('err', Boolean(err));
  el.classList.add('show');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}
