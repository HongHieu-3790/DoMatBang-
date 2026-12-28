const CACHE_NAME = 'domatbang-v10.10.3';
const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icon.svg',
  './src/main.js',
  './src/state/schema_defaults.js',
  './src/state/schema.js',
  './src/state/store.js',
  './src/data/shells_10.js',
  './src/data/open_shells.js',
  './src/data/townhouse_stair.js',
  './src/data/catalog.js',
  './src/data/feedback_config.js',
  './src/logic/geometry.js',
  './src/logic/wall_nodes.js',
  './src/logic/wall_column_topo.js',
  './src/logic/cad_dim.js',
  './src/logic/door_geom.js',
  './src/logic/curtain_cross_dim.js',
  './src/logic/overlay_layout.js',
  './src/logic/label_layout.js',
  './src/logic/compiler_helpers.js',
  './src/logic/compiler.js',
  './src/logic/invariants.js',
  './src/ui/styles.css',
  './src/ui/chrome.js',
  './src/ui/app_bindings.js',
  './src/ui/matrix_svg.js',
  './src/ui/matrix_custom_draw.js',
  './src/ui/matrix_stair_detail.js',
  './src/ui/matrix_stair_plan.js',
  './src/ui/matrix_bindings.js',
  './src/ui/matrix_view.js',
  './src/ui/canvas_primitives.js',
  './src/ui/canvas_draw.js',
  './src/ui/canvas_overlays.js',
  './src/ui/canvas_mep.js',
  './src/ui/canvas_diag.js',
  './src/ui/canvas_view.js',
  './src/ui/rapid_keypad.js',
  './src/ui/mobile_dim_presets.js',
  './src/ui/mobile_dim_sheet.js',
  './src/ui/inline_dim_input.js',
  './src/ui/inline_mep_bar.js',
  './src/ui/direct_edit.js',
  './src/ui/export_view.js',
  './src/ui/guide_modal.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const req = event.request;
  const isHtml = req.mode === 'navigate' || (req.headers.get('accept') || '').includes('text/html') || req.url.endsWith('/index.html');
  if (isHtml) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.status === 200 && req.url.startsWith(self.location.origin)) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
          }
          return res;
        })
        .catch(() => caches.match(req).then((c) => c || caches.match('./index.html')))
    );
    return;
  }
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.status === 200 && req.url.startsWith(self.location.origin)) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
        }
        return res;
      })
      .catch(() => caches.match(req))
  );
});
