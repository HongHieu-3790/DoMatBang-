/**
 * Google Apps Script (V8) — Nhận góp ý cộng đồng từ DoMatBang ghi vào Google Sheet.
 * Cách cài đặt (1 phút):
 *   1. Tạo 1 Google Sheet mới → đổi tên sheet đầu thành "GopY" (hoặc để mặc định).
 *   2. Vào Extensions → Apps Script → dán toàn bộ code này → Lưu.
 *   3. Bấm Deploy → New deployment → Type: Web app
 *      - Execute as: Me
 *      - Who has access: Anyone
 *   4. Copy URL dạng https://script.google.com/macros/s/.../exec
 *   5. Dán vào src/data/feedback_config.js (biến FEEDBACK_WEBHOOK_URL) rồi push lên GitHub.
 */
function doPost(e) {
  try {
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('GopY')
      || SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
    if (sheet.getLastRow() === 0) {
      sheet.appendRow(['Thoi gian', 'Phien ban', 'Ten / SDT', 'Loai gop y', 'Noi dung', 'Thiet bi']);
    }
    var raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    var data = JSON.parse(raw);
    sheet.appendRow([
      new Date(),
      data.version || '',
      data.name || '',
      data.category || 'Khac',
      data.message || '',
      data.userAgent || ''
    ]);
    return ContentService
      .createTextOutput(JSON.stringify({ ok: true }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ ok: false, error: String(err) }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}
