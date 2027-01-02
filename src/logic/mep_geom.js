import { MEP_TYPES, getModuleSpanMm, expandModuleToPrimitives } from './module_registry.js';

export { MEP_TYPES };

export function getWallSpansForMep(side) {
  const spans = [];
  let cursor = 0;
  let spanStart = 0;
  for (const rawMod of side?.modules || []) {
    for (const m of expandModuleToPrimitives(rawMod, side.cos_mm)) {
      const len = getModuleSpanMm(m);
      if (len <= 0) continue;
      if (m.type === 'door') {
        if (cursor > spanStart) spans.push({ start: spanStart, end: cursor, len: cursor - spanStart });
        cursor += len;
        spanStart = cursor;
      } else {
        cursor += len;
      }
    }
  }
  if (cursor > spanStart) spans.push({ start: spanStart, end: cursor, len: cursor - spanStart });
  if (!spans.length && cursor > 0) spans.push({ start: 0, end: cursor, len: cursor });
  return spans;
}

export function resolveMepSpan(side, seg, mod) {
  const fullLen = seg ? seg.len : (side?.modules || []).reduce((a, m) => a + getModuleSpanMm(m), 0);
  if (mod?.span_idx === undefined || mod?.span_idx === null) {
    return { start: 0, end: fullLen, len: fullLen, idx: 0 };
  }
  const spans = getWallSpansForMep(side);
  if (!spans.length) return { start: 0, end: fullLen, len: fullLen, idx: 0 };
  const idx = Math.max(0, Math.min(spans.length - 1, Number(mod.span_idx) || 0));
  return { ...spans[idx], idx };
}

export function resolveMepWorldPos(seg, mod, side = null) {
  const span = side ? resolveMepSpan(side, seg, mod) : { start: 0, end: seg.len, len: seg.len };
  const rawOff = Math.max(0, Number(mod.offset_mm ?? mod.r1_mm) || 0);
  const clamped = Math.min(span.len, rawOff);
  const dist = mod.anchor === 'right'
    ? Math.max(span.start, span.end - clamped)
    : Math.min(span.end, span.start + clamped);
  return {
    wx: seg.sx + seg.vx * dist,
    wy: seg.sy + seg.vy * dist,
    distMm: Math.round(dist)
  };
}

export function mepHorizSymbol(mod) {
  const ref = mod.ref_mode === 'left' ? '|→' : mod.ref_mode === 'right' ? '←|' : mod.ref_mode === 'edge' ? (mod.anchor === 'right' ? '←|' : '|→') : '(·)';
  const dir = mod.anchor === 'right' ? '→' : '←';
  return `${ref}${dir}`;
}

export function mepVertSymbol(mode) {
  if (mode === 'bottom' || mode === 'edge') return '⊥';
  if (mode === 'top') return '⊤';
  return '(·)';
}

export function getSocketHeights(mod) {
  const baseMode = mod.z_ref_mode || 'center';
  const list = [{
    idx: 1, key: 'c1_mm', refKey: 'c1_ref_mode',
    mm: Math.round(Number(mod.c1_mm ?? mod.z_mm) || 0),
    refMode: mod.c1_ref_mode || baseMode
  }];
  const cCount = Number(mod.c_count) || 1;
  if (cCount >= 2 || Number(mod.c2_mm) > 0) {
    list.push({ idx: 2, key: 'c2_mm', refKey: 'c2_ref_mode', mm: Math.round(Number(mod.c2_mm) || 0), refMode: mod.c2_ref_mode || baseMode });
  }
  if (cCount >= 3 || Number(mod.c3_mm) > 0) {
    list.push({ idx: 3, key: 'c3_mm', refKey: 'c3_ref_mode', mm: Math.round(Number(mod.c3_mm) || 0), refMode: mod.c3_ref_mode || baseMode });
  }
  (mod.extra_c || []).forEach((it, i) => {
    list.push({ idx: 4 + i, key: `extra_${i}`, refKey: `extra_${i}_ref`, mm: Math.round(Number(it?.mm) || 0), refMode: it?.ref_mode || baseMode });
  });
  return list;
}

