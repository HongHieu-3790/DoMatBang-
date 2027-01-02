import { compileRoom } from '../logic/compiler.js';
import { polygonBounds } from '../logic/geometry.js';
import { buildCadDimensions } from '../logic/cad_dim.js';
import { resolveCanvasLabels, countResolvedOverlaps } from '../logic/label_solver_2d.js';
import { buildDoorCadPrimitives } from '../logic/door_geom.js';
import { expandModuleToPrimitives, getModuleSpanMm, MEP_TYPES } from '../logic/module_registry.js';
import { resolveMepWorldPos } from '../logic/mep_geom.js';

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/**
 * Generates a crisp 1-page A4 architectural vector SVG directly from Headless mm geometry.
 * Automatically picks Landscape or Portrait A4 and solves all label collisions (0% overlap).
 */
export function buildPrintA4Svg(doc, room) {
  const res = compileRoom(room);
  const topo = res.topo;
  const pts = topo.poly.length ? topo.poly : res.poly;
  const b = polygonBounds(pts.length ? pts : [[0, 0], [3600, 4200]]);
  const landscape = b.w >= b.h;
  const W = landscape ? 1122 : 793;
  const H = landscape ? 793 : 1122;
  const headerH = 54;
  const footerH = 82;
  const pad = 128;

  const drawW = W - pad * 2;
  const drawH = H - headerH - footerH - pad * 2;
  const sc = Math.min(drawW / Math.max(800, b.w), drawH / Math.max(800, b.h));
  const ox = pad + (drawW - b.w * sc) / 2 - b.minX * sc;
  const oy = headerH + pad + (drawH - b.h * sc) / 2 - b.minY * sc;
  const w2s = (x, y) => [x * sc + ox, y * sc + oy];
  const polyStr = (arr) => arr.map(([x, y]) => { const [sx, sy] = w2s(x, y); return `${sx.toFixed(1)},${sy.toFixed(1)}`; }).join(' ');

  const shapes = [];
  if (topo.poly.length >= 3) {
    shapes.push(`<polygon points="${polyStr(topo.poly)}" fill="#f8fafc" stroke="none"/>`);
  }
  for (const wp of topo.wallPolygons) {
    shapes.push(`<polygon points="${polyStr(wp.points)}" fill="${wp.isStepped ? '#334155' : '#0f172a'}" stroke="#000000" stroke-width="1.2"/>`);
  }
  for (const cb of topo.columnBlocks) {
    shapes.push(`<polygon points="${polyStr(cb.points)}" fill="url(#a4Hatch)" stroke="#000000" stroke-width="1.4"/>`);
  }
  for (const fc of topo.freeColBlocks) {
    const [fx, fy] = w2s(fc.x, fc.y);
    const cw = Math.max(6, fc.r1_mm * sc), ch = Math.max(6, fc.r2_mm * sc);
    shapes.push(`<rect x="${(fx - cw / 2).toFixed(1)}" y="${(fy - ch / 2).toFixed(1)}" width="${cw.toFixed(1)}" height="${ch.toFixed(1)}" fill="url(#a4Hatch)" stroke="#000000" stroke-width="1.3"/>`);
  }
  for (const fw of room.free_walls || []) {
    const [x1, y1] = w2s(fw.x1, fw.y1);
    const [x2, y2] = w2s(fw.x2, fw.y2);
    shapes.push(`<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#0f172a" stroke-width="${Math.max(3, (fw.thickness_mm || 110) * sc).toFixed(1)}"/>`);
  }

  const labelItems = [];
  for (let i = 0; i < res.sideSegments.length; i++) {
    const seg = res.sideSegments[i];
    const side = room.wall_sides.find((s) => s.id === seg.id);
    if (!side) continue;
    const chain = topo.dimChains[i];
    const inNx = chain ? chain.inward_normal[0] : -seg.vy;
    const inNy = chain ? chain.inward_normal[1] : seg.vx;

    for (const m of side.modules) {
      if (m.type === 'curtain_box' || m.type === 'beam') {
        const bw = Math.max(8, (Number(m.width_mm) || 200) * sc);
        const [a1, a2] = w2s(seg.sx, seg.sy);
        const [b1, b2] = w2s(seg.ex, seg.ey);
        const stroke = m.type === 'beam' ? '#312e81' : '#065f46';
        const dash = m.type === 'beam' ? 'stroke-dasharray="6 3"' : 'stroke-dasharray="3 2"';
        shapes.push(`<polygon points="${a1.toFixed(1)},${a2.toFixed(1)} ${b1.toFixed(1)},${b2.toFixed(1)} ${(b1 + inNx * bw).toFixed(1)},${(b2 + inNy * bw).toFixed(1)} ${(a1 + inNx * bw).toFixed(1)},${(a2 + inNy * bw).toFixed(1)}" fill="none" stroke="${stroke}" stroke-width="1.2" ${dash}/>`);
      } else if (MEP_TYPES.has(m.type)) {
        const { wx, wy } = resolveMepWorldPos(seg, m, side);
        const [mx, my] = w2s(wx, wy);
        shapes.push(`<circle cx="${(mx + inNx * 10).toFixed(1)}" cy="${(my + inNy * 10).toFixed(1)}" r="4.5" fill="#ffffff" stroke="#5b21b6" stroke-width="1.3"/>`);
      }
    }

    let cursor = 0;
    for (const rawMod of side.modules) {
      for (const m of expandModuleToPrimitives(rawMod, side.cos_mm)) {
        const ml = getModuleSpanMm(m);
        if (ml <= 0) continue;
        const [a1, a2] = w2s(seg.sx + seg.vx * cursor, seg.sy + seg.vy * cursor);
        const [b1, b2] = w2s(seg.sx + seg.vx * (cursor + ml), seg.sy + seg.vy * (cursor + ml));
        const mx = (a1 + b1) / 2, my = (a2 + b2) / 2;
        if (m.type === 'door') {
          shapes.push(`<line x1="${a1.toFixed(1)}" y1="${a2.toFixed(1)}" x2="${b1.toFixed(1)}" y2="${b2.toFixed(1)}" stroke="#ffffff" stroke-width="${Math.max(4, side.thickness_mm * sc).toFixed(1)}"/>`);
          const prim = buildDoorCadPrimitives(m, cursor, { sx: seg.sx, sy: seg.sy, vx: seg.vx, vy: seg.vy, inNx, inNy });
          for (const leaf of prim.leaves) {
            const [h1, h2] = w2s(leaf.hinge[0], leaf.hinge[1]);
            const [t1, t2] = w2s(leaf.tip[0], leaf.tip[1]);
            shapes.push(`<line x1="${h1.toFixed(1)}" y1="${h2.toFixed(1)}" x2="${t1.toFixed(1)}" y2="${t2.toFixed(1)}" stroke="#78350f" stroke-width="1.5"/>`);
          }
          const txt = `C:${m.c1_mm || 2200}`;
          labelItems.push({ id: `A4_D_${m.id}`, priority: 3, cx: mx + inNx * 32, cy: my + inNy * 32, w: txt.length * 7.5 + 10, h: 18, nx: inNx, ny: inNy, text: txt, color: '#78350f', bg: '#fef3c7', rot: 0 });
        } else if (m.type === 'window') {
          shapes.push(`<line x1="${a1.toFixed(1)}" y1="${a2.toFixed(1)}" x2="${b1.toFixed(1)}" y2="${b2.toFixed(1)}" stroke="#0369a1" stroke-width="3"/>`);
          const txt = `C1:${m.c1_mm || 900}/C2:${m.c2_mm || 1400}`;
          labelItems.push({ id: `A4_W_${m.id}`, priority: 3, cx: mx + inNx * 34, cy: my + inNy * 34, w: txt.length * 7 + 12, h: 18, nx: inNx, ny: inNy, text: txt, color: '#0c4a6e', bg: '#f0f9ff', rot: 0 });
        }
        cursor += ml;
      }
    }
  }

  // Exterior CAD dimensions
  const cad = buildCadDimensions(topo, w2s, sc, { isMobile: false });
  const extMarkup = cad.extLines.map((el) => `<line x1="${el.x1.toFixed(1)}" y1="${el.y1.toFixed(1)}" x2="${el.x2.toFixed(1)}" y2="${el.y2.toFixed(1)}" stroke="#64748b" stroke-width="0.7"/>`).join('');
  const dimLines = cad.items.map((d) => {
    const col = d.tier === 2 ? '#064e3b' : '#0f172a';
    const r = 4.2;
    return `<line x1="${d.p1.x.toFixed(1)}" y1="${d.p1.y.toFixed(1)}" x2="${d.p2.x.toFixed(1)}" y2="${d.p2.y.toFixed(1)}" stroke="${col}" stroke-width="${d.tier === 2 ? 1.2 : 0.9}"/>`
      + `<line x1="${(d.p1.x - r).toFixed(1)}" y1="${(d.p1.y + r).toFixed(1)}" x2="${(d.p1.x + r).toFixed(1)}" y2="${(d.p1.y - r).toFixed(1)}" stroke="${col}" stroke-width="1.3"/>`
      + `<line x1="${(d.p2.x - r).toFixed(1)}" y1="${(d.p2.y + r).toFixed(1)}" x2="${(d.p2.x + r).toFixed(1)}" y2="${(d.p2.y - r).toFixed(1)}" stroke="${col}" stroke-width="1.3"/>`;
  }).join('');

  for (const d of cad.items) {
    const isVert = Math.abs(Math.abs(d.rotation_rad) - Math.PI / 2) < 0.05;
    const pw = Math.max(36, d.text.length * 7.8 + 12);
    const ph = 18;
    labelItems.push({
      id: `A4_${d.id}`, priority: d.tier === 2 ? 1 : 2,
      cx: d.text_pos.x, cy: d.text_pos.y, w: isVert ? ph : pw, h: isVert ? pw : ph,
      text: d.text, color: d.tier === 2 ? '#064e3b' : '#0f172a', bg: '#ffffff',
      rot: Number(((d.rotation_rad * 180) / Math.PI).toFixed(1))
    });
  }

  const [rcx, rcy] = w2s(res.safeInteriorPt[0], res.safeInteriorPt[1]);
  const cosTxt = `Trần Cos: ${room.default_cos_mm || 2800} mm`;
  labelItems.push({ id: 'A4_COS', priority: 2, cx: rcx, cy: rcy, w: cosTxt.length * 7.5 + 14, h: 20, text: cosTxt, color: '#0f172a', bg: '#ffffff', rot: 0 });

  const solved = resolveCanvasLabels(labelItems, { x: 10, y: headerH + 6, w: W - 20, h: H - headerH - footerH - 12 }, 3);
  const overlapCount = countResolvedOverlaps(solved, 0);
  const labelSvg = solved.filter((s) => !s.hidden).map((s) => {
    const leader = s.needsLeader
      ? `<line x1="${s.anchorX.toFixed(1)}" y1="${s.anchorY.toFixed(1)}" x2="${s.cx.toFixed(1)}" y2="${s.cy.toFixed(1)}" stroke="#64748b" stroke-width="0.7" stroke-dasharray="2 2"/>`
      : '';
    const rw = Math.abs(Math.abs(s.rot) - 90) < 1 ? s.h : s.w;
    const rh = Math.abs(Math.abs(s.rot) - 90) < 1 ? s.w : s.h;
    return `${leader}<g transform="translate(${s.cx.toFixed(1)},${s.cy.toFixed(1)}) rotate(${s.rot})">`
      + `<rect x="${(-rw / 2).toFixed(1)}" y="${(-rh / 2).toFixed(1)}" width="${rw.toFixed(1)}" height="${rh.toFixed(1)}" rx="3" fill="${s.bg}" stroke="${s.color}" stroke-width="0.8"/>`
      + `<text y="3.5" text-anchor="middle" fill="${s.color}" font-family="ui-monospace,Consolas,monospace" font-size="11" font-weight="800">${esc(s.text)}</text></g>`;
  }).join('');

  const fp = res.floor_plan;
  const scaleRatio = Math.max(1, Math.round(1 / (sc * 0.264583)));
  const summary = `Cửa đi: ${fp.doors.length} | Cửa sổ: ${fp.windows.length} | Cột: ${fp.columns.length} | Dầm: ${fp.beams.length} | Rèm: ${fp.curtain_boxes.length} | MEP: ${fp.sockets.length + fp.plumbing.length + fp.ac_units.length}`;
  const dateStr = new Date().toLocaleDateString('vi-VN');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" data-orientation="${landscape ? 'landscape' : 'portrait'}" data-overlaps="${overlapCount}">`
    + `<defs><pattern id="a4Hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="#e2e8f0"/><line x1="0" y1="0" x2="0" y2="6" stroke="#0f172a" stroke-width="1.2"/></pattern></defs>`
    + `<rect width="${W}" height="${H}" fill="#ffffff"/>`
    + `<rect x="8" y="8" width="${W - 16}" height="${H - 16}" fill="none" stroke="#0f172a" stroke-width="1.6"/>`
    + `<rect x="8" y="8" width="${W - 16}" height="${headerH - 8}" fill="#f1f5f9" stroke="#0f172a" stroke-width="1"/>`
    + `<text x="20" y="36" font-family="sans-serif" font-size="16" font-weight="800" fill="#0f172a">${esc(doc.project?.name || 'CÔNG TRÌNH')} — ${esc(room.name)}</text>`
    + `<text x="${W - 20}" y="36" text-anchor="end" font-family="ui-monospace,Consolas,monospace" font-size="12" font-weight="700" fill="#064e3b">DT: ${res.area_m2.toFixed(2)} m² | Cos: ${room.default_cos_mm || 2800}mm | Tỷ lệ ~1:${scaleRatio}</text>`
    + shapes.join('') + extMarkup + dimLines + labelSvg
    + `<rect x="8" y="${H - footerH}" width="${W - 16}" height="${footerH - 8}" fill="#f8fafc" stroke="#0f172a" stroke-width="1"/>`
    + `<text x="20" y="${H - footerH + 24}" font-family="sans-serif" font-size="12" font-weight="700" fill="#0f172a">Địa chỉ: ${esc(doc.project?.address || '—')}   |   Người đo: ${esc(doc.project?.surveyor || '—')}   |   Ngày: ${dateStr}</text>`
    + `<text x="20" y="${H - footerH + 46}" font-family="ui-monospace,Consolas,monospace" font-size="11" font-weight="700" fill="#334155">${esc(summary)}</text>`
    + `<text x="${W - 20}" y="${H - footerH + 62}" text-anchor="end" font-family="sans-serif" font-size="10" fill="#475569">ĐoMặtBằng CAD (mm lọt lòng) — 1 Trang A4</text>`
    + `</svg>`;

  return { svg, width: W, height: H, orientation: landscape ? 'landscape' : 'portrait', overlapCount };
}

export function printRoomA4(doc, room, hostEl) {
  if (!room || !hostEl) return null;
  const built = buildPrintA4Svg(doc, room);
  hostEl.innerHTML = built.svg;
  let styleTag = document.getElementById('dmbPrintPageStyle');
  if (!styleTag) {
    styleTag = document.createElement('style');
    styleTag.id = 'dmbPrintPageStyle';
    document.head.appendChild(styleTag);
  }
  styleTag.textContent = `@media print { @page { size: A4 ${built.orientation}; margin: 8mm; } }`;
  if (typeof window !== 'undefined' && typeof window.print === 'function') window.print();
  return built;
}
