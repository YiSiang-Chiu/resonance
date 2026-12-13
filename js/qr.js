// QR 功能：分享（產生 QR）與掃描（相機 / 圖片）。
// QR 內容是「網站網址 + ?mood=心情」，別人掃描後會自動套用同一個情緒。
(function () {
  const $ = id => document.getElementById(id);
  const modal = $('modal'), body = $('mBody');
  let stream = null, running = false;

  function open(title) { $('mTitle').textContent = title; modal.hidden = false; }
  function close() {
    running = false; if (stream) stream.getTracks().forEach(t => t.stop()); stream = null;
    modal.hidden = true; body.innerHTML = '';
  }
  $('mClose').onclick = close;
  modal.addEventListener('pointerdown', e => { if (e.target === modal) close(); });

  function share(mood) {
    const base = location.href.split('#')[0].split('?')[0];
    const url = mood ? base + '?mood=' + encodeURIComponent(mood.slice(0, 60)) : base;
    const q = qrcode(0, 'M'); q.addData(url); q.make();
    open(mood ? '分享這個心情' : '分享網站');
    body.innerHTML = `<img class="qrimg" alt="QR Code" src="${q.createDataURL(8, 3)}">
      <p class="msg">${mood ? '掃描後會自動套用：「' + mood.replace(/[<>&]/g, '') + '」' : '掃描後直接開啟網站'}</p>
      <p class="url">${url.replace(/[<>&]/g, '')}</p>
      ${location.protocol === 'file:' ? '<p class="warn">目前是本機檔案，手機無法開啟。請先部署到 GitHub Pages / Vercel / Netlify。</p>' : ''}`;
  }

  // 解析掃到的內容：本站網址取 mood 參數；純文字直接當心情；其他網址回傳 null
  function parse(text) {
    try { const u = new URL(text); return u.searchParams.get('mood'); } catch (e) { return text.slice(0, 60); }
  }

  function scan(onMood) {
    open('掃描 QR');
    body.innerHTML = `<video playsinline muted></video><p class="msg" id="sMsg">對準 QR Code…</p>
      <label class="filebtn">改用圖片<input type="file" accept="image/*" hidden></label>`;
    const v = body.querySelector('video'), msg = $('sMsg'), cvs = document.createElement('canvas'), g = cvs.getContext('2d', { willReadFrequently: true });
    const detector = 'BarcodeDetector' in window ? new BarcodeDetector({ formats: ['qr_code'] }) : null;

    function done(text) {
      const mood = parse(text);
      if (!mood) { msg.textContent = '這是一般網址，不含心情資料'; return false; }
      close(); onMood(mood); return true;
    }
    function decode(src, w, h) {
      cvs.width = w; cvs.height = h; g.drawImage(src, 0, 0, w, h);
      const r = jsQR(g.getImageData(0, 0, w, h).data, w, h);
      return r && r.data;
    }
    async function loop() {
      if (!running) return;
      try {
        let text = null;
        if (detector) { const c = await detector.detect(v); text = c[0] && c[0].rawValue; }
        else if (v.videoWidth) text = decode(v, v.videoWidth, v.videoHeight);
        if (text && done(text)) return;
      } catch (e) {}
      setTimeout(loop, 150);
    }
    body.querySelector('input').onchange = async e => {
      const f = e.target.files[0]; if (!f) return;
      const bmp = await createImageBitmap(f), text = decode(bmp, bmp.width, bmp.height);
      if (text) done(text); else msg.textContent = '圖片中找不到 QR Code';
    };
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { msg.textContent = '此環境不支援相機（需 https 或 localhost），請改用圖片。'; return; }
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
      .then(s => { stream = s; v.srcObject = s; running = true; return v.play(); }).then(loop)
      .catch(() => { msg.textContent = '無法開啟相機：請允許相機權限，或改用圖片。'; });
  }
  window.QR = { share, scan, close, isOpen: () => !modal.hidden };
})();
