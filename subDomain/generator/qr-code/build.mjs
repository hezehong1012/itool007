/* qr-code — qrcode.itool007.com 构建（Node 标准模块，零依赖）
 * 页面: /{lang}/（20 语言） + /en/privacy/（隐私页只留英文一套）
 * 输出:   generator/dist/qrcode/…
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

const site = SITES.qrcode;
const ROOT = dirname(fileURLToPath(import.meta.url));
const SRC = join(ROOT, 'src');
const OUT = outDir(site);
const LOCALES = localesWithPack(site, join(SRC, 'locales'));
const BASE = site.base;

function jsonLd(t, loc) {
  return `<script type="application/ld+json">${JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebApplication',
        name: t.h1,
        url: absUrl(site, loc),
        applicationCategory: 'UtilitiesApplication',
        operatingSystem: 'Any',
        inLanguage: loc.hreflang,
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
        description: t.description
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: BRAND, item: `https://${site.host}${pathFor(site, loc)}` },
          { '@type': 'ListItem', position: 2, name: t.h1, item: absUrl(site, loc) }
        ]
      }
    ]
  }).replace(/</g, '\\u003c')}</script>`;
}

export function build() {
  const tpl = readText(join(SRC, 'templates', 'home.html'));
  const bodyTpl = readText(join(SRC, 'templates', 'tool.html'));
  const cfg = readJson(join(ROOT, 'config.json'));
  const pages = [];

  for (const loc of LOCALES) {
    const t = readJson(join(SRC, 'locales', `${loc.file}.json`));
    const region = regionAttrs(loc.code);
    const body = bodyTpl.replace(/\{\{t\.([\w.]+)\}\}/g, (_, k) => (t.labels[k] == null ? '' : t.labels[k]));
    const libs = (cfg.libraries || []).map((x) => `<script src="${BASE}/vendor/${x}"></script>`).join('\n');

    const html = renderTemplate(tpl, {
      ...localeMap(t),
      ...localeMap(t.labels),
      langlinks: langLinks(site, loc.code),
      lang: loc.htmlLang,
      dir: loc.rtl ? 'rtl' : 'ltr',
      regionGroup: region.group,
      regionThou: region.thou,
      regionDec: region.dec,
      regionDial: region.dial,
      regionPhoneMin: region.phoneMin,
      regionPhoneMax: region.phoneMax,
      regionPhoneExample: region.phoneExample,
      base: BASE,
      site: `https://${site.host}`,
      canonical: absUrl(site, loc),
      hreflang: hreflangBlock(site),
      title: t.title,
      description: t.description,
      h1: t.h1,
      lead: t.lead,
      brand: BRAND,
      home: pathFor(site, loc),
      privacy: `${BASE}/en/privacy/`,
      privacy_label: t.labels.privacy,
      back: t.labels.back,
      related_title: t.labels.related,
      rights: `© 2026 ${BRAND}`,
      body,
      related: relatedAnchors(site, loc.code).join(''),
      jsonld: jsonLd(t, loc),
      scripts: `<script>window.__I18N__=${JSON.stringify(t.labels).replace(/</g, '\\u003c')};</script>\n<script src="${BASE}/js/common.js"></script>\n${libs}\n<script src="${BASE}/js/tool.js"></script>`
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
      note: SITE_DATA_NOTE.qrcode[loc.code],
      t: PRIVACY_TEXT[loc.code]
    });
    const privPage = join(OUT, loc.code, 'privacy', 'index.html');
    writeFile(privPage, finalizePage(priv, { site, loc, page: 'privacy', indexable: false }));
    pages.push(privPage);
  }

  copyDir(join(SRC, 'css'), join(OUT, 'css'));
  copyDir(join(SRC, 'js'), join(OUT, 'js'));
  copyDir(join(SRC, 'vendor'), join(OUT, 'vendor'));

  const { urls } = writeSiteFiles(site, { locales: LOCALES, pages });
  console.log(`build ok: qrcode.itool007.com — ${pages.length} pages, ${urls.length} sitemap urls`);
  return { site, out: OUT, pages, urls };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  build();
}
