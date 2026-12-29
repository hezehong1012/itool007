/* tools007 — short-url 用 Worker（静的アセット + 短縮 API + 302 リダイレクト）
 *
 * ルーティング（BASE = /short-url）:
 *   /short-url                  → /short-url/ へ 301
 *   /short-url/...              → dist/short-url/... の静的アセット
 *   POST /short-url/api/shorten → 短縮URLを生成し KV へ保存
 *   GET  /short-url/api/stats   → クリック数を返す（?code=xxxx）
 *   GET  /short-url/admin       → 管理用: 全短縮リンク一覧（?key=ADMIN_KEY、?format=html|csv|json）
 *   /s/<code>                   → 元URLへ 302 リダイレクト + クリック計測  ※別ルート
 *   存在しないパス               → short-url/404.html を 404 で返す
 *
 * KV バインディング: LINKS
 *   key=<code>        value=<longUrl>            metadata={ c: 作成時刻(ms) }
 *   key=<code>:clicks value=<integer string>
 *
 * シークレット: ADMIN_KEY（未設定なら /admin は 404 で無効）
 */
const BASE = '/short-url';
const CODE_LEN = 6;
const ALPHABET = 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 紛らわしい文字を除外
const MAX_URL_LEN = 2000;
const RETENTION_DAYS = 365;                                        // 保存期間（日）
const TTL_SECONDS = 60 * 60 * 24 * RETENTION_DAYS;

function json(data, status, extraHeaders) {
  const h = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };
  if (extraHeaders) Object.assign(h, extraHeaders);
  return new Response(JSON.stringify(data), { status: status || 200, headers: h });
}

function isSafeLongUrl(value) {
  if (typeof value !== 'string' || value.length > MAX_URL_LEN) return null;
  let u;
  try { u = new URL(value); } catch (e) { return null; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
  if (!u.hostname) return null;
  // 自分自身（短縮ドメイン）への短縮は無限ループになるので拒否
  const host = u.hostname.toLowerCase();
  if (host === 'tools007.com' || host.endsWith('.tools007.com')) return null;
  return u.toString();
}

function genCode(bytes) {
  let code = '';
  for (let i = 0; i < CODE_LEN; i++) {
    code += ALPHABET[bytes[i] % ALPHABET.length];
  }
  return code;
}

async function uniqueCode(env) {
  const buf = new Uint8Array(CODE_LEN);
  for (let attempt = 0; attempt < 8; attempt++) {
    crypto.getRandomValues(buf);
    const code = genCode(buf);
    const existing = await env.LINKS.get(code);
    if (!existing) return code;
  }
  // 極めて稀: タイムスタンプ由来のフォールバック
  return genCode(new Uint8Array(Date.now().toString().split('').map(c => c.charCodeAt(0))));
}

async function handleShorten(request, env, ctx) {
  if (request.method !== 'POST') {
    return json({ error: 'method_not_allowed' }, 405, { Allow: 'POST' });
  }
  let body;
  try { body = await request.json(); } catch (e) { return json({ error: 'invalid_json' }, 400); }
  const longUrl = isSafeLongUrl(body && body.url);
  if (!longUrl) return json({ error: 'invalid_url' }, 400);

  const code = await uniqueCode(env);
  const createdAt = Date.now();
  await env.LINKS.put(code, longUrl, { expirationTtl: TTL_SECONDS, metadata: { c: createdAt } });
  await env.LINKS.put(code + ':clicks', '0', { expirationTtl: TTL_SECONDS });

  const origin = new URL(request.url).origin;
  const shortUrl = origin + '/s/' + code;
  return json({ code: code, shortUrl: shortUrl, clicks: 0, createdAt: createdAt });
}

async function handleStats(request, env) {
  if (request.method !== 'GET') return json({ error: 'method_not_allowed' }, 405, { Allow: 'GET' });
  const url = new URL(request.url);
  const code = (url.searchParams.get('code') || '').trim();
  if (!/^[A-Za-z0-9]{4,16}$/.test(code)) return json({ error: 'invalid_code' }, 400);
  const target = await env.LINKS.get(code);
  if (!target) return json({ error: 'not_found' }, 404);
  const clicks = parseInt(await env.LINKS.get(code + ':clicks'), 10) || 0;
  return json({ code: code, clicks: clicks });
}

async function handleRedirect(request, env, ctx, code) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response('Method Not Allowed', { status: 405, headers: { Allow: 'GET, HEAD' } });
  }
  if (!/^[A-Za-z0-9]{4,16}$/.test(code)) return new Response('Not Found', { status: 404 });
  const target = await env.LINKS.get(code);
  if (!target) return new Response('Short link not found', { status: 404 });
  // クリック数は GET のみ計測（HEAD はプリフェッチ等が多い）。非同期で加算しリダイレクトを遅らせない
  if (request.method === 'GET') {
    ctx.waitUntil((async () => {
      try {
        const n = parseInt(await env.LINKS.get(code + ':clicks'), 10) || 0;
        await env.LINKS.put(code + ':clicks', String(n + 1), { expirationTtl: TTL_SECONDS });
      } catch (e) { /* 計測失敗はリダイレクトに影響させない */ }
    })());
  }
  return new Response(null, {
    status: 302,
    headers: {
      Location: target,
      'Cache-Control': 'no-store',
      // 短縮URL自体は検索結果に載せない（転送先と重複コンテンツになるため）
      'X-Robots-Tag': 'noindex, nofollow'
    }
  });
}

