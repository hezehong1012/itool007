/* itool007 — generator 子站共享构建库
 *
 * 只做「所有工具都一样」的事：URL 规则、hreflang/语言切换、兄弟工具互链、
 * robots/sitemap/404/IndexNow key、HTML 自检。各工具自己的模板与文案留在各自目录。
 *
 * 输出布局（单个 Worker 的 assets 目录）：
 *   dist/{siteId}/{动作}/{语言}/index.html
 *   dist/{siteId}/sitemap.xml | robots.txt | 404.html | {indexnow}.txt
 * Worker 按 Host 把请求前缀补成 /{siteId}… 再交给 ASSETS。
 */
import {
  readFileSync, writeFileSync, mkdirSync, rmSync, existsSync,
  copyFileSync, readdirSync, statSync
} from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  BRAND, INDEXNOW_KEY, LASTMOD, SITES, TOOL_LABELS, PRIVACY_LABELS, LOCALES, localesFor
} from '../site.config.mjs';

export const LIB_DIR = dirname(fileURLToPath(import.meta.url));
export const GEN_DIR = dirname(LIB_DIR);
export const DIST_DIR = join(GEN_DIR, 'dist');

export { BRAND, INDEXNOW_KEY, LASTMOD, SITES, TOOL_LABELS, PRIVACY_LABELS, LOCALES, localesFor };

export function outDir(site) {
  return join(DIST_DIR, site.id);
}

/* ---------------- URL 规则 ---------------- */

export function pathFor(site, loc, page = 'home') {
  const base = site.base || '';
  return page === 'privacy' ? `${base}/${loc.code}/privacy/` : `${base}/${loc.code}/`;
}

export function absUrl(site, loc, page = 'home') {
  return `https://${site.host}${pathFor(site, loc, page)}`;
}

/* 语言目录永远显式出现（/jp/、/en/…），默认语言也有独立 URL，
 * 避免「同一内容两个 URL」；根路径与 /{动作}/ 由 Worker 302 到 /{动作}/jp/。
 *
 * 一个语言可对应多个地区标签（英语 /en/ ← en-US、en-GB、en-NG），
 * 每个标签都要输出一条 alternate，全部指向同一个 URL。 */
export function hreflangBlock(site, page = 'home', locales) {
  const list = locales || localesFor(site);
  const lines = [];
  for (const l of list) {
    const tags = l.hreflangTags && l.hreflangTags.length ? l.hreflangTags : [l.hreflang];
    for (const tag of tags) {
      lines.push(`<link rel="alternate" hreflang="${tag}" href="${absUrl(site, l, page)}">`);
    }
  }
  lines.push(`<link rel="alternate" hreflang="x-default" href="${absUrl(site, list[0], page)}">`);
  return lines.join('\n');
}

/* 只构建「语言包已存在」的语言：新增语言先放文案再自动进站，缺包不会被算进 sitemap/hreflang */
export function localesWithPack(site, localesDir) {
  return localesFor(site).filter((l) => existsSync(join(localesDir, `${l.file}.json`)));
}

export function langLinks(site, currentCode, page = 'home', locales) {
  const list = locales || localesFor(site);
  return list
    .map((l) => {
      const active = l.code === currentCode ? ' class="current" aria-current="page"' : '';
      return `<a${active} href="${pathFor(site, l, page)}" hreflang="${l.hreflang}" lang="${l.htmlLang}">${l.label}</a>`;
    })
    .join('\n      ');
}

/* 跨子域名的兄弟工具链接：同一主题簇内互链，避免孤岛页 */
export function relatedAnchors(site, lang) {
  const code = TOOL_LABELS[site.id] && TOOL_LABELS[site.id][lang] ? lang : 'en';
  return Object.values(SITES)
    .filter((s) => s.id !== site.id)
    .map((s) => {
      const list = localesFor(s);
      const target = list.find((l) => l.code === code) || list[0];
      const label = (TOOL_LABELS[s.id] && (TOOL_LABELS[s.id][code] || TOOL_LABELS[s.id].en)) || s.id;
      return `<a href="${absUrl(s, target)}" rel="related">${label}</a>`;
    });
}

/* 隐私页只保留英文一套：所有语言的页脚都指向 /en/privacy/（由 Worker 301 兜底） */
export function privacyUrl(site) {
  return `https://${site.host}${site.base || ''}/en/privacy/`;
}

export function siblingsBlock(site, lang) {
  const code = TOOL_LABELS[site.id] && TOOL_LABELS[site.id][lang] ? lang : 'en';
  const items = relatedAnchors(site, lang);
  const privacyLabel = PRIVACY_LABELS[code] || PRIVACY_LABELS.en;
  const privacyPath = `${site.base || ''}/en/privacy/`;
  items.push(`<a href="${privacyPath}" rel="privacy">${privacyLabel}</a>`);
  const aria = code === 'jp' ? '関連ツール' : 'Related tools';
  return `<nav class="siblings" aria-label="${aria}" data-generated="siblings">\n      ${items.join('\n      ')}\n    </nav>`;
}

/* ---------------- HTML 收尾与自检 ---------------- */

