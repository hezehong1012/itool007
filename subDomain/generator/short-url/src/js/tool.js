/* itool007 short-url — フロントエンドロジック（API 呼び出し + QR 生成） */
(function () {
  'use strict';

  var BASE = (window.__BASE__ != null) ? window.__BASE__ : '';
  var I = window.__I18N__ || {};
  var API = BASE + '/api/shorten';

  var input = document.getElementById('long-url');
  var btn = document.getElementById('btn-shorten');
  var err = document.getElementById('err');
  var result = document.getElementById('result');
  var link = document.getElementById('short-link');
  var clicksEl = document.getElementById('clicks');
  var btnCopy = document.getElementById('btn-copy');
  var btnQr = document.getElementById('btn-qr');
  var qrBox = document.getElementById('qr');

  function showErr(msg) {
    err.textContent = msg;
    err.hidden = false;
    result.hidden = true;
  }
  function clearErr() { err.hidden = true; err.textContent = ''; }

  function validUrl(s) {
    try {
      var u = new URL(s);
      return (u.protocol === 'http:' || u.protocol === 'https:') && !!u.hostname;
    } catch (e) { return false; }
  }

  function renderQr(text) {
    qrBox.innerHTML = '';
    try {
      var qr = window.qrcode(0, 'M');
      qr.addData(text);
      qr.make();
      var count = qr.getModuleCount();
      var scale = 4;
      var quiet = 2;
      var size = (count + quiet * 2) * scale;
      var canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      var ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, size, size);
      ctx.fillStyle = '#000000';
      for (var r = 0; r < count; r++) {
        for (var c = 0; c < count; c++) {
          if (qr.isDark(r, c)) {
            ctx.fillRect((c + quiet) * scale, (r + quiet) * scale, scale, scale);
          }
        }
      }
      qrBox.appendChild(canvas);
      btnQr.disabled = false;
      btnQr._url = canvas.toDataURL('image/png');
    } catch (e) {
      btnQr.disabled = true;
      btnQr._url = null;
    }
  }

  async function shorten() {
    clearErr();
    var raw = (input.value || '').trim();
    if (!raw) { showErr(I.errEmpty || 'Please enter a URL.'); return; }
    if (!/^https?:\/\//i.test(raw)) raw = 'https://' + raw;
    if (!validUrl(raw)) { showErr(I.errInvalid || 'Please enter a valid URL.'); return; }

    btn.disabled = true;
    btn.textContent = I.shortening || 'Generating...';
    try {
      var res = await fetch(API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: raw })
      });
      var data = await res.json().catch(function () { return {}; });
      if (!res.ok || !data.shortUrl) throw new Error(data.error || 'api error');

      link.textContent = data.shortUrl;
      link.href = data.shortUrl;
      clicksEl.textContent = typeof data.clicks === 'number' ? data.clicks : 0;
      result.hidden = false;
      renderQr(data.shortUrl);
    } catch (e) {
      showErr(I.errFailed || 'Could not shorten the URL.');
    } finally {
      btn.disabled = false;
      btn.textContent = I.shortenBtn || 'Shorten URL';
    }
  }

  function copyText(text, done) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text, done); });
    } else {
      fallbackCopy(text, done);
    }
  }
  function fallbackCopy(text, done) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch (e) {}
    document.body.removeChild(ta);
    done();
  }

  btn.addEventListener('click', shorten);
  input.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { e.preventDefault(); shorten(); }
  });
  btnCopy.addEventListener('click', function () {
    copyText(link.textContent, function () {
      var old = btnCopy.textContent;
      btnCopy.textContent = I.copied || 'Copied!';
      setTimeout(function () { btnCopy.textContent = old; }, 1600);
    });
  });
  btnQr.addEventListener('click', function () {
    if (!btnQr._url) return;
    var a = document.createElement('a');
    a.href = btnQr._url;
    a.download = 'itool007-qr.png';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  });

  /* 生成ボタンのラベルを復元するため、初期値を控えておく */
  btn.setAttribute('data-label', btn.textContent);
})();

/* 语言菜单：右上角地球按钮 + 下拉，与 qrcode 站同一套交互（20 语言时不占首屏） */
(function () {
  var toggle = document.getElementById('lang-toggle');
  var menu = document.getElementById('lang-menu');
  if (!toggle || !menu) return;
  function close() { menu.hidden = true; toggle.setAttribute('aria-expanded', 'false'); }
  toggle.addEventListener('click', function (e) {
    e.stopPropagation();
    var open = menu.hidden;
    menu.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
  });
  document.addEventListener('click', function (e) {
    if (!e.target.closest || !e.target.closest('.lang-wrap')) close();
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
})();
