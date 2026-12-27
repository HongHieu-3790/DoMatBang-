# ĐoMặtBằng — Project Rules

Quy tắc bắt buộc cho AI agent khi chỉnh sửa PWA **ĐoMặtBằng** (Zero-Build ES Modules, Offline PWA, `mm`, lọt lòng).

## 1. Kiến Trúc & Ràng Buộc Kỹ Thuật
- **Zero-Build Native ES Modules**: Tách 3 lớp `src/state` / `src/data` – `src/logic` (0 DOM) – `src/ui`. Không thêm bundler nặng.
- **Giới hạn `<= 300` dòng/tệp**: Khi tệp chạm `~280` dòng (đặc biệt `compiler.js`, `canvas_draw.js`, `matrix_view.js`), tách helper sang module mới thay vì phình file.
- **Tương thích ngược & Dung lượng**: Khóa JSON Schema `v1.1` (nạp ngược 100% `v1.0`), file export 1 phòng `<= 30 KB`, `localStorage` debounce `250ms`.
- **Service Worker**: Dùng **Network-First** (fallback cache) cho HTML/JS/CSS nội bộ; mọi thay đổi phải tăng `CACHE_NAME` và thêm module mới vào `ASSETS` trong `sw.js`; nhắc người dùng `F5`/`Ctrl + F5`.
- **ID duy nhất & Xóa an toàn**: `normalizeModule()` phải đẩy `seqCounter` vượt mọi `M<số>` khi nạp; `placeMepOnSide()` kiểm tra trùng ID toàn phòng; mọi thao tác xóa thiết bị MEP phải khóa `MEP_TYPES.has(m.type)` để không xóa nhầm tường/cửa.

## 2. Bất Biến CAD & Mobile UX
- **Canvas 2D góc tường**: Giữ chế độ `open_butt_corner` (cạnh tường chữ nhật dừng phẳng, không ghép mòi 45°, không `cornerCaps`); cột góc cắt cả 2 tường kề; tường nối tiếp sau cột.
- **Matrix SVG**: Mặc định 3 nút `+` mỗi cạnh (gộp đỉnh góc trùng `<= 1mm`, `z-index` trên cùng); giật cấp mặc định `50 mm` tự giãn `effective_wall_thickness_mm = base + step_depth_mm`.
- **Mobile-first**: `fitView()` gọn (`0.46/0.44` Mobile, `0.50/0.48` Desktop, `min_margin_px = 118`); chữ Dim `18–19px` Mobile / `17–18px` Desktop (`tabular-nums`); vùng chạm `>= 52×52px`; dùng Bottom Sheet cố định đáy (`font-size >= 16px`, mặc định `24px`, cao `54px`, auto-select).
- **Đồng bộ Highlight & Nhãn**:
  - `input focus` phát `setActiveHighlight({ key, is_invalid })` tô nền `#fef08a` + viền `#ea580c` đúng con số/dòng đang sửa; xóa highlight khi đóng editor.
  - Nhãn cửa sổ bắt buộc xếp **2 dòng dọc** (`C1:` trên, `C2:` dưới) trong lòng phòng, cách mép trong rèm/tường `>= 12px`, chạm và sáng nền riêng từng dòng.
  - Cửa đi hỗ trợ 3 chế độ `left | right | double` (cửa đôi 2 cánh `R = width / 2`).
  - Dim ngang rèm (`#059669`) bảo toàn `sum(segments) === room_inner_span_mm`, không cắt số bằng `...`.
- **CSS `[hidden]`**: Mọi class dùng `display: flex | inline-flex | grid` trên phần tử bật/tắt (như `.quick-tools`) bắt buộc kèm `.<cls>[hidden] { display: none; }`.
- **Điện nước (MEP) & Hit Priority**:
  - Trong `canvas_view.js`, số `priority` nhỏ hơn thắng; toàn bộ vùng chạm MEP (biểu tượng, pill icon, pill số, `+`, `×`) phải đặt `priority: 1`.
  - Sửa trực tiếp bằng thanh nổi `inline_mep_bar` (không mở Bottom Sheet, không nút `✓`; chạm ngoài/`Enter`/`Escape` tự đóng). Mỗi hàng tách 2 pill `[icon]` | `[số]`; khởi tạo chỉ gồm hàng ngang + `C1` + cặp nút `+` (thêm `C2+` không giới hạn) và `×` đỏ (xóa đúng 1 thiết bị).
  - Icon cao độ (`center`/`bottom`/`top`): khung hộp 2 vạch ngang bên trong, mũi tên chỉ **xuống sàn** vượt đáy khung.
  - Cửa đi (`door`) tự ngắt khoảng đo thành các span riêng (`getWallSpansForMep`); đổi hướng `anchor` (`left` ↔ `right`) phải quy đổi `offset_mm = span.len - offset_mm` để khóa nguyên vị trí thiết bị.

## 3. Kiểm Thử Shift-Left & Môi Trường Windows
- **Không dùng `npm.ps1`** (bị chặn ExecutionPolicy). Chạy trực tiếp bằng `node`:
  ```powershell
  Set-Location "g:\My Drive\02 - CÁ NHÂN\03_Tài nguyên\01_3D CAD CNC & Tự động hóa\DoMatBang"
  node --test tests/unit/*.test.js
  node tests/e2e/smoke_visual.spec.js
  ```
- **Kiểm tra tên `export` trước khi import** trong test/module mới để tránh lỗi `SyntaxError` do đoán tên hằng.
- Bắt buộc đạt `0` lỗi Console và `100% PASS` unit + E2E trước khi chốt.
