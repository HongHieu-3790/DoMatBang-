import { createModule, DEFAULT_STEP_DEPTH_MM } from '../state/schema.js';

/** Compiles a matrix node row into ordered inline + overlay modules for one wall side. */
export function compileSideModules(row, targetLen, cosMm, stepDepthMm) {
  const slots = row.length;
  const inlineTypes = ['col', 'door', 'win', 'wall_step'];
  const inlineItems = [];
  const overlays = [];

  for (let k = 0; k < slots; k++) {
    const v = row[k];
    if (!v) continue;
    if (v === 'curtain') overlays.push(createModule('curtain_box', cosMm));
    else if (v === 'beam') overlays.push(createModule('beam', cosMm));
    else if (inlineTypes.includes(v)) inlineItems.push({ slot: k, type: v });
  }

  const modules = [];
  if (inlineItems.length === 0) {
    modules.push(createModule('wall', cosMm, { width_mm: targetLen }));
  } else {
    const defaultW = { col: 220, door: 900, win: 1200, wall_step: 600 };
    const sumModW = inlineItems.reduce((acc, it) => acc + defaultW[it.type], 0);
    const scale = sumModW > targetLen - 100 ? Math.max(0.4, (targetLen - 100) / sumModW) : 1;
    let used = 0;
    const sized = inlineItems.map((it) => {
      const w = Math.max(150, Math.round((defaultW[it.type] * scale) / 10) * 10);
      used += w;
      return { ...it, w };
    });
    const rem = Math.max(0, targetLen - used);
    const gapCount = sized.length + 1;
    const gapBase = Math.floor(rem / gapCount / 10) * 10;
    let leftover = rem - gapBase * gapCount;

    for (let idx = 0; idx < sized.length; idx++) {
      const g = gapBase + (idx === sized.length - 1 ? Math.floor(leftover / 2) : 0);
      if (g > 0) {
        modules.push(createModule('wall', cosMm, { width_mm: g }));
        if (idx === sized.length - 1) leftover -= Math.floor(leftover / 2);
      }
      const it = sized[idx];
      if (it.type === 'col') modules.push(createModule('col_single', cosMm, { r1_mm: it.w, r2_mm: 220, r3_mm: 220 }));
      else if (it.type === 'door') modules.push(createModule('door', cosMm, { width_mm: it.w, c1_mm: 2200 }));
      else if (it.type === 'win') modules.push(createModule('window', cosMm, { width_mm: it.w, c1_mm: 900, c2_mm: 1400 }));
      else if (it.type === 'wall_step') modules.push(createModule('wall_step', cosMm, { width_mm: it.w, depth_mm: stepDepthMm || DEFAULT_STEP_DEPTH_MM, cos_mm: cosMm }));
    }
    const tail = gapBase + leftover;
    if (tail > 0) modules.push(createModule('wall', cosMm, { width_mm: tail }));
  }

  for (const ov of overlays) modules.push(ov);
  return modules;
}

/** Computes adjacent wall clearance deductions from full-wall curtain boxes. */
export function computeCurtainClearances(wallSides, sideLenFn) {
  const out = [];
  const nSides = wallSides.length;
  for (let i = 0; i < nSides; i++) {
    const s = wallSides[i];
    const cb = s.modules.find((m) => m.type === 'curtain_box');
    if (!cb) continue;
    const w = Number(cb.width_mm) || 200;
    const prev = wallSides[(i - 1 + nSides) % nSides];
    const next = wallSides[(i + 1) % nSides];
    if (prev) out.push({ curtain_side: s.name, affected_side: prev.name, curtain_w_mm: w, total_mm: sideLenFn(prev), clear_after_curtain_mm: Math.max(0, sideLenFn(prev) - w) });
    if (next) out.push({ curtain_side: s.name, affected_side: next.name, curtain_w_mm: w, total_mm: sideLenFn(next), clear_after_curtain_mm: Math.max(0, sideLenFn(next) - w) });
  }
  return out;
}

/** Formats a compiled room into the 3D AI visualization YAML string. */
export function formatYaml3D(doc, room, res, sideLenFn, opts = {}) {
  const fp = res.floor_plan;
  const lines = [
    'project:',
    `  name: "${String(doc.project?.name || 'Cong trinh').replace(/"/g, "'")}"`,
    `  room: "${String(room.name || 'Phong').replace(/"/g, "'")}"`,
    `  area_m2: ${res.area_m2.toFixed(2)}`,
    '  unit: "mm"',
    '  measure_ref: "lot_long_inside_face"',
    'wall_sides:'
  ];
  for (const s of room.wall_sides) {
    lines.push(
      `  - side: "${s.name}"`,
      `    angle_deg: ${s.angle_deg}`,
      `    total_dim_mm: ${sideLenFn(s)}`,
      `    thickness_mm: ${s.thickness_mm}`,
      `    cos_mm: ${s.cos_mm}`,
      '    modules:'
    );
    for (const m of s.modules) lines.push(`      - ${JSON.stringify(m)}`);
  }
  lines.push(
    'compiled_openings:',
    `  doors: ${fp.doors.length}`,
    `  windows: ${fp.windows.length}`,
    `  wall_steps: ${fp.wall_steps.length}`,
    `  columns: ${fp.columns.length}`,
    `  beams: ${fp.beams.length}`,
    `  curtain_boxes: ${fp.curtain_boxes.length}`,
    `  sockets: ${fp.sockets.length}`,
    '',
    'prompt:',
    '  instruction: "Generate a 3D interior visualization strictly matching every wall angle, module width, wall_step depth, door height, window sill C1, window height C2, beam and socket position in mm."',
    `  camera: "${opts.camera || 'Eye-level 1.5m corner view'}"`,
    `  style: "${opts.style || 'Modern Minimalist Vietnam'}"`
  );
  return lines.join('\n');
}
