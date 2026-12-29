/* 短縮リンク（short.itool007.com の UI + s.itool007.com の 302）
 * KV バインディング: LINKS
 *   key=<code>        value=<longUrl>       metadata={ c: 作成時刻(ms) }
 *   key=<code>:clicks value=<integer>
 * 短縮 URL 自体は noindex（転送先と重複するため）。保存期間 365 日。
 */
import { SHORT_CODE_HOST, BASE_DOMAIN } from '../site.config.mjs';

const CODE_LEN = 6;
const ALPHABET = 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MAX_URL_LEN = 2000;
const RETENTION_DAYS = 365;
const TTL_SECONDS = 60 * 60 * 24 * RETENTION_DAYS;

export function json(data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra }
  });
}

function isSafeLongUrl(value) {
  if (typeof value !== 'string' || value.length > MAX_URL_LEN) return null;
  let u;
  try { u = new URL(value); } catch { return null; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
  if (!u.hostname) return null;
  const host = u.hostname.toLowerCase();
  if (host === BASE_DOMAIN || host.endsWith('.' + BASE_DOMAIN)) return null;  // 自己短縮ループ防止
  return u.toString();
}

function genCode(bytes) {
  let code = '';
  for (let i = 0; i < CODE_LEN; i++) code += ALPHABET[bytes[i] % ALPHABET.length];
  return code;
}

async function uniqueCode(env) {
  const buf = new Uint8Array(CODE_LEN);
  for (let attempt = 0; attempt < 8; attempt++) {
    crypto.getRandomValues(buf);
    const code = genCode(buf);
    if (!(await env.LINKS.get(code))) return code;
  }
  return genCode(new Uint8Array(Date.now().toString().split('').map((c) => c.charCodeAt(0))));
}

export async function handleShorten(request, env) {
  if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405, { Allow: 'POST' });

  let body;
  try { body = await request.json(); } catch { return json({ error: 'invalid_json' }, 400); }

  const longUrl = isSafeLongUrl(body && body.url);
  if (!longUrl) return json({ error: 'invalid_url' }, 400);

  const code = await uniqueCode(env);
  const createdAt = Date.now();
  await env.LINKS.put(code, longUrl, { expirationTtl: TTL_SECONDS, metadata: { c: createdAt } });
  await env.LINKS.put(code + ':clicks', '0', { expirationTtl: TTL_SECONDS });

  return json({ code, shortUrl: `https://${SHORT_CODE_HOST}/${code}`, clicks: 0, createdAt });
}

export async function handleStats(request, env) {
  if (request.method !== 'GET') return json({ error: 'method_not_allowed' }, 405, { Allow: 'GET' });
  const code = (new URL(request.url).searchParams.get('code') || '').trim();
  if (!/^[A-Za-z0-9]{4,16}$/.test(code)) return json({ error: 'invalid_code' }, 400);
  const target = await env.LINKS.get(code);
  if (!target) return json({ error: 'not_found' }, 404);
  return json({ code, clicks: parseInt(await env.LINKS.get(code + ':clicks'), 10) || 0 });
}

export async function handleRedirect(request, env, ctx, code) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response('Method Not Allowed', { status: 405, headers: { Allow: 'GET, HEAD' } });
  }
  if (!/^[A-Za-z0-9]{4,16}$/.test(code)) return new Response('Not Found', { status: 404 });

  const target = await env.LINKS.get(code);
  if (!target) return new Response('Short link not found', { status: 404 });

  if (request.method === 'GET') {
    ctx.waitUntil((async () => {
      try {
        const n = parseInt(await env.LINKS.get(code + ':clicks'), 10) || 0;
        await env.LINKS.put(code + ':clicks', String(n + 1), { expirationTtl: TTL_SECONDS });
      } catch { /* 計測失敗はリダイレクトを妨げない */ }
    })());
  }

  return new Response(null, {
    status: 302,
    headers: {
      Location: target,
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex, nofollow'
    }
  });
}

/* ---------------- 管理一覧（?key=ADMIN_KEY） ---------------- */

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

