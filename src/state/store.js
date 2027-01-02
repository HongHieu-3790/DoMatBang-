import { createStarterDoc, createStarterRoom, getActiveRoom, migrateAndValidateDoc, nextRoomId, stripDerivedDoc, stripDerivedRoom } from './schema.js';
import { HistoryManager } from './history_manager.js';
import { flushStoreSave, hydrateStoreFromIdb, loadSyncFallback, scheduleStoreSave } from './store_persistence.js';
import { compileRoom } from '../logic/compiler.js';

export class DocStore {
  constructor() {
    this.idb = { supported: typeof indexedDB !== 'undefined' };
    this.hist = new HistoryManager(this.idb);
    this.pendingDrafts = new Map();
    this.listeners = new Set();
    this.saveTimer = null;
    this.dirtyRoomIds = new Set();
    this.lastLoadError = null;
    this.saveStatus = { state: 'idle', savedAt: null, latencyMs: 0, engine: this.idb.supported ? 'indexeddb' : 'memory', error: null };
    this.roomRev = new Map();
    this.doc = loadSyncFallback(this);
    this._bindFlush();
    this.ready = hydrateStoreFromIdb(this);
  }

  _bindFlush() {
    if (typeof window === 'undefined') return;
    const flush = () => { this.flushSave(); };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') flush();
    });
  }

  get activeRoom() { return getActiveRoom(this.doc); }
  getRoomRevision(roomId = this.doc.active_room_id) { return this.roomRev.get(roomId) || 0; }
  bumpRoomRev(roomId = this.doc.active_room_id, markDirty = true) {
    if (!roomId) return;
    this.roomRev.set(roomId, (this.roomRev.get(roomId) || 0) + 1);
    if (markDirty) this.dirtyRoomIds.add(roomId);
  }
  _bumpAllRevs(markDirty = true) { for (const r of this.doc.rooms) this.bumpRoomRev(r.id, markDirty); }

  getPendingMap(roomId = this.doc.active_room_id) {
    if (!this.pendingDrafts.has(roomId)) this.pendingDrafts.set(roomId, new Map());
    return this.pendingDrafts.get(roomId);
  }
  clearPendingDrafts(roomId = this.doc.active_room_id) { this.pendingDrafts.delete(roomId); }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit(reason = 'change') {
    for (const fn of this.listeners) fn(this.doc, reason);
  }

  scheduleSave(roomId = this.doc.active_room_id) { scheduleStoreSave(this, roomId); }
  flushSave() { return flushStoreSave(this); }

  pushUndo(roomId = this.doc.active_room_id) {
    const room = this.doc.rooms.find((r) => r.id === roomId);
    this.hist.pushRoom(roomId, room);
  }

  undo() {
    const id = this.doc.active_room_id;
    const idx = this.doc.rooms.findIndex((r) => r.id === id);
    const prevRoom = idx >= 0 ? this.hist.popRoomUndo(id, this.doc.rooms[idx]) : null;
    if (prevRoom) {
      this.doc.rooms[idx] = prevRoom;
      compileRoom(prevRoom);
      this.clearPendingDrafts(id);
      this.scheduleSave(id);
      this.emit('undo');
      return true;
    }
    const prevDoc = this.hist.popDocUndo(this.doc);
    if (prevDoc) {
      const res = migrateAndValidateDoc(prevDoc);
      if (res.ok) {
        this.doc = res.data;
        for (const r of this.doc.rooms) compileRoom(r);
        this.pendingDrafts.clear();
        this._bumpAllRevs();
        this.scheduleSave(null);
        this.emit('undo');
        return true;
      }
    }
    return false;
  }

  redo() {
    const id = this.doc.active_room_id;
    const idx = this.doc.rooms.findIndex((r) => r.id === id);
    const nextRoom = idx >= 0 ? this.hist.popRoomRedo(id, this.doc.rooms[idx]) : null;
    if (nextRoom) {
      this.doc.rooms[idx] = nextRoom;
      compileRoom(nextRoom);
      this.clearPendingDrafts(id);
      this.scheduleSave(id);
      this.emit('redo');
      return true;
    }
    const nextDoc = this.hist.popDocRedo(this.doc);
    if (nextDoc) {
      const res = migrateAndValidateDoc(nextDoc);
      if (res.ok) {
        this.doc = res.data;
        for (const r of this.doc.rooms) compileRoom(r);
        this.pendingDrafts.clear();
        this._bumpAllRevs();
        this.scheduleSave(null);
        this.emit('redo');
        return true;
      }
    }
    return false;
  }

  replaceActiveRoom(newRoom, reason = 'room') {
    const idx = this.doc.rooms.findIndex((r) => r.id === this.doc.active_room_id);
    if (idx >= 0) {
      this.pushUndo(this.doc.active_room_id);
      newRoom.id = this.doc.rooms[idx].id;
      this.doc.rooms[idx] = newRoom;
    } else {
      this.doc.rooms.push(newRoom);
      this.doc.active_room_id = newRoom.id;
    }
    this.clearPendingDrafts(this.doc.active_room_id);
    compileRoom(newRoom);
    this.scheduleSave(newRoom.id);
    this.emit(reason);
  }

  switchRoom(id) {
    if (!this.doc.rooms.some((r) => r.id === id)) return;
    this.doc.active_room_id = id;
    compileRoom(this.activeRoom);
    this.scheduleSave(null);
    this.emit('switch');
  }

  addRoom(duplicate = false) {
    this.hist.pushDoc(this.doc, 'add_room');
    const n = this.doc.rooms.length + 1;
    const id = nextRoomId();
    const room = duplicate && this.activeRoom
      ? Object.assign(JSON.parse(JSON.stringify(stripDerivedRoom(this.activeRoom))), { id, name: `${this.activeRoom.name} (bản sao)` })
      : createStarterRoom(id, `Phòng ${n}`);
    compileRoom(room);
    this.doc.rooms.push(room);
    this.doc.active_room_id = id;
    this.scheduleSave(id);
    this.emit('rooms');
    return room;
  }

  deleteRoom(id) {
    if (this.doc.rooms.length <= 1) return false;
    const idx = this.doc.rooms.findIndex((r) => r.id === id);
    if (idx < 0) return false;
    this.hist.pushDoc(this.doc, 'delete_room');
    this.doc.rooms.splice(idx, 1);
    this.pendingDrafts.delete(id);
    if (this.doc.active_room_id === id) {
      this.doc.active_room_id = this.doc.rooms[Math.max(0, idx - 1)].id;
    }
    this.scheduleSave(null);
    this.emit('rooms');
    return true;
  }

  renameRoom(id, name, { silent = false } = {}) {
    const r = this.doc.rooms.find((x) => x.id === id);
    if (!r) return;
    r.name = silent ? String(name ?? '') : (String(name || r.name).trim() || r.name);
    this.scheduleSave(id);
    if (!silent) this.emit('rooms');
  }

  importDoc(raw) {
    const res = migrateAndValidateDoc(raw);
    if (!res.ok) return res;
    this.doc = res.data;
    this.hist.clearAll();
    this.pendingDrafts.clear();
    for (const r of this.doc.rooms) compileRoom(r);
    this._bumpAllRevs();
    this.flushSave();
    this.emit('import');
    return res;
  }

  resetStarter() {
    this.hist.pushDoc(this.doc, 'reset');
    this.doc = createStarterDoc();
    this.pendingDrafts.clear();
    compileRoom(this.activeRoom);
    this._bumpAllRevs();
    this.flushSave();
    this.emit('reset');
  }

  prepareExportDoc(singleRoom = false) {
    if (singleRoom) { const r = this.activeRoom; if (r) compileRoom(r); return r; }
    for (const r of this.doc.rooms) compileRoom(r);
    return this.doc;
  }

  jsonSizeKB(singleRoom = false) {
    const payload = singleRoom ? stripDerivedRoom(this.activeRoom) : stripDerivedDoc(this.doc);
    return Number((JSON.stringify(payload).length / 1024).toFixed(1));
  }
}
