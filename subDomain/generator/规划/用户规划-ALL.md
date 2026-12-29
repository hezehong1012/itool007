## 2026-12-29 规划如下

本地基础目录 {baseLocDir} = D:\seo-project\sites\itool007

基线域名     {domainUrl}  = [http://itool007.com](http://itool007.com)

git 仓库目录：[itool007](https://github.com/hezehong1012/itool007)

目录，域名、仓库映射按照，一个本地目录，一个仓库，一个域名，同一个域名（含子域名、子目录）下所有代码放在一个仓库。

## 基本约束，worker、子域名关系

子域名目录：D:\seo-project\sites\itool007\subDomain

### worker 设计

按照 D:\seo-project\sites\itool007\subDomain {sub 目录}，一个 {sub 目录} 代表一个 cloudflare 的 worker， worker 名称按 {域名}.{sub 目录}

例如：D:\seo-project\sites\itool007\subDomain\generator, 代表 itool007.generator 的 cloudflare 的 worker 名称，改目录下所有页面部署在同一个 worker

### 子域名设计、语言设计

子域名规则： {主题}.[itool007.com/](https://itool007.com/){动作}/{语言}，

\*\*\* 什么是主题，代表页面的产物，子域名所有按照主题聚焦

例子：随机数生成，目录 = D:\seo-project\sites\itool007\subDomain\generator\random-number

域名 = [number.itool007.com/random/{jp|en|fr|tw}](https://number.itool007.com/random/{jp|en|fr|tw}) 或者 [nums.itool007.com/random/{jp|en|fr|tw}](https://nums.itool007.com/random/{jp|en|fr|tw})

{主题} 可以用缩写，由 AI 判断 ， 子域名 {动作} 后缀可以忽略，由 AI 判断，整体以简洁风格。

其他，不适用 "-" 做子域名，例如二维码生成，D:\seo-project\sites\itool007\subDomain\generator\qr-code

使用 [qrcode.itool007.com/](https://qrcode.itool007.com/){语言}