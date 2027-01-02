import { drawHighlightColors, drawTick45, matchesHighlight } from './canvas_overlays.js';

export function collectCurtainCrossDimLabels(ctx, crossDims, w2s, font, activeHighlight, pendingDims, labelCollector) {
  for (const cd of crossDims || []) {
    const baseCol = cd.is_invalid ? '#991b1b' : '#065f46';
    const [sx1, sy1] = w2s(cd.line_p1.x, cd.line_p1.y);
    const [sx2, sy2] = w2s(cd.line_p2.x, cd.line_p2.y);
    const dx = sx2 - sx1, dy = sy2 - sy1;
    const lenPx = Math.hypot(dx, dy) || 1;
    const ux = dx / lenPx, uy = dy / lenPx;
    const nx = -uy, ny = ux;
    const usableSpan = Math.max(0, cd.room_inner_span_mm - (cd.col_proj_mm || 0));
    const pWidth = pendingDims?.get?.(`curtain:${cd.curtain_id}:width_mm`);
    const pNet = pendingDims?.get?.(`curtain:${cd.curtain_id}:net_clear_mm`);

    ctx.save();
    ctx.strokeStyle = baseCol;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(sx1, sy1); ctx.lineTo(sx2, sy2);
    ctx.moveTo(sx1 - nx * 10, sy1 - ny * 10); ctx.lineTo(sx1 + nx * 10, sy1 + ny * 10);
    ctx.moveTo(sx2 - nx * 10, sy2 - ny * 10); ctx.lineTo(sx2 + nx * 10, sy2 + ny * 10);
    ctx.stroke();

    for (const seg of cd.segments) {
      let label = seg.label;
      let isPending = false;
      if (seg.kind === 'curtain_x') {
        if (pWidth) { label = `${Math.round(Number(pWidth.value))}*`; isPending = true; }
        else if (pNet) { label = `${Math.max(0, Math.round(usableSpan - Number(pNet.value)))}*`; isPending = true; }
      } else if (seg.kind === 'net_clear_after_curtain') {
        if (pNet) { label = `${Math.round(Number(pNet.value))}*`; isPending = true; }
        else if (pWidth) { label = `${Math.max(0, Math.round(usableSpan - Number(pWidth.value)))}*`; isPending = true; }
      }

      const t0 = seg.start_mm / Math.max(1, cd.room_inner_span_mm);
      const t1 = seg.end_mm / Math.max(1, cd.room_inner_span_mm);
      const p1x = sx1 + dx * t0, p1y = sy1 + dy * t0;
      const p2x = sx1 + dx * t1, p2y = sy1 + dy * t1;
      drawTick45(ctx, p1x, p1y, 10, baseCol, 1.8);
      drawTick45(ctx, p2x, p2y, 10, baseCol, 1.8);

      ctx.font = font;
      const boxW = Math.max(40, Math.ceil(ctx.measureText(label).width) + 12);
      const boxH = 22;
      const mx = (p1x + p2x) / 2 + nx * -16;
      const my = (p1y + p2y) / 2 + ny * -16;
      const isHl = matchesHighlight(activeHighlight, seg.highlight_key);

      labelCollector.push({
        id: `${seg.id}_HIT`,
        priority: isHl ? 0 : 3,
        cx: mx, cy: my, w: boxW, h: boxH, nx, ny, tx: ux, ty: uy,
        render: (rctx, rx, ry) => {
          rctx.save();
          rctx.font = font;
          if (isHl) {
            const c = drawHighlightColors(activeHighlight.is_invalid);
            rctx.fillStyle = c.bg; rctx.strokeStyle = c.border; rctx.lineWidth = 2.4;
            rctx.beginPath(); rctx.roundRect(rx - boxW / 2, ry - boxH / 2, boxW, boxH, 5); rctx.fill(); rctx.stroke();
            rctx.fillStyle = c.text;
          } else if (isPending) {
            rctx.fillStyle = '#fef3c7'; rctx.strokeStyle = '#b45309'; rctx.lineWidth = 1.8;
            rctx.beginPath(); rctx.roundRect(rx - boxW / 2, ry - boxH / 2, boxW, boxH, 5); rctx.fill(); rctx.stroke();
            rctx.fillStyle = '#78350f';
          } else {
            rctx.fillStyle = '#ffffff'; rctx.strokeStyle = baseCol; rctx.lineWidth = 1.3;
            rctx.beginPath(); rctx.roundRect(rx - boxW / 2, ry - boxH / 2, boxW, boxH, 5); rctx.fill(); rctx.stroke();
            rctx.fillStyle = baseCol;
          }
          rctx.textAlign = 'center'; rctx.textBaseline = 'middle';
          rctx.fillText(label, rx, ry + 0.5);
          rctx.restore();

          if (!seg.editable_target) return [];
          const t = seg.editable_target;
          const hit = { cx: rx, cy: ry, half_w: boxW / 2, half_h: boxH / 2 };
          return [
            t.kind === 'overlay'
              ? { kind: 'overlay', id: `${seg.id}_HIT`, sideId: t.sideId, modId: t.modId, modType: 'curtain_box', initialFocusField: t.field || 'width_mm', curtainSpanMm: t.spanMm, hit, cursor: 'pointer', priority: 1 }
              : { kind: 'column', id: t.id, colKind: t.kind, sideName: t.sideName, hit, cursor: 'pointer', priority: 1 }
          ];
        }
      });
    }
    ctx.restore();
  }
}

export function drawCurtainCrossDims(ctx, crossDims, w2s, font, activeHighlight, pendingDims = null) {
  const collected = [];
  collectCurtainCrossDimLabels(ctx, crossDims, w2s, font, activeHighlight, pendingDims, collected);
  const hits = [];
  for (const item of collected) hits.push(...item.render(ctx, item.cx, item.cy));
  return hits;
}
