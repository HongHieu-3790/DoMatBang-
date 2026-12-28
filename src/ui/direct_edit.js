import { sideRealLen } from '../logic/compiler.js';
import { getSocketHeights, resolveMepSpan } from './canvas_mep.js';

/** @param {any} room @param {any} hit */
export function buildMultiEditSpec(room, hit) {
  if (!room || !hit) return null;
  if (hit.kind === 'total_diff') {
    const side = room.wall_sides.find((s) => s.id === hit.sideId);
    if (!side) return null;
    const sum = sideRealLen(side);
    return {
      kind: 'total_diff', sideId: side.id,
      title: `Đối chiếu tổng cạnh ${side.name} (mm)`,
      compareTotalMm: sum,
      fields: [{ key: 'target_total_mm', label: 'Tổng thực đo (mm)', value: side.target_total_mm || sum, min: 0, max: 30000, presetKey: 'width_mm', highlightKey: `total:${side.id}:target_total_mm` }]
    };
  }
  if (hit.kind === 'door') {
    const side = room.wall_sides.find((s) => s.id === hit.sideId);
    const mod = side?.modules.find((m) => m.id === hit.modId);
    if (!mod) return null;
    const sw = ['left', 'right', 'double'].includes(mod.swing_mode) ? mod.swing_mode : 'left';
    const sd = mod.swing_dir === 'out' ? 'out' : 'in';
    return {
      kind: 'mod_multi', sideId: side.id, modId: mod.id,
      title: `Cạnh ${side.name} • Cửa đi (mm)`,
      initialFocusField: hit.initialFocusField || 'width_mm',
      swingControl: {
        value: sw,
        dirValue: sd,
        options: [
          { value: 'left', label: '◀ Cửa trái' },
          { value: 'right', label: 'Cửa phải ▶' },
          { value: 'double', label: '◀▶ Cửa đôi' }
        ],
        dirOptions: [
          { value: 'in', label: '↙ Mở vào' },
          { value: 'out', label: '↗ Mở ra' }
        ]
      },
      fields: [
        { key: 'width_mm', label: 'Rộng (mm)', value: mod.width_mm, min: 400, max: 4000, presetKey: sw === 'double' ? 'door_dw' : 'door_w', highlightKey: `door:${mod.id}:width_mm` },
        { key: 'c1_mm', label: 'Cao C (mm)', value: mod.c1_mm || 2200, min: 1500, max: side.cos_mm || 3500, presetKey: 'door_h', highlightKey: `door:${mod.id}:c1_mm` }
      ]
    };
  }
  if (hit.kind === 'window') {
    const side = room.wall_sides.find((s) => s.id === hit.sideId);
    const mod = side?.modules.find((m) => m.id === hit.modId);
    if (!mod) return null;
    return {
      kind: 'mod_multi', sideId: side.id, modId: mod.id,
      title: `Cạnh ${side.name} • Cửa sổ (mm)`,
      initialFocusField: hit.initialFocusField || 'width_mm',
      fields: [
        { key: 'width_mm', label: 'Rộng', value: mod.width_mm, min: 300, max: 6000, presetKey: 'win_w', highlightKey: `window:${mod.id}:width_mm` },
        { key: 'c1_mm', label: 'Bệ C1', value: mod.c1_mm || 900, min: 0, max: 2500, presetKey: 'win_c1', highlightKey: `window:${mod.id}:c1_mm` },
        { key: 'c2_mm', label: 'Cao C2', value: mod.c2_mm || 1400, min: 300, max: 3000, presetKey: 'win_c2', highlightKey: `window:${mod.id}:c2_mm` }
      ]
    };
  }
  if (hit.kind === 'overlay') {
    const side = room.wall_sides.find((s) => s.id === hit.sideId);
    const mod = side?.modules.find((m) => m.id === hit.modId);
    if (!mod) return null;
    if (mod.type === 'socket' || mod.type === 'switch' || mod.type === 'plumbing' || mod.type === 'ac_unit') {
      const label = mod.type === 'socket' ? 'Ổ cắm' : mod.type === 'switch' ? 'Công tắc' : mod.type === 'plumbing' ? 'Ống nước' : 'Điều hòa';
      const offKey = mod.type === 'ac_unit' ? 'r1_mm' : 'offset_mm';
      const dir = mod.anchor === 'right' ? 'right' : 'left';
      const hRef = mod.ref_mode === 'left' ? 'left' : mod.ref_mode === 'right' ? 'right' : mod.ref_mode === 'edge' ? dir : 'center';
      const normV = (v) => (v === 'bottom' || v === 'edge' ? 'bottom' : v === 'top' ? 'top' : 'center');
      const maxH = side.cos_mm || 3500;
      const fields = [
        {
          key: offKey, label: dir === 'right' ? 'Cách tường phải' : 'Cách tường trái', value: Number(mod[offKey]) || 0,
          min: 0, max: resolveMepSpan(side, null, mod).len, presetKey: 'step_w', highlightKey: `${mod.type}:${mod.id}:offset_mm`,
          refToggle: { axis: 'horiz', mode: hRef, anchor: dir }
        }
      ];
      if (mod.type === 'socket') {
        for (const h of getSocketHeights(mod)) {
          fields.push({
            key: h.key, label: `C${h.idx} (ổ ${h.idx})`, value: h.mm, min: 0, max: maxH,
            presetKey: 'win_c1', highlightKey: `socket:${mod.id}:${h.key}`,
            refToggle: { axis: 'vert', key: h.refKey, mode: normV(h.refMode) }
          });
        }
      } else {
        fields.push({
          key: 'z_mm', label: 'Cao độ', value: Number(mod.z_mm) || 400, min: 0, max: maxH,
          presetKey: 'win_c1', highlightKey: `${mod.type}:${mod.id}:z_mm`,
          refToggle: { axis: 'vert', key: 'z_ref_mode', mode: normV(mod.z_ref_mode) }
        });
      }
      return {
        kind: 'mod_multi', sideId: side.id, modId: mod.id, openAsSheet: true,
        initialFocusField: hit.initialFocusField || offKey,
        title: `Cạnh ${side.name} • ${label} (chạm ký tự đổi chuẩn đo)`, fields
      };
    }
    if (mod.type === 'beam') {
      return {
        kind: 'mod_multi', sideId: side.id, modId: mod.id,
        initialFocusField: hit.initialFocusField || 'width_mm',
        title: `Cạnh ${side.name} • Dầm trần (mm)`,
        fields: [
          { key: 'width_mm', label: 'Độ rộng (mm)', value: mod.width_mm || 220, min: 50, max: 1200, presetKey: 'beam_w', highlightKey: `beam:${mod.id}:width_mm` },
          { key: 'bottom_height_mm', label: 'Đáy dầm (mm)', value: mod.bottom_height_mm || 2400, min: 1500, max: Math.max(1500, (side.cos_mm || 2800) - 1), presetKey: 'beam_h', highlightKey: `beam:${mod.id}:bottom_height_mm` }
        ]
      };
    }
    if (mod.type === 'curtain_box') {
      const idx = room.wall_sides.findIndex((s) => s.id === side.id);
      const n = room.wall_sides.length;
      const adj = room.wall_sides[(idx + 1) % n];
      const usableSpan = Number.isFinite(Number(hit.curtainSpanMm)) ? Math.max(0, Number(hit.curtainSpanMm)) : (adj ? sideRealLen(adj) : 0);
      const curW = Math.max(50, Number(mod.width_mm) || 200);
      const rem = Math.max(0, usableSpan - curW);
      return {
        kind: 'mod_multi', sideId: side.id, modId: mod.id,
        initialFocusField: hit.initialFocusField || 'width_mm',
        title: `Cạnh ${side.name} • Hốc rèm (mm)`,
        note: adj ? `Kề ${adj.name}: Còn ${rem} mm (trừ rèm ${curW} mm)` : '',
        fields: [
          { key: 'width_mm', label: 'Rộng rèm X', value: curW, min: 50, max: Math.max(50, Math.min(800, usableSpan - 50)), presetKey: 'curtain_w', highlightKey: `curtain:${mod.id}:width_mm`, curtainSpanMm: usableSpan },
          { key: 'net_clear_mm', label: 'Khoảng còn lại', value: rem, min: 50, max: Math.max(50, usableSpan - 50), presetKey: 'width_mm', highlightKey: `curtain:${mod.id}:net_clear_mm`, curtainSpanMm: usableSpan },
          { key: 'depth_mm', label: 'Sâu hốc', value: mod.depth_mm || 150, min: 50, max: 500, presetKey: 'step_d', highlightKey: `curtain:${mod.id}:depth_mm` }
        ]
      };
    }
  }
  if (hit.kind === 'column') {
    const fc = (room.columns_free || []).find((c) => c.id === hit.id);
    if (fc) {
      return {
        kind: 'col_free', colId: fc.id,
        title: `Cột ${fc.kind === 'corner' ? 'góc' : 'giữa'} (mm)`,
        fields: [
          { key: 'r1_mm', label: 'R1 (mm)', value: fc.r1_mm || 220, min: 100, max: 1200, presetKey: 'r1_mm', highlightKey: `col:${fc.id}:r1_mm` },
          { key: 'r2_mm', label: 'R2 (mm)', value: fc.r2_mm || 220, min: 100, max: 1200, presetKey: 'r2_mm', highlightKey: `col:${fc.id}:r2_mm` }
        ]
      };
    }
    for (const s of room.wall_sides) {
      const m = s.modules.find((x) => x.id === hit.id);
      if (m) {
        return {
          kind: 'mod_multi', sideId: s.id, modId: m.id,
          title: `Cạnh ${s.name} • Cột liền tường (mm)`,
          fields: [
            { key: 'r1_mm', label: 'Rộng R1', value: m.r1_mm || 220, min: 100, max: 1200, presetKey: 'r1_mm', highlightKey: `col_single:${m.id}:r1_mm` },
            { key: 'r2_mm', label: 'Lồi R2', value: m.r2_mm || 220, min: 100, max: 1200, presetKey: 'r2_mm', highlightKey: `col_single:${m.id}:r2_mm` }
          ]
        };
      }
    }
  }
  return null;
}

