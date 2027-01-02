import { IDB_SCHEMA_VERSION } from '../version.js';

const DB_NAME = 'DoMatBangDB';
const STORES = { META: 'meta', ROOMS: 'rooms', MEDIA: 'media_blobs', WAL: 'wal' };
const MAX_WAL_ENTRIES = 120;

export class IdbStorageAdapter {
  constructor(dbName = DB_NAME) {
    this.dbName = dbName;
    this.db = null;
    this._openPromise = null;
  }

  get supported() {
    return typeof indexedDB !== 'undefined';
  }

  async open() {
    if (!this.supported) return null;
    if (this.db) return this.db;
    if (this._openPromise) return this._openPromise;
    this._openPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(this.dbName, IDB_SCHEMA_VERSION);
      req.onupgradeneeded = (ev) => {
        const db = ev.target.result;
        if (!db.objectStoreNames.contains(STORES.META)) db.createObjectStore(STORES.META, { keyPath: 'key' });
        if (!db.objectStoreNames.contains(STORES.ROOMS)) db.createObjectStore(STORES.ROOMS, { keyPath: 'id' });
        if (!db.objectStoreNames.contains(STORES.MEDIA)) {
          const ms = db.createObjectStore(STORES.MEDIA, { keyPath: 'id' });
          ms.createIndex('room_id', 'room_id', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORES.WAL)) db.createObjectStore(STORES.WAL, { keyPath: 'seq', autoIncrement: true });
      };
      req.onsuccess = () => {
        this.db = req.result;
        this.db.onversionchange = () => { try { this.db.close(); } catch (_) {} this.db = null; };
        resolve(this.db);
      };
      req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
    });
    try { navigator.storage?.persist?.().catch(() => {}); } catch (_) {}
    return this._openPromise;
  }

  async loadProject() {
    const db = await this.open();
    if (!db) return null;
    return new Promise((resolve, reject) => {
      const tx = db.transaction([STORES.META, STORES.ROOMS], 'readonly');
      const metaReq = tx.objectStore(STORES.META).get('active_doc');
      const roomsReq = tx.objectStore(STORES.ROOMS).getAll();
      tx.oncomplete = () => {
        const meta = metaReq.result;
        const rooms = roomsReq.result || [];
        if (!meta || !rooms.length) return resolve(null);
        const order = Array.isArray(meta.room_order) ? meta.room_order : [];
        const byId = new Map(rooms.map((r) => [r.id, r]));
        const ordered = [];
        for (const id of order) { if (byId.has(id)) { ordered.push(byId.get(id)); byId.delete(id); } }
        for (const r of byId.values()) ordered.push(r);
        resolve({
          schema_version: meta.schema_version || '1.1',
          unit: meta.unit || 'mm',
          measure_ref: meta.measure_ref || 'inside',
          coord_system: meta.coord_system || 'screen_y_down_inside_face',
          active_room_id: meta.active_room_id,
          project: meta.project,
          ...(meta.townhouse_stair ? { townhouse_stair: meta.townhouse_stair } : {}),
          rooms: ordered
        });
      };
      tx.onerror = () => reject(tx.error || new Error('IndexedDB read failed'));
    });
  }

  async saveProject(strippedDoc, dirtyRoomIds = null) {
    const t0 = performance.now();
    const db = await this.open();
    if (!db) return { ok: false, error: 'IDB_UNSUPPORTED', latencyMs: 0 };
    return new Promise((resolve, reject) => {
      const tx = db.transaction([STORES.META, STORES.ROOMS], 'readwrite');
      const metaStore = tx.objectStore(STORES.META);
      const roomStore = tx.objectStore(STORES.ROOMS);

      metaStore.put({
        key: 'active_doc',
        schema_version: strippedDoc.schema_version,
        unit: strippedDoc.unit,
        measure_ref: strippedDoc.measure_ref,
        coord_system: strippedDoc.coord_system,
        active_room_id: strippedDoc.active_room_id,
        project: strippedDoc.project,
        room_order: strippedDoc.rooms.map((r) => r.id),
        ...(strippedDoc.townhouse_stair ? { townhouse_stair: strippedDoc.townhouse_stair } : {}),
        updated_at: strippedDoc.project?.updated_at || new Date().toISOString()
      });

      const validIds = new Set(strippedDoc.rooms.map((r) => r.id));
      if (dirtyRoomIds && dirtyRoomIds.size > 0) {
        const keysReq = roomStore.getAllKeys();
        keysReq.onsuccess = () => {
          const existing = new Set(keysReq.result || []);
          for (const r of strippedDoc.rooms) {
            if (dirtyRoomIds.has(r.id) || !existing.has(r.id)) roomStore.put(r);
          }
          for (const k of existing) {
            if (!validIds.has(k)) roomStore.delete(k);
          }
        };
      } else {
        roomStore.clear();
        for (const r of strippedDoc.rooms) roomStore.put(r);
      }

      tx.oncomplete = () => resolve({ ok: true, latencyMs: Number((performance.now() - t0).toFixed(2)) });
      tx.onerror = () => reject(tx.error || new Error('IndexedDB write failed'));
      tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted'));
    });
  }

  async appendWal(entry) {
    const db = await this.open();
    if (!db) return;
    return new Promise((resolve) => {
      const tx = db.transaction([STORES.WAL], 'readwrite');
      const st = tx.objectStore(STORES.WAL);
      st.add({ ...entry, ts: Date.now() });
      const kReq = st.getAllKeys();
      kReq.onsuccess = () => {
        const keys = kReq.result || [];
        if (keys.length > MAX_WAL_ENTRIES) {
          for (let i = 0; i < keys.length - MAX_WAL_ENTRIES; i++) st.delete(keys[i]);
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  }

  async savePhotoBlob(record) {
    const db = await this.open();
    if (!db) return { ok: false, error: 'IDB_UNSUPPORTED' };
    return new Promise((resolve, reject) => {
      const tx = db.transaction([STORES.MEDIA], 'readwrite');
      tx.objectStore(STORES.MEDIA).put(record);
      tx.oncomplete = () => resolve({ ok: true, id: record.id });
      tx.onerror = () => reject(tx.error || new Error('Photo save failed'));
    });
  }

  async listRoomPhotos(roomId) {
    const db = await this.open();
    if (!db) return [];
    return new Promise((resolve, reject) => {
      const tx = db.transaction([STORES.MEDIA], 'readonly');
      const req = tx.objectStore(STORES.MEDIA).index('room_id').getAll(roomId);
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error || new Error('Photo list failed'));
    });
  }

  async listAllPhotos() {
    const db = await this.open();
    if (!db) return [];
    return new Promise((resolve, reject) => {
      const tx = db.transaction([STORES.MEDIA], 'readonly');
      const req = tx.objectStore(STORES.MEDIA).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error || new Error('Photo listAll failed'));
    });
  }

  async deletePhotoBlob(photoId) {
    const db = await this.open();
    if (!db) return;
    return new Promise((resolve, reject) => {
      const tx = db.transaction([STORES.MEDIA], 'readwrite');
      tx.objectStore(STORES.MEDIA).delete(photoId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Photo delete failed'));
    });
  }

  async estimateQuota() {
    if (typeof navigator === 'undefined' || !navigator.storage?.estimate) return null;
    try {
      const est = await navigator.storage.estimate();
      return { usageMB: Number(((est.usage || 0) / 1048576).toFixed(2)), quotaMB: Number(((est.quota || 0) / 1048576).toFixed(1)) };
    } catch (_) {
      return null;
    }
  }
}
