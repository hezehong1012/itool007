/* jsdom スモークテスト: 4言語ページの構造 + i18n 文言 + QR 生成 */
import { JSDOM } from 'file:///D:/seo-project/sites/tools007/random-number/node_modules/jsdom/lib/api.js';
import { readFileSync } from 'node:fs';

const BASE = 'D:/seo-project/sites/tools007/short-url';
const pages = [
  { file: 'dist/short-url/index.html', lang: 'ja', h1: 'URL短縮ツール', btn: '短縮する' },
  { file: 'dist/short-url/en/index.html', lang: 'en', h1: 'URL Shortener', btn: 'Shorten URL' },
  { file: 'dist/short-url/zh-cn/index.html', lang: 'zh-cn', h1: '短链接生成器', btn: '生成短链' },
  { file: 'dist/short-url/zh-tw/index.html', lang: 'zh-tw', h1: '短網址產生器', btn: '產生短網址' }
];

let pass = 0, fail = 0;
function ok(c, m) { if (c) { pass++; console.log('  ok  -', m); } else { fail++; console.log('  FAIL -', m); } }

for (const p of pages) {
  const html = readFileSync(BASE + '/' + p.file, 'utf8');
  const dom = new JSDOM(html, { url: 'https://tools007.com/short-url/' });
  const doc = dom.window.document;
  ok(doc.documentElement.lang === (p.lang === 'ja' ? 'ja' : p.lang === 'en' ? 'en' : p.lang === 'zh-cn' ? 'zh-CN' : 'zh-TW'), p.lang + ' html lang');
  ok(doc.querySelector('h1').textContent.trim() === p.h1, p.lang + ' h1');
  ok(doc.getElementById('btn-shorten').textContent.trim() === p.btn, p.lang + ' button label');
  ok(!!doc.getElementById('long-url'), p.lang + ' input exists');
  ok(doc.querySelectorAll('nav.langs a').length === 4, p.lang + ' 4 lang links');
  ok(doc.querySelector('link[rel="canonical"]') !== null, p.lang + ' canonical');
  ok(doc.querySelectorAll('link[rel="alternate"][hreflang]').length === 5, p.lang + ' hreflang x5');
  ok(doc.getElementById('result').hidden === true, p.lang + ' result hidden initially');
  // i18n JSON が JSON.parse できるか検証
  const m = html.match(/window\.__I18N__ = (\{[\s\S]*?\});/);
  ok(!!m, p.lang + ' __I18N__ block present');
  if (m) {
    try { const o = Function('return ' + m[1])(); ok(o.shortenBtn === p.btn, p.lang + ' i18n shortenBtn'); }
    catch (e) { ok(false, p.lang + ' i18n evals: ' + e.message); }
  }
}

/* QR ライブラリが jsdom でも読み込めて模块を生成できるか */
const qrSrc = readFileSync(BASE + '/dist/short-url/js/qrcode.js', 'utf8');
const dom2 = new JSDOM('<!doctype html><body></body>', { runScripts: 'outside-only' });
dom2.window.eval(qrSrc);
const qr = dom2.window.qrcode(0, 'M');
qr.addData('https://tools007.com/s/aB3xY9');
qr.make();
ok(qr.getModuleCount() > 0, 'qrcode lib generates modules (' + qr.getModuleCount() + 'x' + qr.getModuleCount() + ')');

console.log('\nRESULT: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
