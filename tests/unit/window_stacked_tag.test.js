import test from 'node:test';
import assert from 'node:assert/strict';
import { computeWindowStackedTagGeom, rectIntersectionArea } from '../../src/logic/overlay_layout.js';

const w2s = (wx, wy) => [wx * 0.1 + 100, wy * 0.1 + 100];

test('window stacked tag renders strictly as 2 vertical lines inside room with >= 12px clearance from curtain', () => {
  // Vertical wall B at x = 3600, going down (vx=0, vy=1), inward normal points left (-1, 0)
  const sideGeom = { id: 'S2', name: 'B', sx: 3600, sy: 0, vx: 0, vy: 1, inNx: -1, inNy: 0, thickness_mm: 110 };
  const win = { id: 'W1', width_mm: 1200, c1_mm: 900, c2_mm: 1400 };
  const camScale = 0.1;
  const curtainW = 200; // 20px on screen

  const geom = computeWindowStackedTagGeom(win, sideGeom, 1500, curtainW, camScale, w2s, { cosMm: 2800 });
  // Must be 2 vertical stacked lines: row_c1 above row_c2
  assert.ok(geom.row_c1_rect_screen.y + geom.row_c1_rect_screen.h <= geom.row_c2_rect_screen.y, 'C1 must sit strictly above C2');
  assert.equal(geom.row_c1_rect_screen.text, 'C1: 900');
  assert.equal(geom.row_c2_rect_screen.text, 'C2: 1400');

  // Curtain inner edge in screen X = 460 - 20 = 440
  const curtainRect = { x: 440, y: 100, w: 20, h: 420 };
  const wallRect = { x: 460, y: 100, w: 11, h: 420 };
  assert.equal(rectIntersectionArea(geom.box_rect_screen, curtainRect), 0, 'Must not overlap curtain band');
  assert.equal(rectIntersectionArea(geom.box_rect_screen, wallRect), 0, 'Must not overlap wall');
  assert.ok(curtainRect.x - (geom.box_rect_screen.x + geom.box_rect_screen.w) >= 11.5, 'Must keep >= 12px clearance from curtain inner edge');
});

test('window stacked tag marks invalid when c1 + c2 > cos_mm', () => {
  const sideGeom = { id: 'S2', name: 'B', sx: 3600, sy: 0, vx: 0, vy: 1, inNx: -1, inNy: 0, thickness_mm: 110 };
  const win = { id: 'W1', width_mm: 1200, c1_mm: 1200, c2_mm: 1800 };
  const geom = computeWindowStackedTagGeom(win, sideGeom, 1500, 0, 0.1, w2s, { cosMm: 2800 });
  assert.equal(geom.is_invalid, true);
});
