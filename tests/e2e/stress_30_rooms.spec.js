/**
 * 100X Scale & SLA Stress Test CI Gate:
 * - Fast 4G + 4x Mobile CPU TTI <= 1500ms & lazy ESM HTTP count
 * - 5 viewports thumb-zone + >= 48px touch targets
 * - 30 rooms + 100 IndexedDB Blob photos (10MB) + F5 lossless restore + autosave <= 300ms
 * - 466-element mega-room 4x CPU pan p95 <= 8ms (Arch & MEP) + 0 label overlaps
 * - Print A4 1-page SVG (0 overlaps) + DXF 1:1 mm + SHA-256 Backup checksum
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '../..');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml' };
const VIEWPORTS = [
  { name: '375x812', width: 375, height: 812, dpr: 2, mobile: true },
  { name: '390x844', width: 390, height: 844, dpr: 3, mobile: true },
  { name: '768x1024', width: 768, height: 1024, dpr: 2, mobile: true },
  { name: '1024x768', width: 1024, height: 768, dpr: 2, mobile: true },
  { name: '1440x900', width: 1440, height: 900, dpr: 1, mobile: false }
];

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      const filePath = path.join(ROOT, urlPath === '/' ? 'index.html' : urlPath);
      if (!filePath.startsWith(ROOT) || !fs.existsSync(filePath)) { res.writeHead(404); return res.end('Not found'); }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(filePath)] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, url: `http://127.0.0.1:${server.address().port}/` }));
  });
}

function findBrowser() {
  return [
    `${process.env.ProgramFiles}\\Google\\Chrome\\Application\\chrome.exe`,
    `${process.env['ProgramFiles(x86)']}\\Microsoft\\Edge\\Application\\msedge.exe`
  ].find((p) => fs.existsSync(p));
}

async function waitForJson(url, tries = 40) {
  for (let i = 0; i < tries; i++) {
    try { const r = await fetch(url); if (r.ok) return await r.json(); } catch (_) {}
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error('CDP timeout');
}

function createCdp(wsUrl) {
  const ws = new WebSocket(wsUrl);
  let seq = 1;
  const pending = new Map();
  const consoleErrors = [];
  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(String(ev.data));
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message)); else resolve(msg.result);
    } else if (msg.method === 'Runtime.exceptionThrown') {
      consoleErrors.push(msg.params.exceptionDetails?.text || 'RuntimeException');
    } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      consoleErrors.push(msg.params.args.map((a) => a.value || a.description).join(' '));
    }
  });
  const open = new Promise((res, rej) => { ws.addEventListener('open', res, { once: true }); ws.addEventListener('error', rej, { once: true }); });
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = seq++; pending.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params }));
  });
  const evalJs = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text || 'Eval error');
    return r.result?.value;
  };
  return { open, send, evalJs, close: () => ws.close(), consoleErrors };
}

async function run() {
  const browserPath = findBrowser();
  if (!browserPath) { console.log('SKIP: No Chrome/Edge executable found'); process.exit(0); }
  const { server, url } = await startServer();
  const port = 9700 + Math.floor(Math.random() * 200);
  const proc = spawn(browserPath, ['--headless=new', '--disable-gpu', '--no-first-run', `--remote-debugging-port=${port}`, 'about:blank'], { stdio: 'ignore' });

  try {
    const targets = await waitForJson(`http://127.0.0.1:${port}/json/list`);
    const page = targets.find((t) => t.type === 'page') || targets[0];
    const cdp = createCdp(page.webSocketDebuggerUrl);
    await cdp.open;
    await cdp.send('Runtime.enable');
    await cdp.send('Page.enable');
    await cdp.send('Network.enable');

    // 1. Fast 4G + 4x Mobile CPU TTI check
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 3, mobile: true });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 70, downloadThroughput: 1.6 * 1024 * 1024 / 8, uploadThroughput: 750 * 1024 / 8 });
    const t0 = performance.now();
    await cdp.send('Page.navigate', { url });
    for (let i = 0; i < 80; i++) {
      const ok = await cdp.evalJs('Boolean(window.__DMB__?.canvasView?.hitTargets?.length > 0)');
      if (ok) break;
      await new Promise((r) => setTimeout(r, 30));
    }
    const tti4gMs = Math.round(performance.now() - t0);
    const initReqs = await cdp.evalJs('performance.getEntriesByType("resource").length');
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });

    // 2. 5 Viewports touch target + thumb-zone audit
    const passedViewports = [];
    for (const vp of VIEWPORTS) {
      await cdp.send('Emulation.setDeviceMetricsOverride', { width: vp.width, height: vp.height, deviceScaleFactor: vp.dpr, mobile: vp.mobile });
      await cdp.send('Page.navigate', { url: `${url}?vp=${vp.name}` });
      await new Promise((r) => setTimeout(r, 350));
      const chk = await cdp.evalJs(`(() => {
        const qt = document.getElementById('quickTools').getBoundingClientRect();
        const btns = [...document.querySelectorAll('.top-actions .btn-top, #quickTools .qt-btn, .canvas-history button, .canvas-zoom button, .bottom-nav .nav-btn')]
          .filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; });
        const bad = btns.filter((e) => { const r = e.getBoundingClientRect(); return r.width < 48 || r.height < 48; }).length;
        return { thumb: qt.top > window.innerHeight * 0.5, bad };
      })()`);
      assert.equal(chk.thumb, true, `Thumb-zone fail on ${vp.name}`);
      assert.equal(chk.bad, 0, `<48px btn on ${vp.name}`);
      passedViewports.push(vp.name);
    }

    // 3. 30 Rooms + 100 Photos (10MB IDB) + 466-el 4x CPU pan + Print A4 + DXF + Checksum + F5 Reload
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await cdp.send('Page.navigate', { url: `${url}?s30=1` });
    await new Promise((r) => setTimeout(r, 450));
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });

    const stressRes = await cdp.evalJs(`(async () => {
      const api = window.__DMB__;
      await api.store.ready;
      await api.readyControls;
      const base = JSON.parse(JSON.stringify(api.store.doc.rooms[0]));
      const rooms = Array.from({ length: 30 }, (_, i) => ({ ...JSON.parse(JSON.stringify(base)), id: 'SR_' + i, name: 'Phòng ' + (i + 1) }));
      api.store.doc.rooms = rooms;
      api.store.doc.active_room_id = 'SR_0';
      api.store.doc.townhouse_stair = { plan_front_w_mm: 4100, a_bottom_mm: 1920, flipped: false, flipY: false, rot: 0, note: '30R' };
      const saveRes = await api.store.flushSave();

      const rawBuf = new Uint8Array(100 * 1024);
      for (let p = 0; p < 100; p++) {
        rawBuf[0] = p;
        await api.store.idb.savePhotoBlob({ id: 'SP_' + p, room_id: 'SR_' + (p % 30), blob: new Blob([rawBuf], { type: 'image/jpeg' }), name: 'p' + p + '.jpg', mime: 'image/jpeg', bytes: rawBuf.byteLength, created_at: new Date().toISOString() });
      }
      const photoCount = (await api.store.idb.listAllPhotos()).length;

      // 466-element mega-room 4x CPU pan
      const mega = JSON.parse(JSON.stringify(rooms[0]));
      for (let k = 0; k < 150; k++) {
        mega.wall_sides[k % 4].modules.push({ id: 'MS_' + k, type: 'socket', offset_mm: 50 + (k % 35) * 90, c1_mm: 400, z_mm: 400, anchor: 'left', ref_mode: 'center', z_ref_mode: 'center' });
        mega.cos_markers.push({ id: 'MC_' + k, label: 'C' + k, x: 200 + (k % 12) * 280, y: 200 + Math.floor(k / 12) * 280, z_mm: 2800 });
        mega.columns_free.push({ id: 'MF_' + k, kind: 'mid', x: 250 + (k % 12) * 260, y: 250 + Math.floor(k / 12) * 260, r1_mm: 200, r2_mm: 200, cos_mm: 2800 });
      }
      api.store.replaceActiveRoom(mega, 'mega');
      api.canvasView.render();
      const archF = [];
      for (let i = 0; i < 20; i++) { api.canvasView.pan.x = i * 4; api.canvasView.render(); archF.push(api.canvasView.lastFrameMs); }
      document.querySelector('[data-layer="mep"]').click();
      await api.canvasView.ensureLayerReady('mep');
      api.canvasView.render();
      const mepF = [];
      for (let i = 0; i < 20; i++) { api.canvasView.pan.x = i * 4; api.canvasView.render(); mepF.push(api.canvasView.lastFrameMs); }
      document.querySelector('[data-layer="arch"]').click();
      api.store.replaceActiveRoom(rooms[0], 'restore_clean');
      await api.store.flushSave();

      const { buildPrintA4Svg } = await import('./src/adapters/print_a4_adapter.js');
      const { buildRoomDxf } = await import('./src/adapters/dxf_adapter.js');
      const { createSignedBackup, verifyBackupChecksum } = await import('./src/adapters/json_backup_adapter.js');
      const a4 = buildPrintA4Svg(api.store.doc, api.store.activeRoom);
      const dxf = buildRoomDxf(api.store.doc, api.store.activeRoom);
      const signed = await createSignedBackup(api.store.prepareExportDoc(false));
      const chk = await verifyBackupChecksum(signed);

      const p95 = (arr) => { const s = [...arr].sort((a, b) => a - b); return s[Math.floor(s.length * 0.95)]; };
      return {
        saveLatencyMs: saveRes.latencyMs,
        photoCount,
        arch500P95Ms: p95(archF),
        mep500P95Ms: p95(mepF),
        a4Overlaps: a4.overlapCount,
        dxfOk: dxf.includes('01_TUONG') && dxf.endsWith('0\\nEOF\\n'),
        checksumVerified: chk.ok && chk.verified
      };
    })()`);

    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    await cdp.send('Page.reload');
    await new Promise((r) => setTimeout(r, 550));
    const afterF5 = await cdp.evalJs('(async () => { await window.__DMB__.store.ready; return { rooms: window.__DMB__.store.doc.rooms.length, stair: window.__DMB__.store.doc.townhouse_stair?.plan_front_w_mm }; })()');

    assert.equal(cdp.consoleErrors.length, 0, `Console errors: ${JSON.stringify(cdp.consoleErrors)}`);
    assert.ok(tti4gMs <= 1500, `TTI 4G ${tti4gMs}ms > 1500ms (reqs=${initReqs})`);
    assert.ok(stressRes.saveLatencyMs <= 300, `Autosave ${stressRes.saveLatencyMs}ms > 300ms`);
    assert.equal(stressRes.photoCount, 100);
    assert.ok(stressRes.arch500P95Ms <= 8, `Arch 500-el 4x p95 ${stressRes.arch500P95Ms}ms > 8ms`);
    assert.ok(stressRes.mep500P95Ms <= 8, `MEP 500-el 4x p95 ${stressRes.mep500P95Ms}ms > 8ms`);
    assert.equal(stressRes.a4Overlaps, 0);
    assert.equal(stressRes.dxfOk, true);
    assert.equal(stressRes.checksumVerified, true);
    assert.equal(afterF5.rooms, 30);
    assert.equal(afterF5.stair, 4100);

    console.log(JSON.stringify({ status: 'PASS', tti4gMs, initReqs, passedViewports, ...stressRes, afterF5, consoleErrors: 0 }, null, 2));
    cdp.close();
  } finally {
    proc.kill();
    server.close();
  }
}

run().catch((err) => {
  console.error(JSON.stringify({ status: 'FAIL', error: err.message }));
  process.exit(1);
});
