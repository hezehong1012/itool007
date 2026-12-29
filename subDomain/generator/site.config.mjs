/* itool007 — generator 子站（itool007.generator 单个 Worker）的站点注册表
 *
 * 一个 subDomain 目录 = 一个 Cloudflare Worker。
 * 一个主题 = 一个子域名；一个工具 = 一个子域名；语言放在路径最后一段。
 * 结构：{主题}.itool007.com/{动作}/{语言}/
 *   number.itool007.com/random/{lang}/   随机数生成（主题 number，动作 random）
 *   qrcode.itool007.com/{lang}/          二维码生成（动作可省略）
 *   password.itool007.com/{lang}/        密码生成（动作可省略）
 *   short.itool007.com/{lang}/           短链接工具页（动作可省略）
 *   s.itool007.com/{code}                短链跳转（noindex，不参与索引）
 *
 * 本文件是唯一的真源：构建（build）与 Worker 路由都从这里读取，
 * 新增工具 = 在这里加一条 + 建目录，不需要改 worker 的分支逻辑。
 */

export const BASE_DOMAIN = 'itool007.com';
export const BRAND = 'itool007';

/* IndexNow key：每个子域名根目录都要能访问 /{key}.txt（Worker 统一返回） */
export const INDEXNOW_KEY = 'e0c60f22af654bd083544491519e71db';

/* 短链跳转专用主机：只做 302，不承载可索引页面 */
export const SHORT_CODE_HOST = `s.${BASE_DOMAIN}`;

/* 语言表：code = URL 段（同时是目录名），file = 语言包文件名 */
export const LOCALES = [
  { code: 'jp',    file: 'ja',    htmlLang: 'ja-JP', hreflang: 'ja',    label: '日本語',            short: 'JP', core: true },
  { code: 'en',    file: 'en',    htmlLang: 'en-US', hreflang: 'en',    label: 'English',           short: 'GB', core: true },
  { code: 'zh-cn', file: 'zh-cn', htmlLang: 'zh-CN', hreflang: 'zh-CN', label: '简体中文',           short: 'CN', core: true },
  { code: 'zh-tw', file: 'zh-tw', htmlLang: 'zh-TW', hreflang: 'zh-TW', label: '繁體中文',           short: 'TW', core: true },
  { code: 'de',    file: 'de',    htmlLang: 'de-DE', hreflang: 'de',    label: 'Deutsch' },
  { code: 'es',    file: 'es',    htmlLang: 'es-MX', hreflang: 'es',    label: 'Español' },
  { code: 'fr',    file: 'fr',    htmlLang: 'fr-FR', hreflang: 'fr',    label: 'Français' },
  { code: 'hi',    file: 'hi',    htmlLang: 'hi-IN', hreflang: 'hi',    label: 'हिन्दी' },
  { code: 'id',    file: 'id',    htmlLang: 'id-ID', hreflang: 'id',    label: 'Bahasa Indonesia' },
  { code: 'pt-br', file: 'pt-br', htmlLang: 'pt-BR', hreflang: 'pt-BR', label: 'Português (BR)' },
  { code: 'ar',    file: 'ar',    htmlLang: 'ar-EG', hreflang: 'ar',    label: 'العربية', rtl: true },
  { code: 'vi',    file: 'vi',    htmlLang: 'vi-VN', hreflang: 'vi',    label: 'Tiếng Việt' }
];

const CORE4 = ['jp', 'en', 'zh-cn', 'zh-tw'];

export const SITES = {
  number: {
    id: 'number',
    host: `number.${BASE_DOMAIN}`,
    src: 'random-number',
    base: '/random',
    tool: 'random-number',
    locales: 'all'
  },
  qrcode: {
    id: 'qrcode',
    host: `qrcode.${BASE_DOMAIN}`,
    src: 'qr-code',
    base: '',
    tool: 'qr-code',
    locales: CORE4
  },
  password: {
    id: 'password',
    host: `password.${BASE_DOMAIN}`,
    src: 'password-gen',
    base: '',
    tool: 'password-gen',
    locales: CORE4
  },
  short: {
    id: 'short',
    host: `short.${BASE_DOMAIN}`,
    src: 'short-url',
    base: '',
    tool: 'short-url',
    locales: CORE4
  }
};

/* 兄弟工具互链（跨子域名）：只列本 Worker 内真实存在的工具 */
export const TOOL_LABELS = {
  number:   { 'jp': '乱数生成',       'en': 'Random Number Generator', 'zh-cn': '随机数生成', 'zh-tw': '隨機數產生' },
  qrcode:   { 'jp': 'QRコード作成',   'en': 'QR Code Generator',       'zh-cn': '二维码生成', 'zh-tw': 'QR Code 產生' },
  password: { 'jp': 'パスワード生成', 'en': 'Password Generator',      'zh-cn': '密码生成',   'zh-tw': '密碼產生' },
  short:    { 'jp': 'URL短縮',        'en': 'URL Shortener',           'zh-cn': '短链接生成', 'zh-tw': '短網址產生' }
};

/* 构建日期：新站首发，sitemap 的 lastmod 用真实上线日，不随每次构建刷新 */
export const LASTMOD = '2026-12-29';

export function siteById(id) {
  const site = SITES[id];
  if (!site) throw new Error(`unknown site: ${id}`);
  return site;
}

export function siteByHost(host) {
  return Object.values(SITES).find((s) => s.host === host) || null;
}

export function localesFor(site) {
  return site.locales === 'all' ? LOCALES : LOCALES.filter((l) => site.locales.includes(l.code));
}
