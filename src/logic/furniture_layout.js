/**
 * Pure 2D furniture layout & bedroom coupling rules for DoMatBang (0 DOM, <= 220 lines).
 * Syncs losslessly with HH_2D3D::roomLayout.cabinets[].
 */
export const FURN_CATALOG = [
  { code: 'TA', name: 'Tủ áo DC_01', category: 'wardrobe', product_id: 'DC_01', w: 2000, d: 600, h: 2600, color: '#0284c7' },
  { code: 'TA7', name: 'Tủ áo Tab DC_07', category: 'wardrobe', product_id: 'DC_07', w: 2150, d: 600, h: 2600, color: '#0369a1' },
  { code: 'GN', name: 'Giường ngủ', category: 'bed', product_id: 'BED_DN', w: 1880, d: 2120, h: 1050, color: '#7c3aed', has_back_wall: true },
  { code: 'TAB', name: 'Tab đầu giường', category: 'nightstand', product_id: 'TAB_DN', w: 500, d: 450, h: 480, color: '#059669' },
  { code: 'BLV', name: 'Bàn làm việc', category: 'desk', product_id: '05G_Ban_Cong_Da_Nang', w: 1200, d: 550, h: 750, color: '#d97706' },
  { code: 'TT', name: 'Tủ trang trí', category: 'decor', product_id: 'TT_01', w: 800, d: 350, h: 2400, color: '#475569' },
  { code: 'BD', name: 'Bếp dưới', category: 'kitchen_base', product_id: 'DC_BEP_01', w: 800, d: 600, h: 820, color: '#0f766e' },
  { code: 'BT', name: 'Bếp trên', category: 'kitchen_upper', product_id: 'DC_BEP_04', w: 800, d: 350, h: 750, color: '#14b8a6', z_mm: 1450 },
  { code: 'TL', name: 'Tủ lạnh', category: 'fridge', product_id: 'DC_BEP_06', w: 920, d: 680, h: 2600, color: '#334155' },
  { code: 'TK', name: 'Tủ kho / Lò', category: 'tall', product_id: 'DC_BEP_07', w: 600, d: 600, h: 2600, color: '#475569' }
];

let furnSeq = 1;
export function createFurnitureBlock(presetCode, wallId, offsetMm = 200, overrides = {}) {
  const tpl = FURN_CATALOG.find((c) => c.code === presetCode) || FURN_CATALOG[0];
  const id = overrides.id || `F${Date.now().toString(36)}_${furnSeq++}`;
  return {
    id,
    code: tpl.code,
    name: overrides.name || tpl.name,
    category: tpl.category,
    product_id: overrides.product_id || tpl.product_id,
    template_id: overrides.template_id || tpl.product_id,
    wall_id: wallId || null,
    wall_offset_mm: Math.max(0, Math.round(Number(offsetMm) || 0)),
    width_mm: Math.max(150, Math.round(Number(overrides.width_mm ?? tpl.w))),
    depth_mm: Math.max(150, Math.round(Number(overrides.depth_mm ?? tpl.d))),
    height_mm: Math.max(100, Math.round(Number(overrides.height_mm ?? tpl.h))),
    z_mm: Math.round(Number(overrides.z_mm ?? tpl.z_mm ?? 0)),
    wall_setback_mm: Math.round(Number(overrides.wall_setback_mm ?? 0)),
    has_back_wall: tpl.category === 'bed' ? (overrides.has_back_wall !== false) : false,
    color: overrides.color || tpl.color,
    parametric_params: overrides.parametric_params ? { ...overrides.parametric_params } : {}
  };
}

export function ensureRoomCabinets(room) {
  if (!room) return [];
  if (!Array.isArray(room.cabinets)) room.cabinets = [];
  return room.cabinets;
}

export function addFurnitureToRoom(room, presetCode, wallId = null, offsetMm = 200) {
  const list = ensureRoomCabinets(room);
  const wid = wallId || room.wall_sides?.[0]?.id || null;
  const item = createFurnitureBlock(presetCode, wid, offsetMm);
  list.push(item);
  applyLightweightBedroomCoupling(room);
  return item;
}

export function removeFurnitureFromRoom(room, id) {
  if (!room || !Array.isArray(room.cabinets)) return false;
  const idx = room.cabinets.findIndex((c) => c && c.id === id);
  if (idx < 0) return false;
  room.cabinets.splice(idx, 1);
  applyLightweightBedroomCoupling(room);
  return true;
}

/**
 * Lightweight O(N) bedroom coupling synced with HH_2D3D/bedroom_coupling.js:
 * - Tab next to wardrobe (<= 80mm same wall) -> DC_07, d4a_cao_bit_tab = tab top, d2b_rong_o_tab = tab depth
 * - Bed with headboard (has_back_wall) -> wardrobe & tab on same wall set back 2 * board_t (34mm)
 */
