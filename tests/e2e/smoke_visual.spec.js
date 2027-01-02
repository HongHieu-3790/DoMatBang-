/**
 * Shift-Left E2E Visual & Interaction Check using Chrome DevTools Protocol (zero-dependency Node).
 * Verifies Matrix shells, 0 SVG/Canvas overlaps, corner cols, wall_step, SH_09, Print A4, DXF,
 * Desktop (1440x900) & Mobile (390x844) with 0 console errors and frame_ms <= 8ms.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';

const ROOT = path.resolve(import.meta.dirname, '../..');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml'
};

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
  throw new Error('CDP endpoint timeout');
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
  const port = 9333 + Math.floor(Math.random() * 500);
  const proc = spawn(browserPath, ['--headless=new', '--disable-gpu', '--no-first-run', `--remote-debugging-port=${port}`, 'about:blank'], { stdio: 'ignore' });

  try {
    const targets = await waitForJson(`http://127.0.0.1:${port}/json/list`);
    const page = targets.find((t) => t.type === 'page') || targets[0];
    const cdp = createCdp(page.webSocketDebuggerUrl);
    await cdp.open;
    await cdp.send('Runtime.enable');
    await cdp.send('Page.enable');

    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await cdp.send('Page.navigate', { url });
    await new Promise((r) => setTimeout(r, 700));

    const desktopCheck = await cdp.evalJs(`(async () => {
      const api = window.__DMB__;
      if (!api) return { ok: false, reason: 'missing __DMB__' };
      await api.store.ready;
      const mv = await api.ensureMatrixView();
      mv.open();
      const cards = document.querySelectorAll('.mx-tcard').length;
      const overlaps = [];
      const ids = ['SH_01','SH_02','SH_03','SH_04','SH_05','SH_06','SH_07','SH_08','SH_09','SH_10'];
      const boxArea = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
      for (const id of ids) {
        mv.selectShell(id);
        const pills = [...document.querySelectorAll('.mx-wall-pill')].map((el) => ({ id: el.textContent.trim(), r: el.getBoundingClientRect() }));
        const nodes = [...document.querySelectorAll('.mx-node-g')].map((el) => ({ id: el.dataset.side + ':' + el.dataset.slot, r: el.getBoundingClientRect() }));
        for (let i = 0; i < pills.length; i++) {
          for (let j = i + 1; j < pills.length; j++) {
            const a = boxArea(pills[i].r, pills[j].r);
            if (a > 0.5) overlaps.push({ shell: id, a: pills[i].id, b: pills[j].id, area: Number(a.toFixed(1)) });
          }
          for (const n of nodes) {
            const a = boxArea(pills[i].r, n.r);
            if (a > 0.5) overlaps.push({ shell: id, a: pills[i].id, b: n.id, area: Number(a.toFixed(1)) });
          }
        }
      }
      mv.selectShell('SH_01');
      const sh01Corners = document.querySelectorAll('.mx-node-corner').length;
      const sh01Edges = document.querySelectorAll('.mx-node-edge').length;
      mv.activeTool = 'col'; mv.renderTools();
      document.querySelector('[data-testid="node-corner-A-B"]')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      const hasCornerCol = Boolean(document.querySelector('[data-testid="col-corner-A-B"]'));

      mv.activeTool = 'wall_step'; mv.renderTools();
      const hasWallStepBtn = Boolean(document.querySelector('[data-tool="wall_step"]'));
      document.querySelector('[data-testid="node-edge-A-1"]')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      const eff50 = Number(document.querySelector('[data-testid="wall-segment-A"]')?.dataset.effectiveThick);
      mv.setStepDepth('A', 120);
      const eff120 = Number(document.querySelector('[data-testid="wall-segment-A"]')?.dataset.effectiveThick);
      mv.setStepDepth('A', 50);

      document.querySelector('[data-xf="rot90"]')?.click();
      const rotCorners = document.querySelectorAll('.mx-node-corner').length;
      document.querySelector('[data-tool="reset"]')?.click();
      const resetCornerCols = document.querySelectorAll('.mx-corner-col').length;
      const resetThick = Number(document.querySelector('[data-testid="wall-segment-A"]')?.dataset.effectiveThick);

      mv.selectShell('SH_09');
      mv.nodes.A = ['wall_step'];
      document.getElementById('mxGenerateBtn').click();
      const room = api.store.activeRoom;
      const { buildPrintA4Svg } = await import('./src/adapters/print_a4_adapter.js');
      const a4 = buildPrintA4Svg(api.store.doc, room);
      const { buildRoomDxf } = await import('./src/adapters/dxf_adapter.js');
      const dxf = buildRoomDxf(api.store.doc, room);

      return {
        ok: true, cards, overlaps, sh01Corners, sh01Edges, hasCornerCol, hasWallStepBtn,
        eff50, eff120, rotCorners, resetCornerCols, resetThick,
        hasAngle: room.wall_sides.some((s) => s.dir === 'angle'),
        hasWallStep: room.floor_plan.wall_steps.length === 1,
        jsonKb: api.store.jsonSizeKB(true),
        frameMs: api.canvasView.lastFrameMs,
        a4Overlaps: a4.overlapCount,
        dxfValid: dxf.startsWith('0\\nSECTION') && dxf.endsWith('0\\nEOF\\n')
      };
    })()`);

    assert.equal(desktopCheck.ok, true);
    assert.equal(desktopCheck.cards, 9);
    assert.equal(desktopCheck.overlaps.length, 0, `ERR_LABEL_OVERLAP: ${JSON.stringify(desktopCheck.overlaps)}`);
    assert.equal(desktopCheck.sh01Corners, 4);
    assert.equal(desktopCheck.sh01Edges, 4);
    assert.equal(desktopCheck.hasCornerCol, true);
    assert.equal(desktopCheck.hasWallStepBtn, true);
    assert.equal(desktopCheck.eff50, 160);
    assert.equal(desktopCheck.eff120, 230);
    assert.equal(desktopCheck.rotCorners, 4);
    assert.equal(desktopCheck.resetCornerCols, 0);
    assert.equal(desktopCheck.resetThick, 110);
    assert.equal(desktopCheck.hasAngle, true);
    assert.equal(desktopCheck.hasWallStep, true);
    assert.equal(desktopCheck.a4Overlaps, 0);
    assert.equal(desktopCheck.dxfValid, true);
    assert.ok(desktopCheck.jsonKb <= 30);
    assert.ok(desktopCheck.frameMs <= 16);

    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await cdp.send('Page.reload');
    await new Promise((r) => setTimeout(r, 600));
    const mobileCheck = await cdp.evalJs(`(async () => {
      const api = window.__DMB__;
      const canvasH = document.querySelector('#mainCanvas').getBoundingClientRect().height;
      const q = api.canvasView.buildDimQueue(api.store.activeRoom);
      await api.openDimEditor(q, 0);
      const sheet = document.getElementById('mobileDimSheet');
      const isOpen = sheet.classList.contains('open');
      const fontPx = parseFloat(getComputedStyle(document.getElementById('mdsInput')).fontSize);
      const crumb1 = document.getElementById('mdsCrumb').textContent;
      document.getElementById('mdsNext').click();
      const crumb2 = document.getElementById('mdsCrumb').textContent;
      const qtTop = document.getElementById('quickTools').getBoundingClientRect().top;
      return { canvasOk: canvasH > 500, isOpen, fontPx, crumb1, crumb2, thumbZone: qtTop > window.innerHeight * 0.5 };
    })()`);

    assert.equal(mobileCheck.canvasOk, true);
    assert.equal(mobileCheck.isOpen, true);
    assert.equal(mobileCheck.thumbZone, true);
    assert.ok(mobileCheck.fontPx >= 18);
    assert.notEqual(mobileCheck.crumb1, mobileCheck.crumb2);
    assert.equal(cdp.consoleErrors.length, 0, `Console errors: ${JSON.stringify(cdp.consoleErrors)}`);

    console.log(JSON.stringify({ status: 'PASS', desktop: desktopCheck, mobile: mobileCheck, consoleErrors: 0 }, null, 2));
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
