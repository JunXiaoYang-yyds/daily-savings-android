(function () {
  'use strict';

  var STORE_KEY = 'daily-savings-records-v1';
  var REMIND_KEY = 'daily-savings-reminder-v1';
  var THEME_KEY = 'daily-savings-theme-v1';
  var MATERIAL_KEY = 'daily-savings-material-v1';
  var TRANSFER_KEY = 'daily-savings-transfer-v1';
  var PLAN_KEY = 'daily-savings-plan-v1';
  var MODE_KEY = 'daily-savings-mode-v1';
  var DRAFT_PREFIX = 'daily-savings-draft:';
  var WEEK = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  var DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
  var STRIP_DAYS = 14;
  var MODE_UNIT = { day: '天', week: '周', month: '月' };
  var MODE_THIS = { day: '今天', week: '本周', month: '本月' };
  var MODE_NAME = { day: '每天存', week: '每周存', month: '每月存' };
  var PAGE_VERSION = 29; // 与仓库 update.json 的 wwwVersion 保持一致
  var chartView = 'day';
  var planEditing = false;
  var filterYear = '';
  var filterMonth = '';
  var filterDay = '';
  var filterWeek = '';

  var state = {
    rows: [],
    transferTodos: [],
    plan: null,
    todayIns: [],
    todayOuts: [],
    formType: 'in',
    total: 0,
    totalIn: 0,
    totalOut: 0,
    month: 0,
    monthIn: 0,
    monthOut: 0,
    mode: 'day',
    today: '',
    limit: 10,
    submitting: false,
    prefilled: false
  };
  var remind = { enabled: true, hour: 21, minute: 0, weekday: 1, monthday: 1 };
  var nativeReminderMode = '';
  var THEMES = {
    forest: { name: '森绿', meta: '#0f513d', pattern: '硬币' },
    amber: { name: '暖杏', meta: '#a4561b', pattern: '钱袋' },
    ocean: { name: '静谧蓝', meta: '#165582', pattern: '柱图' },
    night: { name: '墨夜', meta: '#153c30', pattern: '月牙' },
    candy: { name: '糖果乐园', meta: '#ff8fbd', pattern: '糖果' },
    comic: { name: '漫画波普', meta: '#ffe45c', pattern: '爆炸星' },
    bubble: { name: '泡泡海洋', meta: '#3fc8f2', pattern: '泡泡' },
    aurora: { name: '极光流', meta: '#071a24', pattern: '极光' },
    starry: { name: '星夜', meta: '#0a1024', pattern: '流星' },
    neon: { name: '霓虹', meta: '#0b0b12', pattern: '闪电' },
    rainbow: { name: '彩虹', meta: '#ff8fbd', pattern: '彩虹' }
  };
  // 十一套主题均可切换 Android 桌面图标（对应 APK 1.0.9+ 里的 Launcher* activity-alias）
  var NATIVE_ICONS = {
    forest: 'forest', amber: 'amber', ocean: 'ocean', night: 'night',
    candy: 'candy', comic: 'comic', bubble: 'bubble',
    aurora: 'aurora', starry: 'starry', neon: 'neon', rainbow: 'rainbow'
  };
  // 与 Android 桌面图标（mipmap ic_launcher_{theme}）保持一致的配色
  var THEME_ICONS = {
    forest: { bg: '#1b6e54', coin: '#f4c76f', ring: '#e2ab45', ink: '#7a520c' },
    amber: { bg: '#c9792f', coin: '#ffe6b8', ring: '#f2be6a', ink: '#7e4a12' },
    ocean: { bg: '#2879b3', coin: '#fbe3b4', ring: '#ebc078', ink: '#765418' },
    night: { bg: '#1f5644', coin: '#a8ecd0', ring: '#66cea6', ink: '#12503a' },
    candy: { bg: '#ff9ec4', coin: '#fff3d1', ring: '#ffc4df', ink: '#e64b90' },
    comic: { bg: '#ffe066', coin: '#151515', ring: '#151515', ink: '#151515' },
    bubble: { bg: '#3fc8f2', coin: '#fff6cf', ring: '#fff6cf', ink: '#0a78ac' },
    aurora: { bg: '#0e3b3f', coin: '#7ff5cf', ring: '#54e0c0', ink: '#0a2a2e' },
    starry: { bg: '#1b2450', coin: '#ffe9a8', ring: '#8f9cff', ink: '#111737' },
    neon: { bg: '#141422', coin: '#35e6ff', ring: '#ff4fa3', ink: '#0b0b12' },
    rainbow: { bg: '#ffe3f0', coin: '#e8437a', ring: '#ffb84d', ink: '#7b3bd6' }
  };
  // 十一套主题图标图案（与 Android 桌面图标 ic_launcher_{theme} 一一对应）
  var ICON_PATTERNS = {
    forest: function (c) {
      return '<circle cx="32" cy="32" r="18.5" fill="none" stroke="' + c + '" stroke-width="3.8"/>'
        + '<text x="32" y="42" text-anchor="middle" font-family="Georgia,serif" font-size="25" font-weight="700" fill="' + c + '">\u00a5</text>';
    },
    amber: function (c) {
      return '<path d="M24.5 11h15l-3.8 13h-7.4z" fill="none" stroke="' + c + '" stroke-width="3.4" stroke-linejoin="round"/>'
        + '<ellipse cx="32" cy="42" rx="17.5" ry="15.5" fill="none" stroke="' + c + '" stroke-width="3.4"/>'
        + '<rect x="24" y="21" width="16" height="5.5" rx="2.2" fill="' + c + '"/>'
        + '<text x="32" y="48.5" text-anchor="middle" font-family="Georgia,serif" font-size="19" font-weight="700" fill="' + c + '">\u00a5</text>';
    },
    ocean: function (c) {
      return '<rect x="14" y="36" width="9" height="19" rx="3" fill="' + c + '"/>'
        + '<rect x="27.5" y="26.5" width="9" height="28.5" rx="3" fill="' + c + '"/>'
        + '<rect x="41" y="16.5" width="9" height="38.5" rx="3" fill="' + c + '"/>'
        + '<path d="M19 15.5l1.3 3.2 3.2 1.3-3.2 1.3L19 24.5l-1.3-3.2-3.2-1.3 3.2-1.3z" fill="' + c + '"/>';
    },
    night: function (c) {
      return '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" transform="translate(31 33) scale(2.25) translate(-12 -12)" fill="' + c + '"/>'
        + '<path d="M48 9l2.1 4.9 4.9 2.1-4.9 2.1L48 23l-2.1-4.9L41 16l4.9-2.1z" fill="' + c + '"/>'
        + '<circle cx="17.6" cy="19.6" r="1.9" fill="' + c + '"/>';
    },
    candy: function (c) {
      return '<path d="M21 25L9 17v30l12-8z" fill="' + c + '"/>'
        + '<path d="M43 25l12-8v30l-12-8z" fill="' + c + '"/>'
        + '<circle cx="32" cy="32" r="14" fill="none" stroke="' + c + '" stroke-width="4"/>'
        + '<circle cx="32" cy="32" r="4" fill="' + c + '"/>'
        + '<path d="M23 26c5 4 13 4 18 0M23 38c5-4 13-4 18 0" fill="none" stroke="' + c + '" stroke-width="2.6" stroke-linecap="round"/>';
    },
    comic: function (c) {
      return '<path d="M32 4 L36.9 13.6 L46 7.8 L45.4 18.6 L56.2 18 L50.4 27.1 L60 32 L50.4 36.9 L56.2 46 L45.4 45.4 L46 56.2 L36.9 50.4 L32 60 L27.1 50.4 L18 56.2 L18.6 45.4 L7.8 46 L13.6 36.9 L4 32 L13.6 27.1 L7.8 18 L18.6 18.6 L18 7.8 L27.1 13.6 Z" fill="none" stroke="' + c + '" stroke-width="3.4" stroke-linejoin="round"/>'
        + '<text x="32" y="40.5" text-anchor="middle" font-family="Georgia,serif" font-size="22" font-weight="700" fill="' + c + '">\u00a5</text>';
    },
    bubble: function (c) {
      return '<circle cx="30" cy="34" r="16" fill="none" stroke="' + c + '" stroke-width="3.6"/>'
        + '<path d="M20 30a11 11 0 0 1 7-7" fill="none" stroke="' + c + '" stroke-width="3" stroke-linecap="round"/>'
        + '<circle cx="48" cy="16" r="6.5" fill="none" stroke="' + c + '" stroke-width="3"/>'
        + '<circle cx="50" cy="46" r="3.2" fill="' + c + '"/>'
        + '<circle cx="14" cy="15" r="2.4" fill="' + c + '"/>';
    },
    aurora: function (c) {
      return '<path d="M7 22C16 10 24 34 34 22S50 10 57 20" fill="none" stroke="' + c + '" stroke-width="4.4" stroke-linecap="round"/>'
        + '<path d="M7 36C16 24 24 48 34 36S50 24 57 34" fill="none" stroke="' + c + '" stroke-width="4.4" stroke-linecap="round" opacity=".72"/>'
        + '<path d="M7 50C16 38 24 62 34 50S50 38 57 48" fill="none" stroke="' + c + '" stroke-width="4.4" stroke-linecap="round" opacity=".45"/>'
        + '<circle cx="50" cy="10" r="2.4" fill="' + c + '"/>';
    },
    starry: function (c) {
      return '<path d="M38 12l5.4 11 12.1 1.7-8.8 8.5 2.1 12.1L38 39.6 27.2 45.3l2.1-12.1-8.8-8.5 12.1-1.7z" fill="' + c + '"/>'
        + '<path d="M12 56L26 42" fill="none" stroke="' + c + '" stroke-width="3.4" stroke-linecap="round" opacity=".6"/>'
        + '<circle cx="12" cy="26" r="2.2" fill="' + c + '"/>'
        + '<circle cx="20" cy="14" r="1.6" fill="' + c + '" opacity=".7"/>';
    },
    neon: function (c) {
      return '<path d="M36 4L14 36h15l-5 24 26-36H34z" fill="' + c + '"/>'
        + '<circle cx="14" cy="14" r="2.4" fill="' + c + '"/>'
        + '<circle cx="51" cy="52" r="2" fill="' + c + '" opacity=".7"/>';
    },
    rainbow: function (c) {
      return '<path d="M10 46a22 22 0 0 1 44 0" fill="none" stroke="' + c + '" stroke-width="4.6" stroke-linecap="round"/>'
        + '<path d="M19 46a13 13 0 0 1 26 0" fill="none" stroke="' + c + '" stroke-width="4.6" stroke-linecap="round" opacity=".72"/>'
        + '<circle cx="10" cy="55" r="3.2" fill="' + c + '"/>'
        + '<circle cx="54" cy="55" r="3.2" fill="' + c + '"/>';
    }
  };
  // 系统状态栏 / 导航栏底色（与各主题 --bg 一致）
  var THEME_CHROME = {
    forest: { bg: '#f2f5f3', dark: false },
    amber: { bg: '#fbf6ee', dark: false },
    ocean: { bg: '#f0f5fa', dark: false },
    night: { bg: '#111917', dark: true },
    candy: { bg: '#fff1f7', dark: false },
    comic: { bg: '#ffe45c', dark: false },
    bubble: { bg: '#eaf9fd', dark: false },
    aurora: { bg: '#071a24', dark: true },
    starry: { bg: '#070b1c', dark: true },
    neon: { bg: '#0b0b12', dark: true },
    rainbow: { bg: '#fff7fb', dark: false }
  };
  var theme = { preset: 'forest', color: '' };
  var material = 'solid';

  var $ = function (id) { return document.getElementById(id); };
  var amountInput, noteInput, form, submitBtn, chipBtns, typeBtns, historyBody, historyCount, moreBtn, toastNode;
  var exportBtn, importBtn, importInput;
  var toastTimer = null, draftTimer = null;

  /* ------------------------------ 模块导航 ------------------------------ */

  function switchTab(name) {
    var views = document.querySelectorAll('.view');
    var navs = document.querySelectorAll('.nav-btn');
    var i, on;
    for (i = 0; i < views.length; i++) {
      on = (views[i].id === 'tab-' + name);
      views[i].hidden = !on;
    }
    for (i = 0; i < navs.length; i++) {
      on = (navs[i].getAttribute('data-tab') === name);
      navs[i].className = on ? 'nav-btn active' : 'nav-btn';
      if (on) { navs[i].setAttribute('aria-current', 'page'); }
      else { navs[i].removeAttribute('aria-current'); }
    }
    try { window.scrollTo(0, 0); } catch (err) { /* 忽略 */ }
  }

  function setupTabs() {
    var navs = document.querySelectorAll('.nav-btn');
    for (var i = 0; i < navs.length; i++) {
      (function (btn) {
        btn.addEventListener('click', function () { switchTab(btn.getAttribute('data-tab')); });
      })(navs[i]);
    }
    var gotos = document.querySelectorAll('[data-goto]');
    for (i = 0; i < gotos.length; i++) {
      (function (btn) {
        btn.addEventListener('click', function () { switchTab(btn.getAttribute('data-goto')); });
      })(gotos[i]);
    }
  }

  /* ------------------------------ 基础工具 ------------------------------ */

  function pad2(n) { return n < 10 ? '0' + n : String(n); }

  function dateKey(d) {
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  function parseKey(key) {
    var p = String(key).split('-');
    return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
  }

  function shiftKey(key, delta) {
    var d = parseKey(key);
    d.setDate(d.getDate() + delta);
    return dateKey(d);
  }

  function groupThousands(intStr) {
    var out = '';
    var len = intStr.length;
    for (var i = 0; i < len; i++) {
      if (i > 0 && (len - i) % 3 === 0) { out += ','; }
      out += intStr.charAt(i);
    }
    return out;
  }

  function money(n) {
    var v = Number(n);
    if (!isFinite(v)) { v = 0; }
    var neg = v < 0;
    v = Math.abs(v);
    var parts = v.toFixed(2).split('.');
    return (neg ? '-' : '') + groupThousands(parts[0]) + '.' + parts[1];
  }

  // 金额以「分」为单位做整数累加，避免浮点误差。
  function centsOf(v) {
    var n = Number(v);
    if (!isFinite(n)) { return 0; }
    return Math.round(n * 100);
  }

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) { node.className = cls; }
    if (text !== undefined && text !== null) { node.textContent = text; }
    return node;
  }

  function clearNode(node) {
    while (node.firstChild) { node.removeChild(node.firstChild); }
  }

  function toast(msg) {
    toastNode.textContent = msg;
    toastNode.classList.add('show');
    if (toastTimer) { clearTimeout(toastTimer); }
    toastTimer = setTimeout(function () { toastNode.classList.remove('show'); }, 2400);
  }

  /* ------------------------------ 存钱模式（每天 / 每周 / 每月） ------------------------------ */

  function sanitizeMode(v) { return v === 'week' || v === 'month' ? v : 'day'; }

  function readMode() {
    try { return sanitizeMode(localStorage.getItem(MODE_KEY)); } catch (err) { return 'day'; }
  }

  function writeMode(m) {
    try { localStorage.setItem(MODE_KEY, sanitizeMode(m)); } catch (err) { /* 忽略 */ }
  }

  // 周一为一周起点
  function weekStartKey(day) {
    var wd = parseKey(day).getDay();
    return shiftKey(day, wd === 0 ? -6 : 1 - wd);
  }

  function prevMonthKey(ym) {
    var y = Number(ym.substring(0, 4));
    var m = Number(ym.substring(5, 7)) - 1;
    if (m < 1) { m = 12; y -= 1; }
    return y + '-' + pad2(m);
  }

  // 把某天映射到所在周期的 key：天 = YYYY-MM-DD，周 = 周一日期，月 = YYYY-MM
  function periodKeyOf(day, mode) {
    if (mode === 'week') { return weekStartKey(day); }
    if (mode === 'month') { return day.substring(0, 7); }
    return day;
  }

  function periodPrev(key, mode) {
    if (mode === 'week') { return shiftKey(key, -7); }
    if (mode === 'month') { return prevMonthKey(key); }
    return shiftKey(key, -1);
  }

  function periodNext(key, mode) {
    if (mode === 'week') { return shiftKey(key, 7); }
    if (mode === 'month') { return nextMonth(key); }
    return shiftKey(key, 1);
  }

  function computePeriodStreak(periodSet, todayKey, mode) {
    var cursor = todayKey;
    if (!periodSet[cursor]) {
      cursor = periodPrev(todayKey, mode);
      if (!periodSet[cursor]) { return 0; }
    }
    var count = 0;
    while (periodSet[cursor]) {
      count += 1;
      cursor = periodPrev(cursor, mode);
    }
    return count;
  }

  // keys 需按周期升序
  function computePeriodBest(keys, mode) {
    var best = 0;
    var run = 0;
    var prev = '';
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      run = (prev && periodNext(prev, mode) === k) ? run + 1 : 1;
      if (run > best) { best = run; }
      prev = k;
    }
    return best;
  }

  function stripTitle(key, mode) {
    if (mode === 'month') {
      return key.substring(0, 4) + '年' + Number(key.substring(5, 7)) + '月';
    }
    var start = key;
    var end = key;
    if (mode === 'week') { end = shiftKey(key, 6); }
    var ds = parseKey(start), de = parseKey(end);
    var label = (ds.getMonth() + 1) + '月' + ds.getDate() + '日';
    if (mode === 'week') { label += '–' + (de.getMonth() + 1) + '月' + de.getDate() + '日'; }
    return label;
  }

  function stripStartLabel(key, mode) {
    if (mode === 'month') { return key.substring(2, 4) + '/' + Number(key.substring(5, 7)); }
    var d = parseKey(key);
    return (d.getMonth() + 1) + '/' + d.getDate();
  }

  /* ------------------------------ 连续天数计算 ------------------------------ */

  function computeStreak(daySet, todayKey) {
    var cursor = todayKey;
    if (!daySet[cursor]) {
      cursor = shiftKey(todayKey, -1);
      if (!daySet[cursor]) { return 0; }
    }
    var count = 0;
    while (daySet[cursor]) {
      count += 1;
      cursor = shiftKey(cursor, -1);
    }
    return count;
  }

  function computeBest(keys) {
    var best = 0;
    var run = 0;
    var prev = '';
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      run = (prev && shiftKey(prev, 1) === k) ? run + 1 : 1;
      if (run > best) { best = run; }
      prev = k;
    }
    return best;
  }

  /* ------------------------------ 本机存储 ------------------------------ */

  function storageAvailable() {
    try {
      var k = '__ds_probe__';
      localStorage.setItem(k, '1');
      localStorage.removeItem(k);
      return true;
    } catch (err) {
      return false;
    }
  }

  function newId() {
    return 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function sanitizeRecord(raw) {
    if (!raw || typeof raw !== 'object') { return null; }
    var day = String(raw.day === undefined || raw.day === null ? '' : raw.day).substring(0, 10);
    if (!DATE_RE.test(day)) { return null; }
    var amt = Number(raw.amount);
    if (!isFinite(amt) || amt <= 0) { return null; }
    var note = String(raw.note === undefined || raw.note === null ? '' : raw.note).substring(0, 60);
    var ts = Number(raw.updatedAt);
    return {
      id: raw.id ? String(raw.id) : newId(),
      day: day,
      type: raw.type === 'out' ? 'out' : 'in',
      amount: Math.round(amt * 100) / 100,
      note: note,
      updatedAt: isFinite(ts) && ts > 0 ? ts : 0
    };
  }

  // 读取全部记录：同一天可有多笔存入/取出；按天倒序、同天存入在前、同类型新记录在前。
  function readRecords() {
    var list = [];
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (!raw) { return []; }
      var parsed = JSON.parse(raw);
      if (!parsed || !Object.prototype.toString.call(parsed).match(/Array/)) { return []; }
      var needPersist = false;
      for (var i = 0; i < parsed.length; i++) {
        var src = parsed[i];
        var item = sanitizeRecord(src);
        if (item) {
          list.push(item);
          // 旧数据没有 id 时补一个并落盘，保证转账待办的 rid 关联稳定
          if (!src || !src.id) { needPersist = true; }
        }
      }
      if (needPersist) {
        try { localStorage.setItem(STORE_KEY, JSON.stringify(list)); } catch (err2) { /* 忽略 */ }
      }
    } catch (err) {
      console.error('[存钱罐] 读取本机记录失败', err);
      return [];
    }
    var indexed = [];
    for (var j = 0; j < list.length; j++) { indexed.push({ item: list[j], idx: j }); }
    indexed.sort(function (a, b) {
      var x = a.item, y = b.item;
      if (x.day !== y.day) { return x.day < y.day ? 1 : -1; }
      if (x.type !== y.type) { return x.type === 'in' ? -1 : 1; }
      if ((x.updatedAt || 0) !== (y.updatedAt || 0)) { return (y.updatedAt || 0) - (x.updatedAt || 0); }
      return b.idx - a.idx;
    });
    var out = [];
    for (var k = 0; k < indexed.length; k++) { out.push(indexed[k].item); }
    return out;
  }

  function writeRecords(rows) {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(rows));
      return true;
    } catch (err) {
      console.error('[存钱罐] 保存本机记录失败', err);
      return false;
    }
  }

  /* ------------------------------ 转账待办存储 ------------------------------ */

  // 待办与存入记录按 rid（记录 id）一对一关联；旧版待办没有 rid，读取后由 reconcileTransfers 迁移。
  function sanitizeTransfer(raw) {
    if (!raw || typeof raw !== 'object') { return null; }
    var day = String(raw.day === undefined || raw.day === null ? '' : raw.day).substring(0, 10);
    if (!DATE_RE.test(day)) { return null; }
    var amt = Number(raw.amount);
    if (!isFinite(amt) || amt <= 0) { return null; }
    var ts = Number(raw.updatedAt);
    return {
      rid: raw.rid ? String(raw.rid) : '',
      day: day,
      amount: Math.round(amt * 100) / 100,
      done: !!raw.done,
      doneAt: isFinite(Number(raw.doneAt)) && Number(raw.doneAt) > 0 ? Number(raw.doneAt) : 0,
      updatedAt: isFinite(ts) && ts > 0 ? ts : 0
    };
  }

  // 稳定排序：按日期倒序；同一天内新保存的（时间更新、存储更靠前）在前。
  function sortTransfers(items) {
    return items.slice().sort(function (a, b) {
      if (a.day !== b.day) { return a.day < b.day ? 1 : -1; }
      return (b.updatedAt || 0) - (a.updatedAt || 0);
    });
  }

  function readTransferTodos() {
    var list = [];
    try {
      var raw = localStorage.getItem(TRANSFER_KEY);
      if (!raw) { return []; }
      var parsed = JSON.parse(raw);
      if (!parsed || !Object.prototype.toString.call(parsed).match(/Array/)) { return []; }
      for (var i = 0; i < parsed.length; i++) {
        var item = sanitizeTransfer(parsed[i]);
        if (item) { list.push(item); }
      }
    } catch (err) {
      return [];
    }
    return sortTransfers(list);
  }

  function writeTransferTodos(rows) {
    try {
      localStorage.setItem(TRANSFER_KEY, JSON.stringify(rows));
      return true;
    } catch (err) {
      return false;
    }
  }

  function findTransfer(rid) {
    var rows = state.transferTodos || [];
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].rid === rid) { return rows[i]; }
    }
    return null;
  }

  // 每笔存入保存后生成/更新对应待办（按记录 id 关联）；同一笔金额变了就重新变回待转。
  function upsertTransfer(record) {
    if (!record || !record.id) { return; }
    var rows = readTransferTodos();
    var now = Date.now();
    var amt = Math.round(Number(record.amount) * 100) / 100;
    var rid = String(record.id);
    var found = null;
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].rid === rid) { found = rows[i]; break; }
    }
    if (found) {
      if (Math.abs(found.amount - amt) > 0.0001) {
        found.amount = amt;
        found.done = false;
        found.doneAt = 0;
        found.updatedAt = now;
      }
    } else {
      // 放到最前：同一天多笔且时间戳相同时，新待办仍排在最上面
      rows.unshift({ rid: rid, day: record.day, amount: amt, done: false, doneAt: 0, updatedAt: now });
    }
    writeTransferTodos(rows);
    state.transferTodos = readTransferTodos();
  }

  function removeTransfer(rid) {
    var rows = readTransferTodos();
    var next = [];
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].rid !== rid) { next.push(rows[i]); }
    }
    if (next.length !== rows.length) {
      writeTransferTodos(next);
      state.transferTodos = sortTransfers(next);
    }
  }

  // 与存入记录对账：旧版按天存的待办迁移到当天对应记录；记录已删的待办一并清掉；金额不一致时刷新金额并回到待转。
  function reconcileTransfers(records) {
    var stored = readTransferTodos();
    var byId = {};
    var inByDay = {};
    var i;
    for (i = 0; i < records.length; i++) {
      byId[records[i].id] = records[i];
      if (records[i].type !== 'out') {
        if (!inByDay[records[i].day]) { inByDay[records[i].day] = []; }
        inByDay[records[i].day].push(records[i]);
      }
    }
    var claimed = {};
    for (i = 0; i < stored.length; i++) {
      if (stored[i].rid) { claimed[stored[i].rid] = true; }
    }
    var out = [];
    var changed = false;
    for (i = 0; i < stored.length; i++) {
      var t = stored[i];
      if (t.rid) {
        var rec = byId[t.rid];
        if (!rec || rec.type === 'out') { changed = true; continue; }
        if (Math.abs(rec.amount - t.amount) > 0.0001) {
          t.amount = rec.amount;
          t.done = false;
          t.doneAt = 0;
          changed = true;
        }
        out.push(t);
      } else {
        var cands = inByDay[t.day] || [];
        var pick = null;
        for (var j = 0; j < cands.length; j++) {
          if (claimed[cands[j].id]) { continue; }
          if (!pick) { pick = cands[j]; }
          if (Math.abs(cands[j].amount - t.amount) <= 0.0001) { pick = cands[j]; break; }
        }
        if (!pick) { changed = true; continue; }
        t.rid = pick.id;
        claimed[pick.id] = true;
        if (Math.abs(pick.amount - t.amount) > 0.0001) {
          t.amount = pick.amount;
          t.done = false;
          t.doneAt = 0;
        }
        out.push(t);
        changed = true;
      }
    }
    if (changed) { writeTransferTodos(sortTransfers(out)); }
    state.transferTodos = sortTransfers(out);
  }

  /* ------------------------------ 存钱计划 ------------------------------ */

  function sanitizePlan(raw) {
    if (!raw || typeof raw !== 'object') { return null; }
    var purpose = String(raw.purpose === undefined || raw.purpose === null ? '' : raw.purpose).replace(/\s+/g, ' ').trim().substring(0, 30);
    if (!purpose) { return null; }
    var target = Number(raw.target);
    if (!isFinite(target) || target < 0.01) { return null; }
    target = Math.round(target * 100) / 100;
    var ts = Number(raw.updatedAt);
    return { purpose: purpose, target: target, updatedAt: isFinite(ts) && ts > 0 ? ts : 0 };
  }

  function readPlan() {
    try {
      var raw = localStorage.getItem(PLAN_KEY);
      if (!raw) { return null; }
      return sanitizePlan(JSON.parse(raw));
    } catch (err) {
      return null;
    }
  }

  function writePlan(plan) {
    try {
      if (plan) { localStorage.setItem(PLAN_KEY, JSON.stringify(plan)); }
      else { localStorage.removeItem(PLAN_KEY); }
      return true;
    } catch (err) {
      return false;
    }
  }

  function fmtPlanPct(v) {
    if (v >= 100) { return '100%'; }
    if (v >= 10) { return Math.floor(v) + '%'; }
    var t = Math.floor(v * 10) / 10;
    return (t === Math.floor(t) ? String(t) : t.toFixed(1)) + '%';
  }

  // 计划完成度 = 当前存钱罐余额 / 目标金额（余额为负按 0 算，超出目标按 100% 封顶）
  function renderPlan() {
    var card = $('planCard');
    if (!card) { return; }
    var plan = state.plan;
    var view = $('planView');
    var empty = $('planEmpty');
    var form = $('planForm');
    var stateEl = $('planState');
    if (!plan) {
      if (stateEl) { stateEl.textContent = '未制定'; }
      if (planEditing) { empty.hidden = true; view.hidden = true; form.hidden = false; }
      else { view.hidden = true; form.hidden = true; empty.hidden = false; }
      return;
    }
    if (planEditing) { empty.hidden = true; view.hidden = true; form.hidden = false; return; }
    empty.hidden = true; form.hidden = true; view.hidden = false;

    var total = Math.round(Number(state.total || 0) * 100) / 100;
    var saved = Math.max(0, total);
    var ratio = plan.target > 0 ? (saved / plan.target) * 100 : 0;
    var done = total >= plan.target;
    var capped = Math.max(0, Math.min(100, ratio));

    $('planPurpose').textContent = plan.purpose;
    $('planSaved').textContent = money(saved);
    $('planTarget').textContent = money(plan.target);
    var pctEl = $('planPct');
    pctEl.textContent = done ? '100%' : fmtPlanPct(ratio);
    pctEl.className = 'plan-pct num' + (done ? ' done' : '');
    $('planBadge').hidden = !done;
    var bar = $('planBar');
    bar.className = 'plan-bar' + (done ? ' done' : '');
    bar.setAttribute('aria-valuenow', String(Math.round(capped)));
    $('planFill').style.width = capped.toFixed(1) + '%';
    if (stateEl) { stateEl.textContent = done ? '已达成' : '进行中'; }
    var sub = $('planSub');
    sub.className = 'plan-sub' + (done ? ' done' : '');
    if (done) {
      var over = Math.round((total - plan.target) * 100) / 100;
      sub.textContent = over > 0 ? '已达成目标，超出 ¥' + money(over) : '已达成目标';
    } else {
      var left = Math.round((plan.target - saved) * 100) / 100;
      sub.textContent = '还差 ¥' + money(left);
    }
  }

  function openPlanForm() {
    planEditing = true;
    var plan = state.plan;
    $('planPurposeInput').value = plan ? plan.purpose : '';
    $('planTargetInput').value = plan ? String(plan.target) : '';
    $('planSaveBtn').textContent = plan ? '保存修改' : '保存计划';
    renderPlan();
  }

  function closePlanForm() {
    planEditing = false;
    renderPlan();
  }

  function onPlanSubmit(e) {
    if (e && e.preventDefault) { e.preventDefault(); }
    var purpose = String($('planPurposeInput').value || '').replace(/\s+/g, ' ').trim().substring(0, 30);
    if (!purpose) {
      toast('请填写存钱目的');
      $('planPurposeInput').focus();
      return;
    }
    var raw = String($('planTargetInput').value || '').trim();
    var val = Number(raw);
    if (!raw || !isFinite(val) || val <= 0) {
      toast('请输入大于 0 的目标金额');
      $('planTargetInput').focus();
      return;
    }
    if (val > 99999999) {
      toast('目标金额太大了');
      return;
    }
    val = Math.round(val * 100) / 100;
    if (val < 0.01) {
      toast('目标金额至少 0.01 元');
      return;
    }
    var isNew = !state.plan;
    var plan = { purpose: purpose, target: val, updatedAt: Date.now() };
    if (!writePlan(plan)) {
      toast('保存计划失败，请检查浏览器设置');
      return;
    }
    state.plan = plan;
    planEditing = false;
    renderPlan();
    toast(isNew ? '已制定存钱计划' : '已更新存钱计划');
  }

  function onPlanClear() {
    if (!state.plan) { return; }
    var ok = window.confirm('清除当前的存钱计划？');
    if (!ok) { return; }
    if (!writePlan(null)) {
      toast('清除计划失败，请稍后重试');
      return;
    }
    state.plan = null;
    planEditing = false;
    renderPlan();
    toast('已清除存钱计划');
  }

  function setupPlan() {
    var form = $('planForm');
    if (form) { form.addEventListener('submit', onPlanSubmit); }
    var nb = $('planNewBtn');
    if (nb) { nb.addEventListener('click', openPlanForm); }
    var eb = $('planEditBtn');
    if (eb) { eb.addEventListener('click', openPlanForm); }
    var cb = $('planCancelBtn');
    if (cb) { cb.addEventListener('click', closePlanForm); }
    var cl = $('planClearBtn');
    if (cl) { cl.addEventListener('click', onPlanClear); }
  }

  // 复制到剪贴板：优先 Clipboard API，失败退回隐藏 textarea + execCommand（WebView 兼容）。
  function legacyCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '0';
    ta.style.left = '-9999px';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    var ok = false;
    try {
      ta.focus();
      ta.select();
      ta.setSelectionRange(0, ta.value.length);
      ok = document.execCommand('copy');
    } catch (err) {
      ok = false;
    }
    document.body.removeChild(ta);
    return ok;
  }

  function copyText(text, cb) {
    function fallback() { cb(legacyCopy(text)); }
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        navigator.clipboard.writeText(text).then(function () { cb(true); }, fallback);
        return;
      }
    } catch (err) { /* 走兜底 */ }
    fallback();
  }

  /* ------------------------------ 草稿缓存 ------------------------------ */

  function draftKey() { return DRAFT_PREFIX + location.pathname; }

  function readDraft() {
    try {
      var raw = localStorage.getItem(draftKey());
      if (!raw) { return null; }
      var obj = JSON.parse(raw);
      return (obj && typeof obj === 'object') ? obj : null;
    } catch (err) {
      return null;
    }
  }

  function saveDraft() {
    try {
      localStorage.setItem(draftKey(), JSON.stringify({
        amount: String(amountInput.value || ''),
        note: String(noteInput.value || ''),
        type: state.formType
      }));
    } catch (err) {
      /* 存储不可用时静默降级 */
    }
  }

  function clearDraft() {
    if (draftTimer) { clearTimeout(draftTimer); draftTimer = null; }
    try { localStorage.removeItem(draftKey()); } catch (err) { /* 忽略 */ }
  }

  function queueDraft() {
    if (draftTimer) { clearTimeout(draftTimer); }
    draftTimer = setTimeout(function () { draftTimer = null; saveDraft(); }, 300);
  }

  /* ------------------------------ 数据刷新 ------------------------------ */

  function computeTotals(rows) {
    var inCents = 0, outCents = 0, monthIn = 0, monthOut = 0;
    var mKey = state.today.substring(0, 7);
    for (var i = 0; i < rows.length; i++) {
      var c = centsOf(rows[i].amount);
      var isOut = rows[i].type === 'out';
      if (isOut) { outCents += c; } else { inCents += c; }
      if (rows[i].day.substring(0, 7) === mKey) {
        if (isOut) { monthOut += c; } else { monthIn += c; }
      }
    }
    state.totalIn = inCents / 100;
    state.totalOut = outCents / 100;
    state.monthIn = monthIn / 100;
    state.monthOut = monthOut / 100;
    state.total = (inCents - outCents) / 100;
    state.month = (monthIn - monthOut) / 100;
  }

  function reload() {
    var rows = readRecords();
    state.rows = rows;
    state.todayIns = [];
    state.todayOuts = [];
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].day !== state.today) { continue; }
      if (rows[i].type === 'out') { state.todayOuts.push(rows[i]); } else { state.todayIns.push(rows[i]); }
    }
    computeTotals(rows);
    reconcileTransfers(rows);
    state.plan = readPlan();
    renderAll();
  }

  /* ------------------------------ 渲染 ------------------------------ */

  // 柱高按最近 N 个周期净额绝对值归一化；净取出显示砖红，无记录的周期留一根矮底座。
  // day：近 14 天；week：近 12 周；month：近 12 月。
  function renderStrip(daySet, inMap, outMap) {
    var mode = state.mode || 'day';
    var unit = MODE_UNIT[mode];
    var len = mode === 'day' ? STRIP_DAYS : 12;
    var strip = $('strip');
    clearNode(strip);
    var keys = [];
    var i, key;
    if (mode === 'day') {
      for (i = len - 1; i >= 0; i--) { keys.push(shiftKey(state.today, -i)); }
    } else if (mode === 'week') {
      var ws = weekStartKey(state.today);
      for (i = len - 1; i >= 0; i--) { keys.push(shiftKey(ws, -7 * i)); }
    } else {
      var cur = state.today.substring(0, 7);
      for (i = 0; i < len; i++) { keys.unshift(cur); cur = prevMonthKey(cur); }
    }
    var max = 0;
    var net, abs;
    for (i = 0; i < keys.length; i++) {
      key = keys[i];
      abs = Math.abs((inMap[key] || 0) - (outMap[key] || 0));
      if (abs > max) { max = abs; }
    }
    var todayKey = periodKeyOf(state.today, mode);
    var hit = 0;
    for (i = 0; i < keys.length; i++) {
      key = keys[i];
      var got = inMap[key] || 0;
      var took = outMap[key] || 0;
      net = got - took;
      var has = !!(got || took);
      abs = Math.abs(net);
      var cell = el('i', '');
      var h = 8;
      if (has) {
        hit++;
        h = 15 + (max > 0 ? (abs / max) * 20 : 0);
        cell.className = 'on' + (net < 0 ? ' is-out' : '');
      }
      cell.style.height = h.toFixed(1) + 'px';
      if (key === todayKey) { cell.className = (cell.className ? cell.className + ' ' : '') + 'today'; }
      cell.title = stripTitle(key, mode) + (has ? ' · 存 ¥' + money(got) + ' / 取 ¥' + money(took) : ' · 未存');
      cell.setAttribute('data-day', key);
      cell.setAttribute('data-amount', has ? money(net) : '');
      strip.appendChild(cell);
    }
    if (hit === 0) {
      var hint = mode === 'day' ? '还没有记录，今天存第一笔吧'
        : (mode === 'week' ? '还没有记录，本周存第一笔吧' : '还没有记录，本月存第一笔吧');
      strip.appendChild(el('em', 'heat-hint', hint));
    }
    $('heatCount').textContent = hit + ' / ' + keys.length + ' ' + unit;
    $('heatStart').textContent = stripStartLabel(keys[0], mode);
    if ($('heatTitle')) { $('heatTitle').textContent = mode === 'day' ? '最近 14 天' : (mode === 'week' ? '最近 12 周' : '最近 12 月'); }
    if ($('heatNow')) { $('heatNow').textContent = MODE_THIS[mode]; }
  }

  function onStripTap(e) {
    var strip = $('strip');
    var t = e.target || e.srcElement;
    while (t && t !== strip && String(t.tagName).toLowerCase() !== 'i') { t = t.parentNode; }
    if (!t || t === strip) { return; }
    var key = t.getAttribute('data-day') || '';
    var value = t.getAttribute('data-amount');
    var mode = state.mode || 'day';
    toast(stripTitle(key, mode) + ' · ' + (value ? '净 ¥' + value : '还没存'));
  }

  /* ------------------------------ 日/月/年柱状图 ------------------------------ */

  function aggregate(rows, mode) {
    var res = { inC: {}, outC: {} };
    for (var i = 0; i < rows.length; i++) {
      var key;
      if (mode === 'day') { key = rows[i].day; }
      else if (mode === 'week') { key = weekStartKey(rows[i].day); }
      else if (mode === 'month') { key = rows[i].day.substring(0, 7); }
      else { key = rows[i].day.substring(0, 4); }
      var bucket = rows[i].type === 'out' ? res.outC : res.inC;
      bucket[key] = (bucket[key] || 0) + centsOf(rows[i].amount);
    }
    return res;
  }

  function nextMonth(ym) {
    var y = Number(ym.substring(0, 4));
    var m = Number(ym.substring(5, 7)) + 1;
    if (m > 12) { m = 1; y += 1; }
    return y + '-' + pad2(m);
  }

  function chartSeries(agg, mode, today) {
    var keys = [];
    var seen = {};
    var k, first, cur, end, y0, y1, y;
    var maps = [agg.inC, agg.outC];
    for (var mi = 0; mi < maps.length; mi++) {
      for (k in maps[mi]) {
        if (!Object.prototype.hasOwnProperty.call(maps[mi], k) || seen[k]) { continue; }
        seen[k] = true;
        if (mode === 'month' || mode === 'week') {
          if (!first || k < first) { first = k; }
        } else if (mode === 'year') {
          y = Number(k);
          if (!y0 || y < y0) { y0 = y; }
          if (!y1 || y > y1) { y1 = y; }
        } else {
          keys.push(k);
        }
      }
    }
    if (mode === 'day') { keys.sort(); return keys; }
    if ((mode === 'month' || mode === 'week') && first) {
      end = mode === 'week' ? weekStartKey(today) : today.substring(0, 7);
      if (end < first) { end = first; }
      cur = first;
      while (cur <= end) {
        keys.push(cur);
        cur = mode === 'week' ? shiftKey(cur, 7) : nextMonth(cur);
      }
    } else if (mode === 'year' && y0) {
      end = Number(today.substring(0, 4));
      if (end > y1) { y1 = end; }
      for (y = y0; y <= y1; y++) { keys.push(String(y)); }
    }
    return keys;
  }

  function shortAmount(cents) {
    var v = cents / 100;
    if (Math.abs(v - Math.round(v)) < 0.005) { return String(Math.round(v)); }
    return v.toFixed(2).replace(/0$/, '');
  }

  function barLabel(key, mode) {
    if (mode === 'day' || mode === 'week') { return Number(key.substring(5, 7)) + '/' + Number(key.substring(8, 10)); }
    if (mode === 'month') { return key.substring(2, 4) + '/' + key.substring(5, 7); }
    return key;
  }

  function isBarSelected(key) {
    if (chartView === 'day') { return key === filterDay; }
    if (chartView === 'week') { return key === filterWeek; }
    if (chartView === 'month') { return key === filterYear + '-' + filterMonth && !!(filterYear && filterMonth); }
    return key === filterYear && !!filterYear;
  }

  function renderChart() {
    var body = $('chartBody');
    var summary = $('chartSummary');
    var legend = $('chartLegend');
    var agg = aggregate(state.rows, chartView);
    var keys = chartSeries(agg, chartView, state.today);
    var inTotal = 0, outTotal = 0, max = 0, hit = 0;
    var i, k, ic, oc, net;
    for (i = 0; i < keys.length; i++) {
      k = keys[i];
      ic = agg.inC[k] || 0;
      oc = agg.outC[k] || 0;
      inTotal += ic;
      outTotal += oc;
      if (ic > max) { max = ic; }
      if (oc > max) { max = oc; }
      if (ic || oc) { hit++; }
    }
    clearNode(body);
    clearNode(summary);
    if (legend) { legend.hidden = !keys.length; }
    if (!keys.length) {
      summary.textContent = '存下第一笔后，这里会出现按天 / 按周 / 按月 / 按年的柱状图';
      body.appendChild(el('div', 'chart-empty', '暂无数据'));
      return;
    }
    var unit = chartView === 'day' ? '天' : (chartView === 'week' ? '周' : (chartView === 'month' ? '个月' : '年'));
    summary.appendChild(document.createTextNode('有记录 ' + hit + ' ' + unit));
    summary.appendChild(document.createTextNode(' · 存入 '));
    summary.appendChild(el('b', '', '¥' + money(inTotal / 100)));
    if (outTotal > 0) {
      summary.appendChild(document.createTextNode(' · 取出 '));
      summary.appendChild(el('b', 'out', '¥' + money(outTotal / 100)));
    }
    summary.appendChild(document.createTextNode(' · 净存 ¥' + money((inTotal - outTotal) / 100)));
    if (chartView === 'month' && hit > 0) {
      summary.appendChild(document.createTextNode(' · 月均 ¥' + money(Math.round((inTotal - outTotal) / hit) / 100)));
    } else if (chartView === 'week' && hit > 0) {
      summary.appendChild(document.createTextNode(' · 周均 ¥' + money(Math.round((inTotal - outTotal) / hit) / 100)));
    }
    var scroll = el('div', 'chart-scroll');
    var bars = el('div', 'chart-bars');
    bars.id = 'chartBars';
    for (i = 0; i < keys.length; i++) {
      k = keys[i];
      ic = agg.inC[k] || 0;
      oc = agg.outC[k] || 0;
      net = ic - oc;
      var cls = 'bar-item ' + chartView + ((ic || oc) ? '' : ' zero') + (isBarSelected(k) ? ' sel' : '');
      var item = el('div', cls);
      item.setAttribute('data-key', k);
      item.setAttribute('data-amount', money(net / 100));
      item.setAttribute('data-in', money(ic / 100));
      item.setAttribute('data-out', money(oc / 100));
      item.title = k + ' · 存 ¥' + money(ic / 100) + ' / 取 ¥' + money(oc / 100);
      var plot = el('div', 'bar-plot');
      var pair = el('div', 'bar-pair');
      var colIn = el('span', 'bar-col in');
      colIn.style.height = (ic > 0 && max > 0 ? Math.max(6, Math.round(8 + (ic / max) * 104)) : 3) + 'px';
      var colOut = el('span', 'bar-col out');
      colOut.style.height = (oc > 0 && max > 0 ? Math.max(6, Math.round(8 + (oc / max) * 104)) : 3) + 'px';
      pair.appendChild(colIn);
      pair.appendChild(colOut);
      plot.appendChild(el('span', 'bar-val', (ic || oc) ? shortAmount(net) : ''));
      plot.appendChild(pair);
      item.appendChild(plot);
      item.appendChild(el('span', 'bar-label', barLabel(k, chartView)));
      bars.appendChild(item);
    }
    scroll.appendChild(bars);
    body.appendChild(scroll);
    var scrollable = scroll.scrollWidth > scroll.clientWidth + 2;
    body.appendChild(el('p', 'chart-tip', (scrollable ? '左右滑动查看更早的记录 · ' : '') + '点柱子可筛选对应' + unit + '的明细'));
  }

  function onChartBarTap(e) {
    var t = e.target || e.srcElement;
    while (t && t !== $('chartBody') && String(t.className).indexOf('bar-item') < 0) { t = t.parentNode; }
    if (!t || !t.getAttribute) { return; }
    var key = t.getAttribute('data-key');
    var amt = t.getAttribute('data-amount');
    if (!key) { return; }
    if (chartView === 'day') {
      filterYear = key.substring(0, 4);
      filterMonth = key.substring(5, 7);
      filterDay = key;
      filterWeek = '';
    } else if (chartView === 'week') {
      filterYear = '';
      filterMonth = '';
      filterDay = '';
      filterWeek = key;
    } else if (chartView === 'month') {
      filterYear = key.substring(0, 4);
      filterMonth = key.substring(5, 7);
      filterDay = '';
      filterWeek = '';
    } else {
      filterYear = key;
      filterMonth = '';
      filterDay = '';
      filterWeek = '';
    }
    renderChart();
    renderHistory();
    var label = chartView === 'day'
      ? (Number(key.substring(5, 7)) + '月' + Number(key.substring(8, 10)) + '日')
      : (chartView === 'week' ? stripTitle(key, 'week')
        : (chartView === 'month' ? (filterYear + '年' + Number(filterMonth) + '月') : (key + '年')));
    toast(label + ' · ¥' + amt);
    switchTab('records');
  }

  /* ------------------------------ 存钱模式切换 ------------------------------ */

  function modeOfChartView(mode) {
    return mode === 'week' ? 'week' : (mode === 'month' ? 'month' : 'day');
  }

  function renderModeTabs() {
    var mode = state.mode || 'day';
    var btns = document.querySelectorAll('#modeTabs .seg-btn');
    for (var i = 0; i < btns.length; i++) {
      var on = btns[i].getAttribute('data-mode') === mode;
      btns[i].className = on ? 'seg-btn active' : 'seg-btn';
      btns[i].setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    var pill = $('statsModePill');
    if (pill) { pill.textContent = MODE_NAME[mode]; }
  }

  function syncChartTabs() {
    var tabs = document.querySelectorAll('#chartTabs .seg-btn');
    for (var i = 0; i < tabs.length; i++) {
      var on = tabs[i].getAttribute('data-view') === chartView;
      tabs[i].className = on ? 'seg-btn active' : 'seg-btn';
      tabs[i].setAttribute('aria-selected', on ? 'true' : 'false');
    }
  }

  function setMode(m) {
    m = sanitizeMode(m);
    if ((state.mode || 'day') === m) { return; }
    state.mode = m;
    writeMode(m);
    chartView = modeOfChartView(m);
    renderModeTabs();
    syncChartTabs();
    renderSummary();
    renderChart();
    updateFormState();
    renderReminder();
    var rBridge = reminderBridge();
    if (rBridge) {
      if (rBridge.setReminderEx) {
        applyReminderToNative(remind.enabled, remind, false);
      } else if (m !== 'day' && remind.enabled) {
        toast('已切换为' + MODE_NAME[m] + '模式；周期提醒需更新到 Android 1.0.10');
        return;
      }
    }
    toast('已切换为' + MODE_NAME[m] + '模式，提醒同步为' + remindTitleText());
  }

  function setupMode() {
    var btns = document.querySelectorAll('#modeTabs .seg-btn');
    for (var i = 0; i < btns.length; i++) {
      (function (btn) {
        btn.addEventListener('click', function () { setMode(btn.getAttribute('data-mode')); });
      })(btns[i]);
    }
  }

  function renderFilterBar() {
    var bar = $('filterBar');
    var selY = $('filterYear');
    var selM = $('filterMonth');
    if (!state.rows.length) { bar.hidden = true; return; }
    bar.hidden = false;
    var years = {};
    for (var i = 0; i < state.rows.length; i++) { years[state.rows[i].day.substring(0, 4)] = true; }
    var yKeys = Object.keys(years).sort().reverse();
    clearNode(selY);
    var all = el('option', '', '全部年份');
    all.value = '';
    selY.appendChild(all);
    for (i = 0; i < yKeys.length; i++) {
      var oy = el('option', '', yKeys[i] + '年');
      oy.value = yKeys[i];
      selY.appendChild(oy);
    }
    selY.value = filterYear;
    if (selY.selectedIndex < 0) { selY.value = ''; }
    if (!selM.options.length) {
      var allM = el('option', '', '全部月份');
      allM.value = '';
      selM.appendChild(allM);
      for (var m = 1; m <= 12; m++) {
        var om = el('option', '', m + '月');
        om.value = pad2(m);
        selM.appendChild(om);
      }
    }
    selM.value = filterMonth;
    var clear = $('filterClear');
    clear.hidden = !(filterYear || filterMonth || filterDay || filterWeek);
    if (filterDay) {
      clear.textContent = filterDay + ' ×';
    } else if (filterWeek) {
      clear.textContent = stripStartLabel(filterWeek, 'week') + '–' + stripStartLabel(shiftKey(filterWeek, 6), 'week') + ' ×';
    } else {
      clear.textContent = '清除筛选';
    }
  }

  function setupChartAndFilter() {
    var tabs = $('chartTabs').querySelectorAll('.seg-btn');
    for (var i = 0; i < tabs.length; i++) {
      (function (btn) {
        btn.addEventListener('click', function () {
          chartView = btn.getAttribute('data-view');
          for (var j = 0; j < tabs.length; j++) {
            var on = tabs[j] === btn;
            tabs[j].className = on ? 'seg-btn active' : 'seg-btn';
            tabs[j].setAttribute('aria-selected', on ? 'true' : 'false');
          }
          renderChart();
        });
      })(tabs[i]);
    }
    $('chartBody').addEventListener('click', onChartBarTap);
    $('filterYear').addEventListener('change', function () {
      filterYear = this.value;
      filterDay = '';
      filterWeek = '';
      renderChart();
      renderHistory();
    });
    $('filterMonth').addEventListener('change', function () {
      filterMonth = this.value;
      filterDay = '';
      filterWeek = '';
      renderChart();
      renderHistory();
    });
    $('filterClear').addEventListener('click', function () {
      filterYear = '';
      filterMonth = '';
      filterDay = '';
      filterWeek = '';
      renderChart();
      renderHistory();
    });
  }

  function renderSummary() {
    var mode = state.mode || 'day';
    var unit = MODE_UNIT[mode];
    var thisLabel = MODE_THIS[mode];
    var daySet = {};
    var inMap = {};
    var outMap = {};
    var i, row;
    for (i = 0; i < state.rows.length; i++) {
      row = state.rows[i];
      daySet[row.day] = true;
      if (row.type === 'out') {
        outMap[row.day] = (outMap[row.day] || 0) + centsOf(row.amount) / 100;
      } else {
        inMap[row.day] = (inMap[row.day] || 0) + centsOf(row.amount) / 100;
      }
    }
    // 按当前存钱模式把每日记录归入所在周期（天 / 周 / 月）
    var periodSet = {};
    var pIn = {};
    var pOut = {};
    var dk;
    for (dk in daySet) {
      if (!Object.prototype.hasOwnProperty.call(daySet, dk)) { continue; }
      var pk = periodKeyOf(dk, mode);
      periodSet[pk] = true;
      var ig = inMap[dk] || 0;
      var og = outMap[dk] || 0;
      if (ig) { pIn[pk] = (pIn[pk] || 0) + ig; }
      if (og) { pOut[pk] = (pOut[pk] || 0) + og; }
    }
    var keys = Object.keys(periodSet).sort();
    var count = keys.length;
    var todayKey = periodKeyOf(state.today, mode);
    var streak = computePeriodStreak(periodSet, todayKey, mode);
    var best = computePeriodBest(keys, mode);
    var todayIn = pIn[todayKey] || 0;
    var todayOut = pOut[todayKey] || 0;
    var inN = 0;
    var outN = 0;
    for (i = 0; i < state.rows.length; i++) {
      row = state.rows[i];
      if (periodKeyOf(row.day, mode) !== todayKey) { continue; }
      if (row.type === 'out') { outN++; } else { inN++; }
    }

    $('heroTotal').textContent = money(state.total);
    $('kpiMonth').textContent = money(mode === 'week' ? todayIn - todayOut : state.month);
    $('kpiDays').textContent = String(count);
    $('kpiStreak').textContent = String(streak);
    $('kpiBest').textContent = String(best);
    if ($('kpiDaysLabel')) { $('kpiDaysLabel').textContent = mode === 'day' ? '存钱天数' : (mode === 'week' ? '存钱周数' : '存钱月数'); }
    if ($('kpiDaysUnit')) { $('kpiDaysUnit').textContent = unit; }
    if ($('kpiStreakUnit')) { $('kpiStreakUnit').textContent = unit; }
    if ($('kpiBestUnit')) { $('kpiBestUnit').textContent = unit; }
    if ($('kpiMonthLabel')) { $('kpiMonthLabel').textContent = mode === 'week' ? '本周净存' : '本月净存'; }

    var sub = '已存 ' + count + ' ' + unit;
    if (streak > 0) { sub += ' · 连续 ' + streak + ' ' + unit; }
    $('heroStreak').textContent = sub;

    var flow = $('heroFlow');
    if (flow) {
      flow.hidden = state.totalOut <= 0;
      flow.textContent = '累计存入 ¥' + money(state.totalIn) + ' · 累计取出 ¥' + money(state.totalOut);
    }

    var chip = $('todayChip');
    if (todayIn > 0 || todayOut > 0) {
      if (todayOut > 0 && !(todayIn > 0)) {
        chip.textContent = thisLabel + '已取 ¥' + money(todayOut) + (outN > 1 ? '（' + outN + ' 笔）' : '');
      } else if (todayIn > 0 && todayOut > 0) {
        chip.textContent = thisLabel + '存 ¥' + money(todayIn) + ' · 取 ¥' + money(todayOut);
      } else {
        chip.textContent = thisLabel + '已存 ¥' + money(todayIn) + (inN > 1 ? '（' + inN + ' 笔）' : '');
      }
      chip.className = 'today-chip done';
    } else {
      chip.textContent = thisLabel + '还没存';
      chip.className = 'today-chip';
    }
    renderStrip(periodSet, pIn, pOut);
  }

  function buildEntry(row) {
    var li = el('li', 'entry');
    var d = parseKey(row.day);

    var dateBox = el('div', 'entry-date');
    dateBox.appendChild(el('span', 'entry-day', pad2(d.getDate())));
    dateBox.appendChild(el('span', 'entry-mon', (d.getMonth() + 1) + '月 · ' + WEEK[d.getDay()]));
    li.appendChild(dateBox);

    var main = el('div', 'entry-main');
    var amtRow = el('div', 'entry-amt-row');
    var isOut = row.type === 'out';
    amtRow.appendChild(el('span', 'entry-amt' + (isOut ? ' out' : ''), (isOut ? '−¥' : '+¥') + money(row.amount)));
    if (row.day === state.today) { amtRow.appendChild(el('span', 'entry-tag', '今天')); }
    if (isOut) { amtRow.appendChild(el('span', 'entry-tag out', '取出')); }
    main.appendChild(amtRow);
    if (row.note) { main.appendChild(el('div', 'entry-note', row.note)); }
    li.appendChild(main);

    var del = el('button', 'entry-del', '×');
    del.type = 'button';
    del.setAttribute('aria-label', '删除这笔记录');
    del.addEventListener('click', function () { removeEntry(row); });
    li.appendChild(del);
    return li;
  }

  function renderHistory() {
    renderFilterBar();
    var active = !!(filterYear || filterMonth || filterDay || filterWeek);
    var rows = state.rows;
    if (active) {
      rows = [];
      for (var j = 0; j < state.rows.length; j++) {
        var r = state.rows[j];
        if (filterYear && r.day.substring(0, 4) !== filterYear) { continue; }
        if (filterMonth && r.day.substring(5, 7) !== filterMonth) { continue; }
        if (filterDay && r.day !== filterDay) { continue; }
        if (filterWeek && weekStartKey(r.day) !== filterWeek) { continue; }
        rows.push(r);
      }
    }
    historyCount.textContent = active
      ? ('筛选 ' + rows.length + ' 笔 · 共 ' + state.rows.length + ' 笔')
      : ('共 ' + state.rows.length + ' 笔');
    clearNode(historyBody);
    if (!state.rows.length) {
      var box = el('div', 'empty');
      box.appendChild(el('div', 'empty-coin', '¥'));
      box.appendChild(el('p', 'empty-title', '存钱罐还是空的'));
      box.appendChild(el('p', 'empty-sub', '暂无记录，今天存下第一笔吧'));
      historyBody.appendChild(box);
      moreBtn.hidden = true;
      return;
    }
    if (!rows.length) {
      var no = el('div', 'empty');
      no.appendChild(el('div', 'empty-coin', '¥'));
      no.appendChild(el('p', 'empty-title', '这段时间还没有记录'));
      no.appendChild(el('p', 'empty-sub', '换个年份或月份，或点「清除筛选」'));
      historyBody.appendChild(no);
      moreBtn.hidden = true;
      return;
    }
    var list = el('ul', 'entries');
    var shown = active ? rows.length : Math.min(rows.length, state.limit);
    for (var i = 0; i < shown; i++) {
      list.appendChild(buildEntry(rows[i]));
    }
    historyBody.appendChild(list);
    moreBtn.hidden = active || shown >= rows.length;
    moreBtn.textContent = '查看更多（还有 ' + (rows.length - shown) + ' 笔）';
  }

  function renderRecent() {
    var box = $('recentBody');
    if (!box) { return; }
    clearNode(box);
    if (!state.rows.length) {
      box.appendChild(el('div', 'recent-empty', '还没有记录，今天存下第一笔吧'));
      return;
    }
    var list = el('div', 'recent-list');
    var n = Math.min(state.rows.length, 3);
    for (var i = 0; i < n; i++) {
      var row = state.rows[i];
      var d = parseKey(row.day);
      var item = el('div', 'recent-item');
      item.setAttribute('role', 'button');
      item.setAttribute('tabindex', '0');
      var day = el('div', 'recent-day');
      day.appendChild(el('b', '', pad2(d.getDate())));
      day.appendChild(el('span', '', (d.getMonth() + 1) + '月'));
      item.appendChild(day);
      var mid = el('div', 'recent-mid');
      var isOut = row.type === 'out';
      mid.appendChild(el('div', 'recent-amt num' + (isOut ? ' out' : ''), (isOut ? '−¥' : '+¥') + money(row.amount)));
      mid.appendChild(el('div', 'recent-note', (row.note || (isOut ? '取出' : '存入')) + (row.day === state.today ? ' · 今天' : '')));
      item.appendChild(mid);
      item.appendChild(el('span', 'recent-tag' + (isOut ? ' out' : ''), isOut ? '取出' : '存入'));
      (function () {
        item.addEventListener('click', function () { switchTab('records'); });
        item.addEventListener('keydown', function (e) { if (e.key === 'Enter') { switchTab('records'); } });
      })();
      list.appendChild(item);
    }
    box.appendChild(list);
  }

  function setFormType(type) {
    state.formType = type === 'out' ? 'out' : 'in';
    var isOut = state.formType === 'out';
    if (typeBtns && typeBtns.length) {
      for (var i = 0; i < typeBtns.length; i++) {
        var on = (typeBtns[i].getAttribute('data-type') === state.formType);
        typeBtns[i].className = on ? 'type-btn active' : 'type-btn';
        typeBtns[i].setAttribute('aria-pressed', on ? 'true' : 'false');
      }
    }
    if (amountInput) { amountInput.setAttribute('aria-label', isOut ? '取出金额' : '存入金额'); }
    if (noteInput) { noteInput.placeholder = isOut ? '这笔钱取出来做什么用？' : '这笔钱是从哪儿省下来的？'; }
    updateFormState();
  }

  function setupTypeTabs() {
    if (!typeBtns || !typeBtns.length) { return; }
    for (var i = 0; i < typeBtns.length; i++) {
      (function (btn) {
        btn.addEventListener('click', function () {
          var type = btn.getAttribute('data-type') === 'out' ? 'out' : 'in';
          if (state.formType === type) { return; }
          setFormType(type);
          queueDraft();
        });
      })(typeBtns[i]);
    }
  }

  function updateFormState() {
    var isOut = state.formType === 'out';
    var mode = state.mode || 'day';
    var label = MODE_THIS[mode];
    var todayKey = periodKeyOf(state.today, mode);
    var list = [];
    for (var i = 0; i < state.rows.length; i++) {
      var row = state.rows[i];
      if (row.type !== (isOut ? 'out' : 'in')) { continue; }
      if (periodKeyOf(row.day, mode) !== todayKey) { continue; }
      list.push(row);
    }
    var verb = isOut ? '取' : '存';
    if (list.length) {
      var sumCents = 0;
      for (i = 0; i < list.length; i++) { sumCents += centsOf(list[i].amount); }
      $('formHint').textContent = label + '已' + verb + ' ¥' + money(sumCents / 100)
        + (list.length > 1 ? '（' + list.length + ' 笔）' : '') + '，再保存会新增一笔';
    } else {
      $('formHint').textContent = isOut ? label + '要取出多少？' : label + '存下多少？';
    }
    if (!state.submitting) {
      submitBtn.disabled = false;
      submitBtn.className = isOut ? 'btn-primary is-out' : 'btn-primary';
      submitBtn.textContent = list.length ? (isOut ? '再取一笔' : '再存一笔') : (isOut ? '取出' + label : '存入' + label);
    }
  }

  function prefillOnce() {
    if (state.prefilled || state.submitting) { return; }
    state.prefilled = true;
    var draft = readDraft();
    if (draft && (draft.amount || draft.note)) {
      if (draft.type === 'out' || draft.type === 'in') { setFormType(draft.type); }
      amountInput.value = draft.amount || '';
      noteInput.value = draft.note || '';
    }
    syncChips();
  }

  function fmtClock(ts) {
    var n = Number(ts);
    if (!isFinite(n) || n <= 0) { return ''; }
    var d = new Date(n);
    if (isNaN(d.getTime())) { return ''; }
    return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  function renderTransferCard() {
    var card = $('transferCard');
    var list = $('transferList');
    var count = $('transferCount');
    if (!card || !list) { return; }
    var todos = state.transferTodos || [];
    var pending = 0;
    var show = [];
    var dayCount = {};
    for (var i = 0; i < todos.length; i++) {
      dayCount[todos[i].day] = (dayCount[todos[i].day] || 0) + 1;
      if (!todos[i].done) { pending += 1; }
      if (!todos[i].done || todos[i].day === state.today) { show.push(todos[i]); }
    }
    clearNode(list);
    if (!show.length) {
      card.hidden = true;
      if (count) { count.textContent = ''; }
      return;
    }
    card.hidden = false;
    if (count) { count.textContent = pending ? pending + ' 笔待转' : '今日已转';
    }
    for (var j = 0; j < show.length; j++) {
      (function (t) {
        var row = el('div', 'transfer-item' + (t.done ? ' done' : ''));
        row.setAttribute('data-day', t.day);
        row.setAttribute('data-rid', t.rid);
        var main = el('div', 'transfer-main');
        var amt = el('p', 'transfer-amount num');
        amt.appendChild(el('span', 'cny', '\u00a5'));
        amt.appendChild(document.createTextNode(money(t.amount)));
        main.appendChild(amt);
        // 同一天有多笔时补上时间，方便区分是哪一笔
        var clock = dayCount[t.day] > 1 ? fmtClock(t.updatedAt) : '';
        main.appendChild(el('p', 'transfer-meta',
          (t.day === state.today ? '今天' : t.day.slice(5))
          + (clock ? ' ' + clock : '')
          + ' \u00b7 \u4f59\u989d\u5b9d \u2192 \u519c\u884c\u65f6\u65f6\u4ed8'));
        row.appendChild(main);

        var actions = el('div', 'transfer-actions');
        if (t.done) {
          actions.appendChild(el('span', 'transfer-badge', '\u5df2\u8f6c'));
          var undo = el('button', 'btn-soft', '\u64a4\u9500');
          undo.type = 'button';
          undo.setAttribute('data-act', 'undo');
          undo.setAttribute('data-rid', t.rid);
          undo.setAttribute('data-day', t.day);
          actions.appendChild(undo);
        } else {
          var copyBtn = el('button', 'btn-soft', '\u590d\u5236\u91d1\u989d');
          copyBtn.type = 'button';
          copyBtn.setAttribute('data-act', 'copy');
          copyBtn.setAttribute('data-rid', t.rid);
          copyBtn.setAttribute('data-day', t.day);
          actions.appendChild(copyBtn);
          var doneBtn = el('button', 'btn-done', '\u5df2\u8f6c\u597d');
          doneBtn.type = 'button';
          doneBtn.setAttribute('data-act', 'done');
          doneBtn.setAttribute('data-rid', t.rid);
          doneBtn.setAttribute('data-day', t.day);
          actions.appendChild(doneBtn);
        }
        row.appendChild(actions);
        list.appendChild(row);
      })(show[j]);
    }
  }

  function onCopyTransfer(rid) {
    var t = findTransfer(rid);
    if (!t) { return; }
    var text = Number(t.amount).toFixed(2);
    copyText(text, function (ok) {
      toast(ok ? '\u5df2\u590d\u5236\u91d1\u989d \u00a5' + text : '\u590d\u5236\u5931\u8d25\uff0c\u8bf7\u957f\u6309\u91d1\u989d\u624b\u52a8\u590d\u5236');
    });
  }

  function onMarkTransfer(rid, done) {
    var t = findTransfer(rid);
    if (!t) { return; }
    t.done = !!done;
    t.doneAt = done ? Date.now() : 0;
    writeTransferTodos(state.transferTodos);
    renderTransferCard();
    toast(done ? '\u5df2\u6807\u8bb0\u4e3a\u5df2\u8f6c \u00a5' + money(t.amount) : '\u5df2\u64a4\u9500\uff0c\u4ecd\u5f85\u8f6c\u8d26');
  }

  function renderAll() {
    renderModeTabs();
    renderSummary();
    renderChart();
    renderHistory();
    renderRecent();
    renderTransferCard();
    renderPlan();
    updateFormState();
    prefillOnce();
  }

  /* ------------------------------ 交互 ------------------------------ */

  function syncChips() {
    var raw = String(amountInput.value || '').trim();
    var v = Number(raw);
    for (var i = 0; i < chipBtns.length; i++) {
      var amt = Number(chipBtns[i].getAttribute('data-amount'));
      chipBtns[i].className = (raw !== '' && amt === v) ? 'chip active' : 'chip';
    }
  }

  function onSubmit(e) {
    if (e && e.preventDefault) { e.preventDefault(); }
    if (state.submitting) { return; }

    var raw = String(amountInput.value || '').trim();
    var val = Number(raw);
    if (!raw || !isFinite(val) || val <= 0) {
      toast('请输入大于 0 的金额');
      amountInput.focus();
      return;
    }
    if (val > 9999999) {
      toast('单笔金额太大了，分几天存吧');
      return;
    }
    val = Math.round(val * 100) / 100;
    if (val <= 0) {
      toast('金额至少 0.01 元');
      return;
    }
    var note = String(noteInput.value || '').trim().substring(0, 60);
    var type = state.formType;
    var isOut = type === 'out';

    var rows = readRecords();
    var now = Date.now();
    var saved = { id: newId(), day: state.today, type: type, amount: val, note: note, updatedAt: now };
    rows.push(saved);

    state.submitting = true;
    submitBtn.disabled = true;
    submitBtn.textContent = '保存中…';

    if (!writeRecords(rows)) {
      state.submitting = false;
      updateFormState();
      toast('写入本机存储失败，请检查浏览器设置');
      return;
    }
    state.submitting = false;
    if (!isOut) { upsertTransfer(saved); }
    clearDraft();
    amountInput.value = '';
    noteInput.value = '';
    syncChips();
    toast(isOut ? '已取出 ¥' + money(val) + '，记得记下用途' : '已存入 ¥' + money(val) + '，继续保持');
    reload();
  }

  function removeEntry(row) {
    if (!row || !row.id) { return; }
    var ok = window.confirm('删除 ' + row.day + ' 这笔' + (row.type === 'out' ? '取出' : '存入') + ' ¥' + money(row.amount) + ' 的记录？');
    if (!ok) { return; }
    var rows = readRecords();
    var next = [];
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].id !== row.id) { next.push(rows[i]); }
    }
    if (!writeRecords(next)) {
      toast('删除失败，请稍后重试');
      return;
    }
    if (row.type !== 'out') { removeTransfer(row.id); }
    toast('已删除这笔记录');
    reload();
  }

  /* ------------------------------ 备份导出 / 导入 ------------------------------ */

  function nativeBridge() {
    return (window.AndroidBridge && typeof window.AndroidBridge.saveBackup === 'function') ? window.AndroidBridge : null;
  }

  function exportBackup() {
    if (!state.rows.length) {
      toast('还没有记录可导出');
      return;
    }
    var records = [];
    for (var i = 0; i < state.rows.length; i++) {
      records.push({
        id: state.rows[i].id,
        day: state.rows[i].day,
        type: state.rows[i].type,
        amount: state.rows[i].amount,
        note: state.rows[i].note,
        updatedAt: state.rows[i].updatedAt
      });
    }
    var payload = {
      app: '每日存钱罐',
      version: 1,
      exportedAt: new Date().toISOString(),
      records: records,
      plan: state.plan ? { purpose: state.plan.purpose, target: state.plan.target, updatedAt: state.plan.updatedAt } : null
    };
    var text = JSON.stringify(payload, null, 2);
    var name = '存钱记录-' + state.today + '.json';
    try {
      // App 内：交给原生保存到「下载」目录（WebView 不能直接下载 blob）
      var bridge = nativeBridge();
      if (bridge) {
        bridge.saveBackup(text, name);
        toast('已导出 ' + records.length + ' 笔记录');
        return;
      }
      var blob = new Blob([text], { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
      toast('已导出 ' + records.length + ' 笔记录');
    } catch (err) {
      console.error('[存钱罐] 导出失败', err);
      toast('导出失败，请更换浏览器重试');
    }
  }

  // 导入合并：同 id 的以较新为准；旧版备份（无 id）按「天+类型」匹配本机唯一一笔，多笔并存时相同内容不重复导入。
  function mergeImported(incoming) {
    var rows = readRecords();
    var byId = {};
    var i;
    for (i = 0; i < rows.length; i++) { byId[rows[i].id] = i; }
    var added = 0;
    var updated = 0;
    for (i = 0; i < incoming.length; i++) {
      var raw = incoming[i];
      var item = sanitizeRecord(raw);
      if (!item) { continue; }
      var rawId = (raw && raw.id) ? String(raw.id) : '';
      if (rawId && Object.prototype.hasOwnProperty.call(byId, item.id)) {
        var cur = rows[byId[item.id]];
        if (item.updatedAt >= (cur.updatedAt || 0)) {
          item.id = cur.id;
          rows[byId[item.id]] = item;
          updated += 1;
        }
        continue;
      }
      if (!rawId) {
        var sameSlot = [];
        for (var j = 0; j < rows.length; j++) {
          if (rows[j].day === item.day && rows[j].type === item.type) { sameSlot.push(j); }
        }
        if (sameSlot.length === 1) {
          var idx = sameSlot[0];
          if (item.updatedAt >= (rows[idx].updatedAt || 0)) {
            item.id = rows[idx].id;
            rows[idx] = item;
            updated += 1;
          }
          continue;
        }
        if (sameSlot.length > 1) {
          var dup = false;
          for (var k = 0; k < sameSlot.length; k++) {
            var ex = rows[sameSlot[k]];
            if (Math.abs(ex.amount - item.amount) <= 0.0001 && ex.note === item.note && (ex.updatedAt || 0) === (item.updatedAt || 0)) {
              dup = true;
              break;
            }
          }
          if (dup) { continue; }
        }
      }
      rows.push(item);
      byId[item.id] = rows.length - 1;
      added += 1;
    }
    if (!writeRecords(rows)) {
      toast('导入失败：无法写入本机存储');
      return;
    }
    toast('导入完成：新增 ' + added + ' 笔，更新 ' + updated + ' 笔');
    reload();
  }

  function importFromText(text) {
    var data;
    try {
      data = JSON.parse(String(text));
    } catch (err) {
      toast('备份文件不是有效的 JSON');
      return;
    }
    var incoming = [];
    if (Object.prototype.toString.call(data).match(/Array/)) {
      incoming = data;
    } else if (data && Object.prototype.toString.call(data.records).match(/Array/)) {
      incoming = data.records;
    }
    if (!incoming.length) {
      toast('备份文件里没有记录');
      return;
    }
    var incomingPlan = (data && !Object.prototype.toString.call(data).match(/Array/)) ? sanitizePlan(data.plan) : null;
    var ok = window.confirm('导入 ' + incoming.length + ' 笔记录？会合并到本机记录，不会清空现有记录。');
    if (!ok) { return; }
    if (incomingPlan) {
      // 备份里带了存钱计划就一并恢复；写失败不阻断记录导入
      if (writePlan(incomingPlan)) { state.plan = incomingPlan; }
    }
    mergeImported(incoming);
  }

  // App 内由原生文件选择器读回内容后调用：window.__dsOnImport(text) / window.__dsOnImportError(msg)
  window.__dsOnImport = function (text) { importFromText(text); };
  window.__dsOnImportError = function (msg) { toast(msg || '读取文件失败'); };

  /* ------------------------------ 应用内更新（仅 App 内可见） ------------------------------ */

  function showUpdateModal(notes, ver) {
    var modal = $('updateModal');
    var body = $('updateModalBody');
    var title = $('updateModalTitle');
    if (!modal || !body) { return; }
    if (title) { title.textContent = '已更新到页面 v' + (ver || PAGE_VERSION); }
    clearNode(body);
    var raw = String(notes || '').trim();
    var lines = raw ? raw.split(/\r?\n/) : ['页面已更新，功能与体验已优化。'];
    var ul = el('ul', 'modal-list');
    for (var i = 0; i < lines.length; i++) {
      var s = lines[i].replace(/^\s*[-*•\d.、)\s]+/, '').trim();
      if (!s) { continue; }
      ul.appendChild(el('li', '', s));
    }
    body.appendChild(ul);
    modal.hidden = false;
  }

  function closeUpdateModal() {
    var modal = $('updateModal');
    if (modal) { modal.hidden = true; }
  }

  // 原生检查结果回调：msg=提示文案，hasApkUpdate=是否有新 APK 可装，notes=本次更新内容，newVersion=新页面版本。
  // 原生侧只认 APK 版本，这里改成报页面版本，避免「已是最新版本」被误当成页面没更新。
  window.__dsOnUpdate = function (msg, hasApkUpdate, notes, newVersion) {
    var text = msg || '检查完成';
    var isUpdate = text.indexOf('页面已更新到最新版') === 0 || text.indexOf('发现新版本') === 0;
    if (text.indexOf('已是最新版本') === 0) {
      text = '已是最新 · 页面 v' + PAGE_VERSION;
    } else if (text.indexOf('页面已更新到最新版') === 0) {
      text = '页面已更新到 v' + (newVersion || PAGE_VERSION) + '，自动生效';
    }
    toast(text);
    var btn = $('installApkBtn');
    if (btn) { btn.hidden = !hasApkUpdate; }
    if (isUpdate && notes && String(notes).trim()) {
      showUpdateModal(notes, newVersion || PAGE_VERSION);
    }
  };

  function setupUpdateEntry() {
    var modal = $('updateModal');
    var ok = $('updateModalOk');
    if (ok) { ok.addEventListener('click', closeUpdateModal); }
    if (modal) {
      modal.addEventListener('click', function (e) {
        if (e.target === modal) { closeUpdateModal(); }
      });
    }
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' || e.keyCode === 27) { closeUpdateModal(); }
    });

    var bridge = nativeBridge();
    var row = $('updateRow');
    if (!bridge || !row) { return; }
    row.hidden = false;
    var note = $('updateNote');
    if (note) { note.hidden = false; }
    var check = $('checkUpdateBtn');
    var install = $('installApkBtn');
    if (check && bridge.checkUpdate) {
      check.addEventListener('click', function () {
        toast('正在检查更新…');
        bridge.checkUpdate();
      });
    }
    if (install && bridge.installApk) {
      install.addEventListener('click', function () { bridge.installApk(); });
    }
  }

  function onImportPick() {
    var file = importInput.files && importInput.files[0];
    importInput.value = '';
    if (!file) { return; }
    if (file.size > 5 * 1024 * 1024) {
      toast('备份文件太大了');
      return;
    }
    var reader = new FileReader();
    reader.onload = function () { importFromText(String(reader.result)); };
    reader.onerror = function () { toast('读取文件失败'); };
    reader.readAsText(file);
  }

  /* ------------------------------ 界面主题 ------------------------------ */

  function hexRgb(hex) {
    var h = hex.replace('#', '');
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }

  function toHex(c) {
    var s = '';
    for (var i = 0; i < 3; i++) {
      var v = Math.max(0, Math.min(255, Math.round(c[i])));
      s += (v < 16 ? '0' : '') + v.toString(16);
    }
    return '#' + s;
  }

  function shade(hex, ratio) {
    var c = hexRgb(hex);
    var target = ratio >= 0 ? 255 : 0;
    var r = Math.abs(ratio);
    return toHex([c[0] + (target - c[0]) * r, c[1] + (target - c[1]) * r, c[2] + (target - c[2]) * r]);
  }

  function mix(hex, other, ratio) {
    var a = hexRgb(hex), b = hexRgb(other);
    return toHex([a[0] + (b[0] - a[0]) * ratio, a[1] + (b[1] - a[1]) * ratio, a[2] + (b[2] - a[2]) * ratio]);
  }

  function rgba(hex, alpha) {
    var c = hexRgb(hex);
    return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + alpha + ')';
  }

  function luminance(hex) {
    var c = hexRgb(hex), a = [];
    for (var i = 0; i < 3; i++) {
      var v = c[i] / 255;
      a.push(v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
    }
    return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2];
  }

  function readTheme() {
    var fallback = { preset: 'forest', color: '' };
    try {
      var raw = localStorage.getItem(THEME_KEY);
      if (!raw) { return fallback; }
      var o = JSON.parse(raw);
      return {
        preset: THEMES[o.preset] ? o.preset : 'forest',
        color: /^#[0-9a-fA-F]{6}$/.test(String(o.color || '')) ? String(o.color).toLowerCase() : ''
      };
    } catch (err) { return fallback; }
  }

  function writeTheme() {
    try { localStorage.setItem(THEME_KEY, JSON.stringify(theme)); } catch (err) { /* 忽略 */ }
  }

  // ---------------- 界面材质：普通 / 柔光玻璃 ----------------
  // 玻璃变量由当前主题配色派生，切换主题或自定义主色时重新计算
  var MATERIAL_VARS = [
    '--glass-surface', '--glass-surface-2', '--glass-active', '--glass-border', '--glass-hi',
    '--glass-inner', '--glass-sheen', '--glass-hero',
    '--glass-shadow', '--glass-shadow-color', '--glass-blur', '--glass-blur-sm',
    '--glass-tint-1', '--glass-tint-2', '--glass-tint-3'
  ];

  function readMaterial() {
    try { return localStorage.getItem(MATERIAL_KEY) === 'glass' ? 'glass' : 'solid'; }
    catch (err) { return 'solid'; }
  }

  function writeMaterial() {
    try { localStorage.setItem(MATERIAL_KEY, material); } catch (err) { /* 忽略 */ }
  }

  function themeHex(cs, name, fallback) {
    var v = String(cs.getPropertyValue(name) || '').trim();
    return /^#[0-9a-fA-F]{6}$/.test(v) ? v.toLowerCase() : fallback;
  }

  /** 应用材质：普通材质清空玻璃变量；柔光玻璃按当前主题派生彩色光斑、半透明磨砂、高光与描边变量。 */
  function applyMaterial() {
    var root = document.documentElement;
    var i;
    root.setAttribute('data-material', material);
    for (i = 0; i < MATERIAL_VARS.length; i++) { root.style.removeProperty(MATERIAL_VARS[i]); }
    if (material !== 'glass') { return; }
    var cs = getComputedStyle(root);
    var dark = !!(THEME_CHROME[theme.preset] && THEME_CHROME[theme.preset].dark);
    var surface = themeHex(cs, '--surface', dark ? '#1b2522' : '#ffffff');
    var soft = themeHex(cs, '--soft', dark ? '#222e2a' : '#f5f8f6');
    var chip = themeHex(cs, '--chip-bg', dark ? '#24342f' : '#e7f3ed');
    var green = themeHex(cs, '--green', dark ? '#7fd8b0' : '#0f513d');
    var green2 = themeHex(cs, '--green-2', '#1b8a66');
    var gold = themeHex(cs, '--gold', '#e4a73a');
    var ink = themeHex(cs, '--ink', dark ? '#e7f0ec' : '#16231d');

    // 卡片/弹窗：半透明底色 + 斜向高光层 + 白色描边与内圈高光
    root.style.setProperty('--glass-surface', rgba(surface, dark ? 0.42 : 0.34));
    root.style.setProperty('--glass-surface-2', rgba(soft, dark ? 0.4 : 0.32));
    root.style.setProperty('--glass-active', rgba(chip, dark ? 0.62 : 0.56));
    root.style.setProperty('--glass-border', dark ? 'rgba(255,255,255,.3)' : 'rgba(255,255,255,.92)');
    root.style.setProperty('--glass-hi', dark ? 'rgba(255,255,255,.22)' : 'rgba(255,255,255,.95)');
    root.style.setProperty('--glass-inner', dark ? 'rgba(255,255,255,.07)' : 'rgba(255,255,255,.42)');
    root.style.setProperty('--glass-sheen', dark
      ? 'linear-gradient(155deg,rgba(255,255,255,.2) 0%,rgba(255,255,255,.05) 30%,rgba(255,255,255,0) 58%)'
      : 'linear-gradient(155deg,rgba(255,255,255,.78) 0%,rgba(255,255,255,.24) 30%,rgba(255,255,255,0) 58%)');
    // 余额卡：浅色主题用主题主色半透明渐变，深色主题用深色磨砂 + 主题色柔光
    root.style.setProperty('--glass-hero', dark
      ? 'linear-gradient(150deg,' + rgba(green2, 0.34) + ' 0%,' + rgba(surface, 0.82) + ' 44%,' + rgba(soft, 0.9) + ' 100%)'
      : 'linear-gradient(150deg,' + rgba(green2, 0.82) + ' 0%,' + rgba(green, 0.9) + ' 58%,' + rgba(green, 0.96) + ' 100%)');
    root.style.setProperty('--glass-shadow', dark
      ? '0 22px 46px -26px rgba(0,0,0,.9), 0 0 28px -8px ' + rgba(green2, 0.32) + ', 0 4px 14px -10px rgba(0,0,0,.55)'
      : '0 22px 46px -26px ' + rgba(ink, 0.55) + ', 0 0 28px -6px ' + rgba(green2, 0.5) + ', 0 4px 14px -10px ' + rgba(ink, 0.26));
    root.style.setProperty('--glass-shadow-color', dark ? 'rgba(0,0,0,.8)' : rgba(ink, 0.5));
    root.style.setProperty('--glass-blur', 'blur(20px) saturate(1.8)');
    root.style.setProperty('--glass-blur-sm', 'blur(12px) saturate(1.6)');
    // 背景彩色光斑：主色 / 金色 / 深一档主色
    root.style.setProperty('--glass-tint-1', rgba(green2, dark ? 0.58 : 0.78));
    root.style.setProperty('--glass-tint-2', rgba(gold, dark ? 0.4 : 0.68));
    root.style.setProperty('--glass-tint-3', rgba(green, dark ? 0.44 : 0.42));
  }

  function renderMaterial() {
    var cards = document.querySelectorAll('.material-card');
    for (var i = 0; i < cards.length; i++) {
      var on = cards[i].getAttribute('data-material') === material;
      cards[i].className = on ? 'material-card active' : 'material-card';
      cards[i].setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    var name = $('materialName');
    if (name) { name.textContent = material === 'glass' ? '柔光玻璃' : '普通材质'; }
  }

  function setupMaterial() {
    material = readMaterial();
    renderMaterial();
    applyMaterial();
    var cards = document.querySelectorAll('.material-card');
    for (var i = 0; i < cards.length; i++) {
      (function (btn) {
        btn.addEventListener('click', function () {
          var next = btn.getAttribute('data-material');
          if (next !== 'glass' && next !== 'solid') { return; }
          material = next;
          writeMaterial();
          applyMaterial();
          renderMaterial();
          toast(next === 'glass' ? '已切换材质：柔光玻璃' : '已切换材质：普通材质');
        });
      })(cards[i]);
    }
  }

  function patternFor(name) {
    return ICON_PATTERNS[name] || ICON_PATTERNS.forest;
  }

  function updateFavicon(icon, name) {
    var link = $('themeFavicon');
    if (!link) { return; }
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">'
      + '<rect width="64" height="64" rx="15" fill="' + icon.bg + '"/>'
      + patternFor(name)(icon.coin)
      + '</svg>';
    link.setAttribute('href', 'data:image/svg+xml,' + encodeURIComponent(svg));
  }

  /** App 内左上角标志：按主题绘制对应图案（颜色取 --brand-mark-ink）。 */
  function renderBrandMark(name) {
    var el = $('brandMark');
    if (!el) { return; }
    var key = ICON_PATTERNS[name] ? name : 'forest';
    el.setAttribute('data-pattern', key);
    el.innerHTML = '<svg viewBox="0 0 64 64" aria-hidden="true">' + patternFor(key)('currentColor') + '</svg>';
  }

  /** 设置页主题卡片上的小圆点：直接展示各主题图案。 */
  function renderThemeDots() {
    var cards = document.querySelectorAll('.theme-card');
    for (var i = 0; i < cards.length; i++) {
      var key = cards[i].getAttribute('data-theme');
      var dot = cards[i].querySelector('.theme-dot');
      if (!dot || !ICON_PATTERNS[key]) { continue; }
      dot.innerHTML = '<svg viewBox="0 0 64 64" aria-hidden="true">' + patternFor(key)('currentColor') + '</svg>';
    }
  }

  function hasAppIconBridge() {
    var b = window.AndroidBridge;
    return !!(b && typeof b.requestAppIcon === 'function');
  }

  /** 通知原生层：登记桌面图标（预设主题，离开应用后生效）与即时同步系统栏配色。 */
  function syncNativeTheme() {
    var bridge = window.AndroidBridge;
    if (!bridge) { return false; }
    var iconOk = false;
    var nativeIcon = NATIVE_ICONS[theme.preset];
    // 只调 1.0.8+ 的延迟登记接口 requestAppIcon；旧壳的 setAppIcon 会立即切 alias 导致系统杀进程闪退，不再调用
    if (nativeIcon && typeof bridge.requestAppIcon === 'function') {
      try { bridge.requestAppIcon(nativeIcon); iconOk = true; } catch (err) { /* 忽略 */ }
    }
    if (typeof bridge.setWindowTheme === 'function') {
      var ch = THEME_CHROME[theme.preset] || THEME_CHROME.forest;
      try { bridge.setWindowTheme(ch.bg, ch.dark); } catch (err) { /* 忽略 */ }
    }
    return iconOk;
  }

  function applyTheme() {
    var root = document.documentElement;
    var base = theme.preset;
    var customVars = [
      '--green', '--green-2', '--green-ink', '--chip-bg', '--chip-ink',
      '--nav-active-bg', '--toast-bg', '--hero-grad', '--hero-shadow',
      '--btn-grad', '--btn-shadow', '--brand-mark-bg', '--brand-mark-ink'
    ];
    for (var i = 0; i < customVars.length; i++) { root.style.removeProperty(customVars[i]); }
    root.setAttribute('data-theme', base);
    var meta = document.querySelector('meta[name="theme-color"]');
    var metaColor = THEMES[base].meta;
    var favicon = THEME_ICONS[base];

    if (theme.color) {
      var c = theme.color, dark = base === 'night';
      var primary = dark ? shade(c, 0.20) : shade(c, -0.32);
      var bright = dark ? c : shade(c, 0.08);
      var tint = dark ? mix(c, '#1b2522', 0.82) : mix(c, '#ffffff', 0.88);
      var hero1 = dark ? shade(c, -0.42) : shade(c, 0.18);
      var hero2 = dark ? shade(c, -0.58) : shade(c, -0.12);
      var hero3 = dark ? shade(c, -0.70) : shade(c, -0.42);
      var markBg1 = dark ? shade(c, -0.30) : shade(c, 0.06);
      var markBg2 = dark ? shade(c, -0.52) : shade(c, -0.34);
      var markInk = luminance(shade(c, -0.35)) > 0.45 ? '#3d2a0a' : (dark ? '#c8f6e2' : '#ffe6b8');
      root.style.setProperty('--green', primary);
      root.style.setProperty('--green-2', bright);
      root.style.setProperty('--green-ink', (dark && luminance(c) > 0.45) ? '#0d2a1e' : '#fff');
      root.style.setProperty('--chip-bg', tint);
      root.style.setProperty('--chip-ink', primary);
      root.style.setProperty('--nav-active-bg', tint);
      root.style.setProperty('--toast-bg', rgba(dark ? c : shade(c, -0.28), .95));
      root.style.setProperty('--hero-grad', 'radial-gradient(110% 90% at 100% -20%,rgba(228,167,58,' + (dark ? '.16' : '.22') + '),transparent 55%),linear-gradient(145deg,' + hero1 + ' 0%,' + hero2 + ' 55%,' + hero3 + ' 100%)');
      root.style.setProperty('--hero-shadow', '0 18px 34px -26px ' + rgba(shade(c, -0.45), .9));
      root.style.setProperty('--btn-grad', 'linear-gradient(180deg,' + (dark ? shade(c, -0.05) : shade(c, 0.10)) + ',' + (dark ? shade(c, -0.28) : shade(c, -0.20)) + ')');
      root.style.setProperty('--btn-shadow', rgba(shade(c, -0.25), .95));
      root.style.setProperty('--brand-mark-bg', 'linear-gradient(150deg,' + markBg1 + ',' + markBg2 + ')');
      root.style.setProperty('--brand-mark-ink', markInk);
      metaColor = dark ? '#153c30' : primary;
      favicon = {
        bg: markBg1,
        coin: markInk,
        ring: shade(c, dark ? -0.15 : 0.10),
        ink: luminance(markInk) > 0.45 ? shade(c, -0.5) : '#ffe6b8'
      };
    }
    if (meta) { meta.setAttribute('content', metaColor); }
    renderBrandMark(base);
    updateFavicon(favicon, base);
    applyMaterial();
    syncNativeTheme();
  }

  function renderTheme() {
    var cards = document.querySelectorAll('.theme-card');
    for (var i = 0; i < cards.length; i++) {
      var on = cards[i].getAttribute('data-theme') === theme.preset;
      cards[i].className = on ? 'theme-card active' : 'theme-card';
      cards[i].setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    var name = $('themeName');
    if (name) { name.textContent = THEMES[theme.preset].name + (theme.color ? ' · 自定义' : ''); }
    var picker = $('themeColor');
    if (picker) { picker.value = theme.color || THEMES[theme.preset].meta; }
  }

  function setupTheme() {
    theme = readTheme();
    renderThemeDots();
    applyTheme();
    renderTheme();
    var cards = document.querySelectorAll('.theme-card');
    for (var i = 0; i < cards.length; i++) {
      (function (btn) {
        btn.addEventListener('click', function () {
          var key = btn.getAttribute('data-theme');
          if (!THEMES[key]) { return; }
          theme = { preset: key, color: '' };
          writeTheme();
          applyTheme();
          renderTheme();
          toast('已切换主题：' + THEMES[key].name + (hasAppIconBridge() && NATIVE_ICONS[key] ? '，退出后自动换桌面图标' : ''));
        });
      })(cards[i]);
    }
    var applyBtn = $('applyThemeColorBtn');
    if (applyBtn) {
      applyBtn.addEventListener('click', function () {
        var input = $('themeColor');
        var val = input ? String(input.value || '').toLowerCase() : '';
        if (!/^#[0-9a-f]{6}$/.test(val)) { toast('请选择有效的主色'); return; }
        theme.color = val;
        writeTheme();
        applyTheme();
        renderTheme();
        toast('已应用自定义主色 ' + val.toUpperCase());
      });
    }
    var resetBtn = $('resetThemeBtn');
    if (resetBtn) {
      resetBtn.addEventListener('click', function () {
        theme = { preset: 'forest', color: '' };
        writeTheme();
        applyTheme();
        renderTheme();
        toast('已恢复默认主题');
      });
    }
  }

  /* ------------------------------ 自定义提醒 ------------------------------ */

  function padTime(n) { return n < 10 ? '0' + n : String(n); }

  function sanitizeWeekday(v) {
    var n = Number(v);
    if (!isFinite(n) || n < 0 || n > 6) { return 1; }
    return Math.floor(n);
  }

  function sanitizeMonthday(v) {
    var n = Number(v);
    if (!isFinite(n) || n < 1 || n > 28) { return 1; }
    return Math.floor(n);
  }

  // 提醒周期跟随存钱节奏：每天存→每日提醒，每周存→每周提醒，每月存→每月提醒
  function remindMode() {
    return state.mode === 'week' ? 'week' : (state.mode === 'month' ? 'month' : 'day');
  }

  function remindTitleText() {
    var mode = remindMode();
    return mode === 'week' ? '每周提醒' : (mode === 'month' ? '每月提醒' : '每日提醒');
  }

  function remindWhenText(r) {
    var mode = remindMode();
    var hm = padTime(r.hour) + ':' + padTime(r.minute);
    if (mode === 'week') { return '每' + WEEK[r.weekday] + ' ' + hm; }
    if (mode === 'month') { return '每月 ' + r.monthday + ' 日 ' + hm; }
    return '每天 ' + hm;
  }

  function readReminder() {
    var fallback = { enabled: true, hour: 21, minute: 0, weekday: 1, monthday: 1 };
    try {
      var raw = localStorage.getItem(REMIND_KEY);
      if (!raw) { return fallback; }
      var o = JSON.parse(raw);
      var h = Number(o.hour), m = Number(o.minute);
      if (!isFinite(h) || h < 0 || h > 23) { h = 21; }
      if (!isFinite(m) || m < 0 || m > 59) { m = 0; }
      return {
        enabled: o.enabled !== false,
        hour: Math.floor(h),
        minute: Math.floor(m),
        weekday: sanitizeWeekday(o.weekday),
        monthday: sanitizeMonthday(o.monthday)
      };
    } catch (err) {
      return fallback;
    }
  }

  function writeReminder(r) {
    try { localStorage.setItem(REMIND_KEY, JSON.stringify(r)); } catch (err) { /* 忽略 */ }
  }

  function renderReminder() {
    var toggle = $('remindToggle');
    if (!toggle) { return; }
    var mode = remindMode();
    toggle.className = remind.enabled ? 'switch on' : 'switch';
    toggle.setAttribute('aria-checked', remind.enabled ? 'true' : 'false');
    toggle.setAttribute('aria-label', remindTitleText() + '开关');
    if ($('remindTitle')) { $('remindTitle').textContent = remindTitleText(); }
    if ($('remindSub')) {
      $('remindSub').textContent = mode === 'week' ? '每周固定一天发系统通知，提醒记一笔'
        : (mode === 'month' ? '每月固定一天发系统通知，提醒记一笔' : '每天准时发一条系统通知，提醒记一笔');
    }
    var input = $('remindTime');
    if (input) {
      input.value = padTime(remind.hour) + ':' + padTime(remind.minute);
      input.disabled = !remind.enabled;
    }
    if ($('remindTimeRow')) { $('remindTimeRow').hidden = !remind.enabled; }
    if ($('remindWeekRow')) { $('remindWeekRow').hidden = !remind.enabled || mode !== 'week'; }
    if ($('remindMonthRow')) { $('remindMonthRow').hidden = !remind.enabled || mode !== 'month'; }
    if ($('remindWeekday')) { $('remindWeekday').value = String(remind.weekday); $('remindWeekday').disabled = !remind.enabled; }
    if ($('remindMonthday')) { $('remindMonthday').value = String(remind.monthday); $('remindMonthday').disabled = !remind.enabled; }
    if ($('saveRemindBtn')) { $('saveRemindBtn').hidden = !remind.enabled; }
    var about = $('aboutRemind');
    if (about) {
      about.textContent = remind.enabled
        ? (remindWhenText(remind) + ' 提醒（App 内生效）')
        : ('已关闭' + remindTitleText());
    }
  }

  function reminderBridge() {
    return (window.AndroidBridge && typeof window.AndroidBridge.setReminder === 'function')
      ? window.AndroidBridge : null;
  }

  function applyReminderToNative(enabled, r, askPerm) {
    var bridge = reminderBridge();
    if (!bridge) { return false; }
    var mode = remindMode();
    if (bridge.setReminderEx) {
      try { bridge.setReminderEx(!!enabled, r.hour, r.minute, mode, r.weekday, r.monthday); }
      catch (err) { bridge.setReminder(!!enabled, r.hour, r.minute); }
    } else {
      bridge.setReminder(!!enabled, r.hour, r.minute);
    }
    if (enabled && askPerm !== false && bridge.requestNotificationPermission) {
      bridge.requestNotificationPermission();
    }
    return true;
  }

  // 旧壳（Android 1.0.9 及以下）只能每天提醒；周期提醒需 1.0.10+
  function legacyCycleReminder() {
    var rb = reminderBridge();
    return !!(rb && !rb.setReminderEx && remindMode() !== 'day' && remind.enabled);
  }

  function syncReminderFromNative() {
    var bridge = reminderBridge();
    if (!bridge || !bridge.getReminder) { return; }
    try {
      var o = JSON.parse(String(bridge.getReminder()));
      var h = Number(o.hour), m = Number(o.minute);
      if (isFinite(h) && h >= 0 && h <= 23 && isFinite(m) && m >= 0 && m <= 59) {
        remind.enabled = o.enabled !== false;
        remind.hour = Math.floor(h);
        remind.minute = Math.floor(m);
        if (o.weekday !== undefined && o.weekday !== null) { remind.weekday = sanitizeWeekday(o.weekday); }
        if (o.monthday !== undefined && o.monthday !== null) { remind.monthday = sanitizeMonthday(o.monthday); }
        writeReminder(remind);
      }
      nativeReminderMode = (o.mode === 'week' || o.mode === 'month') ? o.mode : 'day';
    } catch (err) { /* 忽略 */ }
  }

  function setupReminder() {
    remind = readReminder();
    var mdSel = $('remindMonthday');
    if (mdSel && !mdSel.options.length) {
      for (var d = 1; d <= 28; d++) {
        var op = el('option', '', d + ' 日');
        op.value = String(d);
        mdSel.appendChild(op);
      }
    }
    syncReminderFromNative();
    renderReminder();
    // 新壳（Android 1.0.10+）且原生提醒周期与页面模式不一致时，静默同步一次（例如升级前已选了每周存）
    var bridgeInit = reminderBridge();
    if (bridgeInit && bridgeInit.setReminderEx && nativeReminderMode && nativeReminderMode !== remindMode()) {
      try {
        bridgeInit.setReminderEx(remind.enabled, remind.hour, remind.minute, remindMode(), remind.weekday, remind.monthday);
      } catch (err) { /* 忽略 */ }
    }
    var toggle = $('remindToggle');
    var save = $('saveRemindBtn');
    var input = $('remindTime');
    if (toggle) {
      toggle.addEventListener('click', function () {
        remind.enabled = !remind.enabled;
        writeReminder(remind);
        renderReminder();
        var native = applyReminderToNative(remind.enabled, remind, true);
        if (remind.enabled) {
          if (legacyCycleReminder()) {
            toast('周期提醒需更新到 Android 1.0.10，当前仍按每天提醒');
          } else {
            toast(native ? ('已开启 ' + remindWhenText(remind) + ' 提醒')
              : ('已开启 ' + remindWhenText(remind) + ' 提醒（App 内生效）'));
          }
        } else {
          toast('已关闭' + remindTitleText());
        }
      });
    }
    if (save) {
      save.addEventListener('click', function () {
        var val = String(input ? input.value : '').trim();
        var m = /^(\d{1,2}):(\d{2})$/.exec(val);
        if (!m) { toast('请选择有效的提醒时间'); return; }
        var h = Number(m[1]), mi = Number(m[2]);
        if (h < 0 || h > 23 || mi < 0 || mi > 59) { toast('请选择有效的提醒时间'); return; }
        remind.enabled = true;
        remind.hour = h;
        remind.minute = mi;
        if ($('remindWeekday')) { remind.weekday = sanitizeWeekday($('remindWeekday').value); }
        if ($('remindMonthday')) { remind.monthday = sanitizeMonthday($('remindMonthday').value); }
        writeReminder(remind);
        renderReminder();
        var native = applyReminderToNative(true, remind, true);
        if (legacyCycleReminder()) {
          toast('周期提醒需更新到 Android 1.0.10，当前仍按每天提醒');
        } else if (native) {
          toast('已保存提醒：' + remindWhenText(remind));
        } else {
          toast('已保存 ' + padTime(h) + ':' + padTime(mi) + '，App 内生效');
        }
      });
    }
    if ($('remindWeekday')) {
      $('remindWeekday').addEventListener('change', function () {
        remind.weekday = sanitizeWeekday(this.value);
        writeReminder(remind);
        renderReminder();
        applyReminderToNative(remind.enabled, remind, false);
        toast('每周提醒日期已改为' + WEEK[remind.weekday]);
      });
    }
    if ($('remindMonthday')) {
      $('remindMonthday').addEventListener('change', function () {
        remind.monthday = sanitizeMonthday(this.value);
        writeReminder(remind);
        renderReminder();
        applyReminderToNative(remind.enabled, remind, false);
        toast('每月提醒日期已改为 ' + remind.monthday + ' 日');
      });
    }
  }

  /* ------------------------------ 启动 ------------------------------ */

  function storageBlocked() {
    $('syncNote').textContent = '本机存储不可用';
    $('formHint').textContent = '当前浏览器禁用了本地存储，无法保存记录。';
    submitBtn.disabled = true;
    submitBtn.textContent = '无法保存';
    clearNode(historyBody);
    var box = el('div', 'empty');
    box.appendChild(el('div', 'empty-coin', '!'));
    box.appendChild(el('p', 'empty-title', '本机存储不可用'));
    box.appendChild(el('p', 'empty-sub', '请换用 Chrome / Edge 打开此文件，或关闭无痕模式后重试'));
    historyBody.appendChild(box);
    historyCount.textContent = '—';
    exportBtn.disabled = true;
    importBtn.disabled = true;
  }

  /* ============================== 独立记账本（日常消费，与存钱数据完全隔离） ============================== */

  var LEDGER_RECORDS_KEY = 'daily-ledger-records-v1';
  var LEDGER_BUDGET_KEY = 'daily-ledger-budget-v1';
  var LEDGER_CAT_KEY = 'daily-ledger-category-v1';
  var LEDGER_MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
  var LEDGER_OUT_CATS = ['餐饮', '购物', '日用', '交通', '蔬菜', '水果', '零食', '运动', '娱乐', '通讯', '服饰', '美容', '住房', '居家', '孩子', '长辈', '社交', '旅行', '烟酒', '数码', '汽车', '医疗', '书籍', '学习', '宠物', '礼金', '礼物', '办公', '维修', '捐赠', '彩票', '亲友', '其它'];
  var LEDGER_IN_CATS = ['工资', '兼职', '理财', '礼金', '其它'];
  var ledger = {
    rows: [],
    budgets: {},
    cats: { out: '餐饮', in: '工资' },
    month: '',
    budgetEditing: false,
    formType: 'out',
    view: 'week',
    filterType: 'out',
    limit: 10,
    sheetYear: '',
    catSheetType: 'out'
  };

  function ledgerNewId() { return 'l' + newId(); }

  function sanitizeLedgerRow(raw) {
    if (!raw || typeof raw !== 'object') { return null; }
    var day = String(raw.day === undefined || raw.day === null ? '' : raw.day).substring(0, 10);
    if (!DATE_RE.test(day)) { return null; }
    var amt = Number(raw.amount);
    if (!isFinite(amt) || amt <= 0) { return null; }
    var note = String(raw.note === undefined || raw.note === null ? '' : raw.note).substring(0, 60);
    var cats = raw.type === 'in' ? LEDGER_IN_CATS : LEDGER_OUT_CATS;
    var cat = String(raw.category === undefined || raw.category === null ? '' : raw.category).replace(/\s+/g, ' ').trim().substring(0, 20);
    if (cats.indexOf(cat) < 0) { cat = '其它'; }
    var ts = Number(raw.updatedAt);
    return {
      id: raw.id ? String(raw.id) : ledgerNewId(),
      day: day,
      type: raw.type === 'in' ? 'in' : 'out',
      amount: Math.round(amt * 100) / 100,
      category: cat,
      note: note,
      updatedAt: isFinite(ts) && ts > 0 ? ts : 0
    };
  }

  function readLedgerRows() {
    var list = [];
    try {
      var raw = localStorage.getItem(LEDGER_RECORDS_KEY);
      if (!raw) { return []; }
      var parsed = JSON.parse(raw);
      if (!parsed || !Object.prototype.toString.call(parsed).match(/Array/)) { return []; }
      var needPersist = false;
      for (var i = 0; i < parsed.length; i++) {
        var item = sanitizeLedgerRow(parsed[i]);
        if (item) { list.push(item); if (!parsed[i] || !parsed[i].id) { needPersist = true; } }
      }
      if (needPersist) { try { localStorage.setItem(LEDGER_RECORDS_KEY, JSON.stringify(list)); } catch (e2) { /* 忽略 */ } }
    } catch (err) {
      return [];
    }
    var indexed = [];
    for (var j = 0; j < list.length; j++) { indexed.push({ item: list[j], idx: j }); }
    indexed.sort(function (a, b) {
      var x = a.item, y = b.item;
      if (x.day !== y.day) { return x.day < y.day ? 1 : -1; }
      if ((x.updatedAt || 0) !== (y.updatedAt || 0)) { return (y.updatedAt || 0) - (x.updatedAt || 0); }
      return b.idx - a.idx;
    });
    var out = [];
    for (var k = 0; k < indexed.length; k++) { out.push(indexed[k].item); }
    return out;
  }

  function writeLedgerRows(rows) {
    try { localStorage.setItem(LEDGER_RECORDS_KEY, JSON.stringify(rows)); return true; }
    catch (err) { return false; }
  }

  function readLedgerBudgets() {
    var out = {};
    try {
      var raw = localStorage.getItem(LEDGER_BUDGET_KEY);
      if (!raw) { return out; }
      var obj = JSON.parse(raw);
      if (!obj || typeof obj !== 'object') { return out; }
      for (var k in obj) {
        if (!Object.prototype.hasOwnProperty.call(obj, k) || !LEDGER_MONTH_RE.test(k)) { continue; }
        var v = Number(obj[k]);
        if (isFinite(v) && v >= 0.01 && v <= 99999999) { out[k] = Math.round(v * 100) / 100; }
      }
    } catch (err) { /* 忽略 */ }
    return out;
  }

  function writeLedgerBudgets(map) {
    try {
      if (map && Object.keys(map).length) { localStorage.setItem(LEDGER_BUDGET_KEY, JSON.stringify(map)); }
      else { localStorage.removeItem(LEDGER_BUDGET_KEY); }
      return true;
    } catch (err) { return false; }
  }

  function readLedgerCats() {
    var out = { out: '餐饮', in: '工资' };
    try {
      var raw = localStorage.getItem(LEDGER_CAT_KEY);
      if (!raw) { return out; }
      var obj = JSON.parse(raw);
      if (!obj || typeof obj !== 'object') { return out; }
      if (LEDGER_OUT_CATS.indexOf(obj.out) >= 0) { out.out = obj.out; }
      if (LEDGER_IN_CATS.indexOf(obj.in) >= 0) { out.in = obj.in; }
    } catch (err) { /* 忽略 */ }
    return out;
  }

  function writeLedgerCats(cats) {
    try { localStorage.setItem(LEDGER_CAT_KEY, JSON.stringify(cats)); return true; }
    catch (err) { return false; }
  }

  function ledgerShiftMonth(ym, delta) {
    var y = Number(ym.substring(0, 4));
    var m = Number(ym.substring(5, 7)) + delta;
    while (m <= 0) { m += 12; y -= 1; }
    while (m > 12) { m -= 12; y += 1; }
    return y + '-' + pad2(m);
  }

  function ledgerMonthLabel(ym) {
    return Number(ym.substring(0, 4)) + '年' + Number(ym.substring(5, 7)) + '月';
  }

  function ledgerMonthTotals(ym) {
    var inC = 0, outC = 0, cnt = 0;
    for (var i = 0; i < ledger.rows.length; i++) {
      if (ledger.rows[i].day.substring(0, 7) !== ym) { continue; }
      cnt += 1;
      if (ledger.rows[i].type === 'out') { outC += centsOf(ledger.rows[i].amount); }
      else { inC += centsOf(ledger.rows[i].amount); }
    }
    return { in: inC / 100, out: outC / 100, net: (inC - outC) / 100, count: cnt };
  }

  function reloadLedger() {
    ledger.rows = readLedgerRows();
    ledger.budgets = readLedgerBudgets();
    ledger.cats = readLedgerCats();
    if (!ledger.month) { ledger.month = state.today.substring(0, 7); ledger.sheetYear = ledger.month.substring(0, 4); }
    renderAllLedger();
  }

  function renderAllLedger() {
    renderLedgerHeader();
    renderLedgerSummary();
    renderLedgerBudget();
    renderLedgerForm();
    renderLedgerBills();
    renderLedgerTrend();
    renderLedgerRank();
    if (!$('ledgerCatSheet').hidden) { renderLedgerCatSheet(); }
    if (!$('ledgerMonthSheet').hidden) { renderLedgerMonthSheet(); }
  }

  function renderLedgerHeader() {
    var btn = $('ledgerMonthBtn');
    if (btn) { btn.textContent = ledgerMonthLabel(ledger.month) + ' ▾'; }
    var bLabel = $('ledgerBudgetMonth');
    if (bLabel) { bLabel.textContent = ledgerMonthLabel(ledger.month) + '支出预算'; }
  }

  function renderLedgerSummary() {
    var t = ledgerMonthTotals(ledger.month);
    $('ledgerMonthCount').textContent = t.count + ' 笔';
    $('ledgerMonthOut').textContent = '¥' + money(t.out);
    $('ledgerMonthIn').textContent = '¥' + money(t.in);
    var netEl = $('ledgerMonthNet');
    netEl.textContent = '¥' + money(t.net);
    netEl.className = 'num' + (t.net > 0 ? ' net-pos' : (t.net < 0 ? ' net-neg' : ''));
  }

  function renderLedgerBudget() {
    var card = $('ledgerBudgetCard');
    if (!card) { return; }
    var budget = Number(ledger.budgets[ledger.month]) || 0;
    var used = ledgerMonthTotals(ledger.month).out;
    var view = $('ledgerBudgetView');
    var empty = $('ledgerBudgetEmpty');
    var form = $('ledgerBudgetForm');
    if (ledger.budgetEditing) { view.hidden = true; empty.hidden = true; form.hidden = false; return; }
    form.hidden = true;
    if (budget <= 0) {
      view.hidden = true; empty.hidden = false; card.className = 'card ledger-budget-card'; return;
    }
    empty.hidden = true; view.hidden = false;
    var pctVal = (used / budget) * 100;
    var capped = Math.max(0, Math.min(100, pctVal));
    var over = used > budget;
    card.className = 'card ledger-budget-card' + (over ? ' is-over' : '');
    $('ledgerBudgetRing').style.background = 'conic-gradient(' + (over ? 'var(--red)' : 'var(--green)') + ' '
      + capped.toFixed(1) + '%, var(--line) ' + capped.toFixed(1) + '%)';
    $('ledgerBudgetRingPct').textContent = Math.round(pctVal) + '%';
    $('ledgerBudgetLeftLabel').textContent = over ? '已超支' : '剩余预算';
    $('ledgerBudgetLeftVal').textContent = money(Math.abs(budget - used));
    $('ledgerBudgetTotalVal').textContent = money(budget);
    $('ledgerBudgetUsedVal').textContent = money(used);
    $('ledgerBudgetEditBtn').textContent = '修改预算';
  }

  function renderLedgerForm() {
    var cat = ledger.cats[ledger.formType] || '其它';
    var btn = $('ledgerCatBtn');
    if (btn) {
      btn.textContent = cat.substring(0, 1) + '  ' + cat + ' ▾';
      btn.setAttribute('data-cat', cat);
    }
    var isOut = ledger.formType === 'out';
    var tabs = document.querySelectorAll('#ledgerTypeTabs .ledger-type-btn');
    for (var i = 0; i < tabs.length; i++) {
      var on = tabs[i].getAttribute('data-ltype') === ledger.formType;
      tabs[i].className = 'ledger-type-btn' + (on ? ' active' : '');
      tabs[i].setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    $('ledgerSaveBtn').textContent = isOut ? '记一笔支出' : '记一笔收入';
    $('ledgerSaveBtn').className = 'btn-primary' + (isOut ? ' is-out' : '');
    var lform = $('ledgerForm');
    if (lform) { lform.setAttribute('data-ltype', ledger.formType); }
    var hint = $('ledgerFormHint');
    if (hint) { hint.textContent = '记日常' + (isOut ? '消费' : '收入') + '，与存钱罐互不影响'; }
    var dateEl = $('ledgerDateInput');
    if (dateEl && !dateEl.value) { dateEl.value = state.today; }
  }

  function renderLedgerBills() {
    var box = $('ledgerBills');
    if (!box) { return; }
    var rows = [];
    for (var i = 0; i < ledger.rows.length; i++) {
      if (ledger.rows[i].day.substring(0, 7) === ledger.month) { rows.push(ledger.rows[i]); }
    }
    $('ledgerBillCount').textContent = '共 ' + rows.length + ' 笔';
    $('ledgerFormHint').textContent = '本月已记 ' + rows.length + ' 笔 · 与存钱罐互不影响';
    clearNode(box);
    if (!rows.length) {
      box.appendChild(el('p', 'trend-empty', '这个月还没有记账记录'));
      $('ledgerMoreBtn').hidden = true;
      return;
    }
    var shown = rows.slice(0, ledger.limit);
    var lastDay = '';
    for (i = 0; i < shown.length; i++) {
      (function (row) {
        if (row.day !== lastDay) {
          var d = parseKey(row.day);
          box.appendChild(el('div', 'ledger-day-head', row.day + ' · ' + WEEK[d.getDay()]));
          lastDay = row.day;
        }
        var item = el('div', 'ledger-bill');
        item.setAttribute('data-id', row.id);
        item.appendChild(el('span', 'cat-badge', (row.category || '未分类').substring(0, 1)));
        var mid = el('div', 'ledger-bill-main');
        mid.appendChild(el('span', 'ledger-bill-name', row.category || '未分类'));
        if (row.note) { mid.appendChild(el('span', 'ledger-bill-note', row.note)); }
        item.appendChild(mid);
        item.appendChild(el('span', 'ledger-bill-amt num' + (row.type === 'out' ? ' out' : ' in'),
          (row.type === 'out' ? '−¥' : '+¥') + money(row.amount)));
        var del = el('button', 'entry-del', '×');
        del.type = 'button';
        del.setAttribute('aria-label', '删除这笔记账');
        del.addEventListener('click', function () { onLedgerDelete(row.id); });
        item.appendChild(del);
        box.appendChild(item);
      })(shown[i]);
    }
    var more = $('ledgerMoreBtn');
    more.hidden = shown.length >= rows.length;
    more.textContent = '查看更多（还有 ' + (rows.length - shown.length) + ' 笔）';
  }

  function ledgerTrendKeys() {
    var keys = [];
    var i;
    if (ledger.view === 'week') {
      for (i = 6; i >= 0; i--) { keys.push(shiftKey(state.today, -i)); }
    } else if (ledger.view === 'month') {
      var endYm = state.today.substring(0, 7);
      for (i = 11; i >= 0; i--) {
        var y = Number(endYm.substring(0, 4)), m = Number(endYm.substring(5, 7)) - i;
        while (m <= 0) { m += 12; y -= 1; }
        keys.push(y + '-' + pad2(m));
      }
    } else {
      var endY = Number(state.today.substring(0, 4));
      for (i = 5; i >= 0; i--) { keys.push(String(endY - i)); }
    }
    return keys;
  }

  function ledgerBarLabel(key, view) {
    if (view === 'week') { return Number(key.substring(5, 7)) + '/' + Number(key.substring(8, 10)); }
    if (view === 'month') { return key.substring(2, 4) + '/' + key.substring(5, 7); }
    return key;
  }

  function renderLedgerTrend() {
    var body = $('ledgerTrendBody');
    var summary = $('ledgerTrendSummary');
    var period = $('ledgerTrendPeriod');
    if (!body) { return; }
    var keys = ledgerTrendKeys();
    var map = {};
    var total = 0, max = 0;
    for (var i = 0; i < ledger.rows.length; i++) {
      var row = ledger.rows[i];
      if (row.type !== ledger.filterType) { continue; }
      var k = ledger.view === 'week' ? row.day
        : (ledger.view === 'month' ? row.day.substring(0, 7) : row.day.substring(0, 4));
      map[k] = (map[k] || 0) + centsOf(row.amount) / 100;
    }
    var vals = [];
    for (i = 0; i < keys.length; i++) {
      var v = map[keys[i]] || 0;
      vals.push(v);
      total += v;
      if (v > max) { max = v; }
    }
    if (summary) { summary.textContent = '总计 ¥' + money(total) + ' · 平均值 ¥' + money(total / keys.length); }
    if (period) { period.textContent = ledger.view === 'week' ? '近 7 天' : (ledger.view === 'month' ? '近 12 个月' : '近 6 年'); }
    var color = ledger.filterType === 'in' ? 'var(--inc)' : 'var(--exp)';
    var W = 320, H = 116, padL = 10, padR = 10, padT = 14, padB = 24;
    var plotW = W - padL - padR, plotH = H - padT - padB;
    var scaleMax = max > 0 ? max : 1;
    var pts = [];
    for (i = 0; i < keys.length; i++) {
      pts.push({
        x: padL + (keys.length > 1 ? (i / (keys.length - 1)) * plotW : plotW / 2),
        y: padT + plotH - (vals[i] / scaleMax) * plotH
      });
    }
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    svg.setAttribute('class', 'trend-svg');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', (ledger.filterType === 'in' ? '收入' : '支出') + '趋势');
    function addSvg(tag, attrs) {
      var node = document.createElementNS('http://www.w3.org/2000/svg', tag);
      for (var a in attrs) { if (Object.prototype.hasOwnProperty.call(attrs, a)) { node.setAttribute(a, attrs[a]); } }
      svg.appendChild(node);
      return node;
    }
    addSvg('line', { x1: padL, y1: padT + plotH, x2: W - padR, y2: padT + plotH, class: 'trend-axis' });
    var poly = addSvg('polyline', {
      points: pts.map(function (p) { return p.x.toFixed(1) + ',' + p.y.toFixed(1); }).join(' '),
      class: 'trend-line', id: 'ledgerTrendPolyline'
    });
    poly.setAttribute('stroke', color);
    for (i = 0; i < pts.length; i++) {
      var dot = addSvg('circle', {
        cx: pts[i].x.toFixed(1), cy: pts[i].y.toFixed(1), r: vals[i] > 0 ? 3.6 : 2.6,
        class: 'trend-dot' + (vals[i] > 0 ? ' on' : ''),
        'data-key': keys[i], 'data-val': money(vals[i])
      });
      dot.setAttribute('fill', vals[i] > 0 ? color : 'var(--surface)');
      dot.setAttribute('stroke', color);
      if (i === 0 || i === pts.length - 1 || i === Math.floor(pts.length / 2)) {
        var lbl = addSvg('text', {
          x: pts[i].x.toFixed(1), y: H - 5, class: 'trend-label',
          'text-anchor': i === 0 ? 'start' : (i === pts.length - 1 ? 'end' : 'middle')
        });
        lbl.textContent = ledgerBarLabel(keys[i], ledger.view);
      }
    }
    clearNode(body);
    body.appendChild(svg);
  }

  function renderLedgerRank() {
    var list = $('ledgerRankList');
    if (!list) { return; }
    var groups = {};
    var totalC = 0;
    for (var i = 0; i < ledger.rows.length; i++) {
      var r = ledger.rows[i];
      if (r.day.substring(0, 7) !== ledger.month || r.type !== ledger.filterType) { continue; }
      var cat = r.category || '未分类';
      var c = centsOf(r.amount);
      groups[cat] = (groups[cat] || 0) + c;
      totalC += c;
    }
    var title = $('ledgerRankTitle');
    if (title) { title.textContent = ledgerMonthLabel(ledger.month) + (ledger.filterType === 'in' ? '收入排行' : '支出排行'); }
    clearNode(list);
    if (!totalC) {
      list.appendChild(el('p', 'trend-empty', '这个月还没有' + (ledger.filterType === 'in' ? '收入' : '支出') + '分类记录'));
      return;
    }
    var names = Object.keys(groups);
    names.sort(function (a, b) { return groups[b] - groups[a]; });
    for (i = 0; i < names.length; i++) {
      var name = names[i];
      var pctVal = (groups[name] / totalC) * 100;
      var pctText = pctVal < 10 ? (Math.floor(pctVal * 10) / 10) + '%' : Math.round(pctVal) + '%';
      var row = el('div', 'rank-row');
      row.setAttribute('data-cat', name);
      row.setAttribute('data-amount', money(groups[name] / 100));
      row.setAttribute('data-pct', pctText);
      row.appendChild(el('span', 'cat-badge', name.substring(0, 1)));
      var main = el('div', 'rank-main');
      var top = el('div', 'rank-top');
      top.appendChild(el('span', 'rank-name', name));
      top.appendChild(el('span', 'rank-pct num', pctText));
      main.appendChild(top);
      var rankCls = ledger.filterType === 'in' ? 'in' : 'out';
      var track = el('div', 'rank-track');
      var fill = el('i', 'rank-fill ' + rankCls);
      fill.style.width = Math.min(100, pctVal).toFixed(1) + '%';
      track.appendChild(fill);
      main.appendChild(track);
      row.appendChild(main);
      row.appendChild(el('span', 'rank-amt num ' + rankCls, money(groups[name] / 100)));
      list.appendChild(row);
    }
  }

  function renderLedgerCatSheet() {
    var grid = $('ledgerCatGrid');
    if (!grid) { return; }
    var type = ledger.catSheetType === 'in' ? 'in' : 'out';
    var cats = type === 'in' ? LEDGER_IN_CATS : LEDGER_OUT_CATS;
    var active = ledger.cats[type] || '其它';
    var tabs = document.querySelectorAll('#ledgerCatSheet .sheet-tab[data-ltype]');
    for (var j = 0; j < tabs.length; j++) {
      var on = tabs[j].getAttribute('data-ltype') === type;
      tabs[j].className = 'sheet-tab' + (on ? ' active' : '');
    }
    clearNode(grid);
    for (var i = 0; i < cats.length; i++) {
      (function (name) {
        var btn = el('button', 'cat-btn' + (name === active ? ' active' : ''));
        btn.type = 'button';
        btn.setAttribute('data-cat', name);
        btn.appendChild(el('span', 'cat-badge', name.substring(0, 1)));
        btn.appendChild(el('span', 'cat-name', name));
        grid.appendChild(btn);
      })(cats[i]);
    }
  }

  function renderLedgerMonthSheet() {
    var grid = $('ledgerMonthGrid');
    var yearEl = $('ledgerMonthSheetYear');
    if (!grid || !yearEl) { return; }
    if (!ledger.sheetYear) { ledger.sheetYear = ledger.month.substring(0, 4); }
    yearEl.textContent = ledger.sheetYear + ' 年';
    clearNode(grid);
    for (var m = 1; m <= 12; m++) {
      var key = ledger.sheetYear + '-' + pad2(m);
      var btn = el('button', 'month-cell' + (key === ledger.month ? ' active' : ''), m + '月');
      btn.type = 'button';
      btn.setAttribute('data-month', key);
      grid.appendChild(btn);
    }
  }

  // 公共写入：记账页表单与随手快捷记账共用，保证落到同一份 daily-ledger-records-v1。
  function ledgerAddRow(type, val, category, note, day) {
    var rows = readLedgerRows();
    rows.push({
      id: ledgerNewId(),
      day: day,
      type: type,
      amount: val,
      category: category,
      note: note,
      updatedAt: Date.now()
    });
    if (!writeLedgerRows(rows)) { return false; }
    ledger.month = day.substring(0, 7);
    reloadLedger();
    return true;
  }

  function onLedgerSubmit(e) {
    if (e && e.preventDefault) { e.preventDefault(); }
    var raw = String($('ledgerAmountInput').value || '').trim();
    var val = Number(raw);
    if (!raw || !isFinite(val) || val <= 0) { toast('请输入大于 0 的金额'); $('ledgerAmountInput').focus(); return; }
    if (val > 9999999) { toast('单笔金额太大了'); return; }
    val = Math.round(val * 100) / 100;
    if (val < 0.01) { toast('金额至少 0.01 元'); return; }
    var day = String($('ledgerDateInput').value || '').trim();
    if (!DATE_RE.test(day)) { day = state.today; }
    var type = ledger.formType;
    var cat = ledger.cats[type] || '其它';
    var note = String($('ledgerNoteInput').value || '').trim().substring(0, 60);
    if (!ledgerAddRow(type, val, cat, note, day)) { toast('写入本机存储失败，请检查浏览器设置'); return; }
    $('ledgerAmountInput').value = '';
    $('ledgerNoteInput').value = '';
    toast('已记一笔' + (type === 'out' ? '支出' : '收入') + ' ¥' + money(val));
  }

  function onLedgerDelete(id) {
    if (!id) { return; }
    var ok = window.confirm('删除这笔记账记录？');
    if (!ok) { return; }
    var rows = readLedgerRows();
    var next = [];
    for (var i = 0; i < rows.length; i++) { if (rows[i].id !== id) { next.push(rows[i]); } }
    if (!writeLedgerRows(next)) { toast('删除失败，请稍后重试'); return; }
    reloadLedger();
    toast('已删除这笔记账');
  }

  function setupLedger() {
    var tabs = document.querySelectorAll('#ledgerTypeTabs .ledger-type-btn');
    for (var i = 0; i < tabs.length; i++) {
      (function (btn) {
        btn.addEventListener('click', function () {
          ledger.formType = btn.getAttribute('data-ltype') === 'in' ? 'in' : 'out';
          renderLedgerForm();
        });
      })(tabs[i]);
    }
    var catBtn = $('ledgerCatBtn');
    if (catBtn) {
      catBtn.addEventListener('click', function () {
        ledger.catSheetType = ledger.formType;
        $('ledgerCatSheet').hidden = false;
        renderLedgerCatSheet();
      });
    }
    var catSheet = $('ledgerCatSheet');
    if (catSheet) {
      catSheet.addEventListener('click', function (e) {
        if (e.target === catSheet) { catSheet.hidden = true; return; }
        if (e.target.closest && e.target.closest('#ledgerCatCancel')) { catSheet.hidden = true; return; }
        var tab = e.target.closest ? e.target.closest('.sheet-tab[data-ltype]') : null;
        if (tab && catSheet.contains(tab)) {
          ledger.catSheetType = tab.getAttribute('data-ltype') === 'in' ? 'in' : 'out';
          renderLedgerCatSheet();
          return;
        }
        var btn = e.target.closest ? e.target.closest('.cat-btn[data-cat]') : null;
        if (btn && catSheet.contains(btn)) {
          var type = ledger.catSheetType;
          ledger.cats[type] = btn.getAttribute('data-cat');
          writeLedgerCats(ledger.cats);
          if (ledger.formType !== type) { ledger.formType = type; }
          catSheet.hidden = true;
          renderLedgerForm();
          var quickSheet = $('quickSheet');
          if (quickSheet && !quickSheet.hidden) {
            quick.type = type;
            quick.cat = ledger.cats[type];
            renderQuickSheet();
          }
        }
      });
    }
    var form = $('ledgerForm');
    if (form) { form.addEventListener('submit', onLedgerSubmit); }
    var more = $('ledgerMoreBtn');
    if (more) { more.addEventListener('click', function () { ledger.limit += 10; renderLedgerBills(); }); }

    var bNew = $('ledgerBudgetNewBtn'); if (bNew) { bNew.addEventListener('click', function () {
      ledger.budgetEditing = true; $('ledgerBudgetInput').value = ledger.budgets[ledger.month] ? String(ledger.budgets[ledger.month]) : '';
      $('ledgerBudgetSaveBtn').textContent = ledger.budgets[ledger.month] ? '保存修改' : '保存预算';
      renderLedgerBudget();
    }); }
    var bEdit = $('ledgerBudgetEditBtn'); if (bEdit) { bEdit.addEventListener('click', function () {
      ledger.budgetEditing = true; $('ledgerBudgetInput').value = String(ledger.budgets[ledger.month] || '');
      $('ledgerBudgetSaveBtn').textContent = '保存修改';
      renderLedgerBudget();
    }); }
    var bCancel = $('ledgerBudgetCancelBtn'); if (bCancel) { bCancel.addEventListener('click', function () { ledger.budgetEditing = false; renderLedgerBudget(); }); }
    var bForm = $('ledgerBudgetForm');
    if (bForm) {
      bForm.addEventListener('submit', function (e) {
        if (e && e.preventDefault) { e.preventDefault(); }
        var raw = String($('ledgerBudgetInput').value || '').trim();
        var val = Number(raw);
        if (!raw || !isFinite(val) || val <= 0) { toast('请输入大于 0 的预算金额'); $('ledgerBudgetInput').focus(); return; }
        if (val > 99999999) { toast('预算金额太大了'); return; }
        val = Math.round(val * 100) / 100;
        if (val < 0.01) { toast('预算金额至少 0.01 元'); return; }
        var isNew = !(Number(ledger.budgets[ledger.month]) > 0);
        var map = {};
        for (var k in ledger.budgets) { if (Object.prototype.hasOwnProperty.call(ledger.budgets, k)) { map[k] = ledger.budgets[k]; } }
        map[ledger.month] = val;
        if (!writeLedgerBudgets(map)) { toast('保存预算失败，请检查浏览器设置'); return; }
        ledger.budgets = map;
        ledger.budgetEditing = false;
        renderLedgerBudget();
        toast((isNew ? '已设置 ' : '已更新 ') + ledgerMonthLabel(ledger.month) + '预算');
      });
    }
    var bClear = $('ledgerBudgetClearBtn');
    if (bClear) {
      bClear.addEventListener('click', function () {
        var map = {};
        for (var k in ledger.budgets) { if (Object.prototype.hasOwnProperty.call(ledger.budgets, k) && k !== ledger.month) { map[k] = ledger.budgets[k]; } }
        if (!writeLedgerBudgets(map)) { toast('清除预算失败，请稍后重试'); return; }
        ledger.budgets = map;
        ledger.budgetEditing = false;
        renderLedgerBudget();
        toast('已清除 ' + ledgerMonthLabel(ledger.month) + '预算');
      });
    }

    var mTabs = document.querySelectorAll('#ledgerChartTabs .seg-btn');
    for (i = 0; i < mTabs.length; i++) {
      (function (btn) {
        btn.addEventListener('click', function () {
          ledger.view = btn.getAttribute('data-lview');
          for (var j = 0; j < mTabs.length; j++) { mTabs[j].className = 'seg-btn' + (mTabs[j] === btn ? ' active' : ''); }
          renderLedgerTrend();
        });
      })(mTabs[i]);
    }
    var fTabs = document.querySelectorAll('#ledgerTypeFilter .seg-btn');
    for (i = 0; i < fTabs.length; i++) {
      (function (btn) {
        btn.addEventListener('click', function () {
          ledger.filterType = btn.getAttribute('data-ltype') === 'in' ? 'in' : 'out';
          for (var j = 0; j < fTabs.length; j++) {
            var on = fTabs[j].getAttribute('data-ltype') === ledger.filterType;
            fTabs[j].className = 'seg-btn' + (on ? ' active' : '');
          }
          renderLedgerTrend();
          renderLedgerRank();
        });
      })(fTabs[i]);
    }

    var mBtn = $('ledgerMonthBtn');
    if (mBtn) {
      mBtn.addEventListener('click', function () {
        ledger.sheetYear = ledger.month.substring(0, 4);
        $('ledgerMonthSheet').hidden = false;
        renderLedgerMonthSheet();
      });
    }
    var mSheet = $('ledgerMonthSheet');
    if (mSheet) {
      mSheet.addEventListener('click', function (e) {
        if (e.target === mSheet) { mSheet.hidden = true; return; }
        if (e.target.closest && e.target.closest('#ledgerMonthCancel')) { mSheet.hidden = true; return; }
        if (e.target.closest && e.target.closest('#ledgerMonthPrevYear')) { ledger.sheetYear = String(Number(ledger.sheetYear) - 1); renderLedgerMonthSheet(); return; }
        if (e.target.closest && e.target.closest('#ledgerMonthNextYear')) { ledger.sheetYear = String(Number(ledger.sheetYear) + 1); renderLedgerMonthSheet(); return; }
        if (e.target.closest && e.target.closest('#ledgerMonthThisBtn')) {
          ledger.month = state.today.substring(0, 7);
          ledger.budgetEditing = false;
          mSheet.hidden = true;
          renderAllLedger();
          toast('已回到 ' + ledgerMonthLabel(ledger.month));
          return;
        }
        var cell = e.target.closest ? e.target.closest('.month-cell[data-month]') : null;
        if (cell && mSheet.contains(cell)) {
          ledger.month = cell.getAttribute('data-month');
          ledger.budgetEditing = false;
          mSheet.hidden = true;
          renderAllLedger();
          toast('已切换到 ' + ledgerMonthLabel(ledger.month));
        }
      });
    }
  }

  /* ============================== 随手快捷记账（任意页签一键记一笔） ============================== */
  var QUICK_OUT_CATS = ['餐饮', '交通', '购物', '日用', '零食', '娱乐', '医疗', '其它'];
  var QUICK_IN_CATS = ['工资', '兼职', '理财', '礼金', '其它'];
  var QUICK_AMOUNTS = [5, 10, 15, 20, 30, 50];
  var quick = { type: 'out', cat: '餐饮' };

  function openQuickSheet() {
    quick.type = ledger.formType === 'in' ? 'in' : 'out';
    quick.cat = ledger.cats[quick.type] || (quick.type === 'in' ? '工资' : '餐饮');
    $('quickAmount').value = '';
    $('quickNote').value = '';
    renderQuickSheet();
    $('quickSheet').hidden = false;
    try { setTimeout(function () { $('quickAmount').focus(); }, 120); } catch (e) { /* 忽略 */ }
  }

  function renderQuickSheet() {
    var tabs = document.querySelectorAll('#quickSheet .sheet-tab[data-ltype]');
    for (var i = 0; i < tabs.length; i++) {
      var on = tabs[i].getAttribute('data-ltype') === quick.type;
      tabs[i].className = 'sheet-tab' + (on ? ' active' : '');
    }
    var amtBox = $('quickAmounts');
    clearNode(amtBox);
    for (var j = 0; j < QUICK_AMOUNTS.length; j++) {
      (function (v) {
        var chip = el('button', 'chip quick-amt-chip' + (Number($('quickAmount').value) === v ? ' active' : ''), String(v));
        chip.type = 'button';
        chip.setAttribute('data-amt', String(v));
        amtBox.appendChild(chip);
      })(QUICK_AMOUNTS[j]);
    }
    var catBox = $('quickCats');
    clearNode(catBox);
    var cats = (quick.type === 'in' ? QUICK_IN_CATS : QUICK_OUT_CATS).slice();
    if (cats.indexOf(quick.cat) < 0) { cats.push(quick.cat); }
    for (var k = 0; k < cats.length; k++) {
      (function (c) {
        var b = el('button', 'cat-btn quick-cat-btn' + (c === quick.cat ? ' active' : ''));
        b.type = 'button';
        b.setAttribute('data-cat', c);
        b.appendChild(el('span', 'cat-badge', c.substring(0, 1)));
        b.appendChild(el('span', 'cat-name', c));
        catBox.appendChild(b);
      })(cats[k]);
    }
    $('quickSaveBtn').textContent = quick.type === 'in' ? '记一笔收入' : '记一笔支出';
    $('quickSaveBtn').className = 'btn-primary' + (quick.type === 'out' ? ' is-out' : '');
    $('quickSheet').setAttribute('data-ltype', quick.type);
    $('quickMoreCatBtn').textContent = '更多分类（当前：' + quick.cat + '）';
  }

  function onQuickSubmit(e) {
    if (e && e.preventDefault) { e.preventDefault(); }
    var raw = String($('quickAmount').value || '').trim();
    var val = Number(raw);
    if (!raw || !isFinite(val) || val <= 0) { toast('请输入大于 0 的金额'); $('quickAmount').focus(); return; }
    if (val > 9999999) { toast('单笔金额太大了'); return; }
    val = Math.round(val * 100) / 100;
    if (val < 0.01) { toast('金额至少 0.01 元'); return; }
    var type = quick.type;
    var cat = quick.cat;
    var note = String($('quickNote').value || '').trim().substring(0, 60);
    ledger.cats[type] = cat;
    writeLedgerCats(ledger.cats);
    if (!ledgerAddRow(type, val, cat, note, state.today)) { toast('写入本机存储失败，请检查浏览器设置'); return; }
    $('quickSheet').hidden = true;
    $('quickAmount').value = '';
    $('quickNote').value = '';
    renderQuickSheet();
    toast('已随手记' + (type === 'in' ? '收入' : '支出') + ' ' + cat + ' ¥' + money(val));
  }

  function setupQuickLedger() {
    var fab = $('quickFab');
    if (fab) { fab.addEventListener('click', openQuickSheet); }
    var sheet = $('quickSheet');
    if (!sheet) { return; }
    sheet.addEventListener('click', function (e) {
      if (e.target === sheet || (e.target.closest && e.target.closest('#quickCancel'))) {
        sheet.hidden = true; return;
      }
      var tab = e.target.closest ? e.target.closest('.sheet-tab[data-ltype]') : null;
      if (tab && sheet.contains(tab)) {
        quick.type = tab.getAttribute('data-ltype') === 'in' ? 'in' : 'out';
        quick.cat = ledger.cats[quick.type] || '其它';
        renderQuickSheet();
        return;
      }
      var amt = e.target.closest ? e.target.closest('.quick-amt-chip[data-amt]') : null;
      if (amt && sheet.contains(amt)) {
        $('quickAmount').value = amt.getAttribute('data-amt');
        renderQuickSheet();
        return;
      }
      var cat = e.target.closest ? e.target.closest('.quick-cat-btn[data-cat]') : null;
      if (cat && sheet.contains(cat)) {
        quick.cat = cat.getAttribute('data-cat');
        ledger.cats[quick.type] = quick.cat;
        writeLedgerCats(ledger.cats);
        renderQuickSheet();
        return;
      }
      if (e.target.closest && e.target.closest('#quickMoreCatBtn')) {
        ledger.catSheetType = quick.type;
        $('ledgerCatSheet').hidden = false;
        renderLedgerCatSheet();
      }
    });
    $('quickAmount').addEventListener('input', function () {
      var chips = sheet.querySelectorAll('.quick-amt-chip');
      for (var k = 0; k < chips.length; k++) {
        var on = Number($('quickAmount').value) === Number(chips[k].getAttribute('data-amt'));
        chips[k].className = 'chip quick-amt-chip' + (on ? ' active' : '');
      }
    });
    var form = $('quickForm');
    if (form) { form.addEventListener('submit', onQuickSubmit); }
  }

  function init() {
    amountInput = $('amountInput');
    noteInput = $('noteInput');
    form = $('depositForm');
    submitBtn = $('submitBtn');
    historyBody = $('historyBody');
    historyCount = $('historyCount');
    moreBtn = $('moreBtn');
    toastNode = $('toast');
    exportBtn = $('exportBtn');
    importBtn = $('importBtn');
    importInput = $('importInput');
    chipBtns = document.querySelectorAll('.chip');
    typeBtns = document.querySelectorAll('.type-btn');
    state.today = dateKey(new Date());
    state.mode = readMode();
    chartView = modeOfChartView(state.mode);
    setupTabs();
    setupTheme();
    setupMaterial();
    setupMode();
    syncChartTabs();
    setupTypeTabs();

    for (var i = 0; i < chipBtns.length; i++) {
      (function (btn) {
        btn.addEventListener('click', function () {
          amountInput.value = btn.getAttribute('data-amount');
          syncChips();
          queueDraft();
        });
      })(chipBtns[i]);
    }
    amountInput.addEventListener('input', function () { syncChips(); queueDraft(); });
    noteInput.addEventListener('input', queueDraft);
    form.addEventListener('submit', onSubmit);
    moreBtn.addEventListener('click', function () {
      state.limit += 10;
      renderHistory();
    });
    if (exportBtn) { exportBtn.addEventListener('click', exportBackup); }
    if (importBtn) {
      importBtn.addEventListener('click', function () {
        var bridge = nativeBridge();
        if (bridge) {
          bridge.pickBackup();
          return;
        }
        importInput.click();
      });
    }
    if (importInput) { importInput.addEventListener('change', onImportPick); }
    $('strip').addEventListener('click', onStripTap);
    var transferList = $('transferList');
    if (transferList) {
      transferList.addEventListener('click', function (e) {
        var node = e.target;
        while (node && node !== transferList && !node.getAttribute('data-act')) { node = node.parentNode; }
        if (!node || node === transferList) { return; }
        var act = node.getAttribute('data-act');
        var rid = node.getAttribute('data-rid');
        if (act === 'copy') { onCopyTransfer(rid); }
        else if (act === 'done') { onMarkTransfer(rid, true); }
        else if (act === 'undo') { onMarkTransfer(rid, false); }
      });
    }
    setupChartAndFilter();
    setupUpdateEntry();
    setupReminder();
    setupPlan();
    setupLedger();
    setupQuickLedger();
    reloadLedger();

    if (!storageAvailable()) {
      renderStrip({}, {}, {});
      renderChart();
      storageBlocked();
      return;
    }
    reload();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
