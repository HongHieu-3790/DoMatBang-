import { SERVICE_PARTNERS } from '../data/catalog.js';
import { buildYaml3D } from '../logic/compiler.js';
import { MAX_JSON_KB } from '../state/schema.js';
import { APP_VERSION, FEEDBACK_WEBHOOK_URL } from '../data/feedback_config.js';

function safeFileName(name) {
  return (String(name || 'mat-bang').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'mat-bang') + '.json';
}

function compressImageToBase64(file, maxSide = 1280, quality = 0.78) {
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
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        resolve({ base64: dataUrl.split(',')[1] || '', mime: 'image/jpeg', name: (file.name || 'anh.jpg').replace(/\.[^.]+$/, '') + '.jpg', kb: Math.round((dataUrl.length * 0.75) / 1024) });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export class ExportView {
  /** @param {HTMLElement} root @param {{ store: any, onToast: (msg: string, err?: boolean) => void, onImported: () => void }} opts */
  constructor(root, opts) {
    this.root = root;
    this.store = opts.store;
    this.onToast = opts.onToast;
    this.onImported = opts.onImported;
    this._mount();
    this._bind();
  }

  _mount() {
    this.root.innerHTML = `
      <div class="export-wrap">
        <div class="card">
          <h3>Thông tin công trình</h3>
          <div class="field-grid">
            <input id="exProjName" placeholder="Tên công trình">
            <input id="exRoomName" placeholder="Tên phòng">
            <input id="exSurveyor" placeholder="Người đo">
            <input id="exAddress" placeholder="Địa chỉ">
          </div>
          <input id="exNote" placeholder="Ghi chú hiện trạng">
        </div>
        <div class="card">
          <h3>Xuất / Nhập JSON Zalo (Schema v1.1)</h3>
          <div id="exSizeInfo" style="font-size:12px;color:#94a3b8;font-family:var(--mono)">—</div>
          <div class="btn-row">
            <button type="button" class="btn-primary" id="exDownloadAll">Tải cả công trình</button>
            <button type="button" class="btn-ghost" id="exDownloadRoom">Tải phòng này</button>
            <button type="button" class="btn-ghost" id="exImportBtn">Nhập .json</button>
            <input type="file" id="exImportFile" accept=".json,application/json" style="display:none">
          </div>
        </div>
        <div class="card">
          <h3>Plugin SketchUp (Nhập JSON → 3D)</h3>
          <div style="font-size:12px;color:#94a3b8">Bản v1.0.1 (32 KB) • Kéo thả file .json dựng 3D ngay (góc khuyết vuông, dim mặt tường, Tag chuẩn HH). Cài qua Extensions → Extension Manager.</div>
          <div class="btn-row">
            <a class="btn-primary" href="./downloads/HH_FloorPlan_Importer_v1.0.1.rbz" download="HH_FloorPlan_Importer_v1.0.1.rbz" style="text-decoration:none;display:inline-flex;align-items:center;justify-content:center;">Tải Plugin SU (.rbz)</a>
          </div>
        </div>
        <div class="card">
          <h3>Prompt YAML xem 3D AI</h3>
          <div class="field-grid">
            <select id="exCam"><option>Eye-level 1.5m corner view</option><option>Top-down axonometric 45deg</option></select>
            <select id="exStyle"><option>Modern Minimalist Vietnam</option><option>Japandi Warm Oak</option></select>
          </div>
          <textarea id="exYaml" readonly></textarea>
          <div class="btn-row">
            <button type="button" class="btn-primary" id="exCopyYaml">Copy YAML 3D</button>
          </div>
        </div>
        <div class="card">
          <h3>Đóng góp ý kiến cộng đồng</h3>
          <div class="field-grid">
            <input id="fbName" placeholder="Tên / SĐT (không bắt buộc)">
            <select id="fbCat">
              <option value="Đề xuất tính năng">Đề xuất tính năng</option>
              <option value="Báo lỗi">Báo lỗi</option>
              <option value="Giao diện / Dễ dùng">Giao diện / Dễ dùng</option>
              <option value="Khác">Khác</option>
            </select>
          </div>
          <textarea id="fbMsg" rows="3" placeholder="Nhập ý kiến, lỗi gặp phải hoặc tính năng bạn muốn bổ sung..."></textarea>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <input type="file" id="fbImage" accept="image/*" style="display:none">
            <button type="button" class="btn-ghost" id="fbPickImgBtn">Đính kèm ảnh</button>
            <span id="fbImgInfo" style="font-size:12px;color:#94a3b8"></span>
            <button type="button" class="btn-ghost" id="fbClearImgBtn" style="display:none;padding:4px 8px;color:#f87171;">×</button>
          </div>
          <div class="btn-row">
            <button type="button" class="btn-primary" id="fbSendBtn">Gửi góp ý</button>
          </div>
          <div id="fbStatus" style="font-size:12px;color:#94a3b8"></div>
        </div>
        <div class="card">
          <h3>Dịch vụ & Đối tác khu vực</h3>
          ${SERVICE_PARTNERS.map((p) => `<div class="partner-item"><strong>${p.title}</strong><span>${p.desc}</span></div>`).join('')}
        </div>
      </div>`;
  }

  refresh() {
    const doc = this.store.doc;
    const room = this.store.activeRoom;
    if (!room) return;
    this.root.querySelector('#exProjName').value = doc.project.name || '';
    this.root.querySelector('#exRoomName').value = room.name || '';
    this.root.querySelector('#exSurveyor').value = doc.project.surveyor || '';
    this.root.querySelector('#exAddress').value = doc.project.address || '';
    this.root.querySelector('#exNote').value = room.note || '';

    const kbAll = this.store.jsonSizeKB(false);
    const kbRoom = this.store.jsonSizeKB(true);
    const warn = kbRoom > MAX_JSON_KB ? ' ⚠️ > 30 KB' : '';
    this.root.querySelector('#exSizeInfo').textContent = `Phòng này: ${kbRoom} KB | Cả công trình (${doc.rooms.length} phòng): ${kbAll} KB${warn}`;
    this.root.querySelector('#exYaml').value = buildYaml3D(doc, room, {
      camera: this.root.querySelector('#exCam').value,
      style: this.root.querySelector('#exStyle').value
    });
  }

  _download(payload, label) {
    const blob = new Blob([JSON.stringify(payload)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = safeFileName(label);
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    this.onToast(`Đã tải ${a.download} (${(blob.size / 1024).toFixed(1)} KB)`);
  }

  _bind() {
    const bindInput = (sel, apply) => {
      this.root.querySelector(sel).addEventListener('input', (e) => {
        apply(e.target.value);
        this.store.scheduleSave();
      });
    };
    bindInput('#exProjName', (v) => { this.store.doc.project.name = v; });
    bindInput('#exRoomName', (v) => { this.store.renameRoom(this.store.doc.active_room_id, v); });
    bindInput('#exSurveyor', (v) => { this.store.doc.project.surveyor = v; });
    bindInput('#exAddress', (v) => { this.store.doc.project.address = v; });
    bindInput('#exNote', (v) => { if (this.store.activeRoom) this.store.activeRoom.note = v; });

    this.root.querySelector('#exCam').addEventListener('change', () => this.refresh());
    this.root.querySelector('#exStyle').addEventListener('change', () => this.refresh());
    this.root.querySelector('#exDownloadAll').addEventListener('click', () => this._download(this.store.doc, this.store.doc.project.name));
    this.root.querySelector('#exDownloadRoom').addEventListener('click', () => this._download(this.store.activeRoom, this.store.activeRoom?.name));
    this.root.querySelector('#exImportBtn').addEventListener('click', () => this.root.querySelector('#exImportFile').click());
    this.root.querySelector('#exImportFile').addEventListener('change', (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      const rd = new FileReader();
      rd.onload = () => {
        try {
          const parsed = JSON.parse(String(rd.result));
          const res = this.store.importDoc(parsed);
          if (!res.ok) return this.onToast(res.error.message, true);
          this.onToast(`Đã nạp ${f.name} (${this.store.doc.rooms.length} phòng)`);
          this.onImported();
        } catch (err) {
          this.onToast(`Lỗi đọc JSON: ${err.message}`, true);
        }
      };
      rd.readAsText(f);
      e.target.value = '';
    });
    this.root.querySelector('#exCopyYaml').addEventListener('click', async () => {
      const ta = this.root.querySelector('#exYaml');
      try { await navigator.clipboard.writeText(ta.value); } catch (_) { ta.select(); document.execCommand('copy'); }
      this.onToast('Đã copy YAML xem 3D AI');
    });
    this.root.querySelector('#fbPickImgBtn').addEventListener('click', () => this.root.querySelector('#fbImage').click());
    this.root.querySelector('#fbImage').addEventListener('change', (e) => {
      const f = e.target.files?.[0];
      const info = this.root.querySelector('#fbImgInfo');
      const clr = this.root.querySelector('#fbClearImgBtn');
      if (!f) { info.textContent = ''; clr.style.display = 'none'; return; }
      info.textContent = `${f.name} (${Math.max(1, Math.round(f.size / 1024))} KB)`;
      clr.style.display = 'inline-flex';
    });
    this.root.querySelector('#fbClearImgBtn').addEventListener('click', () => {
      this.root.querySelector('#fbImage').value = '';
      this.root.querySelector('#fbImgInfo').textContent = '';
      this.root.querySelector('#fbClearImgBtn').style.display = 'none';
    });
    this.root.querySelector('#fbSendBtn').addEventListener('click', () => this._submitFeedback());
  }

  async _submitFeedback() {
    const name = this.root.querySelector('#fbName').value.trim();
    const category = this.root.querySelector('#fbCat').value;
    const msgEl = this.root.querySelector('#fbMsg');
    const message = msgEl.value.trim();
    const imgInput = this.root.querySelector('#fbImage');
    const imgFile = imgInput.files?.[0] || null;
    const statusEl = this.root.querySelector('#fbStatus');
    const btn = this.root.querySelector('#fbSendBtn');
    if (!message && !imgFile) {
      statusEl.textContent = 'Vui lòng nhập nội dung góp ý hoặc đính kèm ảnh.';
      return this.onToast('Vui lòng nhập nội dung góp ý', true);
    }
    const payload = { version: APP_VERSION, name, category, message, userAgent: navigator.userAgent, ts: new Date().toISOString() };
    btn.disabled = true;
    try {
      if (imgFile) {
        statusEl.textContent = 'Đang nén ảnh...';
        const img = await compressImageToBase64(imgFile);
        payload.imageData = img.base64;
        payload.imageMime = img.mime;
        payload.imageName = img.name;
      }
      if (FEEDBACK_WEBHOOK_URL) {
        statusEl.textContent = 'Đang gửi góp ý...';
        await fetch(FEEDBACK_WEBHOOK_URL, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload) });
        statusEl.textContent = 'Đã gửi góp ý lên hệ thống. Cảm ơn bạn!';
        this.onToast('Đã gửi góp ý thành công');
      } else {
        const key = 'dmb_feedback_queue';
        const prev = JSON.parse(localStorage.getItem(key) || '[]');
        prev.push(payload);
        localStorage.setItem(key, JSON.stringify(prev));
        statusEl.textContent = `Đã lưu tạm (${prev.length} mục trên máy) — gắn URL Google Sheet để đồng bộ tự động.`;
        this.onToast('Đã lưu góp ý');
      }
      msgEl.value = '';
      imgInput.value = '';
      this.root.querySelector('#fbImgInfo').textContent = '';
      this.root.querySelector('#fbClearImgBtn').style.display = 'none';
    } catch (err) {
      statusEl.textContent = 'Gửi thất bại, vui lòng thử lại sau.';
      this.onToast('Không gửi được góp ý', true);
    } finally {
      btn.disabled = false;
    }
  }
}
