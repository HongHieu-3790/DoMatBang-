export const CAD_DIM_TOKENS = {
  ext_origin_gap_px: 5,
  ext_overshoot_px: 6,
  tier1_detail_px: 48,
  tier2_overall_px: 96,
  single_tier_px: 50,
  text_baseline_gap_px: 8,
  tick_len_px: 12,
  tick_width_px: 1.9,
  min_inline_px: 46,
  min_hit_half_px: 26
};

export function getCadStyle(isMobile = false) {
  if (isMobile) {
    return {
      tier1Font: '800 18px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
      tier2Font: '800 19px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
      crossDimFont: '800 16px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
      openingFont: '800 14px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
      cosFont: '800 15px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
      tier1Px: 50,
      tier2Px: 100,
      singlePx: 52,
      baselineGap: 9,
      tickLen: 12
    };
  }
  return {
    tier1Font: '800 17px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
    tier2Font: '800 18px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
    crossDimFont: '800 15px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
    openingFont: '800 14px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
    cosFont: '800 15px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
    tier1Px: 48,
    tier2Px: 96,
    singlePx: 50,
    baselineGap: 8,
    tickLen: 12
  };
}

/** @param {number} angleDeg */
export function computeCadTextRotation(angleDeg) {
  const a = ((Number(angleDeg) || 0) % 360 + 360) % 360;
  if (Math.abs(a - 0) < 1 || Math.abs(a - 180) < 1 || Math.abs(a - 360) < 1) return 0;
  if (Math.abs(a - 90) < 1 || Math.abs(a - 270) < 1) return -Math.PI / 2;
  const eff = a > 90 && a <= 270 ? a - 180 : a;
  return (eff * Math.PI) / 180;
}

/**
 * Generates TCVN / AutoCAD Architectural Dimensioning items in screen coordinates.
 * @param {{ dimChains: Array<any> }} topology
 * @param {(wx: number, wy: number) => [number, number]} w2s
 * @param {number} camScale
 * @param {{ activeModId?: string, errorSides?: Set<string>, isMobile?: boolean }} opts
 */
