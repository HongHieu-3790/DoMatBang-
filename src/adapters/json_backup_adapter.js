import { APP_VERSION } from '../version.js';

function fnv1aHex(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

export async function computeChecksum(text) {
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const data = new TextEncoder().encode(text);
      const hashBuf = await crypto.subtle.digest('SHA-256', data);
      return Array.from(new Uint8Array(hashBuf)).map((b) => b.toString(16).padStart(2, '0')).join('');
    }
  } catch (_) {}
  return `fnv1a_${fnv1aHex(text)}`;
}

/**
 * Wraps a full project doc with deterministic checksum verification while keeping
 * top-level Schema v1.1 keys intact for 100% SketchUp Plugin (.rbz) compatibility.
 */
export async function createSignedBackup(doc) {
  const clean = { ...doc };
  delete clean.backup_meta;
  const canonical = JSON.stringify(clean);
  const checksum = await computeChecksum(canonical);
  return {
    ...clean,
    backup_meta: {
      checksum,
      algo: checksum.startsWith('fnv1a_') ? 'FNV-1a' : 'SHA-256',
      app_version: APP_VERSION,
      room_count: Array.isArray(clean.rooms) ? clean.rooms.length : 1,
      exported_at: new Date().toISOString()
    }
  };
}

export async function verifyBackupChecksum(parsed) {
  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: { code: 'ERR_SCHEMA_INVALID', message: 'Dữ liệu JSON không hợp lệ' } };
  }
  const meta = parsed.backup_meta;
  if (!meta || !meta.checksum) {
    return { ok: true, verified: false, data: parsed };
  }
  const copy = { ...parsed };
  delete copy.backup_meta;
  const actual = await computeChecksum(JSON.stringify(copy));
  if (actual !== meta.checksum) {
    return {
      ok: false,
      verified: false,
      error: {
        code: 'ERR_CHECKSUM_MISMATCH',
        message: 'File sao lưu bị lỗi/hỏng dữ liệu trong quá trình truyền (sai mã kiểm tra checksum)'
      }
    };
  }
  return { ok: true, verified: true, data: copy };
}
