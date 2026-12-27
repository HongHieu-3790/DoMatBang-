// Interactive Mindmap & Quick User Guide modal for DoMatBang -> SketchUp 3D workflow.
const RBZ_HREF = './downloads/HH_FloorPlan_Importer_v1.0.1.rbz';
const RBZ_NAME = 'HH_FloorPlan_Importer_v1.0.1.rbz';

const MINDMAP_SVG = `
<svg class="gd-map" viewBox="0 0 920 420" role="img" aria-label="Sơ đồ tư duy quy trình ĐoMặtBằng sang SketchUp 3D">
  <defs>
    <filter id="gdShadow" x="-10%" y="-10%" width="120%" height="130%">
      <feDropShadow dx="0" dy="3" stdDeviation="4" flood-color="#000" flood-opacity="0.35"/>
    </filter>
  </defs>
  <!-- Branch connectors -->
  <path d="M460 210 C380 210, 345 78, 285 78" stroke="#14b8a6" stroke-width="2.5" fill="none"/>
  <path d="M460 210 C370 210, 340 210, 285 210" stroke="#f59e0b" stroke-width="2.5" fill="none"/>
  <path d="M460 210 C380 210, 345 342, 285 342" stroke="#38bdf8" stroke-width="2.5" fill="none"/>
  <path d="M460 210 C540 210, 575 118, 635 118" stroke="#a78bfa" stroke-width="2.5" fill="none"/>
  <path d="M460 210 C540 210, 575 300, 635 300" stroke="#34d399" stroke-width="2.5" fill="none"/>

  <!-- Center Node -->
  <g filter="url(#gdShadow)">
    <rect x="372" y="168" width="176" height="84" rx="16" fill="#0f766e" stroke="#2dd4bf" stroke-width="2.5"/>
    <text x="460" y="201" text-anchor="middle" fill="#f8fafc" font-size="16" font-weight="800">ĐoMặtBằng → 3D</text>
    <text x="460" y="222" text-anchor="middle" fill="#99f6e4" font-size="11" font-weight="600">Đến là đo, về là có</text>
    <text x="460" y="239" text-anchor="middle" fill="#ccfbf1" font-size="10">Offline PWA • Đơn vị mm</text>
  </g>

  <!-- 1. Khởi tạo (top-left) -->
  <g filter="url(#gdShadow)">
    <rect x="75" y="34" width="210" height="88" rx="12" fill="#111827" stroke="#14b8a6" stroke-width="2"/>
    <text x="180" y="57" text-anchor="middle" fill="#2dd4bf" font-size="13" font-weight="800">1. Khởi tạo mặt bằng</text>
    <text x="90" y="77" fill="#e2e8f0" font-size="11">• Ma trận 10 mẫu phòng chuẩn</text>
    <text x="90" y="94" fill="#e2e8f0" font-size="11">• Tự vẽ / Nhà phố cầu thang</text>
    <text x="90" y="111" fill="#94a3b8" font-size="10">Nút: Ma trận (góc trên trái)</text>
  </g>

  <!-- 2. Hiện trạng (mid-left) -->
  <g filter="url(#gdShadow)">
    <rect x="42" y="152" width="243" height="116" rx="12" fill="#111827" stroke="#f59e0b" stroke-width="2"/>
    <text x="163" y="175" text-anchor="middle" fill="#fbbf24" font-size="13" font-weight="800">2. Đo hiện trạng (mm)</text>
    <text x="57" y="195" fill="#e2e8f0" font-size="11">• Chạm số kích thước để nhập mm</text>
    <text x="57" y="212" fill="#e2e8f0" font-size="11">• Công cụ: Cos • Dầm • Rèm • Chéo</text>
    <text x="57" y="229" fill="#e2e8f0" font-size="11">• Chéo 1m×1m tự tính góc vuông/tù</text>
    <text x="57" y="246" fill="#94a3b8" font-size="10">• 2 ngón zoom • 1 ngón kéo • Tỉ lệ</text>
  </g>

  <!-- 3. Điện nước MEP (bottom-left) -->
  <g filter="url(#gdShadow)">
    <rect x="75" y="294" width="210" height="96" rx="12" fill="#111827" stroke="#38bdf8" stroke-width="2"/>
    <text x="180" y="317" text-anchor="middle" fill="#7dd3fc" font-size="13" font-weight="800">3. Điện nước (MEP)</text>
    <text x="90" y="337" fill="#e2e8f0" font-size="11">• Chuyển tab "Điện nước"</text>
    <text x="90" y="354" fill="#e2e8f0" font-size="11">• Gắn Ổ cắm • Ống nước • ĐH</text>
    <text x="90" y="371" fill="#e2e8f0" font-size="11">• Đổi mốc đo trái/phải, cao độ</text>
  </g>

  <!-- 4. Lưu & Xuất (top-right) -->
  <g filter="url(#gdShadow)">
    <rect x="635" y="64" width="243" height="108" rx="12" fill="#111827" stroke="#a78bfa" stroke-width="2"/>
    <text x="756" y="87" text-anchor="middle" fill="#c4b5fd" font-size="13" font-weight="800">4. Lưu &amp; Xuất JSON</text>
    <text x="650" y="107" fill="#e2e8f0" font-size="11">• Tự lưu trình duyệt (mở lại vẽ tiếp)</text>
    <text x="650" y="124" fill="#e2e8f0" font-size="11">• Nút "Gửi" → tải/chia sẻ .json (Zalo)</text>
    <text x="650" y="141" fill="#e2e8f0" font-size="11">• Tab Xuất file → Prompt YAML 3D AI</text>
    <text x="650" y="158" fill="#94a3b8" font-size="10">• Schema v1.1 tương thích ngược v1.0</text>
  </g>

  <!-- 5. SketchUp 3D (bottom-right) -->
  <g filter="url(#gdShadow)">
    <rect x="635" y="236" width="243" height="128" rx="12" fill="#111827" stroke="#34d399" stroke-width="2"/>
    <text x="756" y="259" text-anchor="middle" fill="#6ee7b7" font-size="13" font-weight="800">5. Dựng 3D SketchUp</text>
    <text x="650" y="279" fill="#e2e8f0" font-size="11">• Tải Plugin SU (.rbz) trên thanh trên</text>
    <text x="650" y="296" fill="#e2e8f0" font-size="11">• Extensions → Extension Manager</text>
    <text x="650" y="313" fill="#e2e8f0" font-size="11">• Install Extension → chọn file .rbz</text>
    <text x="650" y="330" fill="#e2e8f0" font-size="11">• Kéo thả file .json → Dựng 3D ngay</text>
    <text x="650" y="347" fill="#94a3b8" font-size="10">Góc khuyết vuông • Dim mặt tường • Tag HH</text>
  </g>
</svg>
`;

