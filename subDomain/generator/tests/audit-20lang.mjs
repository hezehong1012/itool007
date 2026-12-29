import fs from 'node:fs';
import path from 'node:path';

const walk = (d) => fs.readdirSync(d, { withFileTypes: true })
  .flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));

const files = walk('dist').filter((x) => x.endsWith('.html'));
const h1bad = [];
const rtlMissing = [];
let rtlCount = 0;
for (const f of files) {
  const html = fs.readFileSync(f, 'utf8');
  const n = (html.match(/<h1[\s>]/gi) || []).length;
  if (n !== 1) h1bad.push(`${f} h1=${n}`);
  if (/[\\/](ar|ur|fa)[\\/]/.test(f)) {
    rtlCount += 1;
    if (!/dir="rtl"/.test(html)) rtlMissing.push(f);
  }
}
console.log('html', files.length, '| h1 != 1:', h1bad.length, h1bad.slice(0, 5).join(' '));
console.log('rtl pages', rtlCount, '| missing dir=rtl:', rtlMissing.length, rtlMissing.slice(0, 5).join(' '));

for (const site of ['number', 'qrcode', 'password', 'short']) {
  const dir = site === 'number' ? 'dist/number/random' : `dist/${site}`;
  const idx = path.join(dir, 'en/index.html');
  const html = fs.readFileSync(idx, 'utf8');
  const sm = fs.readFileSync(`dist/${site}/sitemap.xml`, 'utf8');
  console.log(site,
    '| sitemap urls', (sm.match(/<loc>/g) || []).length,
    '| page hreflang', (html.match(/<link[^>]+hreflang=/g) || []).length,
    '| x-default', /hreflang="x-default"/.test(html),
    '| canonical en-US', /hreflang="en-US"/.test(html),
    '| privacy->/en/', /privacy\//.test(html));
}
console.log('privacy pages', walk('dist').filter((x) => /privacy[\\/]index\.html$/.test(x)).length);