/** @param {any} room @param {any} spec @param {Record<string, number>} values */
export function applyMultiEditValues(room, spec, values) {
  if (!room || !spec) return false;
  if (spec.kind === 'total_diff') {
    const side = room.wall_sides.find((s) => s.id === spec.sideId);
    if (!side) return false;
    side.target_total_mm = Math.max(0, Number(values.target_total_mm) || 0);
    return true;
  }
  if (spec.kind === 'col_free') {
    const fc = (room.columns_free || []).find((c) => c.id === spec.colId);
    if (!fc) return false;
    if (values.r1_mm !== undefined) fc.r1_mm = values.r1_mm;
    if (values.r2_mm !== undefined) fc.r2_mm = values.r2_mm;
    return true;
  }
  if (spec.kind === 'mod_multi') {
    const side = room.wall_sides.find((s) => s.id === spec.sideId);
    const mod = side?.modules.find((m) => m.id === spec.modId);
    if (!mod) return false;
    for (const [k, v] of Object.entries(values)) {
      if (k === 'anchor' && (v === 'left' || v === 'right') && mod.anchor !== v) {
        const offKey = mod.type === 'ac_unit' ? 'r1_mm' : 'offset_mm';
        const hasExplicitOff = Object.prototype.hasOwnProperty.call(values, offKey);
        if (!hasExplicitOff && (mod.type === 'socket' || mod.type === 'switch' || mod.type === 'plumbing' || mod.type === 'ac_unit')) {
          const sLen = resolveMepSpan(side, null, mod).len;
          const curOff = Math.max(0, Math.min(sLen, Number(mod[offKey]) || 0));
          mod[offKey] = Math.round(Math.max(0, sLen - curOff));
        }
        mod.anchor = v;
        continue;
      }
      const mVal = /^extra_(\d+)$/.exec(k);
      const mRef = /^extra_(\d+)_ref$/.exec(k);
      if (mVal) {
        mod.extra_c = Array.isArray(mod.extra_c) ? mod.extra_c : [];
        const i = Number(mVal[1]);
        mod.extra_c[i] = { ...(mod.extra_c[i] || { ref_mode: 'center' }), mm: Number(v) || 0 };
      } else if (mRef) {
        mod.extra_c = Array.isArray(mod.extra_c) ? mod.extra_c : [];
        const i = Number(mRef[1]);
        mod.extra_c[i] = { ...(mod.extra_c[i] || { mm: 0 }), ref_mode: v };
      } else {
        mod[k] = v;
      }
    }
    return true;
  }
  return false;
}
