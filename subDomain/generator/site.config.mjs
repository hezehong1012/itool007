/* itool007 — generator 子站（itool007.generator 单个 Worker）的站点注册表
 *
 * 一个 subDomain 目录 = 一个 Cloudflare Worker。
 * 一个主题 = 一个子域名；一个工具 = 一个子域名；语言放在路径最后一段。
 * 结构：{主题}.itool007.com/{动作}/{语言}/
 *   number.itool007.com/random/{lang}/   随机数生成（主题 number，动作 random）
 *   qrcode.itool007.com/{lang}/          二维码生成（动作可省略）
 *   password.itool007.com/{lang}/         密码生成（动作可省略）
 *   short.itool007.com/{lang}/            短链接工具页（动作可省略）
 *   s.itool007.com/{code}                 短链跳转（noindex，不参与索引）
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

/* 语言表：code = URL 段（同时是目录名），file = 语言包文件名
 *
 * 一语言一独立索引页；同语言多地区不拆页，靠 hreflang 多标签指向同一 URL：
 *   英语 /en/ ← en-US、en-GB、en-NG
 *   西语 /es/ ← es-MX（西语只保留这一个入口，不拆国家子页）
 *   阿语 /ar/ ← ar-EG、葡语 /pt-br/ ← pt-BR、印地语 /hi/ ← hi-IN
 * 日语目录沿用 /jp/（与 etool007 既有站一致），hreflang 用 ja-JP。
 */
export const LOCALES = [
  { code: 'jp',    file: 'ja',    htmlLang: 'ja-JP', hreflang: 'ja-JP', hreflangTags: ['ja-JP'],                label: '日本語',              core: true },
  { code: 'en',    file: 'en',    htmlLang: 'en-US', hreflang: 'en',    hreflangTags: ['en-US', 'en-GB', 'en-NG'], label: 'English',            core: true },
  { code: 'zh-cn', file: 'zh-cn', htmlLang: 'zh-CN', hreflang: 'zh-CN', hreflangTags: ['zh-CN'],                label: '简体中文',             core: true },
  { code: 'zh-tw', file: 'zh-tw', htmlLang: 'zh-TW', hreflang: 'zh-TW', hreflangTags: ['zh-TW'],                label: '繁體中文',             core: true },
  { code: 'hi',    file: 'hi',    htmlLang: 'hi-IN', hreflang: 'hi-IN', hreflangTags: ['hi-IN'],                label: 'हिन्दी' },
  { code: 'id',    file: 'id',    htmlLang: 'id-ID', hreflang: 'id-ID', hreflangTags: ['id-ID'],                label: 'Bahasa Indonesia' },
  { code: 'ur',    file: 'ur',    htmlLang: 'ur-PK', hreflang: 'ur-PK', hreflangTags: ['ur-PK'],                label: 'اردو', rtl: true },
  { code: 'pt-br', file: 'pt-br', htmlLang: 'pt-BR', hreflang: 'pt-BR', hreflangTags: ['pt-BR'],                label: 'Português' },
  { code: 'bn',    file: 'bn',    htmlLang: 'bn-BD', hreflang: 'bn-BD', hreflangTags: ['bn-BD'],                label: 'বাংলা' },
  { code: 'ru',    file: 'ru',    htmlLang: 'ru-RU', hreflang: 'ru-RU', hreflangTags: ['ru-RU'],                label: 'Русский' },
  { code: 'am',    file: 'am',    htmlLang: 'am-ET', hreflang: 'am-ET', hreflangTags: ['am-ET'],                label: 'አማርኛ' },
  { code: 'es',    file: 'es',    htmlLang: 'es-MX', hreflang: 'es-MX', hreflangTags: ['es-MX'],                label: 'Español' },
  { code: 'tl',    file: 'tl',    htmlLang: 'tl-PH', hreflang: 'tl-PH', hreflangTags: ['tl-PH'],                label: 'Tagalog' },
  { code: 'ar',    file: 'ar',    htmlLang: 'ar-EG', hreflang: 'ar-EG', hreflangTags: ['ar-EG'],                label: 'العربية', rtl: true },
  { code: 'vi',    file: 'vi',    htmlLang: 'vi-VN', hreflang: 'vi-VN', hreflangTags: ['vi-VN'],                label: 'Tiếng Việt' },
  { code: 'fa',    file: 'fa',    htmlLang: 'fa-IR', hreflang: 'fa-IR', hreflangTags: ['fa-IR'],                label: 'فارسی', rtl: true },
  { code: 'tr',    file: 'tr',    htmlLang: 'tr-TR', hreflang: 'tr-TR', hreflangTags: ['tr-TR'],                label: 'Türkçe' },
  { code: 'de',    file: 'de',    htmlLang: 'de-DE', hreflang: 'de-DE', hreflangTags: ['de-DE'],                label: 'Deutsch' },
  { code: 'th',    file: 'th',    htmlLang: 'th-TH', hreflang: 'th-TH', hreflangTags: ['th-TH'],                label: 'ไทย' },
  { code: 'fr',    file: 'fr',    htmlLang: 'fr-FR', hreflang: 'fr-FR', hreflangTags: ['fr-FR'],                label: 'Français' }
];

/* 已上线语言（必须有对应语言包）：构建与 Worker 都以此为唯一口径，
 * 新增语言 = 先放语言包，再往这里加一个 code，两处自动同步。 */
const ALL20 = ['jp', 'en', 'zh-cn', 'zh-tw', 'hi', 'id', 'ur', 'pt-br', 'bn', 'ru', 'am', 'es', 'tl', 'ar', 'vi', 'fa', 'tr', 'de', 'th', 'fr'];
const CORE4 = ['jp', 'en', 'zh-cn', 'zh-tw'];