async function listAllLinks(env) {
  const keys = [];
  let cursor;
  for (let page = 0; page < 20; page++) {
    const res = await env.LINKS.list({ limit: 1000, cursor });
    for (const k of res.keys) {
      if (k.name.slice(-7) === ':clicks') continue;
      keys.push({ code: k.name, created: k.metadata && typeof k.metadata.c === 'number' ? k.metadata.c : 0 });
    }
    if (res.list_complete) break;
    cursor = res.cursor;
  }

  const rows = [];
  const BATCH = 25;
  for (let i = 0; i < keys.length; i += BATCH) {
    const part = await Promise.all(keys.slice(i, i + BATCH).map(async (k) => {
      const [target, clicks] = await Promise.all([env.LINKS.get(k.code), env.LINKS.get(k.code + ':clicks')]);
      if (!target) return null;
      return {
        code: k.code,
        shortUrl: `https://${SHORT_CODE_HOST}/${k.code}`,
        target,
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
      `<td class="code">${escHtml(r.code)}</td>` +
      `<td class="short"><a href="${escHtml(r.target)}" target="_blank" rel="noopener noreferrer nofollow">${escHtml(r.shortUrl)}</a></td>` +
      `<td class="target">${escHtml(r.target)}</td>` +
      `<td class="num">${r.clicks}</td>` +
      `<td class="num" data-ts="${r.created || ''}">${isoTime(r.created)}</td>` +
      `<td class="num">${left == null ? '-' : left + 'd'}</td>` +
      '</tr>';
  }).join('\n');

  return '<!DOCTYPE html>\n<html lang="zh-CN"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<meta name="robots" content="noindex,nofollow">' +
    '<title>短链管理 — itool007</title><style>' +
    'body{margin:0;padding:20px 16px 48px;background:#f6f9ff;color:#1d2433;font:14px/1.6 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC",sans-serif}' +
    'table{width:100%;border-collapse:collapse;background:#fff}th,td{padding:.5rem .75rem;border-bottom:1px solid #d7e0ee;text-align:left;font-size:.85rem}' +
    'td.code{font-family:ui-monospace,Consolas,monospace;font-weight:700}td.target{word-break:break-all;color:#5b667d}' +
    'td.num{text-align:right;font-variant-numeric:tabular-nums}' +
    '</style></head><body>' +
    '<h1>短链管理</h1>' +
    `<p>共 ${rows.length} 条 · 总点击 ${totalClicks} 次 · 保存期 ${RETENTION_DAYS} 天</p>` +
    `<p><a href="?key=${encodeURIComponent(key)}&format=csv">导出 CSV</a> · <a href="?key=${encodeURIComponent(key)}&format=json">查看 JSON</a></p>` +
    (rows.length === 0 ? '<p>还没有任何短链。</p>' :
      '<table><thead><tr><th>短码</th><th>短链</th><th>目标地址</th><th>点击</th><th>创建</th><th>剩余</th></tr></thead><tbody>\n' +
      body + '\n</tbody></table>') +
    '</body></html>';
}

export async function handleAdmin(request, env) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response('Method Not Allowed', { status: 405, headers: { Allow: 'GET, HEAD' } });
  }
  const headers = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' };
  if (!env.ADMIN_KEY) return new Response('Not Found', { status: 404 });

  const url = new URL(request.url);
  const key = url.searchParams.get('key') || '';
  if (!safeEqual(key, env.ADMIN_KEY)) {
    return new Response('403 — key invalid', { status: 403, headers });
  }

  const rows = await listAllLinks(env);
  const format = (url.searchParams.get('format') || '').toLowerCase();

  if (format === 'json') return json({ count: rows.length, retentionDays: RETENTION_DAYS, links: rows }, 200, headers);
  if (format === 'csv') {
    const head = ['code', 'short_url', 'target_url', 'clicks', 'created_utc', 'expires_utc'];
    const lines = [head.join(',')];
    for (const r of rows) {
      lines.push([r.code, r.shortUrl, r.target, r.clicks, isoTime(r.created), isoTime(r.expires)].map(csvCell).join(','));
    }
    return new Response('\uFEFF' + lines.join('\r\n') + '\r\n', {
      status: 200,
      headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="short-links.csv"', ...headers }
    });
  }
  return new Response(adminPage(rows, key), {
    status: 200,
    headers: { 'Content-Type': 'text/html; charset=utf-8', ...headers }
  });
}
