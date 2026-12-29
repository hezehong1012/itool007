(function(){
  'use strict';
  const { $, $$, i18n, download } = window.itool007;
  let activeType = 'link';
  let currentSvg = '';
  let hasGenerated = false;

  /* 地区规则由构建注入在 <html data-*> 上：国际区号、本地号码位数范围、示例。
     目的是让每个语言版本的 tel/SMS/WhatsApp 行为按当地号码规则走，
     而不是所有语言都用同一套 +81/+86/+1 兜底。 */
  const REGION = (() => {
    const d = document.documentElement.dataset || {};
    const min = Number(d.phoneMin) || 5;
    const max = Number(d.phoneMax) || 15;
    return { dial: d.dial || '', min, max, example: d.phoneExample || '' };
  })();

  const value = id => ($('#' + id)?.value || '').trim();
  const checked = id => !!$('#' + id)?.checked;
  const setError = message => {
    const el = $('#err');
    if (!el) return;
    el.textContent = message || i18n.error || 'Error';
    el.hidden = !message;
  };
  const focusField = id => {
    const el = $('#' + id);
    if (el) {
      el.setAttribute('aria-invalid', 'true');
      el.focus({ preventScroll: false });
    }
  };
  const clearFieldErrors = () => $$('#qr-form [aria-invalid="true"]').forEach(el => el.removeAttribute('aria-invalid'));

  function fullPhone(codeId, phoneId) {
    const code = value(codeId);
    let phone = value(phoneId).replace(/[^\d+]/g, '');
    if (phone.startsWith('+')) return phone.slice(1);
    phone = phone.replace(/^0+/, '');
    return (code + phone).replace(/\D/g, '');
  }

  /* 本地号码（不含国际区号）位数校验：按该语言的号码规则判断，
     而不是所有地区统一 >= 5 位。宽松到不会误伤，紧到能挡住瞎填。
     位数按用户原样输入的数字计（含国内长途前缀 0），所以 jp 手机 11 位、
     东京固话 10 位都在 10–11 区间内。 */
  function nationalDigits(phoneId) {
    return value(phoneId).replace(/\D/g, '').length;
  }

  function validNational(phoneId) {
    const n = nationalDigits(phoneId);
    return n >= Math.max(5, REGION.min) && n <= REGION.max;
  }

  function normalizeUrl(raw) {
    let url = raw.trim();
    if (!url) return '';
    if (!/^[a-z][a-z\d+.-]*:/i.test(url)) url = 'https://' + url;
    return url;
  }

  function validUrl(raw) {
    try {
      const u = new URL(raw);
      return (u.protocol === 'http:' || u.protocol === 'https:') && !!u.hostname;
    } catch (_) {
      return false;
    }
  }

  function escapeVCard(raw) {
    return raw.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/;/g, '\\;').replace(/,/g, '\\,');
  }

  function escapeWifi(raw) {
    return raw.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/:/g, '\\:').replace(/"/g, '\\"');
  }

  function payloadFor(type) {
    if (type === 'link') {
      const url = normalizeUrl(value('link-url'));
      if (!url) return { error: i18n.errUrl, field: 'link-url' };
      if (!validUrl(url)) return { error: i18n.errUrl, field: 'link-url' };
      return { value: url };
    }

    if (type === 'text') {
      const text = value('text-content');
      if (!text) return { error: i18n.errText, field: 'text-content' };
      return { value: text };
    }

    if (type === 'email') {
      const to = value('email-to');
      if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return { error: i18n.errEmail, field: 'email-to' };
      const subject = encodeURIComponent(value('email-subject'));
      const body = encodeURIComponent(value('email-body'));
      const query = [subject ? 'subject=' + subject : '', body ? 'body=' + body : ''].filter(Boolean).join('&');
      return { value: 'mailto:' + to + (query ? '?' + query : '') };
    }

    if (type === 'call') {
      const phone = fullPhone('call-code', 'call-phone');
      if (!validNational('call-phone')) return { error: i18n.errPhone, field: 'call-phone' };
      return { value: 'tel:+' + phone };
    }

    if (type === 'sms') {
      const phone = fullPhone('sms-code', 'sms-phone');
      if (!validNational('sms-phone')) return { error: i18n.errPhone, field: 'sms-phone' };
      return { value: 'SMSTO:+' + phone + ':' + value('sms-message') };
    }

    if (type === 'whatsapp') {
      const phone = fullPhone('whatsapp-code', 'whatsapp-phone');
      if (!validNational('whatsapp-phone')) return { error: i18n.errPhone, field: 'whatsapp-phone' };
      const message = value('whatsapp-message');
      return { value: 'https://wa.me/' + phone + (message ? '?text=' + encodeURIComponent(message) : '') };
    }

    if (type === 'vcard') {
      const first = value('vcard-first');
      const last = value('vcard-last');
      const org = value('vcard-org');
      const title = value('vcard-title');
      const phone = value('vcard-phone');
      const email = value('vcard-email');
      const website = normalizeUrl(value('vcard-url'));
      const address = value('vcard-address');
      if (!first && !last && !org && !phone && !email) return { error: i18n.errVcard, field: 'vcard-first' };
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: i18n.errEmail, field: 'vcard-email' };
      if (website && !validUrl(website)) return { error: i18n.errUrl, field: 'vcard-url' };
      const rawPhone = phone.replace(/[^\d+]/g, '');
      if (rawPhone && rawPhone.replace(/\D/g, '').length < 5) return { error: i18n.errPhone, field: 'vcard-phone' };
      const normalizedPhone = rawPhone.startsWith('+') ? rawPhone : rawPhone.replace(/^0+/, '');
      const lines = ['BEGIN:VCARD', 'VERSION:3.0', 'N:' + escapeVCard(last) + ';' + escapeVCard(first) + ';;;', 'FN:' + escapeVCard((first + ' ' + last).trim())];
      if (org) lines.push('ORG:' + escapeVCard(org));
      if (title) lines.push('TITLE:' + escapeVCard(title));
      if (normalizedPhone) lines.push('TEL;TYPE=CELL:' + (normalizedPhone.startsWith('+') ? '' : '+') + normalizedPhone);
      if (email) lines.push('EMAIL;TYPE=INTERNET:' + escapeVCard(email));
      if (website) lines.push('URL:' + escapeVCard(website));
      if (address) lines.push('ADR;TYPE=WORK:;;' + escapeVCard(address) + ';;;;');
      lines.push('END:VCARD');
      return { value: lines.join('\r\n') };
    }

    if (type === 'wifi') {
      const ssid = value('wifi-ssid');
      const security = value('wifi-security') || 'WPA';
      const password = value('wifi-password');
      const hidden = checked('wifi-hidden');
      if (!ssid) return { error: i18n.errSsid, field: 'wifi-ssid' };
      if (security !== 'nopass' && !password) return { error: i18n.errWifiPassword, field: 'wifi-password' };
      let wifi = 'WIFI:T:' + security + ';S:' + escapeWifi(ssid) + ';';
      if (security !== 'nopass') wifi += 'P:' + escapeWifi(password) + ';';
      wifi += 'H:' + (hidden ? 'true' : 'false') + ';;';
      return { value: wifi };
    }

    return { error: i18n.error || 'Error' };
  }

  function readOptions() {
    const size = Math.max(128, Math.min(2048, Number(value('qr-size')) || 512));
    const margin = Math.max(0, Math.min(8, Number(value('qr-margin')) || 0));
    return {
      size: Math.round(size),
      margin,
      level: value('qr-level') || 'M',
      fg: value('qr-color') || '#111827',
      bg: value('qr-bg') || '#ffffff'
    };
  }

  function renderQr(text, options) {
    try {
      const qr = qrcode(0, options.level);
      qr.addData(text);
      qr.make();
      const count = qr.getModuleCount();
      const cell = 8;
      const side = (count + options.margin * 2) * cell;
      let path = '';
      for (let y = 0; y < count; y++) {
        for (let x = 0; x < count; x++) {
          if (qr.isDark(x, y)) path += 'M' + ((x + options.margin) * cell) + ' ' + ((y + options.margin) * cell) + 'h' + cell + 'v' + cell + 'h-' + cell + 'z';
        }
      }
      currentSvg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + options.size + '" height="' + options.size + '" viewBox="0 0 ' + side + ' ' + side + '" role="img" aria-label="QR Code"><rect width="' + side + '" height="' + side + '" fill="' + options.bg + '"/><path d="' + path + '" fill="' + options.fg + '"/></svg>';
      $('#qr-output').innerHTML = currentSvg;
      $('#qr-output').hidden = false;
      $('#qr-empty').hidden = true;
      $('#png').disabled = false;
      $('#svg').disabled = false;
      hasGenerated = true;
      setError('');
      clearFieldErrors();
      return true;
    } catch (_) {
      clearPreview();
      setError(i18n.errCapacity || 'The content is too long for a QR code. Please shorten it.');
      return false;
    }
  }

  function clearPreview() {
    currentSvg = '';
    hasGenerated = false;
    $('#qr-output').innerHTML = '';
    $('#qr-output').hidden = true;
    $('#qr-empty').hidden = false;
    $('#png').disabled = true;
    $('#svg').disabled = true;
  }

  function generate(showErrors = true) {
    const result = payloadFor(activeType);
    if (result.error) {
      if (hasGenerated) clearPreview();
      if (showErrors) {
        setError(result.error);
        focusField(result.field);
      }
      return false;
    }
    const options = readOptions();
    if (options.fg.toLowerCase() === options.bg.toLowerCase()) {
      if (hasGenerated) clearPreview();
      if (showErrors) setError(i18n.errContrast);
      return false;
    }
    return renderQr(result.value, options);
  }

  function selectType(type) {
    if (!type || type === activeType) return;
    activeType = type;
    $$('.type-btn').forEach(btn => {
      const selected = btn.dataset.type === type;
      btn.classList.toggle('is-active', selected);
      btn.setAttribute('aria-selected', String(selected));
    });
    $$('[data-fields]').forEach(group => { group.hidden = group.dataset.fields !== type; });
    setError('');
    clearFieldErrors();
    if (hasGenerated) generate(false);
  }

  function downloadPng() {
    if (!currentSvg) return;
    const size = readOptions().size;
    const blob = new Blob([currentSvg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(image, 0, 0, size, size);
      URL.revokeObjectURL(url);
      canvas.toBlob(png => {
        if (png) download(png, 'qr-code-' + activeType + '.png');
      }, 'image/png');
    };
    image.onerror = () => URL.revokeObjectURL(url);
    image.src = url;
  }

  function downloadSvg() {
    if (currentSvg) download(new Blob([currentSvg], { type: 'image/svg+xml;charset=utf-8' }), 'qr-code-' + activeType + '.svg');
  }

  $$('.type-btn').forEach(btn => btn.addEventListener('click', () => selectType(btn.dataset.type)));
  $('#qr-form').addEventListener('submit', event => { event.preventDefault(); generate(true); });
  $('#qr-form').addEventListener('keydown', event => {
    if (event.key !== 'Enter' || event.target.tagName === 'TEXTAREA' || event.target.tagName === 'BUTTON') return;
    event.preventDefault();
    generate(true);
  });
  $('#png').addEventListener('click', downloadPng);
  $('#svg').addEventListener('click', downloadSvg);
  $('#qr-form').addEventListener('input', event => {
    if (event.target.hasAttribute('aria-invalid')) event.target.removeAttribute('aria-invalid');
    if (!$('#err').hidden) setError('');
    if (hasGenerated) generate(false);
  });
  $('#qr-form').addEventListener('change', () => { if (hasGenerated) generate(false); });
  ['qr-size', 'qr-level', 'qr-color', 'qr-bg', 'qr-margin'].forEach(id => {
    $('#' + id).addEventListener('input', () => {
      if (hasGenerated) {
        const result = payloadFor(activeType);
        if (!result.error) renderQr(result.value, readOptions());
      }
    });
  });
  $('#wifi-toggle').addEventListener('click', () => {
    const input = $('#wifi-password');
    const showing = input.type === 'text';
    input.type = showing ? 'password' : 'text';
    $('#wifi-toggle').textContent = showing ? i18n.show : i18n.hide;
  });

  const headerQr = $('#header-qr');
  if (headerQr) headerQr.addEventListener('click', () => $('.qr-tool')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  const langToggle = $('#lang-toggle');
  const langMenu = $('#lang-menu');
  if (langToggle && langMenu) {
    const closeLangMenu = () => {
      langMenu.hidden = true;
      langToggle.setAttribute('aria-expanded', 'false');
    };
    langToggle.addEventListener('click', event => {
      event.stopPropagation();
      const open = langMenu.hidden;
      langMenu.hidden = !open;
      langToggle.setAttribute('aria-expanded', String(open));
    });
    document.addEventListener('click', event => {
      if (!event.target.closest?.('.lang-wrap')) closeLangMenu();
    });
    document.addEventListener('keydown', event => { if (event.key === 'Escape') closeLangMenu(); });
  }

  /* 默认国际区号与号码示例按页面语言（市场）来，不再用 +81/+86/+1 三档兜底 */
  const lang = document.documentElement.lang.toLowerCase();
  const fallbackCode = lang.startsWith('zh') ? '+86' : lang.startsWith('en') ? '+1' : '+81';
  const defaultCode = REGION.dial ? '+' + REGION.dial : fallbackCode;
  ['call-code', 'sms-code', 'whatsapp-code'].forEach(id => {
    const sel = $('#' + id);
    if (!sel) return;
    /* 区号是写死选项的 <select>：本地区号不在列表里就补一项并置顶，
       否则直接赋 value 会静默变成空字符串（曾导致 pt-br/de 等页区号为空）。 */
    if (REGION.dial && sel.tagName === 'SELECT') {
      let opt = Array.from(sel.options).find(o => o.value === defaultCode);
      if (!opt) {
        opt = document.createElement('option');
        opt.value = defaultCode;
        opt.textContent = defaultCode;
        sel.insertBefore(opt, sel.firstChild);
      } else if (sel.firstElementChild !== opt) {
        sel.insertBefore(opt, sel.firstChild);
      }
      opt.selected = true;
      sel.value = defaultCode;
    } else {
      sel.value = defaultCode;
    }
  });
  ['call-phone', 'sms-phone', 'whatsapp-phone', 'vcard-phone'].forEach(id => {
    const el = $('#' + id);
    if (el && REGION.example) el.placeholder = REGION.example;
  });
})();
