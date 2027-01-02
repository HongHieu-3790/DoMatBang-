import { SERVICE_PARTNERS } from '../data/catalog.js';
import { buildYaml3D } from '../logic/compiler.js';
import { MAX_JSON_KB } from '../state/schema.js';
import { printRoomA4 } from '../adapters/print_a4_adapter.js';
import { buildRoomDxf } from '../adapters/dxf_adapter.js';
import { createSignedBackup, verifyBackupChecksum } from '../adapters/json_backup_adapter.js';
import { RoomPhotoManager } from './photo_drawer.js';
import { submitCommunityFeedback } from './feedback_form.js';

function safeStem(name) {
  return String(name || 'mat-bang').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'mat-bang';
}

export class ExportView {
  constructor(root, opts) {
    this.root = root;
    this.store = opts.store;
    this.onToast = opts.onToast;
    this.onImported = opts.onImported;
    this._mount();
    this.photos = new RoomPhotoManager(this.root.querySelector('#exPhotoGrid'), this.root.querySelector('#exPhotoInfo'), this.store, this.onToast);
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
          <h3>In A4 &amp; Xuất CAD / 3D (1:1 mm)</h3>
          <div style="font-size:12px;color:#cbd5e1">Bản in vector tự fit 1 trang A4 (0 đè chữ) • DXF tách đủ 9 layer CAD chuẩn mm.</div>
          <div class="btn-row">
            <button type="button" class="btn-primary" id="exPrintA4">🖨 In 1 trang A4</button>
            <button type="button" class="btn-ghost" id="exDownloadDxf">📐 Xuất .dxf CAD</button>
            <a class="btn-ghost" href="./downloads/HH_FloorPlan_Importer_v1.0.1.rbz" download="HH_FloorPlan_Importer_v1.0.1.rbz" style="text-decoration:none;display:inline-flex;align-items:center;">⬇ Plugin SU .rbz</a>
          </div>
        </div>
        <div class="card">
          <h3>Xuất / Nhập JSON Zalo (Checksum SHA-256)</h3>
          <div id="exSizeInfo" style="font-size:12px;color:#cbd5e1;font-family:var(--mono)">—</div>
          <div class="btn-row">
            <button type="button" class="btn-primary" id="exDownloadAll">Tải cả công trình</button>
            <button type="button" class="btn-ghost" id="exDownloadRoom">Tải phòng này</button>
            <button type="button" class="btn-ghost" id="exImportBtn">Nhập .json</button>
            <input type="file" id="exImportFile" accept=".json,application/json" style="display:none">
          </div>
        </div>
        <div class="card">
          <h3>Ảnh hiện trạng phòng (Offline IndexedDB)</h3>
          <div id="exPhotoInfo" style="font-size:12px;color:#cbd5e1;font-family:var(--mono)">—</div>
          <div class="btn-row">
            <button type="button" class="btn-primary" id="exPhotoPick">📷 Thêm ảnh hiện trạng</button>
            <input type="file" id="exPhotoInput" accept="image/*" multiple style="display:none">
          </div>
          <div class="photo-grid" id="exPhotoGrid"></div>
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
            <span id="fbImgInfo" style="font-size:12px;color:#cbd5e1"></span>
            <button type="button" class="btn-ghost" id="fbClearImgBtn" style="display:none;padding:4px 8px;color:#f87171;">×</button>
          </div>
          <div class="btn-row"><button type="button" class="btn-primary" id="fbSendBtn">Gửi góp ý</button></div>
          <div id="fbStatus" style="font-size:12px;color:#cbd5e1"></div>
        </div>
        <div class="card">
          <h3>Dịch vụ &amp; Đối tác khu vực</h3>
          ${SERVICE_PARTNERS.map((p) => `<div class="partner-item"><strong>${p.title}</strong><span>${p.desc}</span></div>`).join('')}
        </div>
      </div>`;
  }

  refresh() {
    const doc = this.store.doc;
    const room = this.store.activeRoom;
    if (!room) return;
    const setIfIdle = (sel, val) => {
      const el = this.root.querySelector(sel);
      if (el && document.activeElement !== el) el.value = val;
    };
    setIfIdle('#exProjName', doc.project.name || '');
    setIfIdle('#exRoomName', room.name || '');
    setIfIdle('#exSurveyor', doc.project.surveyor || '');
    setIfIdle('#exAddress', doc.project.address || '');
    setIfIdle('#exNote', room.note || '');

    const kbAll = this.store.jsonSizeKB(false);
    const kbRoom = this.store.jsonSizeKB(true);
    const warn = kbRoom > MAX_JSON_KB ? ' ⚠️ > 30 KB' : '';
    this.root.querySelector('#exSizeInfo').textContent = `Phòng này: ${kbRoom} KB | Cả công trình (${doc.rooms.length} phòng): ${kbAll} KB${warn}`;
    this.root.querySelector('#exYaml').value = buildYaml3D(doc, room, {
      camera: this.root.querySelector('#exCam').value,
      style: this.root.querySelector('#exStyle').value
    });
    this.photos.refresh();
  }

  _downloadText(text, fileName, mime = 'application/json') {
    const blob = new Blob([text], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    this.onToast(`Đã tải ${fileName} (${(blob.size / 1024).toFixed(1)} KB)`);
  }

  _bind() {
    const bindInput = (sel, apply) => {
      this.root.querySelector(sel).addEventListener('input', (e) => { apply(e.target.value); this.store.scheduleSave(); });
    };
    bindInput('#exProjName', (v) => { this.store.doc.project.name = v; });
    const roomInp = this.root.querySelector('#exRoomName');
    roomInp.addEventListener('input', (e) => this.store.renameRoom(this.store.doc.active_room_id, e.target.value, { silent: true }));
    roomInp.addEventListener('blur', (e) => this.store.renameRoom(this.store.doc.active_room_id, e.target.value, { silent: false }));
    bindInput('#exSurveyor', (v) => { this.store.doc.project.surveyor = v; });
    bindInput('#exAddress', (v) => { this.store.doc.project.address = v; });
    bindInput('#exNote', (v) => { if (this.store.activeRoom) this.store.activeRoom.note = v; });

    this.root.querySelector('#exCam').addEventListener('change', () => this.refresh());
    this.root.querySelector('#exStyle').addEventListener('change', () => this.refresh());
    this.root.querySelector('#exPrintA4').addEventListener('click', () => {
      const host = document.getElementById('printSheetHost');
      const res = printRoomA4(this.store.doc, this.store.activeRoom, host);
      if (res) this.onToast(`Sẵn sàng in 1 trang A4 (${res.orientation}, 0 đè chữ)`);
    });
    this.root.querySelector('#exDownloadDxf').addEventListener('click', () => {
      const room = this.store.activeRoom;
      if (!room) return;
      const dxf = buildRoomDxf(this.store.doc, room);
      this._downloadText(dxf, `${safeStem(room.name)}.dxf`, 'application/dxf');
    });
    this.root.querySelector('#exDownloadAll').addEventListener('click', async () => {
      const signed = await createSignedBackup(this.store.prepareExportDoc(false));
      this._downloadText(JSON.stringify(signed), `${safeStem(this.store.doc.project.name)}.json`);
    });
    this.root.querySelector('#exDownloadRoom').addEventListener('click', async () => {
      const signed = await createSignedBackup(this.store.prepareExportDoc(true));
      this._downloadText(JSON.stringify(signed), `${safeStem(this.store.activeRoom?.name)}.json`);
    });
    this.root.querySelector('#exImportBtn').addEventListener('click', () => this.root.querySelector('#exImportFile').click());
    this.root.querySelector('#exImportFile').addEventListener('change', (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      const rd = new FileReader();
      rd.onload = async () => {
        try {
          const parsed = JSON.parse(String(rd.result));
          const chk = await verifyBackupChecksum(parsed);
          if (!chk.ok) return this.onToast(chk.error.message, true);
          const res = this.store.importDoc(chk.data);
          if (!res.ok) return this.onToast(res.error.message, true);
          this.onToast(`Đã nạp ${f.name} (${this.store.doc.rooms.length} phòng${chk.verified ? ' • Checksum ✓' : ''})`);
          this.onImported();
        } catch (err) {
          this.onToast(`Lỗi đọc JSON: ${err.message}`, true);
        }
      };
      rd.readAsText(f);
      e.target.value = '';
    });
    this.root.querySelector('#exPhotoPick').addEventListener('click', () => this.root.querySelector('#exPhotoInput').click());
    this.root.querySelector('#exPhotoInput').addEventListener('change', (e) => {
      if (e.target.files?.length) this.photos.addFiles(e.target.files);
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
    this.root.querySelector('#fbSendBtn').addEventListener('click', () => submitCommunityFeedback(this.root, this.onToast));
  }
}
