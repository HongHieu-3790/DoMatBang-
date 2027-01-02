/**
 * Room Site-Photo Manager backed strictly by IndexedDB binary Blobs (0 JSON bloat).
 * Supports 100+ high-res compressed site photos without hitting LocalStorage 5MB ceiling.
 */
export function compressImageToBlob(file, maxSide = 1400, quality = 0.8) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không đọc được ảnh'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('File ảnh không hợp lệ'));
      img.onload = () => {
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        canvas.getContext('2d').drawImage(img, 0, 0, w, h);
        canvas.toBlob((blob) => {
          if (!blob) return reject(new Error('Không nén được ảnh'));
          resolve({
            blob,
            mime: 'image/jpeg',
            bytes: blob.size,
            name: (file.name || 'hien_trang.jpg').replace(/\.[^.]+$/, '') + '.jpg'
          });
        }, 'image/jpeg', quality);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export class RoomPhotoManager {
  constructor(gridEl, infoEl, store, onToast) {
    this.gridEl = gridEl;
    this.infoEl = infoEl;
    this.store = store;
    this.onToast = onToast;
    this._urls = [];
  }

  _revokeAll() {
    for (const u of this._urls) URL.revokeObjectURL(u);
    this._urls = [];
  }

  async addFiles(fileList) {
    const room = this.store.activeRoom;
    if (!room || !fileList?.length) return;
    room.photos = Array.isArray(room.photos) ? room.photos : [];
    let added = 0;
    for (const file of fileList) {
      try {
        const { blob, mime, bytes, name } = await compressImageToBlob(file);
        const id = `PH_${Date.now().toString(36)}_${Math.floor(Math.random() * 9999)}`;
        const created_at = new Date().toISOString();
        await this.store.idb.savePhotoBlob({ id, room_id: room.id, blob, name, mime, bytes, created_at });
        room.photos.push({ id, name, mime, bytes, created_at });
        added++;
      } catch (err) {
        this.onToast?.(`Lỗi lưu ảnh: ${err.message}`, true);
      }
    }
    if (added > 0) {
      this.store.scheduleSave(room.id);
      this.onToast?.(`Đã lưu ${added} ảnh hiện trạng (IndexedDB offline)`);
      await this.refresh();
    }
  }

  async removePhoto(photoId) {
    const room = this.store.activeRoom;
    if (!room) return;
    await this.store.idb.deletePhotoBlob(photoId);
    room.photos = (room.photos || []).filter((p) => p.id !== photoId);
    this.store.scheduleSave(room.id);
    await this.refresh();
    this.onToast?.('Đã xóa ảnh hiện trạng');
  }

  async refresh() {
    if (!this.gridEl || !this.store.activeRoom) return;
    this._revokeAll();
    const roomId = this.store.activeRoom.id;
    const records = await this.store.idb.listRoomPhotos(roomId).catch(() => []);
    const allCount = (await this.store.idb.listAllPhotos().catch(() => [])).length;
    const est = await this.store.idb.estimateQuota();
    if (this.infoEl) {
      const qStr = est ? ` • Đĩa: ${est.usageMB}/${est.quotaMB} MB` : '';
      this.infoEl.textContent = `Phòng này: ${records.length} ảnh | Tổng công trình: ${allCount} ảnh (IndexedDB Blob)${qStr}`;
    }
    this.gridEl.innerHTML = '';
    for (const rec of records) {
      const url = URL.createObjectURL(rec.blob);
      this._urls.push(url);
      const tile = document.createElement('div');
      tile.className = 'photo-tile';
      const img = document.createElement('img');
      img.src = url;
      img.alt = rec.name || 'Ảnh hiện trạng';
      const del = document.createElement('button');
      del.type = 'button';
      del.textContent = '×';
      del.title = 'Xóa ảnh';
      del.addEventListener('click', () => this.removePhoto(rec.id));
      tile.append(img, del);
      this.gridEl.appendChild(tile);
    }
  }
}
