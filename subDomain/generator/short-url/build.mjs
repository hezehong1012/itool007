/* short-url — short.itool007.com 构建（Node 标准模块，零依赖）
 * ツール頁: /{lang}/ + /{lang}/privacy/
 * 短縮 URL: s.itool007.com/{code}（Worker が 302、noindex）
 * 出力:     generator/dist/short/…
 */
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  SITES, localesFor, localesWithPack, absUrl, pathFor, hreflangBlock, langLinks,
  finalizePage, writeFile, outDir, copyDir, renderTemplate, localeMap,
  readJson, readText, writeSiteFiles, BRAND
} from '../lib/site.mjs';
import { PRIVACY_TEXT, SITE_DATA_NOTE, privacyPageHtml } from '../lib/privacy.mjs';

const site = SITES.short;
const ROOT = dirname(fileURLToPath(import.meta.url));
const SRC = join(ROOT, 'src');
const OUT = outDir(site);
const LOCALES = localesWithPack(site, join(SRC, 'locales'));
const BASE = site.base;

function jsonLd(t, loc) {
  return `<script type="application/ld+json">${JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: `${BRAND} URL Shortener`,
    url: absUrl(site, loc),
    applicationCategory: 'UtilitiesApplication',
    operatingSystem: 'Any',
    inLanguage: loc.hreflang,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    description: t.home.meta_desc
  })}</script>`;
}

function jsonStr(v) {
  return JSON.stringify(String(v == null ? '' : v)).replace(/</g, '\\u003c');
}

export function build() {
  const tpl = readText(join(SRC, 'templates', 'home.html'));
  const pages = [];

  for (const loc of LOCALES) {
    const t = readJson(join(SRC, 'locales', `${loc.file}.json`));
    const html = renderTemplate(tpl, {
      ...localeMap(t),
      hreflang: hreflangBlock(site),
      canonical: absUrl(site, loc),
      langlinks: langLinks(site, loc.code),
      lang: loc.htmlLang,
      dir: loc.rtl ? 'rtl' : 'ltr',
      base: BASE,
      site: `https://${site.host}`,
      home: pathFor(site, loc),
      privacy: `${BASE}/en/privacy/`,
      jsonld: jsonLd(t, loc),
      json_shortening: jsonStr(t.home.shortening),
      json_copied: jsonStr(t.home.copied),
      json_copy: jsonStr(t.home.copy),
      json_shorten_btn: jsonStr(t.home.shorten_btn),
      json_err_empty: jsonStr(t.home.err_empty),
      json_err_invalid: jsonStr(t.home.err_invalid),
      json_err_failed: jsonStr(t.home.err_failed)
    });
    const page = join(OUT, loc.code, 'index.html');
    writeFile(page, finalizePage(html, { site, loc, page: 'home' }));
    pages.push(page);

    if (loc.code !== 'en') continue;

    const priv = privacyPageHtml({
      brand: BRAND,
      lang: loc.htmlLang,
      canonical: absUrl(site, loc, 'privacy'),
      backHref: pathFor(site, loc),
      cssHref: `${BASE}/css/style.css`,
      note: SITE_DATA_NOTE.short[loc.code],
      t: PRIVACY_TEXT[loc.code]
    });
    const privPage = join(OUT, loc.code, 'privacy', 'index.html');
    writeFile(privPage, finalizePage(priv, { site, loc, page: 'privacy', indexable: false }));
    pages.push(privPage);
  }

  copyDir(join(SRC, 'css'), join(OUT, 'css'));
  copyDir(join(SRC, 'js'), join(OUT, 'js'));

  const { urls } = writeSiteFiles(site, { locales: LOCALES, pages });
  console.log(`build ok: short.itool007.com — ${pages.length} pages, ${urls.length} sitemap urls`);
  return { site, out: OUT, pages, urls };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  build();
}