function ensureRobotsMeta(html, value) {
  if (/<meta[^>]+name=["']robots["']/i.test(html)) return html;
  return html.replace(/(<meta[^>]+name=["']viewport["'][^>]*>)/i, `$1\n<meta name="robots" content="${value}">`);
}

function injectSiblings(html, block) {
  if (html.includes('data-generated="siblings"')) {
    return html.replace(/<nav class="siblings"[\s\S]*?<\/nav>/, block);
  }
  if (html.includes('</footer>')) return html.replace('</footer>', `  ${block}\n</footer>`);
  return html.replace('</body>', `${block}\n</body>`);
}

function countH1(html) {
  return (html.match(/<h1[\s>]/gi) || []).length;
}

/* 每个可索引页必须恰好一个 h1；canonical 必须自指；不许 noindex */
export function finalizePage(html, { site, loc, page = 'home', indexable = true }) {
  const canonical = absUrl(site, loc, page);
  /* 从旧站继承的语言包里写死了旧品牌名（标题、页脚、© 行），统一换成新品牌 */
  let out = html.split('tools007').join(BRAND);
  out = ensureRobotsMeta(out, indexable ? 'index,follow,max-image-preview:large' : 'noindex,follow');
  if (indexable) out = injectSiblings(out, siblingsBlock(site, loc.code || 'en'));

  const h1 = countH1(out);
  if (h1 !== 1) throw new Error(`${canonical}: expected exactly 1 <h1>, got ${h1}`);

  const m = out.match(/<link[^>]+rel=["']canonical["'][^>]*href=["']([^"']+)["']/i)
    || out.match(/<link[^>]+href=["']([^"']+)["'][^>]*rel=["']canonical["']/i);
  if (!m) throw new Error(`${canonical}: missing canonical`);
  if (m[1] !== canonical) throw new Error(`${canonical}: canonical points to ${m[1]}`);

  if (indexable && /content=["'][^"']*noindex/i.test(out)) throw new Error(`${canonical}: indexable page has noindex`);
  return out;
}

/* ---------------- 文件输出 ---------------- */

export function ensureDir(p) {
  mkdirSync(p, { recursive: true });
}

export function cleanDir(p) {
  /* Windows 上刚被 dev server 读过的文件可能短暂被占用，重试几次再抛错 */
  const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      if (existsSync(p)) rmSync(p, { recursive: true, force: true });
      ensureDir(p);
      return;
    } catch (e) {
      if (attempt === 4) throw e;
      sleep(400);
    }
  }
}

export function copyDir(from, to) {
  if (!existsSync(from)) return;
  ensureDir(to);
  for (const f of readdirSync(from)) {
    const a = join(from, f);
    const b = join(to, f);
    if (statSync(a).isDirectory()) copyDir(a, b);
    else copyFileSync(a, b);
  }
}

export function writeFile(target, content) {
  ensureDir(dirname(target));
  writeFileSync(target, content, 'utf8');
}

export function renderTemplate(tpl, map) {
  let out = tpl;
  for (const [k, v] of Object.entries(map)) {
    out = out.split(`{{${k}}}`).join(v == null ? '' : String(v));
  }
  return out;
}

/* 把语言包拍平成 {{t.a.b}} → 文本 的映射 */
export function localeMap(obj, prefix = 't') {
  const out = {};
  const walk = (v, p) => {
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      for (const k of Object.keys(v)) walk(v[k], `${p}.${k}`);
    } else {
      out[p] = v == null ? '' : String(v);
    }
  };
  walk(obj, prefix);
  return out;
}

/* 站点级文件：每个子域名根目录一份 */
export function writeSiteFiles(site, { locales, pages }) {
  const out = outDir(site);
  const list = locales || localesFor(site);

  /* sitemap：只列可索引页（隐私页 noindex，不进 sitemap） */
  const urls = list.map((loc) => absUrl(site, loc, 'home'));
  const sitemap =
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    urls.map((u) => `  <url><loc>${u}</loc><lastmod>${LASTMOD}</lastmod></url>`).join('\n') +
    '\n</urlset>\n';
  writeFile(join(out, 'sitemap.xml'), sitemap);

  writeFile(
    join(out, 'robots.txt'),
    `User-agent: *\nAllow: /\n\nSitemap: https://${site.host}/sitemap.xml\n`
  );

  writeFile(join(out, `${INDEXNOW_KEY}.txt`), INDEXNOW_KEY);

  const home = `https://${site.host}${pathFor(site, list[0], 'home')}`;
  const notFound = `<!DOCTYPE html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex,follow">
<title>404 — ${BRAND}</title>
<link rel="stylesheet" href="${(site.base || '')}/css/style.css">
</head>
<body>
<main class="page center">
<h1>404</h1>
<p>ページが見つかりません / Page not found</p>
<p><a href="${home}">${BRAND} — ${(TOOL_LABELS[site.id] && TOOL_LABELS[site.id].jp) || site.id}</a></p>
</main>
</body>
</html>
`;
  writeFile(join(out, '404.html'), notFound);

  const names = (pages || []).map((p) => p.replace(out + '\\', '').replace(out + '/', ''));
  return { urls, names };
}

export function readJson(p) {
  return JSON.parse(readFileSync(p, 'utf8'));
}

export function readText(p) {
  return readFileSync(p, 'utf8');
}
