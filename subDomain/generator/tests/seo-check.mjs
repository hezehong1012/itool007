/* itool007.generator — 静态 SEO 回归（构建后必跑，不通过不许部署）
 *
 * 检查项：
 *  1. 每个 HTML 恰好 1 个 <h1>
 *  2. canonical 自指（= 该文件的正式 URL）
 *  3. 语言页有 hreflang + x-default；x-default 指向 jp
 *  4. 可索引页不含 noindex；隐私页必须是 noindex 且不在 sitemap
 *  5. title / description 长度在可用区间
 *  6. 站内链接（/ 开头）都能在 dist 里找到目标文件
 *  7. sitemap 只列 canonical、URL 数与可索引页一致
 *  8. robots.txt 有 Sitemap 行、不封 Bingbot
 *  9. 不残留旧域名 tools007
 */
import { readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { DIST_DIR, SITES, INDEXNOW_KEY, readText } from '../lib/site.mjs';

const errors = [];
const warns = [];
const files = [];

function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else files.push(p);
  }
}
walk(DIST_DIR);

const html = files.filter((f) => f.endsWith('.html'));
const indexable = [];

for (const file of html) {
  const rel = relative(DIST_DIR, file).split(sep).join('/');
  const siteId = rel.split('/')[0];
  const site = SITES[siteId];
  if (!site) { errors.push(`unknown site dir: ${rel}`); continue; }

  const inner = '/' + rel.slice(siteId.length + 1);
  const is404 = inner.endsWith('/404.html');
  const urlPath = is404 ? inner : inner.replace(/index\.html$/, '');
  const expected = is404 ? null : `https://${site.host}${urlPath}`;
  const body = readText(file);

  const h1 = (body.match(/<h1[\s>]/gi) || []).length;
  if (h1 !== 1) errors.push(`${rel}: h1 count = ${h1}`);

  if (/tools007/.test(body)) errors.push(`${rel}: still references tools007`);

  /* 未替换的模板 / i18n 占位符会直接显示给用户（如 {{t.badgeFree}}），一律拦截 */
  const leftover = body.match(/\{\{[^}]{1,40}\}\}/g);
  if (leftover) errors.push(`${rel}: unresolved placeholder ${leftover.slice(0, 3).join(' ')}`);

  if (is404) {
    if (!/noindex/.test(body)) errors.push(`${rel}: 404 page must be noindex`);
    continue;
  }

  const can = body.match(/<link[^>]+rel=["']canonical["'][^>]*href=["']([^"']+)["']/i);
  if (!can) errors.push(`${rel}: missing canonical`);
  else if (can[1] !== expected) errors.push(`${rel}: canonical ${can[1]} != ${expected}`);

  const isPrivacy = inner.includes('/privacy/');
  const noindex = /<meta[^>]+name=["']robots["'][^>]+content=["'][^"']*noindex/i.test(body);

  if (isPrivacy) {
    if (!noindex) errors.push(`${rel}: privacy page must be noindex`);
  } else {
    if (noindex) errors.push(`${rel}: indexable page has noindex`);
    indexable.push(expected);

    if (!/hreflang=["']x-default["']/.test(body)) errors.push(`${rel}: missing x-default`);
    if (!/hreflang=["']ja(-JP)?["'][^>]+href=["'][^"']*\/jp\//.test(body)) warns.push(`${rel}: no ja/ja-JP hreflang to /jp/`);
    if (/hreflang=["']x-default["'][^>]+href=["']([^"']+)["']/.test(body)) {
      const xdef = body.match(/hreflang=["']x-default["'][^>]+href=["']([^"']+)["']/)[1];
      if (!/(\/jp\/|\/random\/jp\/)$/.test(xdef)) errors.push(`${rel}: x-default -> ${xdef} (expected /jp/)`);
    }

    const title = (body.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '';
    if (title.trim().length < 15 || title.trim().length > 70) warns.push(`${rel}: title length ${title.trim().length}`);
    const desc = (body.match(/<meta[^>]+name=["']description["'][^>]+content="([^"]*)"/i)
      || body.match(/<meta[^>]+name=["']description["'][^>]+content='([^']*)'/i) || [])[1] || '';
    /* 中日韩文本按字符计，字数阈值比拉丁文低 */
    const cjk = (desc.match(/[\u3040-\u30ff\u4e00-\u9fff]/g) || []).length;
    const minDesc = cjk > desc.length * 0.3 ? 30 : 60;
    if (desc.length < minDesc || desc.length > 170) warns.push(`${rel}: description length ${desc.length}`);
  }

  /* 站内绝对路径链接必须能落到文件 */
  for (const m of body.matchAll(/href=["'](\/[^"'#?]*)/g)) {
    const href = m[1];
    if (href.startsWith('//')) continue;
    let target = join(DIST_DIR, siteId, href);
    let ok = false;
    try {
      if (href.endsWith('/')) ok = statSync(join(target, 'index.html')).isFile();
      else if (statSync(target).isFile()) ok = true;
      else ok = statSync(join(target, 'index.html')).isFile();
    } catch { ok = false; }
    if (!ok) errors.push(`${rel}: broken internal link ${href}`);
  }
}

/* sitemap / robots / key per site */
for (const site of Object.values(SITES)) {
  const smPath = join(DIST_DIR, site.id, 'sitemap.xml');
  const sm = readText(smPath);
  const locs = [...sm.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  const expected = indexable.filter((u) => u.startsWith(`https://${site.host}/`));
  for (const loc of locs) {
    if (!expected.includes(loc)) errors.push(`${site.id}/sitemap.xml: unexpected url ${loc}`);
  }
  for (const u of expected) {
    if (!locs.includes(u)) errors.push(`${site.id}/sitemap.xml: missing ${u}`);
  }

  const robots = readText(join(DIST_DIR, site.id, 'robots.txt'));
  if (!/^Sitemap:/m.test(robots)) errors.push(`${site.id}/robots.txt: missing Sitemap`);
  if (/^\s*Disallow:\s*\/\s*$/m.test(robots)) errors.push(`${site.id}/robots.txt: disallows everything`);
  if (/bingbot/i.test(robots) && /Disallow/i.test(robots)) errors.push(`${site.id}/robots.txt: blocks bingbot`);

  const key = readText(join(DIST_DIR, site.id, `${INDEXNOW_KEY}.txt`)).trim();
  if (key !== INDEXNOW_KEY) errors.push(`${site.id}: indexnow key file wrong`);
}

/* 多地区标签：英语 /en/ 必须同时输出 en-US、en-GB、en-NG 指向同一 URL（一语言一页，不拆国家子页） */
{
  const enPage = readText(join(DIST_DIR, 'number', 'random', 'en', 'index.html'));
  const url = `https://${SITES.number.host}/random/en/`;
  for (const tag of ['en-US', 'en-GB', 'en-NG']) {
    const re = new RegExp(`hreflang=["']${tag}["'][^>]+href=["']${url.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["']`);
    if (!re.test(enPage)) errors.push(`number/random/en: missing hreflang ${tag} → ${url}`);
  }
  /* 同一 hreflang 值不得重复出现（重复会让 Google 忽略整组） */
  const tags = [...enPage.matchAll(/hreflang=["']([^"']+)["']/g)].map((m) => m[1]);
  if (new Set(tags).size !== tags.length) errors.push('number/random/en: duplicate hreflang values');
}

/* 隐私页只留英文一套：每个站点的 privacy 目录必须只有 en */
for (const site of Object.values(SITES)) {
  const priv = html
    .map((f) => relative(DIST_DIR, f).split(sep).join('/'))
    .filter((r) => r.startsWith(`${site.id}/`) && r.endsWith('/privacy/index.html'));
  if (priv.length !== 1 || !priv[0].endsWith('/en/privacy/index.html')) {
    errors.push(`${site.id}: privacy pages should be en only, got ${priv.join(', ') || 'none'}`);
  }
}

for (const w of warns) console.warn('WARN  ' + w);
for (const e of errors) console.error('FAIL  ' + e);
console.log(`\nchecked ${html.length} html, ${indexable.length} indexable urls — ${errors.length} fail, ${warns.length} warn`);
if (errors.length) process.exit(1);