const STEPS_HTML = `
  <div class="gd-grid">
    <div class="card">
      <h3>Bước 1 — Chọn mẫu &amp; mở mặt bằng</h3>
      <p>Bấm <b>Ma trận</b> để chọn 1 trong 10 mẫu phòng chuẩn, chế độ <b>Tự vẽ</b> hoặc mẫu <b>Nhà phố</b> (kèm trích mặt đứng chiếu nghỉ cầu thang).</p>
    </div>
    <div class="card">
      <h3>Bước 2 — Nhập kích thước hiện trạng</h3>
      <p>Chạm trực tiếp vào con số để nhập theo <b>mm</b>. Dùng nút <b>Cos</b>, <b>Dầm</b>, <b>Rèm</b>, <b>Chéo</b> (góc 1m×1m ngoài đường dim tự tính góc vuông/tù). Dùng 2 ngón phóng to/thu nhỏ, 1 ngón kéo mặt bằng.</p>
    </div>
    <div class="card">
      <h3>Bước 3 — Đánh dấu Điện nước (MEP)</h3>
      <p>Chuyển sang lớp <b>Điện nước</b> góc trên phải của khung vẽ, chọn <b>Ổ cắm</b> / <b>Ống nước</b> / <b>Điều hòa</b> rồi chạm tường. Đổi hướng đo trái/phải giữ nguyên vị trí tâm; bấm <b>×</b> đỏ để xóa riêng từng thiết bị.</p>
    </div>
    <div class="card">
      <h3>Bước 4 — Lưu &amp; xuất file .json</h3>
      <p>Bấm <b>Lưu</b> để ghi ngay vào trình duyệt (mở lại vẽ tiếp), hoặc bấm <b>Gửi</b> để tải/gửi file <code>.json</code> qua Zalo, iMessage, Drive về máy tính.</p>
    </div>
    <div class="card">
      <h3>Bước 5 — Cài Plugin &amp; dựng 3D SketchUp</h3>
      <p>Tải file <b><code>${RBZ_NAME}</code></b> bằng nút <b>SU .rbz</b> trên thanh công cụ → mở SketchUp → <b>Extensions → Extension Manager → Install Extension</b> → chọn file <code>.rbz</code>. Sau đó mở plugin và <b>kéo thả file .json</b> vào là tự dựng mô hình 3D góc khuyết, có dim cao độ mặt trong tường và gắn Tag chuẩn.</p>
    </div>
    <div class="card">
      <h3>Mẹo &amp; Đóng góp ý kiến</h3>
      <p>Nhấn <b>Undo/Redo</b> (<code>Ctrl+Z</code> / <code>Ctrl+Y</code>) để hoàn tác bất kỳ thao tác nào. Khi gặp lỗi hoặc cần tính năng mới, vào tab <b>Xuất file → Đóng góp ý kiến cộng đồng</b> (hỗ trợ đính kèm ảnh chụp).</p>
    </div>
  </div>
`;

let bound = false;

function ensureGuideModal() {
  const modal = document.getElementById('guideModal');
  if (!modal) return null;
  if (!bound) {
    modal.innerHTML = `
      <div class="mx-shell">
        <div class="mx-top">
          <div class="mx-title-wrap">
            <strong>Hướng dẫn &amp; Mindmap</strong>
            <span class="mx-badge">ĐoMặtBằng → SU 3D</span>
          </div>
          <div class="gd-top-btns">
            <a class="btn-primary gd-dl" href="${RBZ_HREF}" download="${RBZ_NAME}">⬇ Tải Plugin SU (.rbz)</a>
            <button type="button" class="btn-ghost" id="gdCloseBtn">Đóng</button>
          </div>
        </div>
        <div class="gd-scroll">
          <div class="gd-map-card">${MINDMAP_SVG}</div>
          ${STEPS_HTML}
        </div>
      </div>
    `;
    modal.querySelector('#gdCloseBtn').addEventListener('click', closeGuideModal);
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && modal.classList.contains('open')) closeGuideModal();
    });
    bound = true;
  }
  return modal;
}

export function openGuideModal() {
  const modal = ensureGuideModal();
  if (modal) modal.classList.add('open');
}

export function closeGuideModal() {
  const modal = document.getElementById('guideModal');
  if (modal) modal.classList.remove('open');
}
