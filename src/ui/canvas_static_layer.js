import { modRealLen } from '../logic/compiler.js';
import { expandModuleToPrimitives, OVERLAY_MODULE_TYPES as OVERLAY_TYPES } from '../logic/module_registry.js';
import { DEFAULT_STEP_DEPTH_MM } from '../state/schema.js';
import { buildDoorCadPrimitives } from '../logic/door_geom.js';
import { drawTownhouseStairOverlay } from './canvas_draw_parts.js';
import { traceWorldPoly } from './canvas_primitives.js';

/**
 * Offscreen Static Geometry Layer:
 * Caches floor fill, walls, hatched columns (via CanvasPattern), free walls, doors, windows,
 * curtain bands, beam bands, and townhouse stair overlay.
 * Pure pan (same zoom & geomRev) blits in 1 drawImage call (< 0.3ms, zero GC).
 */
export class StaticGeometryLayer {
  constructor() {
    this.buf = typeof document !== 'undefined' ? document.createElement('canvas') : null;
    this.bctx = this.buf ? this.buf.getContext('2d') : null;
    this.sig = null;
    this.bufGeomKey = null;
    this.bufZoom = null;
    this.originPan = { x: 0, y: 0 };
    this.dpr = 1;
    this.cssW = 0;
    this.cssH = 0;
  }

  invalidate() { this.sig = null; }

  drawTo(ctx, state, hatchPattern) {
    const { w, h, dpr, pan, zoom, sc, activeLayer, room, res, errSides, roomRev, isInteracting } = state;
    if (!this.buf || !this.bctx) return this._renderGeometry(ctx, state, hatchPattern);

    const geomKey = `${room.id}:${roomRev}:${activeLayer}:${w}x${h}:${dpr}:${sc.toFixed(5)}:${errSides.size}`;
    const geomSig = `${geomKey}:${zoom.toFixed(4)}`;

    // Fast interactive zoom/pan blit proxy (<0.2ms) while user is actively zooming/panning
    if (isInteracting && this.buf && this.sig && this.bufGeomKey === geomKey && this.bufZoom) {
      const k = zoom / this.bufZoom;
      const cx = w / 2, cy = h / 2;
      const dstX = cx + pan.x - (cx + this.originPan.x) * k;
      const dstY = cy + pan.y - (cy + this.originPan.y) * k;
      ctx.drawImage(this.buf, dstX, dstY, w * k, h * k);
      return;
    }

    const dx = pan.x - this.originPan.x;
    const dy = pan.y - this.originPan.y;
    const canBlit = this.sig === geomSig && Math.abs(dx) < w * 0.45 && Math.abs(dy) < h * 0.45;

    if (!canBlit) {
      const pw = Math.max(1, Math.round(w * dpr));
      const ph = Math.max(1, Math.round(h * dpr));
      if (this.buf.width !== pw || this.buf.height !== ph) {
        this.buf.width = pw;
        this.buf.height = ph;
      }
      this.bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.bctx.clearRect(0, 0, w, h);
      this._renderGeometry(this.bctx, state, hatchPattern);
      this.sig = geomSig;
      this.bufGeomKey = geomKey;
      this.bufZoom = zoom;
      this.originPan = { x: pan.x, y: pan.y };
      this.dpr = dpr;
      this.cssW = w;
      this.cssH = h;
      ctx.drawImage(this.buf, 0, 0, w, h);
      return;
    }

    ctx.drawImage(this.buf, dx, dy, w, h);
  }