export function applyLightweightBedroomCoupling(room, boardT = 17) {
  const cabs = Array.isArray(room?.cabinets) ? room.cabinets : [];
  if (!cabs.length) return cabs;
  const byWall = new Map();
  for (const c of cabs) {
    if (!c || !c.wall_id) continue;
    if (!byWall.has(c.wall_id)) byWall.set(c.wall_id, []);
    byWall.get(c.wall_id).push(c);
  }
  const setback = 2 * boardT;
  for (const [, items] of byWall.entries()) {
    const hasBackWallBed = items.some((c) => c.category === 'bed' && c.has_back_wall !== false);
    const tabs = items.filter((c) => c.category === 'nightstand');
    for (const c of items) {
      if (c.category === 'wardrobe' || c.category === 'nightstand') {
        c.wall_setback_mm = hasBackWallBed ? setback : 0;
      }
      if (c.category === 'wardrobe') {
        const wStart = c.wall_offset_mm;
        const wEnd = wStart + c.width_mm;
        let hitTab = null, tabSide = 0;
        for (const t of tabs) {
          const tStart = t.wall_offset_mm;
          const tEnd = tStart + t.width_mm;
          if (Math.abs(tEnd - wStart) <= 80) { hitTab = t; tabSide = 1; break; }
          if (Math.abs(tStart - wEnd) <= 80) { hitTab = t; tabSide = 2; break; }
        }
        if (hitTab && c.template_id !== 'DC_08') {
          c.template_id = 'DC_07';
          c.product_id = 'DC_07';
          c.parametric_params = {
            ...(c.parametric_params || {}),
            d1_vi_tri_tab: tabSide,
            d4a_cao_bit_tab: Math.round((hitTab.z_mm || 0) + hitTab.height_mm),
            d2b_rong_o_tab: Math.round(hitTab.depth_mm)
          };
        }
      }
    }
  }
  return cabs;
}

/** 1-click Bedroom preset along walls A/B/C. */
export function buildBedroomPreset(room) {
  const walls = room?.wall_sides || [];
  const wA = walls[0]?.id || 'S1';
  const wB = walls[1]?.id || wA;
  room.cabinets = [
    createFurnitureBlock('TA', wB, 100),
    createFurnitureBlock('TAB', wB, 2120),
    createFurnitureBlock('GN', wB, 2640, { width_mm: 1880, depth_mm: 2120, has_back_wall: true }),
    createFurnitureBlock('BLV', wA, 300)
  ];
  applyLightweightBedroomCoupling(room);
  return room.cabinets;
}

/** 1-click Kitchen I / L / U preset with fridge, tall oven, dishwasher & upper sync. */
export function buildKitchenPreset(room, shape = 'L') {
  const walls = room?.wall_sides || [];
  const wA = walls[0]?.id || 'S1';
  const wB = walls[1]?.id || wA;
  const wC = walls[2]?.id || wB;
  const cabs = [
    createFurnitureBlock('TL', wA, 0, { width_mm: 920 }),
    createFurnitureBlock('TK', wA, 920, { width_mm: 600 }),
    createFurnitureBlock('BD', wA, 1520, { width_mm: 600, name: 'MRB (DC_Bep_03)', product_id: 'DC_BEP_03' }),
    createFurnitureBlock('BD', wA, 2120, { width_mm: 800, name: 'Chậu rửa', product_id: 'DC_BEP_01' }),
    createFurnitureBlock('BT', wA, 2120, { width_mm: 800, name: 'Giá bát', product_id: 'DC_BEP_04' })
  ];
  if (shape === 'I') {
    cabs.push(createFurnitureBlock('BD', wA, 2920, { width_mm: 700, name: 'Bếp từ 2NK', product_id: 'DC_BEP_01' }));
    cabs.push(createFurnitureBlock('BT', wA, 2920, { width_mm: 700, name: 'Hút mùi', product_id: 'DC_BEP_04' }));
  } else {
    cabs.push(createFurnitureBlock('BD', wB, 0, { width_mm: 900, name: 'Góc L dưới', product_id: 'DC_BEP_02' }));
    cabs.push(createFurnitureBlock('BT', wB, 0, { width_mm: 900, name: 'Góc L trên', product_id: 'DC_BEP_05' }));
    cabs.push(createFurnitureBlock('BD', wB, 900, { width_mm: 800, name: 'Bếp từ 2NK', product_id: 'DC_BEP_01' }));
    cabs.push(createFurnitureBlock('BT', wB, 900, { width_mm: 800, name: 'Hút mùi', product_id: 'DC_BEP_04' }));
    if (shape === 'U') {
      cabs.push(createFurnitureBlock('BD', wC, 0, { width_mm: 900, name: 'Góc L2 dưới', product_id: 'DC_BEP_02' }));
      cabs.push(createFurnitureBlock('BD', wC, 900, { width_mm: 1000, name: 'Bàn soạn', product_id: 'DC_BEP_01' }));
    }
  }
  room.cabinets = cabs;
  return cabs;
}
