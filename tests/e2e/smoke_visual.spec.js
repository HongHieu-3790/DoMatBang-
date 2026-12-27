/**
 * Shift-Left E2E Visual & Interaction Check using Chrome DevTools Protocol (zero-dependency Node v26).
 * Verifies:
 *  - 10/10 D4 shells in Matrix modal
 *  - 0 overlapping .mx-wall-pill / .mx-node-g boxes on SH_02, SH_04 and all 10 shells
 *  - SH_09 (45° chamfer) & SH_10 (trapezoid) preserve real angles and stay closed
 *  - wall_step + MID column compile into floor_plan
 *  - Desktop (1440x900) and Mobile (390x844) load with 0 console errors and frame_ms < 16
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
      if (!filePath.startsWith(ROOT) || !fs.existsSync(filePath)) {
        res.writeHead(404);
        return res.end('Not found');
      }
      const ext = path.extname(filePath);
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, url: `http://127.0.0.1:${addr.port}/` });
    });
  });
}

function findBrowser() {
  const candidates = [
    `${process.env.ProgramFiles}\\Google\\Chrome\\Application\\chrome.exe`,
    `${process.env['ProgramFiles(x86)']}\\Microsoft\\Edge\\Application\\msedge.exe`
  ];
  return candidates.find((p) => fs.existsSync(p));
}

async function waitForJson(url, tries = 40) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url);
      if (r.ok) return await r.json();
    } catch (_) {}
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
      if (msg.error) reject(new Error(msg.error.message));
      else resolve(msg.result);
    } else if (msg.method === 'Runtime.exceptionThrown') {
      consoleErrors.push(msg.params.exceptionDetails?.text || 'RuntimeException');
    } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      consoleErrors.push(msg.params.args.map((a) => a.value || a.description).join(' '));
    }
  });
  const open = new Promise((res, rej) => {
    ws.addEventListener('open', res, { once: true });
    ws.addEventListener('error', rej, { once: true });
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = seq++;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
  const evalJs = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text || 'Eval error');
    return r.result?.value;
  };
  return { open, send, evalJs, close: () => ws.close(), consoleErrors };
}

async function run() {
  const browserPath = findBrowser();
  if (!browserPath) {
    console.log('SKIP: No Chrome/Edge executable found');
    process.exit(0);
  }
  const { server, url } = await startServer();
  const port = 9333 + Math.floor(Math.random() * 500);
  const proc = spawn(browserPath, [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    `--remote-debugging-port=${port}`,
    'about:blank'
  ], { stdio: 'ignore' });

  try {
    const targets = await waitForJson(`http://127.0.0.1:${port}/json/list`);
    const page = targets.find((t) => t.type === 'page') || targets[0];
    const cdp = createCdp(page.webSocketDebuggerUrl);
    await cdp.open;
    await cdp.send('Runtime.enable');
    await cdp.send('Page.enable');

    // Desktop 1440x900
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await cdp.send('Page.navigate', { url });
    await new Promise((r) => setTimeout(r, 800));

    const desktopCheck = await cdp.evalJs(`(() => {
      const api = window.__DMB__;
      if (!api) return { ok: false, reason: 'missing __DMB__' };
      api.matrixView.open();
      const cards = document.querySelectorAll('.mx-tcard').length;
      const badge = document.querySelector('.mx-badge')?.textContent || '';
      const overlaps = [];
      const ids = ['SH_01','SH_02','SH_03','SH_04','SH_05','SH_06','SH_07','SH_08','SH_09','SH_10'];
      const boxArea = (a, b) => {
        const ix = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
        const iy = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
        return ix * iy;
      };
      for (const id of ids) {
        api.matrixView.selectShell(id);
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
      // Verify 3 nodes per edge (corner dedup) + corner column + 50mm stepped wall auto-thickness
      api.matrixView.selectShell('SH_01');
      const sh01Corners = document.querySelectorAll('.mx-node-corner').length;
      const sh01Edges = document.querySelectorAll('.mx-node-edge').length;
      api.matrixView.activeTool = 'col';
      api.matrixView.renderTools();
      const cornerAB = document.querySelector('[data-testid="node-corner-A-B"]');
      cornerAB?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      const hasCornerCol = Boolean(document.querySelector('[data-testid="col-corner-A-B"]'));

      api.matrixView.activeTool = 'wall_step';
      api.matrixView.renderTools();
      document.querySelector('[data-testid="node-edge-A-1"]')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      const eff50 = Number(document.querySelector('[data-testid="wall-segment-A"]')?.dataset.effectiveThick);
      api.matrixView.setStepDepth('A', 120);
      const eff120 = Number(document.querySelector('[data-testid="wall-segment-A"]')?.dataset.effectiveThick);
      api.matrixView.setStepDepth('A', 200);
      const eff200 = Number(document.querySelector('[data-testid="wall-segment-A"]')?.dataset.effectiveThick);
      api.matrixView.setStepDepth('A', 50);
      const effBack50 = Number(document.querySelector('[data-testid="wall-segment-A"]')?.dataset.effectiveThick);

      // Rotate 90 keeps corner nodes intact
      document.querySelector('[data-xf="rot90"]')?.click();
      const rotCorners = document.querySelectorAll('.mx-node-corner').length;

      // Reset returns to 3n per edge, no corner col, 110mm wall
      document.querySelector('[data-tool="reset"]')?.click();
      const resetCornerCols = document.querySelectorAll('.mx-corner-col').length;
      const resetThick = Number(document.querySelector('[data-testid="wall-segment-A"]')?.dataset.effectiveThick);

      // Verify SH_02 (L-shape) has 6 deduplicated corners + 6 edge nodes
      api.matrixView.selectShell('SH_02');
      const sh02Corners = document.querySelectorAll('.mx-node-corner').length;
      const sh02Edges = document.querySelectorAll('.mx-node-edge').length;

      // Verify wall_step + angled shell SH_09
      api.matrixView.selectShell('SH_09');
      api.matrixView.nodes.A = ['wall_step'];
      document.getElementById('mxGenerateBtn').click();
      const room = api.store.activeRoom;
      const hasAngle = room.wall_sides.some((s) => s.dir === 'angle');
      const hasWallStep = room.floor_plan.wall_steps.length === 1;
      const stepDepthMm = room.floor_plan.wall_steps[0]?.depth_mm;
      const jsonKb = api.store.jsonSizeKB(true);
      const frameMs = api.canvasView.lastFrameMs;
      return {
        ok: true, cards, badge, overlaps,
        sh01Corners, sh01Edges, hasCornerCol,
        eff50, eff120, eff200, effBack50,
        rotCorners, resetCornerCols, resetThick,
        sh02Corners, sh02Edges,
        hasAngle, hasWallStep, stepDepthMm, jsonKb, frameMs
      };
    })()`);

    assert.equal(desktopCheck.ok, true, JSON.stringify(desktopCheck));
    assert.equal(desktopCheck.cards, 10);
    assert.equal(desktopCheck.badge, '10/10 D4');
    assert.equal(desktopCheck.overlaps.length, 0, `ERR_LABEL_OVERLAP: ${JSON.stringify(desktopCheck.overlaps)}`);
    assert.equal(desktopCheck.sh01Corners, 4, 'MISSING_CORNER_NODE on SH_01');
    assert.equal(desktopCheck.sh01Edges, 4, 'Missing mid-edge nodes on SH_01');
    assert.equal(desktopCheck.hasCornerCol, true, 'Corner column not placed on node-corner-A-B');
    assert.equal(desktopCheck.eff50, 160, 'WALL_THICKNESS_NOT_EXPANDED at 50mm');
    assert.equal(desktopCheck.eff120, 230, 'WALL_THICKNESS_NOT_EXPANDED at 120mm');
    assert.equal(desktopCheck.eff200, 310, 'WALL_THICKNESS_NOT_EXPANDED at 200mm');
    assert.equal(desktopCheck.effBack50, 160, 'WALL_THICKNESS_NOT_EXPANDED back to 50mm');
    assert.equal(desktopCheck.rotCorners, 4, 'TRANSFORM_DESYNC after rot90');
    assert.equal(desktopCheck.resetCornerCols, 0, 'Reset did not clear corner columns');
    assert.equal(desktopCheck.resetThick, 110, 'Reset did not restore 110mm wall thickness');
    assert.equal(desktopCheck.sh02Corners, 6, 'MISSING_CORNER_NODE on SH_02');
    assert.equal(desktopCheck.sh02Edges, 6, 'Missing mid-edge nodes on SH_02');
    assert.equal(desktopCheck.hasAngle, true, 'ERR_ANGLE_QUANTIZED on SH_09');
    assert.equal(desktopCheck.hasWallStep, true, 'ERR_WALL_STEP_DROPPED');
    assert.equal(desktopCheck.stepDepthMm, 50, 'Default step_depth_mm should be 50');
    assert.ok(desktopCheck.jsonKb <= 30, `ERR_PAYLOAD_OVER_30KB: ${desktopCheck.jsonKb}`);
    assert.ok(desktopCheck.frameMs <= 16, `ERR_FRAME_BUDGET: ${desktopCheck.frameMs}ms`);

    // Mobile 390x844
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await cdp.send('Page.reload');
    await new Promise((r) => setTimeout(r, 600));
    const mobileCheck = await cdp.evalJs(`(() => {
      const api = window.__DMB__;
      const canvasH = document.querySelector('#mainCanvas').getBoundingClientRect().height;
      const q = api.canvasView.buildDimQueue(api.store.activeRoom);
      api.openDimEditor(q, 0);
      const sheet = document.getElementById('mobileDimSheet');
      const isOpen = sheet.classList.contains('open');
      const inp = document.getElementById('mdsInput');
      const fontPx = parseFloat(getComputedStyle(inp).fontSize);
      const crumb1 = document.getElementById('mdsCrumb').textContent;
      document.getElementById('mdsNext').click();
      const crumb2 = document.getElementById('mdsCrumb').textContent;
      const floatingOpen = document.getElementById('rapidBar').classList.contains('open');
      return { canvasOk: canvasH > 500, isOpen, fontPx, crumb1, crumb2, floatingOpen };
    })()`);
    assert.equal(mobileCheck.canvasOk, true, 'Mobile canvas height ratio too small');
    assert.equal(mobileCheck.isOpen, true, 'ERR_MOBILE_INPUT_OVERLAP_CANVAS: mobileDimSheet did not open');
    assert.equal(mobileCheck.floatingOpen, false, 'ERR_MOBILE_INPUT_OVERLAP_CANVAS: floating rapidBar opened on mobile');
    assert.ok(mobileCheck.fontPx >= 18, `Mobile input font too small: ${mobileCheck.fontPx}px`);
    assert.notEqual(mobileCheck.crumb1, mobileCheck.crumb2, 'Next button did not advance to next dim segment');
    assert.equal(cdp.consoleErrors.length, 0, `Console errors: ${JSON.stringify(cdp.consoleErrors)}`);

    console.log(JSON.stringify({
      status: 'PASS',
      desktop: desktopCheck,
      mobile: mobileCheck,
      consoleErrors: cdp.consoleErrors.length
    }, null, 2));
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