  _renderGeometry(ctx, state, hatchPattern) {
    const { w, h, zoom, sc, activeLayer, room, res, errSides, w2s } = state;
    const camScale = sc * zoom;
    const topo = res.topo;
    const isMep = activeLayer === 'mep';
    const padCull = 160;
    const inView = (sx, sy) => sx >= -padCull && sx <= w + padCull && sy >= -padCull && sy <= h + padCull;

    if (topo.poly.length >= 3) {
      traceWorldPoly(ctx, topo.poly, w2s);
      ctx.fillStyle = 'rgba(20,184,166,0.05)';
      ctx.fill();
    }

    for (const wp of topo.wallPolygons) {
      traceWorldPoly(ctx, wp.points, w2s);
      ctx.fillStyle = errSides.has(wp.edgeName) ? '#991b1b' : (isMep ? '#64748b' : (wp.isStepped ? '#0f766e' : '#0f172a'));
      ctx.fill();
      ctx.strokeStyle = '#020617';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }

    drawTownhouseStairOverlay(ctx, room, res, camScale, isMep, w2s);

    // Hatched structural columns via single CanvasPattern fill (zero clip/loop overhead!)
    for (const cb of topo.columnBlocks) {
      traceWorldPoly(ctx, cb.points, w2s);
      ctx.fillStyle = hatchPattern || '#0f172a';
      ctx.fill();
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }

    const freeCols = topo.freeColBlocks || [];
    if (freeCols.length > 0) {
      ctx.fillStyle = hatchPattern || '#0f172a';
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 1.5;
      for (let i = 0; i < freeCols.length; i++) {
        const fc = freeCols[i];
        const [fx, fy] = w2s(fc.x, fc.y);
        if (!inView(fx, fy)) continue;
        const cw = Math.max(10, fc.r1_mm * camScale);
        const ch = Math.max(10, fc.r2_mm * camScale);
        ctx.fillRect(fx - cw / 2, fy - ch / 2, cw, ch);
        ctx.strokeRect(fx - cw / 2, fy - ch / 2, cw, ch);
      }
    }

    for (const fw of room.free_walls || []) {
      const [fx1, fy1] = w2s(Number(fw.x1) || 0, Number(fw.y1) || 0);
      const [fx2, fy2] = w2s(Number(fw.x2) || 0, Number(fw.y2) || 0);
      ctx.strokeStyle = '#0f766e';
      ctx.lineWidth = Math.max(4, (Number(fw.thickness_mm) || 110) * camScale);
      ctx.lineCap = 'butt';
      ctx.beginPath(); ctx.moveTo(fx1, fy1); ctx.lineTo(fx2, fy2); ctx.stroke();
    }

    for (let sIdx = 0; sIdx < res.sideSegments.length; sIdx++) {
      const seg = res.sideSegments[sIdx];
      const side = room.wall_sides.find((s) => s.id === seg.id);
      if (!side) continue;
      const chain = topo.dimChains[sIdx];
      const inNx = chain ? chain.inward_normal[0] : -seg.vy;
      const inNy = chain ? chain.inward_normal[1] : seg.vx;

      for (const m of side.modules) {
        if (m.type === 'curtain_box') {
          const bw = Math.max(10, (Number(m.width_mm) || 200) * camScale);
          const [a1, a2] = w2s(seg.sx, seg.sy);
          const [b1, b2] = w2s(seg.ex, seg.ey);
          ctx.fillStyle = 'rgba(13, 148, 136, 0.22)';
          ctx.strokeStyle = '#065f46'; ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.moveTo(a1, a2); ctx.lineTo(b1, b2); ctx.lineTo(b1 + inNx * bw, b2 + inNy * bw); ctx.lineTo(a1 + inNx * bw, a2 + inNy * bw); ctx.closePath();
          ctx.fill(); ctx.stroke();
          ctx.strokeStyle = 'rgba(6, 95, 70, 0.45)'; ctx.lineWidth = 1.1; ctx.setLineDash([4, 3]);
          ctx.beginPath(); ctx.moveTo(a1 + inNx * (bw * 0.5), a2 + inNy * (bw * 0.5)); ctx.lineTo(b1 + inNx * (bw * 0.5), b2 + inNy * (bw * 0.5)); ctx.stroke(); ctx.setLineDash([]);
        } else if (m.type === 'beam') {
          const bw = Math.max(12, (Number(m.width_mm) || 220) * camScale);
          const [a1, a2] = w2s(seg.sx, seg.sy);
          const [b1, b2] = w2s(seg.ex, seg.ey);
          ctx.fillStyle = 'rgba(79, 70, 229, 0.14)'; ctx.strokeStyle = '#3730a3'; ctx.lineWidth = 1.6; ctx.setLineDash([8, 4]);
          ctx.beginPath(); ctx.moveTo(a1, a2); ctx.lineTo(b1, b2); ctx.lineTo(b1 + inNx * bw, b2 + inNy * bw); ctx.lineTo(a1 + inNx * bw, a2 + inNy * bw); ctx.closePath();
          ctx.fill(); ctx.stroke(); ctx.setLineDash([]);
        }
      }

      let cursor = 0;
      for (const rawMod of side.modules) {
        if (OVERLAY_TYPES.has(rawMod.type)) continue;
        for (const m of expandModuleToPrimitives(rawMod, side.cos_mm)) {
          const mlen = modRealLen(m);
          if (mlen <= 0) continue;
          const [a1, a2] = w2s(seg.sx + seg.vx * cursor, seg.sy + seg.vy * cursor);
          const [b1, b2] = w2s(seg.sx + seg.vx * (cursor + mlen), seg.sy + seg.vy * (cursor + mlen));
          if (m.type === 'door') {
            this._drawDoorGeomOnly(ctx, side, seg, m, cursor, a1, a2, b1, b2, inNx, inNy, camScale, w2s);
          } else if (m.type === 'window') {
            ctx.strokeStyle = '#e0f2fe'; ctx.lineWidth = Math.max(4, side.thickness_mm * camScale);
            ctx.beginPath(); ctx.moveTo(a1, a2); ctx.lineTo(b1, b2); ctx.stroke();
            ctx.strokeStyle = '#0369a1'; ctx.lineWidth = 1.5;
            for (const off of [-2, 2]) { ctx.beginPath(); ctx.moveTo(a1 + seg.vy * off, a2 - seg.vx * off); ctx.lineTo(b1 + seg.vy * off, b2 - seg.vx * off); ctx.stroke(); }
          } else if (m.type === 'wall_step') {
            const depth = (Number(m.depth_mm) || DEFAULT_STEP_DEPTH_MM) * camScale;
            ctx.fillStyle = 'rgba(20,184,166,0.35)'; ctx.strokeStyle = '#065f46'; ctx.lineWidth = 1.2;
            ctx.beginPath(); ctx.moveTo(a1, a2); ctx.lineTo(a1 + inNx * depth, a2 + inNy * depth); ctx.lineTo(b1 + inNx * depth, b2 + inNy * depth); ctx.lineTo(b1, b2); ctx.closePath(); ctx.fill(); ctx.stroke();
          }
          cursor += mlen;
        }
      }
    }
  }