export function addSocketHeight(mod) {
  const cur = getSocketHeights(mod);
  const nextIdx = cur.length + 1;
  if (nextIdx === 2) { mod.c_count = Math.max(2, Number(mod.c_count) || 1); if (mod.c2_mm === undefined) mod.c2_mm = 0; }
  else if (nextIdx === 3) { mod.c_count = Math.max(3, Number(mod.c_count) || 1); if (mod.c3_mm === undefined) mod.c3_mm = 0; }
  else {
    mod.c_count = Math.max(3, Number(mod.c_count) || 3);
    mod.extra_c = Array.isArray(mod.extra_c) ? mod.extra_c : [];
    mod.extra_c.push({ mm: 0, ref_mode: 'center' });
  }
  return nextIdx;
}

export function removeSocketHeight(mod, key) {
  if (!mod || key === 'c1_mm' || key === 'z_mm') return false;
  const cur = getSocketHeights(mod);
  if (cur.length <= 1) return false;
  const remaining = cur.filter((h) => h.key !== key);
  if (remaining.length === cur.length) return false;
  mod.c1_mm = remaining[0].mm;
  mod.c1_ref_mode = remaining[0].refMode;
  if (remaining.length >= 2) { mod.c2_mm = remaining[1].mm; mod.c2_ref_mode = remaining[1].refMode; }
  else { delete mod.c2_mm; delete mod.c2_ref_mode; }
  if (remaining.length >= 3) { mod.c3_mm = remaining[2].mm; mod.c3_ref_mode = remaining[2].refMode; }
  else { delete mod.c3_mm; delete mod.c3_ref_mode; }
  const extras = remaining.slice(3).map((h) => ({ mm: h.mm, ref_mode: h.refMode }));
  if (extras.length) mod.extra_c = extras;
  else delete mod.extra_c;
  mod.c_count = Math.min(3, remaining.length);
  return true;
}

export function placeMepOnSide(room, hit, createModule, sideSegments = []) {
  const side = room.wall_sides.find((s) => s.id === hit.sideId);
  if (!side) return null;
  const seg = sideSegments.find((s) => s.id === side.id);
  const added = createModule(hit.armedTool, room.default_cos_mm || side.cos_mm);
  const allIds = new Set(room.wall_sides.flatMap((s) => (s.modules || []).map((m) => m.id)));
  if (!added.id || allIds.has(added.id)) {
    added.id = `E${Date.now().toString(36)}${Math.floor(Math.random() * 999)}`;
  }
  added.ref_mode = added.ref_mode || 'center';
  added.z_ref_mode = added.z_ref_mode || 'center';
  added.anchor = added.anchor || 'left';
  if (seg && Array.isArray(hit.worldPt)) {
    const dx = hit.worldPt[0] - seg.sx;
    const dy = hit.worldPt[1] - seg.sy;
    const proj = Math.max(0, Math.min(seg.len, dx * seg.vx + dy * seg.vy));
    const spans = getWallSpansForMep(side);
    if (spans.length > 1) {
      let bestIdx = 0;
      let bestDist = Infinity;
      spans.forEach((sp, i) => {
        const d = proj < sp.start ? sp.start - proj : proj > sp.end ? proj - sp.end : 0;
        if (d < bestDist) { bestDist = d; bestIdx = i; }
      });
      const sp = spans[bestIdx];
      added.span_idx = bestIdx;
      const local = Math.max(50, Math.min(Math.max(50, sp.len - 50), proj - sp.start));
      const snapped = Math.round(local / 10) * 10;
      if (added.type === 'ac_unit') added.r1_mm = snapped;
      else added.offset_mm = snapped;
    } else {
      const snapped = Math.round(Math.max(50, Math.min(Math.max(50, seg.len - 50), proj)) / 10) * 10;
      if (added.type === 'ac_unit') added.r1_mm = snapped;
      else added.offset_mm = snapped;
    }
  }
  side.modules.push(added);
  return { side, added };
}

