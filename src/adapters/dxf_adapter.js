import { compileRoom } from '../logic/compiler.js';
import { buildDoorCadPrimitives } from '../logic/door_geom.js';
import { expandModuleToPrimitives, getModuleSpanMm, MEP_TYPES } from '../logic/module_registry.js';
import { resolveMepWorldPos } from '../logic/mep_geom.js';

const LAYERS = [
  ['01_TUONG', 7],
  ['02_COT', 2],
  ['03_DAM', 5],
  ['04_CUADI', 30],
  ['05_CUASO', 4],
  ['06_REM', 3],
  ['07_DIM', 8],
  ['08_MEP', 6],
  ['09_COS', 1]
];

const n = (v) => Number(v || 0).toFixed(3);
const cy = (y) => -Number(y || 0);

function dxfLine(layer, x1, y1, x2, y2) {
  return `0\nLINE\n8\n${layer}\n10\n${n(x1)}\n20\n${n(cy(y1))}\n30\n0.0\n11\n${n(x2)}\n21\n${n(cy(y2))}\n31\n0.0\n`;
}

function dxfClosedPoly(layer, pts) {
  if (!pts || pts.length < 3) return '';
  let out = `0\nPOLYLINE\n8\n${layer}\n66\n1\n70\n1\n`;
  for (const [x, y] of pts) {
    out += `0\nVERTEX\n8\n${layer}\n10\n${n(x)}\n20\n${n(cy(y))}\n30\n0.0\n`;
  }
  return out + `0\nSEQEND\n`;
}

function dxfCircle(layer, cx, y, r) {
  return `0\nCIRCLE\n8\n${layer}\n10\n${n(cx)}\n20\n${n(cy(y))}\n30\n0.0\n40\n${n(r)}\n`;
}

function dxfArc(layer, cx, y, r, startRad, endRad, ccw) {
  // Screen Y-down -> CAD Y-up flips angles (-rad) and arc direction
  let a1 = (-startRad * 180) / Math.PI;
  let a2 = (-endRad * 180) / Math.PI;
  if (!ccw) [a1, a2] = [a2, a1];
  const norm = (a) => ((a % 360) + 360) % 360;
  return `0\nARC\n8\n${layer}\n10\n${n(cx)}\n20\n${n(cy(y))}\n30\n0.0\n40\n${n(r)}\n50\n${n(norm(a1))}\n51\n${n(norm(a2))}\n`;
}

function dxfText(layer, x, y, text, height = 110, rotDeg = 0) {
  const clean = String(text ?? '').replace(/[\r\n]+/g, ' ');
  return `0\nTEXT\n8\n${layer}\n10\n${n(x)}\n20\n${n(cy(y))}\n30\n0.0\n40\n${n(height)}\n1\n${clean}\n50\n${n(rotDeg)}\n`;
}

/**
 * Pure Headless AutoCAD DXF R12 ASCII exporter mapping 1:1 from mm domain geometry (zero pixel scaling).
 */
