export const CANONICAL_SHELLS_10 = [
  { id: 'SH_01', name_vi: 'Chữ nhật chuẩn', edges: 4, ortho: true, use_case: 'Phòng ngủ / Khách / Bếp I', poly_mm: [[0, 0], [3600, 0], [3600, 4200], [0, 4200]] },
  { id: 'SH_02', name_vi: 'Chữ L khuyết góc', edges: 6, ortho: true, use_case: 'Khuyết WC / Cầu thang / Liên thông', poly_mm: [[0, 0], [4200, 0], [4200, 2600], [2400, 2600], [2400, 4400], [0, 4400]] },
  { id: 'SH_03', name_vi: 'Hộp kỹ thuật góc', edges: 6, ortho: true, use_case: 'Chung cư khuyết hộp gen 500x600', poly_mm: [[0, 0], [3400, 0], [3400, 3400], [2900, 3400], [2900, 4000], [0, 4000]] },
  { id: 'SH_04', name_vi: 'Hốc âm tủ tường', edges: 8, ortho: true, use_case: 'Hốc tủ áo / Hốc bếp âm tường', poly_mm: [[0, 0], [4000, 0], [4000, 3600], [2900, 3600], [2900, 4200], [1100, 4200], [1100, 3600], [0, 3600]] },
  { id: 'SH_05', name_vi: 'Cột lồi giữa tường', edges: 8, ortho: true, use_case: 'Trụ kết cấu / Hộp kỹ thuật giữa vách', poly_mm: [[0, 0], [4200, 0], [4200, 3600], [2500, 3600], [2500, 3150], [1700, 3150], [1700, 3600], [0, 3600]] },
  { id: 'SH_06', name_vi: 'Lối vào cổ hẹp', edges: 6, ortho: true, use_case: 'Phòng ngủ Master có hành lang cửa', poly_mm: [[0, 0], [3400, 0], [3400, 4600], [2200, 4600], [2200, 3400], [0, 3400]] },
  { id: 'SH_07', name_vi: 'Chữ U hai góc khuyết', edges: 8, ortho: true, use_case: '2 hộp kỹ thuật / 2 cột biên đối xứng', poly_mm: [[600, 0], [3400, 0], [3400, 700], [4000, 700], [4000, 3800], [0, 3800], [0, 700], [600, 700]] },
  { id: 'SH_08', name_vi: 'Lồi ban công (Bay)', edges: 8, ortho: true, use_case: 'Biệt thự / Chung cư lồi cửa kính', poly_mm: [[0, 700], [1000, 700], [1000, 0], [3200, 0], [3200, 700], [4200, 700], [4200, 4000], [0, 4000]] },
  { id: 'SH_09', name_vi: 'Vát góc 45 độ', edges: 5, ortho: false, use_case: 'Góc vát chung cư / Nhà phố lô góc', poly_mm: [[0, 0], [3000, 0], [4000, 1000], [4000, 3800], [0, 3800]] },
  { id: 'SH_10', name_vi: 'Hình thang cạnh xéo', edges: 4, ortho: false, use_case: 'Nhà phố đất nở hậu / thóp hậu', poly_mm: [[0, 0], [3400, 0], [4000, 4200], [0, 4200]] }
];

function edgeBucketLen(len) {
  if (len <= 650) return 'S';
  if (len <= 1300) return 'M';
  if (len <= 2600) return 'L';
  return 'XL';
}

function bucketAngle(deg) {
  if (deg > 220) return 270;
  if (deg >= 120 && deg <= 155) return 135;
  if (deg >= 98 && deg < 120) return 105;
  if (deg >= 82 && deg < 98) return 90;
  if (deg < 82) return 75;
  return Math.round(deg);
}

/** @param {Array<[number, number]>} pts */
function polygonSignatureSeq(pts) {
  const n = pts.length;
  const seq = [];
  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n];
    const curr = pts[i];
    const next = pts[(i + 1) % n];
    const v1x = prev[0] - curr[0], v1y = prev[1] - curr[1];
    const v2x = next[0] - curr[0], v2y = next[1] - curr[1];
    const dot = v1x * v2x + v1y * v2y;
    const cross = v2x * v1y - v2y * v1x;
    let ang = (Math.atan2(cross, dot) * 180) / Math.PI;
    if (ang < 0) ang += 360;
    const len = Math.hypot(next[0] - curr[0], next[1] - curr[1]);
    seq.push(`${bucketAngle(ang)}:${edgeBucketLen(len)}`);
  }
  return seq;
}

function minCyclic(arr) {
  let best = null;
  for (let s = 0; s < arr.length; s++) {
    const str = arr.slice(s).concat(arr.slice(0, s)).join('|');
    if (best === null || str < best) best = str;
  }
  return best;
}

/** @param {{ poly_mm: Array<[number, number]> }} shell */
export function computeD4Hash(shell) {
  const cw = polygonSignatureSeq(shell.poly_mm);
  const ccw = [];
  const n = shell.poly_mm.length;
  for (let i = 0; i < n; i++) {
    const revIdx = (n - i) % n;
    const ang = cw[revIdx].split(':')[0];
    const prevEdgeLen = cw[(revIdx - 1 + n) % n].split(':')[1];
    ccw.push(`${ang}:${prevEdgeLen}`);
  }
  const s1 = minCyclic(cw);
  const s2 = minCyclic(ccw);
  return `${n}#${s1 < s2 ? s1 : s2}`;
}

export function verifyD4Uniqueness(list = CANONICAL_SHELLS_10) {
  const seen = new Map();
  const duplicates = [];
  for (const sh of list) {
    const h = computeD4Hash(sh);
    if (seen.has(h)) duplicates.push([seen.get(h), sh.id]);
    else seen.set(h, sh.id);
  }
  return { ok: duplicates.length === 0, count: list.length, uniqueCount: seen.size, duplicates };
}

/** @param {{ poly_mm: Array<[number, number]> }} shell */
export function renderShellThumbSvg(shell) {
  const pts = shell.poly_mm;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [x, y] of pts) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  const W = 64, H = 64, pad = 9;
  const bw = Math.max(800, maxX - minX);
  const bh = Math.max(800, maxY - minY);
  const sc = Math.min((W - pad * 2) / bw, (H - pad * 2) / bh);
  const ox = (W - bw * sc) / 2 - minX * sc;
  const oy = (H - bh * sc) / 2 - minY * sc;
  const pstr = pts.map(([x, y]) => `${(x * sc + ox).toFixed(1)},${(y * sc + oy).toFixed(1)}`).join(' ');
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" height="100%" aria-hidden="true"><polygon points="${pstr}" fill="rgba(20,184,166,0.14)" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/></svg>`;
}
