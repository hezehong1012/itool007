/* itool007 — 共用プライバシーポリシー（4 核心言語）
 * 各サイト（子域名）ごとに /{lang}/privacy/ で配信する。noindex,follow（薄い重複ページを索引させない）。
 * ツールごとに「実際に扱うデータ」が違うので、site ごとの一文だけ差し替える。
 */

export const PRIVACY_TEXT = {
  jp: {
    title: 'プライバシーポリシー',
    desc: 'itool007 のツールにおける入力データの取り扱い、保存期間、第三者サービスの利用について説明します。',
    h1: 'プライバシーポリシー',
    updated: '最終更新：2026年12月29日',
    s1t: '基本方針',
    s1b: 'itool007 のツールは、ブラウザ内で計算・生成を完結させることを基本としています。氏名・住所・決済情報などの個人情報の入力を求めることはありません。',
    s2t: 'ツールごとに扱うデータ',
    s2b: '各ツールの入力内容と保存の有無は次のとおりです。',
    s3t: 'Cookie とローカルストレージ',
    s3b: '表示言語の選択のみをブラウザの localStorage に保存します。広告配信事業者を利用する場合、同社のポリシーに基づく Cookie が設定されることがあります。',
    s4t: '第三者サービス',
    s4b: '配信基盤として Cloudflare を利用しています。アクセス時に IP アドレスやユーザーエージェント等が Cloudflare に送信されます。AI 生成機能を利用した場合のみ、入力した指示文が生成処理のために外部 AI ゲートウェイへ送信されます。',
    s5t: 'お問い合わせ・改定',
    s5b: '本ポリシーは必要に応じて改定します。重要な変更がある場合は本ページで告知します。'
  },
  en: {
    title: 'Privacy Policy',
    desc: 'How itool007 tools handle your input, how long data is kept, and which third-party services are used.',
    h1: 'Privacy Policy',
    updated: 'Last updated: 29 December 2026',
    s1t: 'Our approach',
    s1b: 'itool007 tools run their calculations and generation inside your browser wherever possible. We never ask you to enter names, addresses or payment details.',
    s2t: 'Data handled by each tool',
    s2b: 'What each tool accepts and whether anything is stored:',
    s3t: 'Cookies and local storage',
    s3b: 'Only your language choice is stored in your browser\'s localStorage. If advertising partners are used, they may set cookies under their own policies.',
    s4t: 'Third-party services',
    s4b: 'The site is served by Cloudflare, which receives your IP address and user agent when you load a page. Only when you use an AI generation feature is your prompt sent to an external AI gateway for processing.',
    s5t: 'Contact and changes',
    s5b: 'We may update this policy when needed. Material changes will be announced on this page.'
  },
  'zh-cn': {
    title: '隐私政策',
    desc: '说明 itool007 各工具如何处理你的输入、数据保存期限以及使用的第三方服务。',
    h1: '隐私政策',
    updated: '最后更新：2026 年 12 月 29 日',
    s1t: '基本原则',
    s1b: 'itool007 的工具尽可能在你的浏览器内完成计算与生成。我们不会要求你填写姓名、住址或支付信息。',
    s2t: '各工具处理的数据',
    s2b: '各工具接受的输入以及是否保存，说明如下：',
    s3t: 'Cookie 与本地存储',
    s3b: '仅将界面语言选择保存在浏览器 localStorage 中。若接入广告服务，广告方可能按其政策设置 Cookie。',
    s4t: '第三方服务',
    s4b: '站点由 Cloudflare 提供分发，访问时你的 IP 地址、User-Agent 等信息会发送给 Cloudflare。仅当使用 AI 生成功能时，你输入的描述会发送至外部 AI 网关用于生成处理。',
    s5t: '联系与修订',
    s5b: '本政策可能按需修订，重要变更会在本页说明。'
  },
  'zh-tw': {
    title: '隱私權政策',
    desc: '說明 itool007 各工具如何處理你的輸入、資料保存期限以及使用的第三方服務。',
    h1: '隱私權政策',
    updated: '最後更新：2026 年 12 月 29 日',
    s1t: '基本原則',
    s1b: 'itool007 的工具盡可能在你的瀏覽器內完成計算與產生。我們不會要求你填寫姓名、住址或付款資訊。',
    s2t: '各工具處理的資料',
    s2b: '各工具接受的輸入以及是否保存，說明如下：',
    s3t: 'Cookie 與本機儲存',
    s3b: '僅將介面語言選擇保存在瀏覽器 localStorage。若接入廣告服務，廣告方可能依其政策設定 Cookie。',
    s4t: '第三方服務',
    s4b: '站點由 Cloudflare 提供分發，存取時你的 IP 位址、User-Agent 等資訊會傳送給 Cloudflare。僅在使用 AI 產生功能時，你輸入的描述會傳送至外部 AI 閘道用於產生處理。',
    s5t: '聯絡與修訂',
    s5b: '本政策可能視需要修訂，重要變更會在本頁說明。'
  }
};

