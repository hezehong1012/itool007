/* itool007.generator — 构建总入口（一个 Worker 的 assets 全在这里产出）
 * 使い方: node build.mjs
 * 出力:   dist/{number|qrcode|password|short}/…
 */
import { DIST_DIR, cleanDir } from './lib/site.mjs';
import { build as buildNumber } from './random-number/build.mjs';
import { build as buildQrcode } from './qr-code/build.mjs';
import { build as buildPassword } from './password-gen/build.mjs';
import { build as buildShort } from './short-url/build.mjs';

cleanDir(DIST_DIR);

const builders = [buildNumber, buildQrcode, buildPassword, buildShort];
const results = [];
for (const fn of builders) {
  try {
    results.push(fn());
  } catch (e) {
    console.error(`build failed: ${e.message}`);
    process.exitCode = 1;
  }
}

const pages = results.reduce((n, r) => n + r.pages.length, 0);
const urls = results.reduce((n, r) => n + r.urls.length, 0);
console.log(`\ntotal: ${results.length} sites, ${pages} files, ${urls} sitemap urls → ${DIST_DIR}`);
for (const r of results) console.log(`  ${r.site.host.padEnd(28)} ${r.urls.length} urls`);
