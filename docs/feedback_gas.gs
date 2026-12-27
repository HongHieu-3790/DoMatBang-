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
      sheet.appendRow(['Thoi gian', 'Phien ban', 'Ten / SDT', 'Loai gop y', 'Noi dung', 'Thiet bi', 'Hinh anh', 'Tinh trang']);
    }
    var raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    var data = JSON.parse(raw);
    var imageUrl = '';
    if (data.imageData) {
      var folderName = 'DoMatBang_GopY_Images';
      var folders = DriveApp.getFoldersByName(folderName);
      var folder = folders.hasNext() ? folders.next() : DriveApp.createFolder(folderName);
      var mime = data.imageMime || 'image/jpeg';
      var ext = mime.indexOf('png') >= 0 ? 'png' : 'jpg';
      var fileName = 'gopy_' + Utilities.formatDate(new Date(), 'Asia/Ho_Chi_Minh', 'yyyyMMdd_HHmmss') + '.' + ext;
      var blob = Utilities.newBlob(Utilities.base64Decode(data.imageData), mime, data.imageName || fileName);
      var file = folder.createFile(blob);
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      imageUrl = file.getUrl();
    }
    sheet.appendRow([
      new Date(),
      data.version || '',
      data.name || '',
      data.category || 'Khac',
      data.message || '',
      data.userAgent || '',
      imageUrl,
      'Mới'
    ]);
    return ContentService
      .createTextOutput(JSON.stringify({ ok: true, imageUrl: imageUrl }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ ok: false, error: String(err) }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}
