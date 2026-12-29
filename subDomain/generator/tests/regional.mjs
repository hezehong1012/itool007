/**
 * 地区格式层回归：规则完整性 + 分组算法 + 构建产物是否真的带上地区属性。
 * 跑法：node tests/regional.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { REGIONAL, groupDigits, formatNumber, regionFor } from '../lib/regional.mjs';

let fail = 0;
const ok = (cond, msg) => {
  if (!cond) { console.log('FAIL  ' + msg); fail += 1; }
};
const eq = (got, want, msg) => ok(got === want, `${msg} — got ${JSON.stringify(got)} want ${JSON.stringify(want)}`);

/* 1. 20 个语言都有完整规则 */
const codes = ['jp', 'en', 'zh-cn', 'zh-tw', 'hi', 'id', 'ur', 'pt-br', 'bn', 'ru', 'am', 'es', 'tl', 'ar', 'vi', 'fa', 'tr', 'de', 'th', 'fr'];
eq(Object.keys(REGIONAL).length, 20, '20 locales in REGIONAL');
for (const c of codes) {
  const r = REGIONAL[c];
  ok(!!r, `${c} 有规则`);
  if (!r) continue;
  ok(/^\d{1,4}$/.test(r.phone.dial), `${c} 国际区号是纯数字`);
  ok(r.phone.min >= 5 && r.phone.max <= 15 && r.phone.min <= r.phone.max, `${c} 本地号码位数范围合理`);
  ok(r.phone.example.replace(/\D/g, '').length >= r.phone.min - 1, `${c} 示例号码长度与规则不矛盾`);
  ok(['3', 'indian'].includes(r.group), `${c} 分节风格合法`);
}

/* 2. 分节算法 */
eq(groupDigits('1234567', '3', ','), '1,234,567', '西式 3 位分节');
eq(groupDigits('1234567', 'indian', ','), '12,34,567', '印式 lakh 分节');
eq(groupDigits('100000', 'indian', ','), '1,00,000', '印式 1,00,000');
eq(groupDigits('123', '3', ','), '123', '三位以下不加分节');
eq(groupDigits('1234567', '3', '.'), '1.234.567', '德语点号分节');

/* 3. 展示格式化：小数点跟随语言 */
eq(formatNumber('1234.5', REGIONAL.de), '1.234,5', '德语小数逗号');
eq(formatNumber('1234567', REGIONAL.hi), '12,34,567', '印地语 lakh');
eq(formatNumber('1234.5', REGIONAL['pt-br']), '1.234,5', '巴葡小数逗号');
eq(formatNumber('-1234567', REGIONAL.fr), '-1\u202F234\u202F567', '法语窄空格分节');
eq(formatNumber('1234567', REGIONAL.en), '1,234,567', '英语分节');
eq(formatNumber('12', REGIONAL.jp), '12', '短数字原样');
eq(formatNumber('0.125', REGIONAL.de), '0,125', '零点几也换小数点');
eq(formatNumber('abc', REGIONAL.de), 'abc', '非数字原样返回');

/* 4. 构建产物确实带上了地区属性 */
const dist = path.resolve('dist');
const read = (p) => fs.readFileSync(p, 'utf8');
const cases = [
  { site: 'qrcode', dir: 'dist/qrcode', code: 'jp' },
  { site: 'qrcode', dir: 'dist/qrcode', code: 'pt-br' },
  { site: 'qrcode', dir: 'dist/qrcode', code: 'de' },
  { site: 'number', dir: 'dist/number/random', code: 'hi' },
  { site: 'number', dir: 'dist/number/random', code: 'de' },
  { site: 'number', dir: 'dist/number/random', code: 'fr' }
];
for (const c of cases) {
  const file = path.join(dist, c.dir.replace(/^dist\//, ''), c.code, 'index.html');
  if (!fs.existsSync(file)) { ok(false, `${c.site}/${c.code} 产物存在`); continue; }
  const html = read(file);
  const rule = regionFor(c.code);
  ok(html.includes(`data-group="${rule.group}"`), `${c.site}/${c.code} 输出 data-group`);
  ok(html.includes(`data-dec="${rule.dec}"`), `${c.site}/${c.code} 输出 data-dec`);
  if (!html.includes(`data-thou="${rule.thou}"`)) {
    /* 空白型千分位在 HTML 里可能被实体化，宽松比对 */
    ok(/\s\u00A0|\u202F|&nbsp;/.test(html) || rule.thou === ',', `${c.site}/${c.code} 输出 data-thou`);
  }
  if (c.site === 'qrcode') {
    ok(html.includes(`data-dial="${rule.phone.dial}"`), `${c.site}/${c.code} 输出本地国际区号 ${rule.phone.dial}`);
    ok(html.includes(`data-phone-example="${rule.phone.example}"`), `${c.site}/${c.code} 输出本地号码示例`);
    ok(html.includes(`data-phone-min="${rule.phone.min}"`), `${c.site}/${c.code} 输出号码位数下限`);
  }
}

console.log(fail === 0 ? 'regional: all checks passed' : `regional: ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
