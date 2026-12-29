/* password-gen — password.itool007.com 构建（Node 标准模块，零依赖）
 * ページ: /{lang}/（jp/en/zh-cn/zh-tw） + /{lang}/privacy/
 * 出力:   generator/dist/password/…
 */
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  SITES, localesFor, localesWithPack, absUrl, pathFor, hreflangBlock, langLinks,
  finalizePage, writeFile, outDir, copyDir, renderTemplate, localeMap,
  readJson, readText, writeSiteFiles, BRAND
} from '../lib/site.mjs';
import { PRIVACY_TEXT, SITE_DATA_NOTE, privacyPageHtml } from '../lib/privacy.mjs';

const site = SITES.password;
const ROOT = dirname(fileURLToPath(import.meta.url));
const SRC = join(ROOT, 'src');
const OUT = outDir(site);
const LOCALES = localesWithPack(site, join(SRC, 'locales'));
const BASE = site.base;

function jsonLd(t, loc) {
  return `<script type="application/ld+json">${JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: `${BRAND} Password Generator`,
    url: absUrl(site, loc),
    applicationCategory: 'UtilitiesApplication',
    operatingSystem: 'Any',
    inLanguage: loc.hreflang,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    description: t.home.meta_desc
  })}</script>`;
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
      jsonld: jsonLd(t, loc)
    });
    const page = join(OUT, loc.code, 'index.html');
    writeFile(page, finalizePage(html, { site, loc, page: 'home' }));
    pages.push(page);

    const pt = PRIVACY_TEXT[loc.code];
    if (loc.code !== 'en') continue;
    const priv = privacyPageHtml({
      brand: BRAND,
      lang: loc.htmlLang,
      canonical: absUrl(site, loc, 'privacy'),
      backHref: pathFor(site, loc),
      cssHref: `${BASE}/css/style.css`,
      note: SITE_DATA_NOTE.password[loc.code],
      t: pt
    });
    const privPage = join(OUT, loc.code, 'privacy', 'index.html');
    writeFile(privPage, finalizePage(priv, { site, loc, page: 'privacy', indexable: false }));
    pages.push(privPage);
  }

  copyDir(join(SRC, 'css'), join(OUT, 'css'));
  copyDir(join(SRC, 'js'), join(OUT, 'js'));

  const { urls } = writeSiteFiles(site, { locales: LOCALES, pages });
  console.log(`build ok: password.itool007.com — ${pages.length} pages, ${urls.length} sitemap urls`);
  return { site, out: OUT, pages, urls };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  build();
}
