/* random-number — number.itool007.com 构建（Node 标准模块，零依赖）
 * 页面: /random/{lang}/（20 语言） + /random/en/privacy/（隐私页只留英文一套）
 * 输出:   generator/dist/number/random/…
 */
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  SITES, localesFor, localesWithPack, absUrl, pathFor, hreflangBlock, langLinks,
  finalizePage, writeFile, outDir, copyDir, renderTemplate, localeMap,
  readJson, readText, writeSiteFiles, relatedAnchors, BRAND
} from '../lib/site.mjs';
import { PRIVACY_TEXT, SITE_DATA_NOTE, privacyPageHtml } from '../lib/privacy.mjs';
import { regionAttrs } from '../lib/regional.mjs';

const site = SITES.number;
const ROOT = dirname(fileURLToPath(import.meta.url));
const SRC = join(ROOT, 'src');
const OUT = outDir(site);
/* 语言包缺失的语言不会进站：新增语言先放文案，sitemap / hreflang 自动跟着走 */
const LOCALES = localesWithPack(site, join(SRC, 'locales'));
const PRIVACY_LOCALES = LOCALES.filter((l) => l.code === 'en');
const BASE = site.base;

function jsonLdHome(t, loc) {
  return `<script type="application/ld+json">${JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebApplication',
        name: t.common.brand,
        url: absUrl(site, loc),
        applicationCategory: 'UtilitiesApplication',
        operatingSystem: 'Any',
        inLanguage: loc.hreflang,
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
        description: t.home.meta_desc
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [{ '@type': 'ListItem', position: 1, name: t.common.nav_home, item: absUrl(site, loc) }]
      }
    ]
  })}</script>`;
}

function jsonLdPrivacy(t, loc) {
  return `<script type="application/ld+json">${JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: t.privacy.meta_title,
    url: absUrl(site, loc, 'privacy'),
    inLanguage: loc.hreflang,
    description: t.privacy.meta_desc
  })}</script>`;
}

/* 旧実装と同じく、言語辞書と BASE を i18n.js より前にインライン注入する */
function inlineLocale(html, t, loc) {
  const payload = JSON.stringify(t).replace(/</g, '\\u003c');
  const i18nTag = `<script src="${BASE}/js/i18n.js"></script>`;
  const inject = `<script>window.__BASE__=${JSON.stringify(BASE)};window.__CORE__=${JSON.stringify(loc.code)};window.__LOCALE__=${payload};</script>\n${i18nTag}`;
  return html.replace(i18nTag, inject);
}

export function build() {
  const homeTpl = readText(join(SRC, 'templates', 'home.html'));
  const privacyTpl = readText(join(SRC, 'templates', 'privacy.html'));
  const pages = [];

  for (const loc of LOCALES) {
    const t = readJson(join(SRC, 'locales', `${loc.file}.json`));
    /* 隐私页只保留英文；其他语言的页脚一律指向 /en/privacy/（由 Worker 301 兜底） */
    const privacyPath = `${BASE}/en/privacy/`;
    const region = regionAttrs(loc.code);
    const common = {
      ...localeMap(t),
      lang: loc.htmlLang,
      dir: loc.rtl ? 'rtl' : 'ltr',
      regionGroup: region.group,
      regionThou: region.thou,
      regionDec: region.dec,
      base: BASE,
      site: `https://${site.host}`,
      home: pathFor(site, loc),
      privacy: privacyPath,
      'paths.home': pathFor(site, loc),
      'paths.privacy': privacyPath,
      related: relatedAnchors(site, loc.code).join('')
    };

    const homeHtml = renderTemplate(homeTpl, {
      ...common,
      hreflang: hreflangBlock(site),
      canonical: absUrl(site, loc),
      jsonld: jsonLdHome(t, loc)
    });
    const homePage = join(OUT, 'random', loc.code, 'index.html');
    writeFile(homePage, finalizePage(inlineLocale(homeHtml, t, loc), { site, loc, page: 'home' }));
    pages.push(homePage);

    if (loc.code !== 'en') continue;

    const privHtml = renderTemplate(privacyTpl, {
      ...common,
      hreflang: hreflangBlock(site, 'privacy', PRIVACY_LOCALES),
      canonical: absUrl(site, loc, 'privacy'),
      jsonld: jsonLdPrivacy(t, loc)
    });
    const privPage = join(OUT, 'random', loc.code, 'privacy', 'index.html');
    writeFile(privPage, finalizePage(privHtml, { site, loc, page: 'privacy', indexable: false }));
    pages.push(privPage);
  }

  copyDir(join(SRC, 'css'), join(OUT, 'random', 'css'));
  copyDir(join(SRC, 'js'), join(OUT, 'random', 'js'));

  /* translations.json（非核心言語のクライアント側翻訳）と IndexNow key 以外の public 資産 */
  const PUBLIC = join(ROOT, 'public');
  if (readTextSafe(join(PUBLIC, 'translations.json'))) {
    writeFile(join(OUT, 'random', 'translations.json'), readText(join(PUBLIC, 'translations.json')));
  }

  const { urls } = writeSiteFiles(site, { locales: LOCALES, pages });
  console.log(`build ok: number.itool007.com — ${pages.length} pages, ${urls.length} sitemap urls`);
  return { site, out: OUT, pages, urls };
}

function readTextSafe(p) {
  try { return readText(p); } catch { return ''; }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  build();
}