export function placeMepOnElevation(room, { sideId, armedTool, uMm, zMm }, createModule) {
  const side = room?.wall_sides?.find((s) => s.id === sideId);
  if (!side || !MEP_TYPES.has(armedTool)) return null;
  const L = (side.modules || []).reduce((a, m) => a + getModuleSpanMm(m), 0);
  const H = Math.max(1500, Number(side.cos_mm) || Number(room.default_cos_mm) || 2800);
  const added = createModule(armedTool, H);
  const allIds = new Set(room.wall_sides.flatMap((s) => (s.modules || []).map((m) => m.id)));
  if (!added.id || allIds.has(added.id)) {
    added.id = `E${Date.now().toString(36)}${Math.floor(Math.random() * 999)}`;
  }
  added.ref_mode = added.ref_mode || 'center';
  added.z_ref_mode = added.z_ref_mode || 'center';
  added.anchor = added.anchor || 'left';

  const proj = Math.max(0, Math.min(L, Number(uMm) || 0));
  const spans = getWallSpansForMep(side);
  let snapped;
  if (spans.length > 1) {
    let bestIdx = 0;
    let bestDist = Infinity;
    spans.forEach((sp, i) => {
      const d = proj < sp.start ? sp.start - proj : proj > sp.end ? proj - sp.end : 0;
      if (d < bestDist) { bestDist = d; bestIdx = i; }
    });
    const sp = spans[bestIdx];
    added.span_idx = bestIdx;
    const local = Math.max(0, Math.min(sp.len, proj - sp.start));
    snapped = Math.round(local / 10) * 10;
  } else {
    snapped = Math.round(proj / 10) * 10;
  }
  if (added.type === 'ac_unit') added.r1_mm = snapped;
  else added.offset_mm = snapped;

  const zSnap = Math.round(Math.max(0, Math.min(H, Number(zMm) || 0)) / 10) * 10;
  added.z_mm = zSnap;
  if (added.type === 'socket') added.c1_mm = zSnap;

  side.modules.push(added);
  return { side, added };
}

export function updateMepPosOnElevation(side, mod, uMm, zMm, heightKey = null, defaultCos = 2800) {
  if (!side || !mod || !MEP_TYPES.has(mod.type)) return false;
  const L = (side.modules || []).reduce((a, m) => a + getModuleSpanMm(m), 0);
  const H = Math.max(1500, Number(side.cos_mm) || defaultCos);
  const span = resolveMepSpan(side, { len: L }, mod);
  const u = Math.max(span.start, Math.min(span.end, Number(uMm) || 0));
  const rawOff = mod.anchor === 'right' ? (span.end - u) : (u - span.start);
  const offSnap = Math.max(0, Math.min(span.len, Math.round(rawOff / 10) * 10));
  if (mod.type === 'ac_unit') mod.r1_mm = offSnap;
  else mod.offset_mm = offSnap;

  const zSnap = Math.round(Math.max(0, Math.min(H, Number(zMm) || 0)) / 10) * 10;
  if (mod.type === 'socket') {
    if (!heightKey || heightKey === 'c1_mm') {
      mod.c1_mm = zSnap;
      mod.z_mm = zSnap;
    } else if (heightKey === 'c2_mm' || heightKey === 'c3_mm') {
      mod[heightKey] = zSnap;
    } else {
      const mExtra = /^extra_(\d+)$/.exec(heightKey);
      if (mExtra) {
        const idx = Number(mExtra[1]);
        mod.extra_c = Array.isArray(mod.extra_c) ? mod.extra_c : [];
        mod.extra_c[idx] = { ...(mod.extra_c[idx] || { ref_mode: 'center' }), mm: zSnap };
      } else {
        mod.c1_mm = zSnap;
        mod.z_mm = zSnap;
      }
    }
  } else {
    mod.z_mm = zSnap;
  }
  return true;
}
