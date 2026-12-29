/* 国際化(i18n) — 言語メニューと切替。
 * 核心言語は専用URLへ遷移、その他は事前生成した静的
 * 翻訳 JSON（/translations.json）を端末側で適用する。実行時の翻訳 API は使わない。
 * ページ内の翻訳対象は [data-i18n]（本文）と [data-i18n-ph]（placeholder）。
 */
(function () {
  'use strict';
  var BASE = window.__BASE__ || '';
  /* 有独立 HTML 的语言（切过去是真实 URL）→ URL 目录
   * 必须与 site.config.mjs 的 LOCALES 一一对应，否则菜单会把已有静态页的语言
   * 退化成端内替换（同一语言出现两套渲染），或跳到不存在的目录 */
  var CORE = {
    ja: '/jp', en: '/en', 'zh-cn': '/zh-cn', 'zh-tw': '/zh-tw',
    hi: '/hi', id: '/id', ur: '/ur', 'pt-br': '/pt-br', bn: '/bn', ru: '/ru',
    am: '/am', es: '/es', tl: '/tl', ar: '/ar', vi: '/vi', fa: '/fa',
    tr: '/tr', de: '/de', th: '/th', fr: '/fr'
  };
  /* 所有已生成的语言目录：切语言时用来剥离当前语言前缀 */
  var LANG_DIRS = ['/jp', '/en', '/zh-cn', '/zh-tw', '/hi', '/id', '/ur', '/pt-br', '/bn', '/ru', '/am', '/es', '/tl', '/ar', '/vi', '/fa', '/tr', '/de', '/th', '/fr'];
  var STORE_KEY = 'ransu_locale';
  var DATA_URL = BASE + '/translations.json';

  /* [code, native name] — 与 site.config.mjs 的 LOCALES 一一对应、同序；
   * 只列本 Worker 真实存在的 20 个语言目录，风格与 qrcode 站的菜单一致（只用原生语名） */
  var LANGS = [
    ['ja', '日本語'], ['en', 'English'], ['zh-cn', '简体中文'], ['zh-tw', '繁體中文'],
    ['hi', 'हिन्दी'], ['id', 'Bahasa Indonesia'], ['ur', 'اردو'], ['pt-br', 'Português'],
    ['bn', 'বাংলা'], ['ru', 'Русский'], ['am', 'አማርኛ'], ['es', 'Español'],
    ['tl', 'Tagalog'], ['ar', 'العربية'], ['vi', 'Tiếng Việt'], ['fa', 'فارسی'],
    ['tr', 'Türkçe'], ['de', 'Deutsch'], ['th', 'ไทย'], ['fr', 'Français']
  ];

  var dict = window.__LOCALE__ || {};
  var override = {};
  var allData = null;

  function getPath(o, path) {
    return path.split('.').reduce(function (a, k) { return (a == null) ? a : a[k]; }, o);
  }
  function t(key) {
    if (override[key] != null) return override[key];
    var v = getPath(dict, key);
    return (v == null) ? key : v;
  }

  function currentCore() {
    if (window.__CORE__) return window.__CORE__ === 'jp' ? 'ja' : window.__CORE__;
    var l = document.documentElement.lang.toLowerCase();
    return (l === 'zh-cn' || l === 'zh-tw') ? l : (l === 'en' ? 'en' : 'ja');
  }

  function buildMenu() {
    var menu = document.getElementById('lang-menu');
    if (!menu) return;
    menu.innerHTML = '';
    var core = currentCore();
    LANGS.forEach(function (item) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = item[1];
      if (item[0] === core) b.className = 'current';
      b.addEventListener('click', function () { choose(item[0]); });
      menu.appendChild(b);
    });
  }

  function choose(code) {
    document.getElementById('lang-menu').hidden = true;
    if (Object.prototype.hasOwnProperty.call(CORE, code)) {
      /* 核心语言：保留当前子路径，只换语言目录 */
      var path = window.location.pathname;
      if (BASE && path.indexOf(BASE) === 0) path = path.slice(BASE.length);
      for (var i = 0; i < LANG_DIRS.length; i++) {
        var dir = LANG_DIRS[i];
        if (path === dir || path.indexOf(dir + '/') === 0) { path = path.slice(dir.length); break; }
      }
      if (path === '') path = '/';
      window.location.href = BASE + CORE[code] + path + window.location.search;
      return;
    }
    applyRemote(code);
  }

  function collectTargets() {
    var nodes = document.querySelectorAll('[data-i18n],[data-i18n-ph]');
    var targets = [];
    nodes.forEach(function (el) {
      var ph = el.hasAttribute('data-i18n-ph');
      var src = ph ? el.getAttribute('placeholder') : el.textContent;
      if (src && src.trim()) targets.push({ el: el, ph: ph, src: src });
    });
    return targets;
  }

  /* 静的 JSON を一度だけ読み込む */
  function loadAll() {
    if (allData) return Promise.resolve(allData);
    return fetch(DATA_URL).then(function (r) {
      if (!r.ok) throw new Error('load fail');
      return r.json();
    }).then(function (list) {
      allData = list;
      return list;
    });
  }

  function applyRemote(code) {
    loadAll().then(function (list) {
      var entry = null;
      for (var i = 0; i < list.length; i++) {
        if (list[i].code === code) { entry = list[i]; break; }
      }
      if (!entry) throw new Error('no lang');
      paint(code, entry.strings);
    }).catch(function () {
      var err = document.getElementById('msg-err');
      if (err) { err.textContent = t('home.err_llm'); err.hidden = false; }
    });
  }

  function paint(code, strings) {
    var targets = collectTargets();
    override = strings || {};
    targets.forEach(function (tg) {
      var key = tg.el.getAttribute('data-i18n') || tg.el.getAttribute('data-i18n-ph');
      var val = strings[key];
      if (val == null) return;
      if (tg.ph) tg.el.setAttribute('placeholder', val);
      else if (tg.el.classList && tg.el.classList.contains('drop-toggle')) tg.el.textContent = val + ' ▾';
      else tg.el.textContent = val;
    });

    /* 収録4言語以外では下部の説明文を出さない */
    var fs = document.querySelector('.foot-summary');
    if (fs) fs.hidden = true;

    try { localStorage.setItem(STORE_KEY, code); } catch (e) {}
    document.documentElement.setAttribute('lang', code);

    if (typeof window.I18n.onLangChange === 'function') {
      try { window.I18n.onLangChange(); } catch (e) {}
    }
  }

  /* 言語ボタン開閉（外側クリックで閉じる） */
  function init() {
    var btn = document.getElementById('lang-btn');
    var menu = document.getElementById('lang-menu');
    if (btn && menu) {
      buildMenu();
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        menu.hidden = !menu.hidden;
      });
      document.addEventListener('click', function (e) {
        if (!menu.hidden && !menu.contains(e.target) && e.target !== btn) menu.hidden = true;
      });
    }
  }

  window.I18n = { t: t, dict: dict, core: currentCore() };
  if (document.readyState === 'loading')
    document.addEventListener('DOMContentLoaded', init);
  else init();
})();