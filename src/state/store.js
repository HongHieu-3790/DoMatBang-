import { STORAGE_KEY, createStarterDoc, createStarterRoom, getActiveRoom, migrateAndValidateDoc } from './schema.js';
import { compileRoom } from '../logic/compiler.js';

const HISTORY_MAX = 60;
const SAVE_DEBOUNCE_MS = 250;

export class DocStore {
  constructor() {
    this.doc = this._load();
    this.history = new Map();
    this.future = new Map();
    this.listeners = new Set();
    this.saveTimer = null;
    this.lastLoadError = null;
    this._bindFlush();
  }

  _load() {
    try {
      const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null;
      if (raw) {
        const res = migrateAndValidateDoc(JSON.parse(raw));
        if (res.ok) {
          for (const r of res.data.rooms) compileRoom(r);
          return res.data;
        }
        this.lastLoadError = res.error;
      }
    } catch (err) {
      this.lastLoadError = { code: 'ERR_STORAGE_READ', message: String(err.message || err) };
    }
    const starter = createStarterDoc();
    compileRoom(starter.rooms[0]);
    return starter;
  }

  _bindFlush() {
    if (typeof window === 'undefined') return;
    const flush = () => this.flushSave();
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') flush();
    });
  }

  get activeRoom() {
    return getActiveRoom(this.doc);
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit(reason = 'change') {
    for (const fn of this.listeners) fn(this.doc, reason);
  }

  scheduleSave() {
    if (typeof localStorage === 'undefined') return;
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.flushSave(), SAVE_DEBOUNCE_MS);
  }

  flushSave() {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    if (typeof localStorage === 'undefined') return;
    try {
      this.doc.project.updated_at = new Date().toISOString();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.doc));
    } catch (_) {}
  }

  /** @param {string} roomId */
  pushUndo(roomId = this.doc.active_room_id) {
    const room = this.doc.rooms.find((r) => r.id === roomId);
    if (!room) return;
    const stack = this.history.get(roomId) || [];
    stack.push(JSON.stringify(room));
    if (stack.length > HISTORY_MAX) stack.shift();
    this.history.set(roomId, stack);
    this.future.set(roomId, []);
  }

  undo() {
    const id = this.doc.active_room_id;
    const stack = this.history.get(id) || [];
    if (stack.length === 0) return false;
    const idx = this.doc.rooms.findIndex((r) => r.id === id);
    if (idx < 0) return false;
    const fut = this.future.get(id) || [];
    fut.push(JSON.stringify(this.doc.rooms[idx]));
    this.future.set(id, fut);
    this.doc.rooms[idx] = JSON.parse(stack.pop());
    compileRoom(this.doc.rooms[idx]);
    this.scheduleSave();
    this.emit('undo');
    return true;
  }

  redo() {
    const id = this.doc.active_room_id;
    const fut = this.future.get(id) || [];
    if (fut.length === 0) return false;
    const idx = this.doc.rooms.findIndex((r) => r.id === id);
    if (idx < 0) return false;
    const stack = this.history.get(id) || [];
    stack.push(JSON.stringify(this.doc.rooms[idx]));
    this.history.set(id, stack);
    this.doc.rooms[idx] = JSON.parse(fut.pop());
    compileRoom(this.doc.rooms[idx]);
    this.scheduleSave();
    this.emit('redo');
    return true;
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
    compileRoom(newRoom);
    this.scheduleSave();
    this.emit(reason);
  }

  switchRoom(id) {
    if (!this.doc.rooms.some((r) => r.id === id)) return;
    this.doc.active_room_id = id;
    compileRoom(this.activeRoom);
    this.scheduleSave();
    this.emit('switch');
  }

  addRoom(duplicate = false) {
    const n = this.doc.rooms.length + 1;
    const id = 'R' + Date.now().toString(36);
    let room;
    if (duplicate && this.activeRoom) {
      room = JSON.parse(JSON.stringify(this.activeRoom));
      room.id = id;
      room.name = `${this.activeRoom.name} (bản sao)`;
    } else {
      room = createStarterRoom(id, `Phòng ${n}`);
    }
    compileRoom(room);
    this.doc.rooms.push(room);
    this.doc.active_room_id = id;
    this.scheduleSave();
    this.emit('rooms');
    return room;
  }

  deleteRoom(id) {
    if (this.doc.rooms.length <= 1) return false;
    const idx = this.doc.rooms.findIndex((r) => r.id === id);
    if (idx < 0) return false;
    this.doc.rooms.splice(idx, 1);
    if (this.doc.active_room_id === id) {
      this.doc.active_room_id = this.doc.rooms[Math.max(0, idx - 1)].id;
    }
    this.scheduleSave();
    this.emit('rooms');
    return true;
  }

  renameRoom(id, name) {
    const r = this.doc.rooms.find((x) => x.id === id);
    if (!r) return;
    r.name = String(name || r.name).trim() || r.name;
    this.scheduleSave();
    this.emit('rooms');
  }

  importDoc(raw) {
    const res = migrateAndValidateDoc(raw);
    if (!res.ok) return res;
    this.doc = res.data;
    this.history.clear();
    this.future.clear();
    for (const r of this.doc.rooms) compileRoom(r);
    this.flushSave();
    this.emit('import');
    return res;
  }

  resetStarter() {
    this.doc = createStarterDoc();
    this.history.clear();
    this.future.clear();
    compileRoom(this.activeRoom);
    this.flushSave();
    this.emit('reset');
  }

  jsonSizeKB(singleRoom = false) {
    const payload = singleRoom ? this.activeRoom : this.doc;
    return Number((JSON.stringify(payload).length / 1024).toFixed(1));
  }
}
