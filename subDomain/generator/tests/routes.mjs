/* itool007.generator — Worker 路由回归（不依赖 wrangler / 网络）
 *
 * 用 Node 直接调用 worker.fetch，ASSETS 用 dist 目录模拟，KV 用内存 Map 模拟。
 * 覆盖：Host 分流、语言默认化、尾斜杠 301、404、robots/sitemap/key、短链 API 与 302、API 方法校验。
 * 用法: node tests/routes.mjs
 */
import { join, extname } from 'node:path';
import { readFileSync, existsSync, statSync } from 'node:fs';
import worker from '../worker/index.js';
import { DIST_DIR, SITES, INDEXNOW_KEY } from '../lib/site.mjs';

const results = [];

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8'
};

const ASSETS = {
  async fetch(req) {
    const url = new URL(typeof req === 'string' ? req : req.url);
    const p = decodeURIComponent(url.pathname);
    const file = join(DIST_DIR, p);
    if (!existsSync(file) || !statSync(file).isFile()) return new Response('not found', { status: 404 });
    return new Response(readFileSync(file), {
      status: 200,
      headers: { 'Content-Type': MIME[extname(file)] || 'application/octet-stream' }
    });
  }
};

function makeKv() {
  const map = new Map();
  return {
    async get(k) { return map.has(k) ? map.get(k) : null; },
    async put(k, v) { map.set(k, v); },
    async list({ limit = 1000 } = {}) {
      return { keys: [...map.keys()].slice(0, limit).map((name) => ({ name })), list_complete: true };
    },
    _map: map
  };
}

const env = { ASSETS, LINKS: makeKv(), ADMIN_KEY: 'test-key' };
const ctx = { waitUntil: (p) => p };

function req(host, path, { method = 'GET', headers = {}, body } = {}) {
  return new Request(`https://${host}${path}`, {
    method,
    headers: { ...headers, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body
  });
}

async function call(host, path, opts) {
  return worker.fetch(req(host, path, opts), env, ctx);
}

function check(name, cond, extra = '') {
  results.push({ name, ok: !!cond, extra });
  if (!cond) console.error(`FAIL  ${name} ${extra}`);
}

const num = SITES.number.host;

/* 1. 正常页 200 且 HTML 正确 */
for (const [host, path, needle] of [
  [SITES.number.host, '/random/jp/', '乱数'],
  [SITES.number.host, '/random/en/', 'Random'],
  [SITES.qrcode.host, '/jp/', '<h1'],
  [SITES.qrcode.host, '/en/', '<h1'],
  [SITES.password.host, '/jp/', '<h1'],
  [SITES.short.host, '/jp/', '<h1']
]) {
  const res = await call(host, path);
  const html = await res.text();
  check(`200 ${host}${path}`, res.status === 200 && html.includes(needle), `status=${res.status}`);
  check(`noindex absent ${host}${path}`, !/name="robots" content="[^"]*noindex/.test(html));
  check(`single h1 ${host}${path}`, (html.match(/<h1[\s>]/g) || []).length === 1);
}

/* 1b. 页面引用的静态子资源必须 200（旧 bug：/random/css/style.css 被当成语言段判 404） */
for (const [host, pagePath] of [
  [SITES.number.host, '/random/jp/'],
  [SITES.qrcode.host, '/jp/'],
  [SITES.password.host, '/jp/'],
  [SITES.short.host, '/jp/']
]) {
  const html = await (await call(host, pagePath)).text();
  const refs = [...html.matchAll(/(?:href|src)="(\/[^"]+\.(?:css|js|json|png|svg|ico))"/g)].map((m) => m[1]);
  check(`asset refs found ${host}`, refs.length > 0, `refs=${refs.length}`);
  for (const ref of [...new Set(refs)]) {
    const res = await call(host, ref);
    const ct = res.headers.get('Content-Type') || '';
    check(`asset 200 ${host}${ref}`, res.status === 200 && /css|javascript|json/.test(ct), `status=${res.status} ct=${ct}`);
  }
}

/* 2. 根路径按语言 302 */
{
  const res = await call(SITES.qrcode.host, '/');
  check('qrcode / 302 → /jp/', res.status === 302 && res.headers.get('Location') === '/jp/');
}
{
  const res = await call(SITES.number.host, '/random/', { headers: { 'Accept-Language': 'en-US,en;q=0.9' } });
  check('number /random/ 跟随 Accept-Language → /random/en/', res.status === 302 && res.headers.get('Location') === '/random/en/');
}
{
  const res = await call(SITES.qrcode.host, '/', { headers: { 'Accept-Language': 'zh-TW,zh;q=0.9' } });
  check('qrcode / zh-TW → /zh-tw/', res.headers.get('Location') === '/zh-tw/');
}
{
  const res = await call(SITES.qrcode.host, '/', { headers: { 'Accept-Language': 'ja-JP,ja;q=0.9' } });
  check('qrcode / ja → /jp/', res.headers.get('Location') === '/jp/');
}

/* 3. 永久跳转 301 */
for (const [host, path, expect] of [
  [SITES.number.host, '/random', '/random/'],
  [SITES.number.host, '/random/jp', '/random/jp/'],
  [SITES.qrcode.host, '/jp', '/jp/'],
  [SITES.short.host, '/zh-cn', '/zh-cn/']
]) {
  const res = await call(host, path);
  check(`301 ${host}${path}`, res.status === 301 && res.headers.get('Location') === expect, `got ${res.status} ${res.headers.get('Location')}`);
}

