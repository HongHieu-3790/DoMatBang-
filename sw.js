const CACHE_NAME = 'domatbang-v11.5.0';
const HTML_TIMEOUT_MS = 1500;
const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icon.svg',
  './src/version.js',
  './src/main.js',
  './src/adapters/idb_storage.js',
  './src/adapters/print_a4_adapter.js',
  './src/adapters/dxf_adapter.js',
  './src/adapters/json_backup_adapter.js',
  './src/state/schema_defaults.js',
  './src/state/migrations.js',
  './src/state/schema.js',
  './src/state/history_manager.js',
  './src/state/store_persistence.js',
  './src/state/store.js',
  './src/data/shells_10.js',
  './src/data/open_shells.js',
  './src/data/townhouse_stair.js',
  './src/data/townhouse_stair_helpers.js',
  './src/data/townhouse_ms_phuong.js',
  './src/data/catalog.js',
  './src/data/feedback_config.js',
  './src/logic/module_registry.js',
  './src/logic/mep_geom.js',
  './src/logic/furniture_layout.js',
  './src/logic/compile_cache.js',
  './src/logic/diag_solver.js',
  './src/logic/raycast_span.js',
  './src/logic/geometry.js',
  './src/logic/wall_nodes.js',
  './src/logic/wall_column_topo.js',
  './src/logic/cad_dim.js',
  './src/logic/door_geom.js',
  './src/logic/curtain_cross_dim.js',
  './src/logic/overlay_layout.js',
  './src/logic/label_layout.js',
  './src/logic/label_solver_2d.js',
  './src/logic/compiler_helpers.js',
  './src/logic/compiler.js',
  './src/logic/invariants.js',
  './src/ui/styles.css',
  './src/ui/styles/tokens.css',
  './src/ui/styles/layout.css',
  './src/ui/styles/editors.css',
  './src/ui/styles/matrix.css',
  './src/ui/styles/export_print.css',
  './src/ui/styles/mep_elevation.css',
  './src/ui/chrome.js',
  './src/ui/lazy_css.js',
  './src/ui/editor_controller.js',
  './src/ui/app_actions.js',
  './src/ui/app_bindings.js',
  './src/ui/matrix_svg.js',
  './src/ui/matrix_custom_draw.js',
  './src/ui/matrix_stair_detail.js',
  './src/ui/matrix_stair_plan.js',
  './src/ui/matrix_stair_plan_view.js',
  './src/ui/matrix_stair_plan_input.js',
  './src/ui/matrix_bindings.js',
  './src/ui/matrix_view.js',
  './src/ui/matrix_view_helpers.js',
  './src/ui/canvas_primitives.js',
  './src/ui/canvas_scene_cache.js',
  './src/ui/canvas_static_layer.js',
  './src/ui/canvas_dynamic_layer.js',
  './src/ui/canvas_draw.js',
  './src/ui/canvas_draw_parts.js',
  './src/ui/canvas_cross_dim.js',
  './src/ui/canvas_overlays.js',
  './src/ui/canvas_mep.js',
  './src/ui/canvas_mep_geom.js',
  './src/ui/canvas_furniture_layer.js',
  './src/ui/furniture_dock.js',
  './src/ui/mep_elevation_strip.js',
  './src/ui/mep_elevation_view.js',
  './src/ui/canvas_diag.js',
  './src/ui/canvas_input.js',
  './src/ui/canvas_view.js',
  './src/ui/rapid_keypad.js',
  './src/ui/mobile_dim_presets.js',
  './src/ui/mobile_dim_sheet.js',
  './src/ui/inline_dim_input.js',
  './src/ui/inline_mep_bar.js',
  './src/ui/direct_edit.js',
  './src/ui/photo_drawer.js',
  './src/ui/feedback_form.js',
  './src/ui/export_view.js',
  './src/ui/guide_modal.js'
];

function fetchWithTimeout(req, ms) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  return fetch(req, { signal: ctrl.signal }).finally(() => clearTimeout(timer));
}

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
      fetchWithTimeout(req, HTML_TIMEOUT_MS)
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
  // Cache-First + Background Stale-While-Revalidate for instant onsite/lie-fi startup
  event.respondWith(
    caches.match(req).then((cached) => {
      const net = fetch(req).then((res) => {
        if (res && res.status === 200 && req.url.startsWith(self.location.origin)) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
        }
        return res;
      }).catch(() => cached || new Response('Offline', { status: 503 }));
      return cached || net;
    })
  );
});
