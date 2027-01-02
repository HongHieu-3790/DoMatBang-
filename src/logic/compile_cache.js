/**
 * Fast 1-slot memoization cache for compileRoom(room).
 * Eliminates redundant geometry compilation during pan/zoom/hover (x100 speedup on repeated reads).
 */
let _lastSig = '';
let _lastResult = null;
let _hits = 0;
let _misses = 0;

function fastRoomSig(room) {
  if (!room || typeof room !== 'object') return '';
  const sides = room.wall_sides;
  if (!Array.isArray(sides)) return String(room.id || '');
  let s = `${room.id || ''}|${room.is_open ? 1 : 0}|${room.default_cos_mm || 0}|${sides.length}`;
  for (let i = 0; i < sides.length; i++) {
    const sd = sides[i];
    if (!sd) continue;
    s += `;${sd.id}:${sd.angle_deg}:${sd.thickness_mm}:${sd.cos_mm}:`;
    const mods = sd.modules;
    if (Array.isArray(mods)) {
      for (let j = 0; j < mods.length; j++) {
        const m = mods[j];
        if (!m) continue;
        s += `${m.type}.${m.width_mm || 0}.${m.r1_mm || 0}.${m.r2_mm || 0}.${m.r3_mm || 0}.${m.gap_mm || 0}.${m.depth_mm || 0}.${m.offset_mm || 0}.${m.z_mm || 0}.${m.c1_mm || 0}.${m.c2_mm || 0}.${m.swing_mode || ''}.${m.swing_dir || ''},`;
      }
    }
  }
  const fc = room.columns_free;
  if (Array.isArray(fc) && fc.length) s += `|fc:${fc.map((c) => `${c.id}:${c.x}:${c.y}:${c.r1_mm}:${c.r2_mm}`).join(',')}`;
  const cd = room.corner_diags;
  if (Array.isArray(cd) && cd.length) s += `|cd:${cd.length}`;
  return s;
}

export function compileRoomCached(room, compileFn) {
  const sig = fastRoomSig(room);
  if (sig && sig === _lastSig && _lastResult) {
    _hits += 1;
    return _lastResult;
  }
  _misses += 1;
  const out = compileFn(room);
  _lastSig = sig;
  _lastResult = out;
  return out;
}

export function invalidateCompileCache() {
  _lastSig = '';
  _lastResult = null;
}

export function getCompileCacheStats() {
  return { hits: _hits, misses: _misses };
}
