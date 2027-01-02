import test from 'node:test';
import assert from 'node:assert/strict';
import { createStarterDoc, createModule } from '../../src/state/schema.js';
import { buildPrintA4Svg } from '../../src/adapters/print_a4_adapter.js';
import { buildRoomDxf } from '../../src/adapters/dxf_adapter.js';
import { createSignedBackup, verifyBackupChecksum } from '../../src/adapters/json_backup_adapter.js';

test('PrintA4Adapter builds valid 1-page A4 SVG with 0 label overlaps and title block', () => {
  const doc = createStarterDoc();
  const room = doc.rooms[0];
  room.wall_sides[0].modules.push(createModule('curtain_box', 2800), createModule('beam', 2800));
  const out = buildPrintA4Svg(doc, room);
  assert.equal(out.overlapCount, 0, 'A4 print must have 0 label overlaps');
  assert.ok(out.svg.startsWith('<svg ') && out.svg.endsWith('</svg>'));
  assert.ok(['landscape', 'portrait'].includes(out.orientation));
  assert.ok(out.svg.includes('1 Trang A4'));
});

test('CadDxfAdapter exports valid AC1009 DXF with 1:1 mm layers (01_TUONG..09_COS)', () => {
  const doc = createStarterDoc();
  const room = doc.rooms[0];
  room.wall_sides[0].modules.push(createModule('socket', 2800), createModule('beam', 2800), createModule('curtain_box', 2800));
  room.columns_free.push({ id: 'FC1', kind: 'mid', x: 1800, y: 2000, r1_mm: 220, r2_mm: 220 });
  const dxf = buildRoomDxf(doc, room);
  assert.ok(dxf.startsWith('0\nSECTION\n2\nHEADER'));
  assert.ok(dxf.endsWith('0\nEOF\n'));
  for (const layer of ['01_TUONG', '02_COT', '03_DAM', '04_CUADI', '05_CUASO', '06_REM', '07_DIM', '08_MEP', '09_COS']) {
    assert.ok(dxf.includes(layer), `Missing CAD layer ${layer}`);
  }
  assert.ok(dxf.includes('3600.000'), 'Missing exact 1:1 mm coordinate 3600.000');
});

test('JsonBackupAdapter signs backup with checksum and detects corruption/tampering', async () => {
  const doc = createStarterDoc();
  const signed = await createSignedBackup(doc);
  assert.ok(signed.backup_meta?.checksum);
  const okRes = await verifyBackupChecksum(signed);
  assert.equal(okRes.ok, true);
  assert.equal(okRes.verified, true);

  const tampered = JSON.parse(JSON.stringify(signed));
  tampered.project.name = 'HACKED';
  const badRes = await verifyBackupChecksum(tampered);
  assert.equal(badRes.ok, false);
  assert.equal(badRes.error.code, 'ERR_CHECKSUM_MISMATCH');
});
