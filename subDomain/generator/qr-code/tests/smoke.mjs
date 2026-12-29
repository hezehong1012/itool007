import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const labels = JSON.parse(readFileSync(join(root, 'src/locales/zh-cn.json'), 'utf8')).labels;

for (const [code, dir] of [['ja', ''], ['en', 'en'], ['zh-cn', 'zh-cn'], ['zh-tw', 'zh-tw']]) {
  const locale = JSON.parse(readFileSync(join(root, 'src/locales', `${code}.json`), 'utf8'));
  assert.ok([...locale.title].length <= 65, `${code}: title is too long`);
  assert.ok([...locale.description].length >= 50 && [...locale.description].length <= 140, `${code}: description length out of range`);
  const html = readFileSync(join(root, 'dist/qr-code', dir, 'index.html'), 'utf8');
  assert.ok(html.includes(`<meta name="description" content="${locale.description}">`), `${code}: built description mismatch`);
  assert.ok(!/name="robots" content="[^"]*noindex/.test(html), `${code}: page must remain indexable`);
}
console.log('ok multilingual SEO metadata');

class FakeElement {
  constructor(id = '') {
    this.id = id;
    this.value = '';
    this.type = 'text';
    this.checked = false;
    this.hidden = false;
    this.disabled = false;
    this.innerHTML = '';
    this.textContent = '';
    this.dataset = {};
    this.attributes = {};
    this.listeners = {};
    this.classList = { toggle() {} };
  }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  dispatch(type, event = {}) { for (const fn of this.listeners[type] || []) fn({ target: this, ...event }); }
  setAttribute(name, val) { this.attributes[name] = val; }
  removeAttribute(name) { delete this.attributes[name]; }
  hasAttribute(name) { return name in this.attributes; }
  focus() {}
}

const ids = [
  'err', 'link-url', 'text-content', 'email-to', 'email-subject', 'email-body',
  'call-code', 'call-phone', 'sms-code', 'sms-phone', 'sms-message',
  'vcard-first', 'vcard-last', 'vcard-org', 'vcard-title', 'vcard-phone', 'vcard-email', 'vcard-url', 'vcard-address',
  'whatsapp-code', 'whatsapp-phone', 'whatsapp-message',
  'wifi-ssid', 'wifi-password', 'wifi-security', 'wifi-hidden', 'wifi-toggle',
  'qr-size', 'qr-level', 'qr-color', 'qr-bg', 'qr-margin',
  'qr-output', 'qr-empty', 'png', 'svg', 'qr-form', 'qr-generate'
];
const elements = Object.fromEntries(ids.map(id => [id, new FakeElement(id)]));
elements['qr-size'].value = '512';
elements['qr-level'].value = 'M';
elements['qr-color'].value = '#111827';
elements['qr-bg'].value = '#ffffff';
elements['qr-margin'].value = '4';
elements['wifi-security'].value = 'WPA';
for (const id of ['call-code', 'sms-code', 'whatsapp-code']) elements[id].value = '+86';

const types = ['link', 'text', 'email', 'call', 'sms', 'vcard', 'whatsapp', 'wifi'];
const typeButtons = types.map(type => { const el = new FakeElement(); el.dataset.type = type; return el; });
const fieldGroups = types.map(type => { const el = new FakeElement(); el.dataset.fields = type; el.hidden = type !== 'link'; return el; });
const context = vm.createContext({
  console, URL, Blob,
  document: { documentElement: { lang: 'zh-CN' } },
  window: {},
  qrcode: undefined
});
context.window = context;
context.__I18N__ = labels;
context.tools007 = {
  $: selector => elements[selector.replace(/^#/, '')] || null,
  $$: selector => selector === '.type-btn' ? typeButtons : selector === '[data-fields]' ? fieldGroups : [],
  i18n: labels,
  download() {}
};

vm.runInContext(readFileSync(join(root, 'src/vendor/qrcode.js'), 'utf8'), context);
const originalQrcode = context.qrcode;
let encoded = '';
context.qrcode = function(...args) {
  const qr = originalQrcode(...args);
  const addData = qr.addData;
  qr.addData = function(data, ...rest) { encoded = data; return addData.call(this, data, ...rest); };
  return qr;
};
vm.runInContext(readFileSync(join(root, 'src/js/tool.js'), 'utf8'), context);

function choose(type) { typeButtons.find(el => el.dataset.type === type).dispatch('click'); }
function generate() { elements['qr-form'].dispatch('submit', { preventDefault() {} }); }
function expectPayload(expected, name) {
  generate();
  assert.equal(elements.err.hidden, true, `${name}: error shown: ${elements.err.textContent}`);
  assert.match(elements['qr-output'].innerHTML, /^<svg /, `${name}: SVG not rendered`);
  assert.equal(elements.png.disabled, false, `${name}: PNG should be enabled`);
  assert.equal(elements.svg.disabled, false, `${name}: SVG should be enabled`);
  assert.equal(encoded, expected, `${name}: payload mismatch`);
  console.log(`ok ${name}`);
}

choose('link');
elements['link-url'].value = 'example.com';
expectPayload('https://example.com', 'link');

choose('text');
elements['text-content'].value = 'Hello 二维码';
expectPayload('Hello 二维码', 'text');

choose('email');
elements['email-to'].value = 'hello@example.com';
elements['email-subject'].value = 'Hello world';
elements['email-body'].value = 'Line 1\nLine 2';
expectPayload('mailto:hello@example.com?subject=Hello%20world&body=Line%201%0ALine%202', 'email');

choose('call');
elements['call-phone'].value = '138 0013 8000';
expectPayload('tel:+8613800138000', 'call');

choose('sms');
elements['sms-phone'].value = '138 0013 8000';
elements['sms-message'].value = 'Hello';
expectPayload('SMSTO:+8613800138000:Hello', 'sms');

choose('vcard');
elements['vcard-first'].value = '三';
elements['vcard-last'].value = '张';
elements['vcard-org'].value = 'Example, Inc.';
elements['vcard-phone'].value = '+86 138 0013 8000';
elements['vcard-email'].value = 'zhang@example.com';
expectPayload('BEGIN:VCARD\r\nVERSION:3.0\r\nN:张;三;;;\r\nFN:三 张\r\nORG:Example\\, Inc.\r\nTEL;TYPE=CELL:+8613800138000\r\nEMAIL;TYPE=INTERNET:zhang@example.com\r\nEND:VCARD', 'vcard');

choose('whatsapp');
elements['whatsapp-phone'].value = '138 0013 8000';
elements['whatsapp-message'].value = '你好 world';
expectPayload('https://wa.me/8613800138000?text=' + encodeURIComponent('你好 world'), 'whatsapp');

choose('wifi');
elements['wifi-ssid'].value = 'My;WiFi';
elements['wifi-password'].value = 'p:a,s;s';
expectPayload('WIFI:T:WPA;S:My\\;WiFi;P:p\\:a\\,s\\;s;H:false;;', 'wifi');

choose('link');
elements['link-url'].value = 'not a url';
generate();
assert.equal(elements.err.hidden, false, 'invalid URL should show an error');
assert.equal(elements.png.disabled, true, 'invalid URL should disable downloads');
console.log('ok validation');

console.log('All QR code smoke tests passed.');
