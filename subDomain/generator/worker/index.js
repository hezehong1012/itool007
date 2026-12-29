/* itool007.generator — 单个 Worker 服务 generator 目录下所有主题子域名
 *
 * 路由（按 Host 分流，一个 Worker 一张路由表）：
 *   number.itool007.com/random/{lang}/…     随机数
 *   qrcode.itool007.com/{lang}/…            二维码
 *   password.itool007.com/{lang}/…          密码
 *   short.itool007.com/{lang}/…             短链工具页 + /api/shorten|stats|admin
 *   s.itool007.com/{code}                   短链 302（noindex）
 *
 * 规则：
 *   - 语言目录永远显式（/jp/ /en/ /zh-cn/ /zh-tw/ …），默认语言也有独立 URL
 *   - / 与 /{动作}/ 用 302 按 Accept-Language 落到具体语言；永久别名用 301
 *   - 静态资源按 Host 补前缀后交给 ASSETS（dist/{siteId}/…），dist 只有一个
 */
import { INDEXNOW_KEY, SITES, SHORT_CODE_HOST, siteByHost, localesFor } from '../site.config.mjs';
import { handleLlm, json } from './llm.js';
import { handleShorten, handleStats, handleRedirect, handleAdmin } from './short-links.js';

/* Accept-Language 里的地区标签映射到语言目录：一语言一页，多地区共用一个 URL */
const LANG_ALIAS = {
  ja: 'jp', jp: 'jp',
  en: 'en', 'en-us': 'en', 'en-gb': 'en', 'en-ng': 'en', 'en-au': 'en', 'en-ca': 'en', 'en-in': 'en',
  zh: 'zh-cn', 'zh-cn': 'zh-cn', 'zh-hans': 'zh-cn',
  'zh-tw': 'zh-tw', 'zh-hant': 'zh-tw', 'zh-hk': 'zh-tw',
  de: 'de', 'de-de': 'de', 'de-at': 'de', 'de-ch': 'de',
  es: 'es', 'es-mx': 'es', 'es-es': 'es', 'es-ar': 'es', 'es-co': 'es',
  fr: 'fr', 'fr-fr': 'fr', 'fr-ca': 'fr',
  hi: 'hi', 'hi-in': 'hi',
  id: 'id', 'id-id': 'id', 'in': 'id',
  'pt-br': 'pt-br', 'pt': 'pt-br', 'pt-pt': 'pt-br',
  ar: 'ar', 'ar-eg': 'ar', 'ar-sa': 'ar', 'ar-ae': 'ar',
  vi: 'vi', 'vi-vn': 'vi',
  ur: 'ur', 'ur-pk': 'ur', 'ur-in': 'ur',
  bn: 'bn', 'bn-bd': 'bn', 'bn-in': 'bn',
  ru: 'ru', 'ru-ru': 'ru',
  am: 'am', 'am-et': 'am',
  tl: 'tl', 'tl-ph': 'tl', fil: 'tl', 'fil-ph': 'tl',
  fa: 'fa', 'fa-ir': 'fa', 'fa-af': 'fa',
  tr: 'tr', 'tr-tr': 'tr',
  th: 'th', 'th-th': 'th'
};

function pickLang(request, site) {
  const list = localesFor(site).map((l) => l.code);
  const header = request.headers.get('Accept-Language') || '';
  const tags = header
    .split(',')
    .map((part) => {
      const [tag, q] = part.trim().split(';');
      return { tag: (tag || '').toLowerCase(), q: q ? parseFloat(q.replace('q=', '')) || 0 : 1 };
    })
    .filter((x) => x.tag)
    .sort((a, b) => b.q - a.q);

  for (const { tag } of tags) {
    if (list.includes(tag)) return tag;
    const alias = LANG_ALIAS[tag] || LANG_ALIAS[tag.split('-')[0]];
    if (alias && list.includes(alias)) return alias;
  }
  return list[0];
}

function redirect(location, status = 302) {
  return new Response(null, { status, headers: { Location: location, 'Cache-Control': 'no-store' } });
}

function text(body, status = 200) {
  return new Response(body, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } });
}

function withSecurity(res) {
  const ct = res.headers.get('Content-Type') || '';
  if (!ct.startsWith('text/html')) return res;
  const h = new Headers(res.headers);
  h.set('X-Content-Type-Options', 'nosniff');
  h.set('Strict-Transport-Security', 'max-age=15552000');
  h.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  h.set('X-Frame-Options', 'SAMEORIGIN');
  h.set('Cache-Control', 'public, max-age=0, must-revalidate');
  return new Response(res.body, { status: res.status, headers: h });
}

async function serveAsset(request, env, url, siteId, path) {
  const target = '/' + siteId + (path.endsWith('/') ? path + 'index.html' : path) + url.search;
  const req = new Request(new URL(target, url.origin).toString(), {
    method: request.method,
    headers: request.headers,
    redirect: 'manual'
  });
  return env.ASSETS.fetch(req);
}