/* ---------------- 管理用: 全短縮リンク一覧 ---------------- */

function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function escHtml(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function csvCell(s) {
  const v = String(s == null ? '' : s);
  return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
}

function isoTime(ms) {
  return ms ? new Date(ms).toISOString().replace('T', ' ').slice(0, 16) + 'Z' : '';
}

/* KV を全件走査して { code, shortUrl, target, clicks, created, expires } を返す */
async function listAllLinks(env, origin) {
  const keys = [];
  let cursor;
  for (let page = 0; page < 20; page++) {          // 最大 20,000 件
    const res = await env.LINKS.list({ limit: 1000, cursor: cursor });
    for (const k of res.keys) {
      if (k.name.slice(-7) === ':clicks') continue;  // クリック数のキーは除外
      keys.push({ code: k.name, created: (k.metadata && typeof k.metadata.c === 'number') ? k.metadata.c : 0 });
    }
    if (res.list_complete) break;
    cursor = res.cursor;
  }

  const rows = [];
  const BATCH = 25;
  for (let i = 0; i < keys.length; i += BATCH) {
    const part = await Promise.all(keys.slice(i, i + BATCH).map(async (k) => {
      const [target, clicks] = await Promise.all([
        env.LINKS.get(k.code),
        env.LINKS.get(k.code + ':clicks')
      ]);
      if (!target) return null;                      // 期限切れ等で既に消えている
      return {
        code: k.code,
        shortUrl: origin + '/s/' + k.code,
        target: target,
        clicks: parseInt(clicks, 10) || 0,
        created: k.created || null,
        expires: k.created ? k.created + TTL_SECONDS * 1000 : null
      };
    }));
    for (const r of part) if (r) rows.push(r);
  }
  rows.sort((a, b) => (b.created || 0) - (a.created || 0));
  return rows;
}

function adminPage(rows, key) {
  const totalClicks = rows.reduce((s, r) => s + r.clicks, 0);
  const body = rows.map((r) => {
    const left = r.expires ? Math.max(0, Math.ceil((r.expires - Date.now()) / 86400000)) : null;
    return '<tr>' +
      '<td class="code">' + escHtml(r.code) + '</td>' +
      '<td class="short"><a href="' + escHtml(r.target) + '" target="_blank" rel="noopener noreferrer nofollow">' + escHtml(r.shortUrl) + '</a></td>' +
      '<td class="target">' + escHtml(r.target) + '</td>' +
      '<td class="num">' + r.clicks + '</td>' +
      '<td class="num" data-ts="' + (r.created || '') + '">' + isoTime(r.created) + '</td>' +
      '<td class="num">' + (left == null ? '-' : left + 'd') + '</td>' +
      '</tr>';
  }).join('\n');

  return '<!DOCTYPE html>\n<html lang="zh-CN"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<meta name="robots" content="noindex,nofollow">' +
    '<title>短链管理 — tools007</title><style>' +
    ':root{--ink:#1d2433;--muted:#5b667d;--line:#d7e0ee;--bg:#f6f9ff;--blue:#2f6fd0}' +
    '*{box-sizing:border-box}body{margin:0;padding:20px 16px 48px;background:var(--bg);color:var(--ink);' +
    'font:14px/1.6 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif}' +
    'h1{font-size:1.15rem;margin:0 0 .2rem}.sub{color:var(--muted);font-size:.85rem;margin:0 0 1rem}' +
    'input[type=search]{width:100%;max-width:320px;padding:.45rem .6rem;border:1px solid #aebfd8;border-radius:8px;font:inherit;margin-bottom:1rem}' +
    'table{width:100%;border-collapse:collapse;background:#fff;border:1px solid var(--line);border-radius:10px;overflow:hidden}' +
    'th,td{padding:.5rem .75rem;border-bottom:1px solid var(--line);text-align:left;vertical-align:top;font-size:.85rem}' +
    'th{background:#eef4fd;font-weight:700;white-space:nowrap}th.num{text-align:right}' +
    'tr:last-child td{border-bottom:0}' +
    'td.code{font-family:ui-monospace,Consolas,monospace;font-weight:700;white-space:nowrap}' +
    'td.short{white-space:nowrap}td.short a{text-decoration:none}' +
    'td.target{word-break:break-all;min-width:240px;color:var(--muted)}' +
    'td.num{white-space:nowrap;text-align:right;font-variant-numeric:tabular-nums}' +
    '.empty{padding:2rem 0;text-align:center;color:var(--muted)}' +
    '.tools{margin:0 0 1rem}.tools a{font-size:.85rem;margin-right:1rem}' +
    '</style></head><body>' +
    '<h1>短链管理</h1>' +
    '<p class="sub">共 ' + rows.length + ' 条 · 总点击 ' + totalClicks + ' 次 · 保存期 ' + RETENTION_DAYS + ' 天</p>' +
    '<p class="tools"><a href="?key=' + encodeURIComponent(key) + '&format=csv">导出 CSV</a>' +
    '<a href="?key=' + encodeURIComponent(key) + '&format=json">查看 JSON</a>' +
    '<a href="?key=' + encodeURIComponent(key) + '">刷新</a></p>' +
    '<input type="search" id="q" placeholder="筛选：短码 / 短链 / 目标地址">' +
    (rows.length === 0 ? '<p class="empty">还没有任何短链。</p>' :
      '<table id="t"><thead><tr><th>短码</th><th>短链</th><th>目标地址（原链接）</th><th class="num">点击</th><th class="num">创建</th><th class="num">剩余</th></tr></thead><tbody>\n' +
      body + '\n</tbody></table>') +
    '<script>' +
    'document.querySelectorAll("[data-ts]").forEach(function(el){var t=+el.dataset.ts;if(!t)return;var d=new Date(t);' +
    'var p=function(n){return n<10?"0"+n:""+n};' +
    'el.textContent=d.getFullYear()+"-"+p(d.getMonth()+1)+"-"+p(d.getDate())+" "+p(d.getHours())+":"+p(d.getMinutes());});' +
    'var q=document.getElementById("q");if(q){q.addEventListener("input",function(){var v=q.value.toLowerCase();' +
    'document.querySelectorAll("#t tbody tr").forEach(function(tr){tr.style.display=tr.textContent.toLowerCase().indexOf(v)>-1?"":"none";});});}' +
    '</script></body></html>';
}

async function handleAdmin(request, env) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response('Method Not Allowed', { status: 405, headers: { Allow: 'GET, HEAD' } });
  }
  const headers = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' };
  if (!env.ADMIN_KEY) return new Response('Not Found', { status: 404 });   // 未設定なら無効

  const url = new URL(request.url);
  const key = url.searchParams.get('key') || '';
  if (!safeEqual(key, env.ADMIN_KEY)) {
    return new Response(
      '<!DOCTYPE html><meta charset="utf-8"><meta name="robots" content="noindex">' +
      '<p style="font:16px system-ui;padding:2rem">403 — key 无效。请在网址后面加上 <code>?key=你的管理密钥</code></p>',
      { status: 403, headers: Object.assign({ 'Content-Type': 'text/html; charset=utf-8' }, headers) }
    );
  }

  const rows = await listAllLinks(env, url.origin);
  const format = (url.searchParams.get('format') || '').toLowerCase();

  if (format === 'json') {
    return json({ count: rows.length, retentionDays: RETENTION_DAYS, links: rows }, 200, headers);
  }
  if (format === 'csv') {
    const head = ['code', 'short_url', 'target_url', 'clicks', 'created_utc', 'expires_utc'];
    const lines = [head.join(',')];
    for (const r of rows) {
      lines.push([r.code, r.shortUrl, r.target, r.clicks, isoTime(r.created), isoTime(r.expires)].map(csvCell).join(','));
    }
    return new Response('\uFEFF' + lines.join('\r\n') + '\r\n', {
      status: 200,
      headers: Object.assign({
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="short-url-links.csv"'
      }, headers)
    });
  }
  return new Response(adminPage(rows, key), {
    status: 200,
    headers: Object.assign({ 'Content-Type': 'text/html; charset=utf-8' }, headers)
  });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;

    // 全パス共通：http はまず https の正規URLへ 301（同一内容の二重配信を止める）
    if (url.protocol === 'http:') return Response.redirect('https://' + url.host + path + url.search, 301);

    if (path === '/short-url') {
      return Response.redirect(url.origin + BASE + '/' + url.search, 301);
    }

    /* 短縮URLのリダイレクト（/s/<code>） */
    if (path.startsWith('/s/')) {
      const code = path.slice(3).replace(/\/$/, '');
      return handleRedirect(request, env, ctx, code);
    }

    if (path === BASE + '/api/shorten') {
      return handleShorten(request, env, ctx);
    }
    if (path === BASE + '/api/stats') {
      return handleStats(request, env);
    }
    /* 管理用一覧（?key=ADMIN_KEY） */
    if (path === BASE + '/admin' || path === BASE + '/api/list') {
      return handleAdmin(request, env);
    }

    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response('Method Not Allowed', { status: 405, headers: { Allow: 'GET, HEAD' } });
    }

    /* 静的アセット */
    const res = await env.ASSETS.fetch(request);
    if (res.status !== 404) return withHeaders(res);

    const nf = await env.ASSETS.fetch(new URL(BASE + '/404.html', url.origin));
    if (nf.ok) {
      return new Response(nf.body, {
        status: 404,
        headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }
      });
    }
    return new Response('Not Found', { status: 404 });
  }
};

function withHeaders(res) {
  const ct = res.headers.get('Content-Type') || '';
  if (!ct.startsWith('text/html')) return res;
  const h = new Headers(res.headers);
  h.set('X-Content-Type-Options', 'nosniff');
  h.set('Strict-Transport-Security', 'max-age=15552000');
  return new Response(res.body, { status: res.status, headers: h });
}