/* 各ツールの「実際に扱うデータ」1 行 */
export const SITE_DATA_NOTE = {
  number: {
    jp: '乱数生成：範囲と件数のみをブラウザ内で処理し、結果をサーバーへ送信しません。AI 生成タブでは、入力した指示文のみが生成処理のために送信され、保存されません。',
    en: 'Random numbers: the range and count are processed in your browser and results are never sent to a server. In the AI tab, only your prompt is sent for generation and it is not stored.',
    'zh-cn': '随机数：范围和数量在浏览器内处理，结果不会发送到服务器。使用 AI 标签时，仅你输入的描述会为生成而发送，且不做保存。',
    'zh-tw': '亂數：範圍與數量在瀏覽器內處理，結果不會傳送到伺服器。使用 AI 頁籤時，僅你輸入的描述會為產生而傳送，且不做保存。'
  },
  qrcode: {
    jp: 'QRコード作成：入力したテキストや URL はブラウザ内でのみ処理し、サーバーへ送信しません。',
    en: 'QR codes: the text or URL you enter is processed only in your browser and is never sent to a server.',
    'zh-cn': '二维码：你输入的文本或网址仅在浏览器内处理，不会发送到服务器。',
    'zh-tw': 'QR Code：你輸入的文字或網址僅在瀏覽器內處理，不會傳送到伺服器。'
  },
  password: {
    jp: 'パスワード生成：生成はブラウザの暗号乱数で行い、生成したパスワードを保存・送信しません。',
    en: 'Passwords: generated locally with your browser\'s cryptographic random generator; nothing is stored or transmitted.',
    'zh-cn': '密码：使用浏览器加密随机数在本地生成，不保存、不上传。',
    'zh-tw': '密碼：使用瀏覽器加密亂數在本機產生，不保存、不上傳。'
  },
  short: {
    jp: 'URL短縮：短縮したい URL とクリック数は Cloudflare KV に 365 日間保存されます。短縮 URL 自体は検索結果に掲載されません（noindex）。',
    en: 'Short links: the URL you shorten and its click count are stored in Cloudflare KV for 365 days. Short links themselves are kept out of search results (noindex).',
    'zh-cn': '短链接：待缩短网址与点击次数会保存在 Cloudflare KV 中，保存期 365 天。短链本身不进入搜索结果（noindex）。',
    'zh-tw': '短網址：待縮短網址與點擊次數會保存在 Cloudflare KV 中，保存期 365 天。短網址本身不進入搜尋結果（noindex）。'
  }
};

export function privacyPageHtml({ brand, lang, canonical, backHref, cssHref, note, t }) {
  const row = (title, body) => `<h2>${title}</h2>\n<p>${body}</p>`;
  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${t.title} — ${brand}</title>
<meta name="description" content="${t.desc}">
<link rel="canonical" href="${canonical}">
<link rel="stylesheet" href="${cssHref}">
</head>
<body>
<main class="page">
<h1>${t.h1}</h1>
<p class="note">${t.updated}</p>
${row(t.s1t, t.s1b)}
${row(t.s2t, `${t.s2b}<br>${note}`)}
${row(t.s3t, t.s3b)}
${row(t.s4t, t.s4b)}
${row(t.s5t, t.s5b)}
<p class="back"><a href="${backHref}">${brand} →</a></p>
</main>
</body>
</html>
`;
}