  _drawDoorGeomOnly(ctx, side, seg, m, cursor, a1, a2, b1, b2, inNx, inNy, camScale, w2s) {
    ctx.strokeStyle = '#f8fafc'; ctx.lineWidth = Math.max(4, side.thickness_mm * camScale);
    ctx.beginPath(); ctx.moveTo(a1, a2); ctx.lineTo(b1, b2); ctx.stroke();
    const prim = buildDoorCadPrimitives(m, cursor, { sx: seg.sx, sy: seg.sy, vx: seg.vx, vy: seg.vy, inNx, inNy });
    const isSliding = prim.swing_mode === 'sliding';
    if (isSliding) {
      ctx.strokeStyle = '#64748b'; ctx.lineWidth = 1; ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.moveTo(a1, a2); ctx.lineTo(b1, b2); ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.strokeStyle = '#b45309'; ctx.lineWidth = isSliding ? 2.6 : 1.8;
    for (const leaf of prim.leaves) {
      const [h1, h2] = w2s(leaf.hinge[0], leaf.hinge[1]);
      const [t1, t2] = w2s(leaf.tip[0], leaf.tip[1]);
      ctx.beginPath(); ctx.moveTo(h1, h2); ctx.lineTo(t1, t2); ctx.stroke();
    }
    if (isSliding && Array.isArray(prim.slide_arrows)) {
      ctx.lineWidth = 1.4;
      for (const arr of prim.slide_arrows) {
        const [s1, s2] = w2s(arr.start[0], arr.start[1]);
        const [e1, e2] = w2s(arr.end[0], arr.end[1]);
        const ang = Math.atan2(e2 - s2, e1 - s1);
        ctx.beginPath();
        ctx.moveTo(s1, s2); ctx.lineTo(e1, e2);
        ctx.moveTo(e1, e2); ctx.lineTo(e1 - Math.cos(ang - 0.55) * 5, e2 - Math.sin(ang - 0.55) * 5);
        ctx.moveTo(e1, e2); ctx.lineTo(e1 - Math.cos(ang + 0.55) * 5, e2 - Math.sin(ang + 0.55) * 5);
        ctx.stroke();
      }
    }
    ctx.lineWidth = 1.2; ctx.setLineDash([4, 3]);
    for (const arc of prim.arcs) {
      const [h1, h2] = w2s(arc.hinge[0], arc.hinge[1]);
      ctx.beginPath(); ctx.arc(h1, h2, Math.max(4, arc.radius_mm * camScale), arc.start_angle, arc.end_angle, arc.anticlockwise); ctx.stroke();
    }
    ctx.setLineDash([]);
  }
}
