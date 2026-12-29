import worker from './worker/index.js';

/* --- mock KV / ASSETS / ctx --- */
const store = new Map();
const meta = new Map();
const LINKS = {
  async get(k) { return store.has(k) ? store.get(k) : null; },
  async put(k, v, opts) {
    store.set(k, String(v));
    if (opts && opts.metadata) meta.set(k, opts.metadata);
  },
  async list({ limit = 1000, cursor } = {}) {
    const names = [...store.keys()].sort();
    const start = cursor ? parseInt(cursor, 10) : 0;
    const slice = names.slice(start, start + limit);
    return {
      keys: slice.map(n => ({ name: n, metadata: meta.get(n) || null })),
      list_complete: start + limit >= names.length,
      cursor: String(start + limit)
    };
  }
};
const waits = [];
const ctx = { waitUntil(p) { waits.push(p); } };
const ASSETS = {
  async fetch(req) { return new Response('ASSET:' + new URL(req.url).pathname, { status: 200 }); }
};
const ADMIN_KEY = 'test-secret-123';
const env = { LINKS, ASSETS, ADMIN_KEY };
const req = (url, init) => new Request(url, init);

let pass = 0, fail = 0;
function ok(cond, msg) {
  if (cond) { pass++; console.log('  ok  -', msg); }
  else { fail++; console.log('  FAIL -', msg); }
}

/* 1. shorten happy path */
let r = await worker.fetch(req('https://tools007.com/short-url/api/shorten', {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ url: 'https://example.com/very/long/path?a=1&b=2' })
}), env, ctx);
let d = await r.json();
ok(r.status === 200, 'shorten 200');
ok(/^https:\/\/tools007\.com\/s\/[A-Za-z0-9]{6}$/.test(d.shortUrl), 'shortUrl shape: ' + d.shortUrl);
ok(d.code && d.code.length === 6, 'code 6 chars');
ok(store.get(d.code) === 'https://example.com/very/long/path?a=1&b=2', 'KV stores long url');
ok(store.get(d.code + ':clicks') === '0', 'clicks init 0');
const code = d.code;

/* 2. redirect */
r = await worker.fetch(req('https://tools007.com/s/' + code), env, ctx);
ok(r.status === 302, 'redirect 302');
ok(r.headers.get('Location') === 'https://example.com/very/long/path?a=1&b=2', 'redirect Location correct');
await Promise.all(waits.splice(0));
ok(store.get(code + ':clicks') === '1', 'clicks incremented to 1');

/* 3. stats */
r = await worker.fetch(req('https://tools007.com/short-url/api/stats?code=' + code), env, ctx);
d = await r.json();
ok(r.status === 200 && d.clicks === 1, 'stats returns clicks=1');

/* 4. invalid urls */
for (const bad of ['not a url', 'ftp://example.com', 'javascript:alert(1)', 'https://tools007.com/self', 'http://', '']) {
  r = await worker.fetch(req('https://tools007.com/short-url/api/shorten', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: bad })
  }), env, ctx);
  ok(r.status === 400, 'reject bad url: ' + JSON.stringify(bad));
}

/* 5. unknown code -> 404 */
r = await worker.fetch(req('https://tools007.com/s/doesnotexist'), env, ctx);
ok(r.status === 404, 'unknown code 404');

/* 6. /short-url -> 301 */
r = await worker.fetch(req('https://tools007.com/short-url'), env, ctx);
ok(r.status === 301, '/short-url 301');

/* 7. method guard on shorten */
r = await worker.fetch(req('https://tools007.com/short-url/api/shorten', { method: 'GET' }), env, ctx);
ok(r.status === 405, 'shorten GET 405');

/* 8. HEAD redirect allowed */
r = await worker.fetch(req('https://tools007.com/s/' + code, { method: 'HEAD' }), env, ctx);
ok(r.status === 302, 'HEAD redirect 302');

/* 9. metadata(c) recorded on create */
ok(meta.get(code) && typeof meta.get(code).c === 'number', 'KV metadata.c recorded');

/* 10. admin list: auth */
r = await worker.fetch(req('https://tools007.com/short-url/admin'), env, ctx);
ok(r.status === 403, 'admin without key -> 403');
r = await worker.fetch(req('https://tools007.com/short-url/admin?key=wrong'), env, ctx);
ok(r.status === 403, 'admin wrong key -> 403');

const adminEnv = env;

/* 11. admin list: html */
r = await worker.fetch(req('https://tools007.com/short-url/admin?key=' + ADMIN_KEY), adminEnv, ctx);
let html = await r.text();
ok(r.status === 200, 'admin html 200');
ok(html.indexOf(code) > -1, 'admin html contains code');
ok(html.indexOf('https://example.com/very/long/path') > -1, 'admin html contains target url');
ok(/noindex/.test(html), 'admin html noindex');

/* 12. admin list: json */
r = await worker.fetch(req('https://tools007.com/short-url/api/list?key=' + ADMIN_KEY + '&format=json'), adminEnv, ctx);
d = await r.json();
ok(r.status === 200 && d.count === 1, 'admin json count 1');
ok(d.links[0].clicks === 1 && d.links[0].target.indexOf('example.com') > -1, 'admin json row fields');
ok(d.retentionDays === 365, 'admin json retentionDays 365');

/* 13. admin list: csv */
r = await worker.fetch(req('https://tools007.com/short-url/admin?key=' + ADMIN_KEY + '&format=csv'), adminEnv, ctx);
let csv = await r.text();
ok(r.status === 200 && /text\/csv/.test(r.headers.get('Content-Type')), 'admin csv content-type');
ok(csv.indexOf('code,short_url,target_url') > -1 && csv.indexOf(code) > -1, 'admin csv has header + row');

/* 14. admin disabled when ADMIN_KEY absent */
r = await worker.fetch(req('https://tools007.com/short-url/admin?key=' + ADMIN_KEY), { LINKS, ASSETS }, ctx);
ok(r.status === 404, 'admin disabled without ADMIN_KEY');

console.log('\nRESULT: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
