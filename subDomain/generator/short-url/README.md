# URL短縮ツール — tools007/short-url

日本市場向けのSEOツール「URL短縮（浓缩URL）」。静的4言語ページ + Cloudflare Worker（KV）。

- ツール页: `https://tools007.com/short-url/`（既定=ja）
- 短縮URL: `https://tools007.com/s/<code>`（例: `https://tools007.com/s/aB3xY9`）

## 構成

```
src/templates/    home.html（{{t.xxx}} / {{base}} / hreflang / canonical / JSON-LD）
src/locales/      ja.json / en.json / zh-cn.json / zh-tw.json（収録4言語の全文言）
src/css/style.css
src/js/tool.js    API呼び出し + QR生成（qrcode.js は MIT・ローカル同梱、外部リクエストなし）
worker/index.js   静的アセット + POST /api/shorten + GET /api/stats + /s/<code> 302
build.mjs         src → dist/short-url（4ページ + sitemap + 404）
wrangler.toml     routes / KV バインディング / assets
dist/             ビルド成果物（デプロイ対象）
```

## ビルドとデプロイ

```bash
node build.mjs
npx wrangler deploy
```

`dist/` は毎回作り直される。`dist/` を直接編集しても次のビルドで消える。

## 言語URL

| 言語 | URL |
|---|---|
| ja | `/short-url/` |
| en | `/short-url/en/` |
| zh-cn | `/short-url/zh-cn/` |
| zh-tw | `/short-url/zh-tw/` |

## API

- `POST /short-url/api/shorten` `{url}` → `{code, shortUrl, clicks, createdAt}`。
  6桁の短碼を生成し KV（`LINKS`）へ保存（保存期間 `RETENTION_DAYS`=365日）。`tools007.com` 自身は拒否。
- `GET /short-url/api/stats?code=xxxx` → `{code, clicks}`。
- `GET /s/<code>` → 保存先へ 302 リダイレクト + クリック数を非同期インクリメント（GET のみ計測）。

## 管理（全リンク一覧）

`ADMIN_KEY` シークレットで保護された一覧ページ。未設定なら 404 で無効。

```bash
# 初回のみ（32桁のランダム値などを設定）
npx wrangler secret put ADMIN_KEY
```

- 一覧（HTML）: `https://tools007.com/short-url/admin?key=<ADMIN_KEY>`
- JSON: `https://tools007.com/short-url/admin?key=<ADMIN_KEY>&format=json`
- CSV: `https://tools007.com/short-url/admin?key=<ADMIN_KEY>&format=csv`
- 列: 短碼 / 短縮URL / 元URL / クリック数 / 作成日時 / 残り日数

作成日時は KV の `metadata.c` に保存（この機能の追加前に作られたリンクは `-` 表示）。

## KV

- Namespace名: `SHORT_URL_LINKS`（binding: `LINKS`）
- `key=<code>` → 元URL（metadata: `{c: 作成時刻ms}`）/ `key=<code>:clicks` → クリック数
- 保存期間は Worker 冒頭の `RETENTION_DAYS` で変更（ページの「保存期間」文言も合わせて更新すること）

## ライセンス

QRコード生成は `qrcode-generator`（Copyright (c) 2009 Kazuhiko Arase, MIT license）をローカル同梱。
