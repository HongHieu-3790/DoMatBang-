import { APP_VERSION, FEEDBACK_WEBHOOK_URL } from '../data/feedback_config.js';

function compressImageToBase64(file, maxSide = 1280, quality = 0.78) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không đọc được ảnh'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('File ảnh không hợp lệ'));
      img.onload = () => {
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        canvas.getContext('2d').drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        resolve({ base64: dataUrl.split(',')[1] || '', mime: 'image/jpeg', name: (file.name || 'anh.jpg').replace(/\.[^.]+$/, '') + '.jpg' });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export async function submitCommunityFeedback(root, onToast) {
  const name = root.querySelector('#fbName').value.trim();
  const category = root.querySelector('#fbCat').value;
  const msgEl = root.querySelector('#fbMsg');
  const message = msgEl.value.trim();
  const imgInput = root.querySelector('#fbImage');
  const imgFile = imgInput.files?.[0] || null;
  const statusEl = root.querySelector('#fbStatus');
  const btn = root.querySelector('#fbSendBtn');
  if (!message && !imgFile) {
    statusEl.textContent = 'Vui lòng nhập nội dung góp ý hoặc đính kèm ảnh.';
    return onToast('Vui lòng nhập nội dung góp ý', true);
  }
  const payload = { version: APP_VERSION, name, category, message, userAgent: navigator.userAgent, ts: new Date().toISOString() };
  btn.disabled = true;
  try {
    if (imgFile) {
      statusEl.textContent = 'Đang nén ảnh...';
      const img = await compressImageToBase64(imgFile);
      payload.imageData = img.base64;
      payload.imageMime = img.mime;
      payload.imageName = img.name;
    }
    if (FEEDBACK_WEBHOOK_URL) {
      statusEl.textContent = 'Đang gửi góp ý...';
      await fetch(FEEDBACK_WEBHOOK_URL, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload) });
      statusEl.textContent = 'Đã gửi góp ý lên hệ thống. Cảm ơn bạn!';
      onToast('Đã gửi góp ý thành công');
    } else {
      const key = 'dmb_feedback_queue';
      const prev = JSON.parse(localStorage.getItem(key) || '[]');
      prev.push(payload);
      localStorage.setItem(key, JSON.stringify(prev));
      statusEl.textContent = `Đã lưu tạm (${prev.length} mục trên máy).`;
      onToast('Đã lưu góp ý');
    }
    msgEl.value = '';
    imgInput.value = '';
    root.querySelector('#fbImgInfo').textContent = '';
    root.querySelector('#fbClearImgBtn').style.display = 'none';
  } catch (_) {
    statusEl.textContent = 'Gửi thất bại, vui lòng thử lại sau.';
    onToast('Không gửi được góp ý', true);
  } finally {
    btn.disabled = false;
  }
}