export function buildCadDimensions(topology, w2s, camScale = 0.1, opts = {}) {
  const items = [];
  const extLines = [];
  const T = CAD_DIM_TOKENS;
  const st = getCadStyle(Boolean(opts.isMobile));
  const errSides = opts.errorSides || new Set();

  const chains = topology?.dimChains || [];
  let minSx = Infinity, maxSx = -Infinity, minSy = Infinity, maxSy = -Infinity;
  for (const chain of chains) {
    const [a1, a2] = w2s(chain.start_pt[0], chain.start_pt[1]);
    const [b1, b2] = w2s(chain.start_pt[0] + chain.dir[0] * chain.total_mm, chain.start_pt[1] + chain.dir[1] * chain.total_mm);
    minSx = Math.min(minSx, a1, b1); maxSx = Math.max(maxSx, a1, b1);
    minSy = Math.min(minSy, a2, b2); maxSy = Math.max(maxSy, a2, b2);
  }
  const hasBbox = Number.isFinite(minSx) && Number.isFinite(maxSx) && Number.isFinite(minSy) && Number.isFinite(maxSy);

  for (const chain of chains) {
    const outNx = chain.outward_normal[0];
    const outNy = chain.outward_normal[1];
    const basePx = chain.base_thickness_mm * camScale;
    const isErr = errSides.has(chain.side_name) || (chain.target_total_mm > 0 && chain.total_mm !== chain.target_total_mm);
    const rotRad = computeCadTextRotation(chain.angle_deg);

    const pushDim = (id, tier, startMm, endMm, lenMm, tierOffsetPx, text, staggerPx, editableRef) => {
      const wp1x = chain.start_pt[0] + chain.dir[0] * startMm;
      const wp1y = chain.start_pt[1] + chain.dir[1] * startMm;
      const wp2x = chain.start_pt[0] + chain.dir[0] * endMm;
      const wp2y = chain.start_pt[1] + chain.dir[1] * endMm;
      const [s1x, s1y] = w2s(wp1x, wp1y);
      const [s2x, s2y] = w2s(wp2x, wp2y);

      const dOff = basePx + tierOffsetPx;
      const eStart = basePx + T.ext_origin_gap_px;
      let p1 = { x: s1x + outNx * dOff, y: s1y + outNy * dOff };
      let p2 = { x: s2x + outNx * dOff, y: s2y + outNy * dOff };
      let e1x = p1.x + outNx * T.ext_overshoot_px, e1y = p1.y + outNy * T.ext_overshoot_px;
      let e2x = p2.x + outNx * T.ext_overshoot_px, e2y = p2.y + outNy * T.ext_overshoot_px;
      if (hasBbox) {
        if (outNy < -0.9 && Math.abs(Math.min(s1y, s2y) - minSy) <= 4) {
          const gy = minSy - dOff;
          p1 = { x: s1x, y: gy }; p2 = { x: s2x, y: gy };
          e1x = s1x; e1y = gy - T.ext_overshoot_px; e2x = s2x; e2y = gy - T.ext_overshoot_px;
        } else if (outNy > 0.9 && Math.abs(Math.max(s1y, s2y) - maxSy) <= 4) {
          const gy = maxSy + dOff;
          p1 = { x: s1x, y: gy }; p2 = { x: s2x, y: gy };
          e1x = s1x; e1y = gy + T.ext_overshoot_px; e2x = s2x; e2y = gy + T.ext_overshoot_px;
        } else if (outNx < -0.9 && Math.abs(Math.min(s1x, s2x) - minSx) <= 4) {
          const gx = minSx - dOff;
          p1 = { x: gx, y: s1y }; p2 = { x: gx, y: s2y };
          e1x = gx - T.ext_overshoot_px; e1y = s1y; e2x = gx - T.ext_overshoot_px; e2y = s2y;
        } else if (outNx > 0.9 && Math.abs(Math.max(s1x, s2x) - maxSx) <= 4) {
          const gx = maxSx + dOff;
          p1 = { x: gx, y: s1y }; p2 = { x: gx, y: s2y };
          e1x = gx + T.ext_overshoot_px; e1y = s1y; e2x = gx + T.ext_overshoot_px; e2y = s2y;
        } else if (Math.abs(outNx) > 0.9 || Math.abs(outNy) > 0.9) {
          const localOff = basePx + Math.min(tierOffsetPx, 24);
          p1 = { x: s1x + outNx * localOff, y: s1y + outNy * localOff };
          p2 = { x: s2x + outNx * localOff, y: s2y + outNy * localOff };
          e1x = p1.x + outNx * T.ext_overshoot_px; e1y = p1.y + outNy * T.ext_overshoot_px;
          e2x = p2.x + outNx * T.ext_overshoot_px; e2y = p2.y + outNy * T.ext_overshoot_px;
        }
      }
      extLines.push(
        { x1: s1x + outNx * eStart, y1: s1y + outNy * eStart, x2: e1x, y2: e1y },
        { x1: s2x + outNx * eStart, y1: s2y + outNy * eStart, x2: e2x, y2: e2y }
      );

      const mx = (p1.x + p2.x) / 2;
      const my = (p1.y + p2.y) / 2;
      const tx = mx + outNx * staggerPx;
      const ty = my + outNy * staggerPx;
      const estW = Math.max(44, text.length * 10.6 + 14);
      const estH = 22;
      const isVertical = Math.abs(Math.abs(rotRad) - Math.PI / 2) < 0.05;
      const bw = isVertical ? estH : estW;
      const bh = isVertical ? estW : estH;
      const hKey = editableRef?.kind === 'total_diff'
        ? `total:${chain.side_id}:target_total_mm`
        : editableRef?.kind === 'col_free'
          ? `col:${editableRef.colId}:${editableRef.field}`
          : (editableRef?.modId ? `${editableRef.type}:${editableRef.modId}:${editableRef.field}` : '');

      items.push({
        id, tier, side_name: chain.side_name, side_id: chain.side_id, p1, p2, text,
        font: tier === 2 ? st.tier2Font : st.tier1Font,
        tick_len: st.tickLen,
        highlight_key: hKey,
        text_pos: { x: tx, y: ty },
        rotation_rad: rotRad,
        stagger_offset_px: staggerPx,
        is_error: isErr,
        is_active: Boolean(editableRef?.modId && editableRef.modId === opts.activeModId),
        label_rect: { x: tx - bw / 2, y: ty - bh / 2, w: bw, h: bh },
        hit_box_screen: {
          cx: tx, cy: ty,
          half_w: Math.max(T.min_hit_half_px, bw / 2 + 6),
          half_h: Math.max(T.min_hit_half_px, bh / 2 + 6)
        },
        world_mid: { x: (wp1x + wp2x) / 2, y: (wp1y + wp2y) / 2 },
        editable_ref: editableRef
      });
    };

    const hasMulti = Boolean(chain.has_sub_segments || (chain.segments?.length || 0) > 1);
    if (!hasMulti) {
      const ref = chain.segments[0]?.editable_ref || null;
      const diffTxt = chain.target_total_mm > 0 && chain.total_mm !== chain.target_total_mm ? ` (Δ${chain.total_mm - chain.target_total_mm > 0 ? '+' : ''}${chain.total_mm - chain.target_total_mm})` : '';
      pushDim(`DIM_${chain.side_name}_OV`, 2, 0, chain.total_mm, chain.total_mm, st.singlePx, `${chain.side_name}: ${chain.total_mm}${diffTxt}`, 0, { kind: 'total_diff', sideId: chain.side_id, sideName: chain.side_name, totalMm: chain.total_mm, targetMm: chain.target_total_mm, modId: ref?.modId });
    } else {
      for (const seg of chain.segments) {
        pushDim(`DIM_${chain.side_name}_${seg.id}`, 1, seg.start_mm, seg.end_mm, seg.len_mm, st.tier1Px, `${seg.len_mm}`, 0, seg.editable_ref);
      }
      const diffTxt = chain.target_total_mm > 0 && chain.total_mm !== chain.target_total_mm ? ` (Δ${chain.total_mm - chain.target_total_mm > 0 ? '+' : ''}${chain.total_mm - chain.target_total_mm})` : '';
      pushDim(`DIM_${chain.side_name}_OV`, 2, 0, chain.total_mm, chain.total_mm, st.tier2Px, `${chain.side_name}: ${chain.total_mm}${diffTxt}`, 0, { kind: 'total_diff', sideId: chain.side_id, sideName: chain.side_name, totalMm: chain.total_mm, targetMm: chain.target_total_mm });
    }
  }

  return { items, extLines };
}

/** @param {Array<{ label_rect: { x: number, y: number, w: number, h: number } }>} items */
export function countDimLabelOverlaps(items) {
  let count = 0;
  for (let i = 0; i < items.length; i++) {
    const a = items[i].label_rect;
    for (let j = i + 1; j < items.length; j++) {
      const b = items[j].label_rect;
      const ix = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
      const iy = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
      if (ix * iy > 0.5) count++;
    }
  }
  return count;
}
