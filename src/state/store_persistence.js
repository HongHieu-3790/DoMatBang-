import { STORAGE_KEY, createStarterDoc, migrateAndValidateDoc, stripDerivedDoc } from './schema.js';
import { compileRoom } from '../logic/compiler.js';

const SAVE_DEBOUNCE_MS = 400;
const LS_MIRROR_MAX_BYTES = 1_500_000;
let _lsMirrorHandle = null;
let _lsMirrorIsIdle = false;

function scheduleLsMirror(store) {
  if (typeof localStorage === 'undefined') return;
  if (_lsMirrorHandle !== null) {
    if (_lsMirrorIsIdle && typeof cancelIdleCallback === 'function') cancelIdleCallback(_lsMirrorHandle);
    else clearTimeout(_lsMirrorHandle);
    _lsMirrorHandle = null;
  }
  const run = () => {
    _lsMirrorHandle = null;
    try {
      const compact = JSON.stringify(stripDerivedDoc(store.doc));
      if (compact.length < LS_MIRROR_MAX_BYTES) localStorage.setItem(STORAGE_KEY, compact);
    } catch (_) {}
  };
  if (typeof requestIdleCallback === 'function') {
    _lsMirrorIsIdle = true;
    _lsMirrorHandle = requestIdleCallback(run, { timeout: 1000 });
  } else {
    _lsMirrorIsIdle = false;
    _lsMirrorHandle = setTimeout(run, 0);
  }
}

export function loadSyncFallback(store) {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null;
    if (raw) {
      const res = migrateAndValidateDoc(JSON.parse(raw));
      if (res.ok) {
        for (const r of res.data.rooms) compileRoom(r);
        return res.data;
      }
      store.lastLoadError = res.error;
    }
  } catch (err) {
    store.lastLoadError = { code: 'ERR_STORAGE_READ', message: String(err.message || err) };
  }
  const starter = createStarterDoc();
  compileRoom(starter.rooms[0]);
  return starter;
}

async function ensureIdbAdapter(store) {
  if (!store.idb?.supported) return null;
  if (typeof store.idb.loadProject === 'function') return store.idb;
  if (!store._idbLoadPromise) {
    store._idbLoadPromise = import('../adapters/idb_storage.js').then(({ IdbStorageAdapter }) => {
      store.idb = new IdbStorageAdapter();
      if (store.hist) store.hist.idb = store.idb;
      return store.idb;
    });
  }
  return store._idbLoadPromise;
}

export async function hydrateStoreFromIdb(store) {
  if (!store.idb.supported) return store.doc;
  try {
    if (typeof requestAnimationFrame === 'function') {
      await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
    }
    await ensureIdbAdapter(store);
    const stored = await store.idb.loadProject();
    if (stored) {
      const res = migrateAndValidateDoc(stored);
      if (res.ok) {
        for (const r of res.data.rooms) compileRoom(r);
        store.doc = res.data;
        store._bumpAllRevs(false);
        store.dirtyRoomIds.clear();
        store.saveStatus = { state: 'saved', savedAt: store.doc.project.updated_at, latencyMs: 0, engine: 'indexeddb', error: null };
        store.emit('hydrated');
        return store.doc;
      }
    } else {
      await persistStoreToIdb(store, null);
    }
  } catch (err) {
    store.lastLoadError = { code: 'ERR_IDB_READ', message: String(err.message || err) };
    store.saveStatus = { ...store.saveStatus, state: 'error', error: store.lastLoadError.message };
    store.emit('storage_error');
  }
  return store.doc;
}

export async function persistStoreToIdb(store, dirtySet) {
  const stripped = stripDerivedDoc(store.doc);
  if (!store.idb.supported) return { ok: true, latencyMs: 0 };
  await ensureIdbAdapter(store);
  const res = await store.idb.saveProject(stripped, dirtySet);
  store.saveStatus = { state: 'saved', savedAt: store.doc.project.updated_at, latencyMs: res.latencyMs, engine: 'indexeddb', error: null };
  return res;
}

export function scheduleStoreSave(store, roomId) {
  if (roomId) store.bumpRoomRev(roomId);
  store.saveStatus = { ...store.saveStatus, state: 'saving', error: null };
  if (store.saveTimer) clearTimeout(store.saveTimer);
  store.saveTimer = setTimeout(() => { flushStoreSave(store); }, SAVE_DEBOUNCE_MS);
}

export function flushStoreSave(store) {
  if (store.saveTimer) { clearTimeout(store.saveTimer); store.saveTimer = null; }
  store.doc.project.updated_at = new Date().toISOString();
  const dirty = store.dirtyRoomIds.size > 0 ? new Set(store.dirtyRoomIds) : null;
  store.dirtyRoomIds.clear();

  if (store.idb.supported) {
    scheduleLsMirror(store);
  } else if (typeof localStorage !== 'undefined') {
    try {
      const compact = JSON.stringify(stripDerivedDoc(store.doc));
      if (compact.length < LS_MIRROR_MAX_BYTES) localStorage.setItem(STORAGE_KEY, compact);
    } catch (err) {
      store.saveStatus = { state: 'error', savedAt: store.saveStatus.savedAt, latencyMs: 0, engine: 'localStorage', error: String(err.message || err) };
      store.emit('storage_error');
      return Promise.resolve({ ok: false, error: store.saveStatus.error });
    }
  }

  if (!store.idb.supported) {
    store.saveStatus = { state: 'saved', savedAt: store.doc.project.updated_at, latencyMs: 0, engine: 'localStorage', error: null };
    return Promise.resolve({ ok: true, latencyMs: 0 });
  }

  return persistStoreToIdb(store, dirty)
    .then((res) => { store.emit('saved'); return res; })
    .catch((err) => {
      store.saveStatus = { state: 'error', savedAt: store.saveStatus.savedAt, latencyMs: 0, engine: 'indexeddb', error: String(err.message || err) };
      store.emit('storage_error');
      return { ok: false, error: store.saveStatus.error };
    });
}