export function buildRoomDxf(doc, room) {
  const res = compileRoom(room);
  const topo = res.topo;
  const ents = [];

  for (const wp of topo.wallPolygons) ents.push(dxfClosedPoly('01_TUONG', wp.points));
  for (const fw of room.free_walls || []) {
    ents.push(dxfLine('01_TUONG', fw.x1, fw.y1, fw.x2, fw.y2));
  }
  for (const cb of topo.columnBlocks) ents.push(dxfClosedPoly('02_COT', cb.points));
  for (const fc of topo.freeColBlocks) {
    const hw = fc.r1_mm / 2, hh = fc.r2_mm / 2;
    ents.push(dxfClosedPoly('02_COT', [[fc.x - hw, fc.y - hh], [fc.x + hw, fc.y - hh], [fc.x + hw, fc.y + hh], [fc.x - hw, fc.y + hh]]));
  }

  for (let i = 0; i < res.sideSegments.length; i++) {
    const seg = res.sideSegments[i];
    const side = room.wall_sides.find((s) => s.id === seg.id);
    if (!side) continue;
    const chain = topo.dimChains[i];
    const inNx = chain ? chain.inward_normal[0] : -seg.vy;
    const inNy = chain ? chain.inward_normal[1] : seg.vx;
    const outNx = -inNx, outNy = -inNy;

    // Overall dimension line + label in mm
    const dOff = (chain?.base_thickness_mm || 110) + 380;
    const dp1 = [seg.sx + outNx * dOff, seg.sy + outNy * dOff];
    const dp2 = [seg.ex + outNx * dOff, seg.ey + outNy * dOff];
    ents.push(dxfLine('07_DIM', dp1[0], dp1[1], dp2[0], dp2[1]));
    ents.push(dxfText('07_DIM', (dp1[0] + dp2[0]) / 2, (dp1[1] + dp2[1]) / 2, `${side.name}: ${seg.len}`, 120));

    for (const m of side.modules) {
      if (m.type === 'curtain_box' || m.type === 'beam') {
        const bw = Number(m.width_mm) || 200;
        const layer = m.type === 'beam' ? '03_DAM' : '06_REM';
        ents.push(dxfClosedPoly(layer, [
          [seg.sx, seg.sy], [seg.ex, seg.ey],
          [seg.ex + inNx * bw, seg.ey + inNy * bw], [seg.sx + inNx * bw, seg.sy + inNy * bw]
        ]));
      } else if (MEP_TYPES.has(m.type)) {
        const { wx, wy } = resolveMepWorldPos(seg, m, side);
        const mx = wx + inNx * 80, my = wy + inNy * 80;
        ents.push(dxfCircle('08_MEP', mx, my, 60));
        ents.push(dxfText('08_MEP', mx + inNx * 120, my + inNy * 120, `${m.type.toUpperCase()} ${m.offset_mm ?? m.r1_mm ?? 0}/Z${m.c1_mm ?? m.z_mm ?? 0}`, 85));
      }
    }

    let cursor = 0;
    for (const rawMod of side.modules) {
      for (const m of expandModuleToPrimitives(rawMod, side.cos_mm)) {
        const ml = getModuleSpanMm(m);
        if (ml <= 0) continue;
        const x1 = seg.sx + seg.vx * cursor, y1 = seg.sy + seg.vy * cursor;
        const x2 = seg.sx + seg.vx * (cursor + ml), y2 = seg.sy + seg.vy * (cursor + ml);
        if (m.type === 'door') {
          const prim = buildDoorCadPrimitives(m, cursor, { sx: seg.sx, sy: seg.sy, vx: seg.vx, vy: seg.vy, inNx, inNy });
          for (const leaf of prim.leaves) ents.push(dxfLine('04_CUADI', leaf.hinge[0], leaf.hinge[1], leaf.tip[0], leaf.tip[1]));
          for (const arc of prim.arcs) ents.push(dxfArc('04_CUADI', arc.hinge[0], arc.hinge[1], arc.radius_mm, arc.start_angle, arc.end_angle, arc.anticlockwise));
          ents.push(dxfText('04_CUADI', (x1 + x2) / 2 + inNx * 220, (y1 + y2) / 2 + inNy * 220, `C:${m.c1_mm || 2200}`, 95));
        } else if (m.type === 'window') {
          ents.push(dxfLine('05_CUASO', x1, y1, x2, y2));
          ents.push(dxfLine('05_CUASO', x1 - inNx * 60, y1 - inNy * 60, x2 - inNx * 60, y2 - inNy * 60));
          ents.push(dxfText('05_CUASO', (x1 + x2) / 2 + inNx * 220, (y1 + y2) / 2 + inNy * 220, `C1:${m.c1_mm || 900} C2:${m.c2_mm || 1400}`, 95));
        }
        cursor += ml;
      }
    }
  }

  const [rcx, rcy] = res.safeInteriorPt || [0, 0];
  ents.push(dxfText('09_COS', rcx, rcy, `${room.name || 'Phong'} | Cos ${room.default_cos_mm || 2800}mm | ${res.area_m2.toFixed(2)}m2`, 130));
  for (const cm of room.cos_markers || []) {
    ents.push(dxfCircle('09_COS', cm.x, cm.y, 70));
    ents.push(dxfText('09_COS', cm.x + 90, cm.y, `${cm.label || 'Cos'}:${cm.z_mm}`, 90));
  }

  const layerTable = LAYERS.map(([name, color]) => `0\nLAYER\n2\n${name}\n70\n0\n62\n${color}\n6\nCONTINUOUS\n`).join('');
  return `0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1009\n9\n$INSUNITS\n70\n4\n0\nENDSEC\n`
    + `0\nSECTION\n2\nTABLES\n0\nTABLE\n2\nLAYER\n70\n${LAYERS.length}\n${layerTable}0\nENDTAB\n0\nENDSEC\n`
    + `0\nSECTION\n2\nENTITIES\n${ents.join('')}0\nENDSEC\n0\nEOF\n`;
}