async function notFound(env, url, siteId) {
  const res = await env.ASSETS.fetch(new URL('/' + siteId + '/404.html', url.origin).toString());
  if (res.ok) {
    return new Response(res.body, {
      status: 404,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Robots-Tag': 'noindex'
      }
    });
  }
  return new Response('Not Found', { status: 404 });
}

/* ---------------- 短链主机 ---------------- */

async function serveShortHost(request, env, ctx, url) {
  const p = url.pathname;
  if (p === '/') return redirect('https://' + SITES.short.host + '/jp/');
  if (p === '/robots.txt') return text('User-agent: *\nDisallow: /\n');
  if (p === '/favicon.ico') return new Response(null, { status: 204 });

  const code = p.slice(1).replace(/\/$/, '');
  if (code && !code.includes('/')) return handleRedirect(request, env, ctx, code);
  return new Response('Not Found', { status: 404 });
}

/* ---------------- 工具主机 ---------------- */

async function serveToolHost(request, env, ctx, url, site) {
  const base = site.base || '';
  const p = url.pathname;

  /* API */
  if (site.id === 'number' && p === base + '/api/llm') {
    if (request.method === 'POST') return handleLlm(request, env);
    return json({ error: 'method not allowed' }, 405);
  }
  if (site.id === 'number' && p.startsWith(base + '/api/')) return json({ error: 'not found' }, 404);
  if (site.id === 'short') {
    if (p === '/api/shorten') return handleShorten(request, env);
    if (p === '/api/stats') return handleStats(request, env);
    if (p === '/admin' || p === '/api/list') return handleAdmin(request, env);
  }

  /* 站点级文件：不参与语言路由 */
  if (p === '/robots.txt' || p === '/sitemap.xml') {
    const fileRes = await serveAsset(request, env, url, site.id, p);
    return fileRes.status === 404 ? notFound(env, url, site.id) : withSecurity(fileRes);
  }

  /* 语言默认化与规范化 */
  const lang = pickLang(request, site);
  const langCodes = localesFor(site).map((l) => l.code);

  if (p === '/') return redirect(base + '/' + lang + '/' + url.search);
  if (base && p === base) return redirect(base + '/', 301);
  if (p === base + '/') return redirect(base + '/' + lang + '/' + url.search);
  if (base && !p.startsWith(base + '/')) return notFound(env, url, site.id);

  /* 隐私页只保留英文一套：不带语言的 /privacy/ 与所有非英语语言一律 301 到 /en/privacy/ */
  if (p === base + '/privacy' || p === base + '/privacy/') {
    return redirect(base + '/en/privacy/', 301);
  }

  /* 静态子资源（css / js / json / vendor / 图片等）必须在语言路由之前放行，
   * 否则 /random/css/style.css 会被当成语言段 'css' 判 404，页面会变成无样式 + JS 全挂 */
  if (p === '/favicon.ico') return new Response(null, { status: 204 });
  const lastSegment = p.split('/').pop() || '';
  if ((request.method === 'GET' || request.method === 'HEAD') && /\.[A-Za-z0-9]{1,6}$/.test(lastSegment)) {
    const assetRes = await serveAsset(request, env, url, site.id, p);
    if (assetRes.status !== 404) return withSecurity(assetRes);
    return notFound(env, url, site.id);
  }

  const rest = base ? p.slice(base.length) : p;           // '/jp/…' 或者 '/'
  const segs = rest.split('/').filter(Boolean);            // ['jp','privacy']
  if (!segs.length) return redirect((base || '') + '/' + lang + '/' + url.search);

  const maybeLang = segs[0];
  if (!langCodes.includes(maybeLang)) return notFound(env, url, site.id);

  if (segs.length === 1 && !rest.endsWith('/')) return redirect(base + '/' + maybeLang + '/' + url.search, 301);

  /* 隐私页：只有 /en/privacy/ 是真实页面，其余语言 301 到英文（同一内容不做多 URL） */
  if (segs[1] === 'privacy') {
    if (segs.length === 2 && !rest.endsWith('/')) {
      return redirect(base + '/' + maybeLang + '/privacy/' + url.search, 301);
    }
    if (maybeLang !== 'en') return redirect(base + '/en/privacy/' + url.search, 301);
  }

  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response('Method Not Allowed', { status: 405, headers: { Allow: 'GET, HEAD' } });
  }

  const res = await serveAsset(request, env, url, site.id, p);
  if (res.status !== 404) return withSecurity(res);
  return notFound(env, url, site.id);
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.protocol === 'http:') {
      return redirect('https://' + url.host + url.pathname + url.search, 301);
    }

    /* IndexNow / Bing 校验文件：任意子域名根目录都返回同一 key */
    if (url.pathname === '/' + INDEXNOW_KEY + '.txt') return text(INDEXNOW_KEY);

    if (url.hostname === SHORT_CODE_HOST) return serveShortHost(request, env, ctx, url);

    const site = siteByHost(url.hostname);
    if (!site) return new Response('Not Found', { status: 404 });

    return serveToolHost(request, env, ctx, url, site);
  }
};