/* 4. 隐私页只留英文：其余语言（含核心语言）与无语言入口一律 301 到 /en/privacy/ */
for (const p of ['/random/de/privacy/', '/random/jp/privacy/', '/random/zh-tw/privacy/', '/random/privacy/', '/random/privacy']) {
  const res = await call(SITES.number.host, p);
  check(`privacy ${p} → /random/en/privacy/`, res.status === 301 && res.headers.get('Location') === '/random/en/privacy/', `got ${res.status} ${res.headers.get('Location')}`);
}
{
  const res = await call(SITES.qrcode.host, '/jp/privacy/');
  check('qrcode jp privacy → /en/privacy/', res.status === 301 && res.headers.get('Location') === '/en/privacy/');
}

/* 4b. 新增语言按地区标签落到同一语言目录 */
for (const [tag, expect] of [
  ['ur-PK,ur;q=0.9', '/random/ur/'],
  ['bn-BD,bn;q=0.9', '/random/bn/'],
  ['ru-RU,ru;q=0.9', '/random/ru/'],
  ['am-ET,am;q=0.9', '/random/am/'],
  ['fil-PH,fil;q=0.9', '/random/tl/'],
  ['fa-IR,fa;q=0.9', '/random/fa/'],
  ['tr-TR,tr;q=0.9', '/random/tr/'],
  ['th-TH,th;q=0.9', '/random/th/'],
  ['en-NG,en;q=0.9', '/random/en/']
]) {
  const res = await call(SITES.number.host, '/random/', { headers: { 'Accept-Language': tag } });
  check(`Accept-Language ${tag} → ${expect}`, res.headers.get('Location') === expect, `got ${res.headers.get('Location')}`);
}

/* 5. 站点级文件 */
for (const site of Object.values(SITES)) {
  const robots = await call(site.host, '/robots.txt');
  const rt = await robots.text();
  check(`robots ${site.host}`, robots.status === 200 && rt.includes(`https://${site.host}/sitemap.xml`), rt.slice(0, 60));

  const sm = await call(site.host, '/sitemap.xml');
  const sxt = await sm.text();
  check(`sitemap ${site.host}`, sm.status === 200 && sxt.includes(`<loc>https://${site.host}/`));

  const key = await call(site.host, `/${INDEXNOW_KEY}.txt`);
  check(`indexnow key ${site.host}`, (await key.text()).trim() === INDEXNOW_KEY);
}

/* 6. 404 */
{
  const res = await call(SITES.number.host, '/nope/');
  const body = await res.text();
  check('404 unknown path', res.status === 404 && body.includes('Page not found'));
}
{
  const res = await call(SITES.qrcode.host, '/random/jp/');
  check('cross-host path is 404', res.status === 404);
}
{
  const res = await call('unknown.itool007.com', '/jp/');
  check('unknown host 404', res.status === 404);
}

/* 7. 短链：创建 → 跳转 → 计数 */
let code = '';
{
  const res = await call(SITES.short.host, '/api/shorten', {
    method: 'POST',
    body: JSON.stringify({ url: 'https://example.com/a?b=1' })
  });
  const data = await res.json();
  code = data.code || '';
  check('POST /api/shorten', res.status === 200 && /^https:\/\/s\.itool007\.com\/[A-Za-z0-9]{6}$/.test(data.shortUrl || ''), JSON.stringify(data));

  const res2 = await call(SITES.short.host, '/api/shorten', { method: 'POST', body: JSON.stringify({ url: 'https://x.itool007.com/loop' }) });
  check('refuse self-domain', res2.status === 400);

  const res3 = await call(SITES.short.host, '/api/shorten', { method: 'GET' });
  check('shorten rejects GET', res3.status === 405);
}

if (code) {
  const res = await call('s.itool007.com', '/' + code);
  check('short link 302', res.status === 302 && res.headers.get('Location') === 'https://example.com/a?b=1');
  check('short link noindex header', (res.headers.get('X-Robots-Tag') || '').includes('noindex'));

  const res2 = await call('s.itool007.com', '/' + code);
  await res2.text();
  const stats = await call(SITES.short.host, `/api/stats?code=${code}`);
  const data = await stats.json();
  check('click counted', data.clicks >= 1, JSON.stringify(data));

  const admin = await call(SITES.short.host, '/admin?key=test-key&format=json');
  const ad = await admin.json();
  check('admin json', admin.status === 200 && ad.count === 1);
  const forbidden = await call(SITES.short.host, '/admin?key=wrong');
  check('admin wrong key 403', forbidden.status === 403);
}

/* 8. AI API 方法校验（没有 key 时不打外网） */
{
  const res = await call(SITES.number.host, '/random/api/llm', { method: 'GET' });
  check('llm rejects GET', res.status === 405);
  const res2 = await call(SITES.number.host, '/random/api/other');
  check('unknown api 404', res2.status === 404);
}

/* 9. s 主机根与 robots */
{
  const res = await call('s.itool007.com', '/');
  check('s host / → short /jp/', res.status === 302 && res.headers.get('Location') === `https://${SITES.short.host}/jp/`);
  const robots = await call('s.itool007.com', '/robots.txt');
  check('s host robots disallow', (await robots.text()).includes('Disallow: /'));
}

const failed = results.filter((r) => !r.ok);
console.log(`\nroutes: ${results.length} checks, ${failed.length} failed`);
if (failed.length) process.exit(1);