export const SITES = {
  number: {
    id: 'number',
    host: `number.${BASE_DOMAIN}`,
    src: 'random-number',
    base: '/random',
    tool: 'random-number',
    locales: ALL20
  },
  qrcode: {
    id: 'qrcode',
    host: `qrcode.${BASE_DOMAIN}`,
    src: 'qr-code',
    base: '',
    tool: 'qr-code',
    locales: ALL20
  },
  password: {
    id: 'password',
    host: `password.${BASE_DOMAIN}`,
    src: 'password-gen',
    base: '',
    tool: 'password-gen',
    locales: ALL20
  },
  short: {
    id: 'short',
    host: `short.${BASE_DOMAIN}`,
    src: 'short-url',
    base: '',
    tool: 'short-url',
    locales: ALL20
  }
};

export { ALL20, CORE4 };

/* 兄弟工具互链（跨子域名）：只列本 Worker 内真实存在的工具 */
export const TOOL_LABELS = {
  number: {
    'jp': '乱数生成', 'en': 'Random Numbers', 'zh-cn': '随机数生成', 'zh-tw': '隨機數產生',
    'hi': 'रैंडम नंबर', 'id': 'Angka Acak', 'ur': 'بے ترتیب نمبر', 'pt-br': 'Números Aleatórios',
    'bn': 'র্যান্ডম নম্বর', 'ru': 'Случайные числа', 'am': 'የዘፈቀደ ቁጥሮች', 'es': 'Números aleatorios',
    'tl': 'Random na Numero', 'ar': 'أرقام عشوائية', 'vi': 'Số ngẫu nhiên', 'fa': 'اعداد تصادفی',
    'tr': 'Rastgele Sayı', 'de': 'Zufallszahlen', 'th': 'ตัวเลขสุ่ม', 'fr': 'Nombres aléatoires'
  },
  qrcode: {
    'jp': 'QRコード作成', 'en': 'QR Code Generator', 'zh-cn': '二维码生成', 'zh-tw': 'QR Code 產生',
    'hi': 'QR कोड', 'id': 'Pembuat QR Code', 'ur': 'QR کوڈ', 'pt-br': 'Gerador de QR Code',
    'bn': 'QR কোড', 'ru': 'QR-код', 'am': 'QR ኮድ', 'es': 'Generador de QR',
    'tl': 'QR Code', 'ar': 'رمز QR', 'vi': 'Tạo mã QR', 'fa': 'تولید QR کد',
    'tr': 'QR Kod', 'de': 'QR-Code', 'th': 'คิวอาร์โค้ด', 'fr': 'Générateur de QR Code'
  },
  password: {
    'jp': 'パスワード生成', 'en': 'Password Generator', 'zh-cn': '密码生成', 'zh-tw': '密碼產生',
    'hi': 'पासवर्ड', 'id': 'Pembuat Kata Sandi', 'ur': 'پاس ورڈ', 'pt-br': 'Gerador de Senha',
    'bn': 'পাসওয়ার্ড', 'ru': 'Пароль', 'am': 'የይለፍ ቃል', 'es': 'Generador de contraseñas',
    'tl': 'Password', 'ar': 'كلمة المرور', 'vi': 'Tạo mật khẩu', 'fa': 'تولید رمز عبور',
    'tr': 'Şifre', 'de': 'Passwort', 'th': 'รหัสผ่าน', 'fr': 'Générateur de mot de passe'
  },
  short: {
    'jp': 'URL短縮', 'en': 'URL Shortener', 'zh-cn': '短链接生成', 'zh-tw': '短網址產生',
    'hi': 'URL शॉर्टनर', 'id': 'Pemendek URL', 'ur': 'URL مختصر', 'pt-br': 'Encurtador de URL',
    'bn': 'URL শর্টনার', 'ru': 'Сокращение URL', 'am': 'URL አሳጭ', 'es': 'Acortador de URL',
    'tl': 'URL Shortener', 'ar': 'تقصير URL', 'vi': 'Rút gọn URL', 'fa': 'کوتاه‌کننده URL',
    'tr': 'URL Kısaltıcı', 'de': 'URL-Kürzer', 'th': 'ย่อ URL', 'fr': 'Raccourcisseur d’URL'
  }
};

/* 隐私页只保留英文一套（其余语言的 /{lang}/privacy/ 由 Worker 301 到 /en/privacy/），
 * 各语言页脚用的译文集中放这里，避免每个站重复维护。 */
export const PRIVACY_LABELS = {
  'jp': 'プライバシー', 'en': 'Privacy Policy', 'zh-cn': '隐私政策', 'zh-tw': '隱私權政策（台灣）',
  'hi': 'गोपनीयता नीति', 'id': 'Kebijakan Privasi', 'ur': 'رازداری کی پالیسی', 'pt-br': 'Política de Privacidade',
  'bn': 'গোপনীয়তা নীতি', 'ru': 'Политика конфиденциальности', 'am': 'የግላዊነት መመሪያ', 'es': 'Política de privacidad',
  'tl': 'Patakaran sa Privacy', 'ar': 'سياسة الخصوصية', 'vi': 'Chính sách bảo mật', 'fa': 'سیاست حفظ حریم خصوصی',
  'tr': 'Gizlilik Politikası', 'de': 'Datenschutzerklärung', 'th': 'นโยบายความเป็นส่วนตัว', 'fr': 'Politique de confidentialité'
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
