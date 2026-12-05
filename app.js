/* 小四门刷题 · 单页应用 */
(function () {
  'use strict';

  var QB = window.QB || {};
  var QS = QB.qs || [], UNITS = QB.units || [], SUBS = QB.subjects || [], KPS = QB.kps || [], TPL = QB.tpl || [];
  var SUBJ = {}; SUBS.forEach(function (s) { SUBJ[s.k] = s; });
  var byId = {}; QS.forEach(function (q) { q._u = UNITS[q.u]; byId[q.i] = q; });
  var BY_U = {}; QS.forEach(function (q) { (BY_U[q.u] = BY_U[q.u] || []).push(q); });
  var DAY = 86400000;
  var APP_VER = 'v13';
  var APP_TIME = '2026-12-05 09:08:53';
  var CACHE_NAME = 'xsm-' + APP_VER;
  var KEY = 'xsm.v1';
  var GRADE_CN = { 7: '七', 8: '八', 9: '九' };

  /* ---------------- 状态 ---------------- */
  var DEF = {
    rec: {}, fav: {}, flag: {}, rc: {}, days: {}, time: {}, exams: [],
    set: {
      theme: 'auto', fs: 16, goal: 30,
      subj: '', book: '', unit: 0, mode: 'seq', pos: {},
      rKind: 'tpl', rSubj: '', rBook: '', rOnly: 0, rPos: {},
      eSubj: '', eBook: '', ePreset: 'q20',
      wSubj: '', wTab: 'wrong', wState: 'all', fSubj: '', rq: {}
    }
  };
  var ST = JSON.parse(JSON.stringify(DEF));
  try {
    var raw = localStorage.getItem(KEY);
    if (raw) {
      var o = JSON.parse(raw);
      ['rec', 'fav', 'flag', 'rc', 'days', 'time', 'exams'].forEach(function (k) { if (o[k]) ST[k] = o[k]; });
      if (o.set) Object.keys(DEF.set).forEach(function (k) { if (o.set[k] !== undefined) ST.set[k] = o.set[k]; });
    }
  } catch (e) { }
  if (!ST.set.pos || typeof ST.set.pos !== 'object') ST.set.pos = {};
  if (!ST.set.rPos || typeof ST.set.rPos !== 'object') ST.set.rPos = {};
  if (!ST.set.rq || typeof ST.set.rq !== 'object') ST.set.rq = {};

  var saveTimer = null;
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveNow, 120);
  }
  function saveNow() {
    try { localStorage.setItem(KEY, JSON.stringify(ST)); }
    catch (e) { toast('存储空间不足，请先导出进度'); }
  }
  window.addEventListener('pagehide', saveNow);
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') saveNow(); });

  /* ---------------- 工具 ---------------- */
  function $(s) { return document.querySelector(s); }
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function esc(s) { return (s || '').replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function dkey(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function today() { return dkey(new Date()); }
  function dayRec(key) { var k = key || today(); if (!ST.days[k]) ST.days[k] = { n: 0, r: 0 }; return ST.days[k]; }
  function recOf(id) { if (!ST.rec[id]) ST.rec[id] = { r: 0, w: 0, st: 0, last: 0, due: 0 }; return ST.rec[id]; }
  function bookOf(u) { return GRADE_CN[u.g] + u.h; }
  function bookKey(b) {
    var g = { '七': 7, '八': 8, '九': 9 }[b.charAt(0)] || 9;
    return g * 10 + (b.charAt(1) === '下' ? 1 : 0);
  }
  function subjName(k) { return SUBJ[k] ? SUBJ[k].n : k; }
  function subjColor(k) { return 'var(--' + k + ')'; }
  function fmtSec(s) { s = Math.max(0, Math.round(s)); var m = Math.floor(s / 60), h = Math.floor(m / 60); if (h) return h + ' 小时 ' + (m % 60) + ' 分'; return m + ' 分钟'; }
  function fmtClock(s) { s = Math.max(0, Math.round(s)); return pad(Math.floor(s / 60)) + ':' + pad(s % 60); }
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function sum(a) { var s = 0; for (var i = 0; i < a.length; i++) s += a[i]; return s; }

  var toastT;
  function toast(msg) {
    var t = $('#toast'); t.textContent = msg; t.classList.add('on');
    clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove('on'); }, 1900);
  }

  /* ---------------- 主题 ---------------- */
  function applyTheme() {
    var m = ST.set.theme, dark = m === 'dark' || (m === 'auto' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
    var FS_STEPS = [15, 16, 19, 22], fs = +ST.set.fs || 16;
    if (FS_STEPS.indexOf(fs) < 0) {
      fs = FS_STEPS.reduce(function (a, b) { return Math.abs(b - fs) < Math.abs(a - fs) ? b : a; }, 16);
      ST.set.fs = fs;
    }
    document.documentElement.style.setProperty('--fs', fs + 'px');
    var meta = document.querySelector('meta[name=theme-color]');
    if (meta) meta.setAttribute('content', dark ? '#121619' : '#2E5A6B');
  }

  /* ---------------- 视图 ---------------- */
  var TITLES = { practice: '小四门刷题', quiz: '答题', recite: '背诵', wrong: '错题 · 收藏', exam: '模拟考试', examrun: '考试中', result: '结果', me: '我的', search: '搜索题库' };
  var TRACKED = { quiz: 1, recite: 1, examrun: 1 };
  var ROOTS = { practice: 1, recite: 1, wrong: 1, exam: 1, me: 1 };
  var CUR = 'practice', RET = 'practice', PUSHED = false;

  function showView(name, tab) {
    if (name !== CUR) {
      if (!ROOTS[name] && !PUSHED) {
        if (ROOTS[CUR]) RET = CUR;
        try { history.pushState({ xsm: name }, ''); PUSHED = true; } catch (e) { }
      } else if (!ROOTS[CUR] && ROOTS[name] && PUSHED) {
        // 从答题/搜索等页面直接点底部 tab 离开，把多压的历史条目收回
        PUSHED = false;
        try { history.back(); } catch (e) { }
      }
      CUR = name;
    }
    document.querySelectorAll('.view').forEach(function (v) { v.classList.remove('on'); });
    var v = document.getElementById('v-' + name);
    if (v) v.classList.add('on');
    document.querySelectorAll('nav button').forEach(function (b) { b.classList.toggle('on', b.dataset.tab === (tab || name)); });
    $('#hTitle').textContent = TITLES[name] || '小四门刷题';
    var hb = $('#hBack');
    if (hb) hb.classList.toggle('hide', !!ROOTS[name]);
    TIME.on = !!TRACKED[name];
    if (!TIME.on) { TIME.sec = 0; TIME.paused = false; }
    if (name !== 'quiz') $('#hBadge').textContent = '';
    window.scrollTo(0, 0);
  }

  /* 从非根视图回到它所属的 tab 根视图 */
  function backToRoot() {
    var v = CUR;
    if (v === 'quiz') { exitQuiz(); return; }
    if (v === 'examrun') {
      if (!E) { showView('exam', 'exam'); renderExam(); return; }
      if (!confirm('结束考试并交卷？')) return;
      submitExam(true);
      return;
    }
    var target = (RET && ROOTS[RET]) ? RET : 'practice';
    showView(target, target);
    if (target === 'practice') renderFilters();
    else if (target === 'recite') renderRecite();
    else if (target === 'wrong') renderWrong();
    else if (target === 'exam') renderExam();
    else if (target === 'me') renderMe();
  }

  window.addEventListener('popstate', function () {
    if (!PUSHED) return;          // 已经在根视图，交给浏览器自己处理
    PUSHED = false;
    backToRoot();
  });

  /* ---------------- 智能计时 ---------------- */
  var TIME = { on: false, last: 0, sec: 0, paused: false };
  var IDLE_MS = 90000;

  function touch() {
    TIME.last = Date.now();
    if (TIME.paused) { TIME.paused = false; }
  }
  ['pointerdown', 'keydown', 'touchstart', 'wheel'].forEach(function (ev) {
    document.addEventListener(ev, touch, { passive: true, capture: true });
  });
  document.addEventListener('scroll', touch, { passive: true, capture: true });

  setInterval(function () {
    if (!TIME.on) return;
    if (document.visibilityState !== 'visible') { TIME.paused = true; return; }
    if (Date.now() - TIME.last > IDLE_MS) { TIME.paused = true; return; }
    var k = today();
    TIME.sec++;
    ST.time[k] = (ST.time[k] || 0) + 1;
    if (TIME.sec % 20 === 0) save();
    paintTimer();
  }, 1000);

  function paintTimer() {
    var txt = (TIME.paused ? '⏸ ' : '') + fmtClock(TIME.sec);
    document.querySelectorAll('[data-sess]').forEach(function (n) { n.textContent = txt; });
  }

  /* ---------------- 筛选 ---------------- */
  function unitsOf(subj, book) {
    return UNITS.filter(function (u) { return (!subj || u.s === subj) && (!book || bookOf(u) === book); });
  }
  function booksOf(subj) {
    var out = [];
    UNITS.forEach(function (u) {
      if (subj && u.s !== subj) return;
      var b = bookOf(u);
      if (out.indexOf(b) < 0) out.push(b);
    });
    return out;
  }
  function pool(subj, book, unit) {
    return QS.filter(function (q) {
      var u = q._u;
      if (subj && u.s !== subj) return false;
      if (book && bookOf(u) !== book) return false;
      if (unit && u.no !== unit) return false;
      return true;
    });
  }
  function posKey() { return ST.set.subj + '|' + ST.set.book + '|' + ST.set.unit; }
  function practiced(id) { var r = ST.rec[id]; return !!(r && (r.r + r.w) > 0); }

  function chipRow(box, items, cur, onPick, cls) {
    box.innerHTML = '';
    items.forEach(function (it) {
      var b = el('button', 'chip ' + (cls || 'sm') + (it.v === cur ? ' on' : ''));
      b.innerHTML = it.html != null ? it.html : esc(it.t);
      b.onclick = function () { onPick(it.v); };
      box.appendChild(b);
    });
  }

  function renderFilters() {
    var s = ST.set;
    // 学科
    var subjItems = [{ v: '', t: '全部' }].concat(SUBS.map(function (x) {
      return { v: x.k, html: '<span class="dot" style="background:' + subjColor(x.k) + '"></span>' + esc(x.n) };
    }));
    chipRow($('#fSubj'), subjItems, s.subj, function (v) {
      s.subj = v; s.book = ''; s.unit = 0; save(); renderFilters();
    });
    // 册次
    var books = booksOf(s.subj);
    var bookItems = [{ v: '', t: '全部' }].concat(books.map(function (b) { return { v: b, t: b }; }));
    chipRow($('#fBook'), bookItems, s.book, function (v) {
      s.book = v; s.unit = 0; save(); renderFilters();
    });
    // 单元
    if (!s.subj) {
      $('#fUnit').innerHTML = '<span class="tiny">先选学科，再选册次，就能按单元筛</span>';
    } else if (!s.book) {
      $('#fUnit').innerHTML = '<span class="tiny">选好册次后再选单元（单元编号按册次重排）</span>';
    } else {
      var us = unitsOf(s.subj, s.book);
      var unitItems = [{ v: 0, t: '全部' }].concat(us.map(function (u) { return { v: u.no, t: u.no === 99 ? u.n : u.no + '. ' + u.n }; }));
      chipRow($('#fUnit'), unitItems, s.unit, function (v) {
        s.unit = v; save(); renderFilters();
      }, 'sm unit');
    }
    // 模式
    document.querySelectorAll('#fMode .chip').forEach(function (b) {
      b.classList.toggle('on', b.dataset.mode === s.mode);
      b.onclick = function () { s.mode = b.dataset.mode; save(); renderFilters(); };
    });

    var p = pool(s.subj, s.book, s.unit);
    var info = '当前范围 ' + p.length + ' 题';
    if (s.mode === 'seq') {
      var last = s.pos[posKey()];
      var at = last ? p.map(function (q) { return q.i; }).indexOf(last) : -1;
      if (at >= 0) info += ' · 上次刷到第 ' + (at + 1) + ' 题';
    } else {
      info += ' · 没做过 ' + p.filter(function (q) { return !practiced(q.i); }).length + ' 题，随机先出新题';
    }
    $('#poolInfo').textContent = info;
    renderContinueCard(p);
    renderTodayCard();
  }

  function scopeLabel() {
    var s = ST.set, parts = [];
    parts.push(s.subj ? subjName(s.subj) : '四科');
    if (s.book) parts.push(s.book);
    if (s.unit) {
      var u = UNITS.filter(function (x) { return x.s === s.subj && bookOf(x) === s.book && x.no === s.unit; })[0];
      if (u) parts.push('第' + u.no + '单元');
    }
    return parts.join(' · ');
  }

  function renderContinueCard(p) {
    var box = $('#continueCard'), s = ST.set;
    var ids = null, at = 0, label = '';
    if (s.mode === 'seq') {
      var last = s.pos[posKey()];
      var idx = last ? p.map(function (q) { return q.i; }).indexOf(last) : -1;
      if (idx >= 0) {
        ids = p.map(function (q) { return q.i; });
        at = idx;
        label = '第 ' + (idx + 1) + ' / ' + p.length + ' 题';
      }
    } else {
      var rq = randResume(p);
      if (rq) {
        ids = rq.ids; at = rq.at;
        label = '随机队列 第 ' + (at + 1) + ' / ' + rq.ids.length + ' 题';
      }
    }
    if (!ids) { box.classList.add('hide'); return; }
    box.classList.remove('hide');
    box.innerHTML = '<h3>上次的进度</h3>' +
      '<div class="muted" style="font-size:13.5px">' + esc(scopeLabel()) + ' · ' + label + '</div>' +
      '<div class="actions"><button class="btn" id="btnContinue">接着刷</button></div>';
    $('#btnContinue').onclick = function () { startSession(ids, scopeLabel(), at); };
  }

  function randResume(p) {
    var s = ST.set, rq = s.rq;
    if (s.mode !== 'rand' || !rq || rq.key !== posKey() || !rq.ids || !rq.ids.length) return null;
    if ((rq.at || 0) >= rq.ids.length) return null;
    return { ids: rq.ids.slice(), at: Math.max(0, rq.at || 0) };
  }

  function renderTodayCard() {
    var d = ST.days[today()] || { n: 0, r: 0 };
    var mins = Math.round((ST.time[today()] || 0) / 60);
    var due = wrongItems(true, '').length;
    var goal = ST.set.goal || 30;
    $('#todayCard').innerHTML =
      '<h3>今日</h3>' +
      '<div class="stat">' +
      '<div><div class="n">' + mins + '</div><div class="l">分钟</div></div>' +
      '<div><div class="n">' + d.n + '</div><div class="l">做题</div></div>' +
      '<div><div class="n">' + (d.n ? Math.round(d.r / d.n * 100) : 0) + '%</div><div class="l">正确率</div></div>' +
      '</div>' +
      '<p class="tiny" style="margin:10px 0 0">' +
      (mins >= goal ? '今天已达标（目标 ' + goal + ' 分钟），保持住' : '今日目标 ' + goal + ' 分钟，还差 ' + (goal - mins) + ' 分钟') +
      (due > 0 ? ' · <span style="color:var(--accent)">' + due + ' 道错题待复习</span>' : '') +
      '</p>';
  }

  /* ---------------- 答题会话 ---------------- */
  var Q = { ids: [], i: 0, sel: -1, graded: false, right: 0, done: 0, title: '', noPos: false, ans: {} };

  function paintFav() {
    var id = Q.ids[Q.i], on = !!ST.fav[id];
    var b = $('#btnFav');
    if (!b) return;
    b.innerHTML = '<span class="st">' + (on ? '★' : '☆') + '</span><span>' + (on ? '已收藏' : '收藏') + '</span>';
    b.classList.toggle('on', on);
  }
  function paintFlag() {
    var id = Q.ids[Q.i], on = !!ST.flag[id];
    var b = $('#btnFlag');
    if (!b) return;
    b.textContent = on ? '⚑' : '⚐';
    b.classList.toggle('on', on);
  }

  function startSession(ids, title, startAt, noPos) {
    if (!ids.length) { toast('这个范围还没有题目'); return; }
    var s = Math.max(0, Math.min(startAt || 0, ids.length - 1));
    Q = { ids: ids, i: s, sel: -1, graded: false, right: 0, done: 0, title: title || (ids.length + ' 题'), noPos: !!noPos, ans: {} };
    TIME.sec = 0; TIME.paused = false; touch();
    $('#hBadge').textContent = title || '';
    showView('quiz', 'practice');
    renderQ();
  }

  function renderQ() {
    var q = byId[Q.ids[Q.i]];
    if (!q) return;
    $('#qBar').style.width = ((Q.i + 1) / Q.ids.length * 100) + '%';
    $('#qIdx').textContent = Q.ids.length === 1 ? '单题练习' : (Q.i + 1) + ' / ' + Q.ids.length;
    var multi = Q.ids.length > 1;
    $('#qIdx').classList.toggle('idxTap', multi);
    if ($('#btnJumpQ')) $('#btnJumpQ').classList.toggle('hide', !multi);
    $('#qSubj').innerHTML = '<span style="color:' + subjColor(q._u.s) + '">' + esc(subjName(q._u.s)) + '</span> · ' + esc(q._u.n);
    paintFav(); paintFlag();
    $('#qStem').textContent = q.t;

    var fig = $('#qFig');
    if (q.f) { fig.innerHTML = q.f; fig.classList.remove('hide'); } else { fig.innerHTML = ''; fig.classList.add('hide'); }

    var box = $('#qOpts'); box.innerHTML = '';
    q.o.forEach(function (text, idx) {
      var b = el('button', 'opt');
      b.innerHTML = '<span class="k">' + 'ABCD'[idx] + '</span><span class="v">' + esc(text) + '</span>';
      b.onclick = function () { pick(idx); };
      box.appendChild(b);
    });
    $('#qFb').classList.add('hide');
    $('#qFb').innerHTML = '';
    var picked = Q.ans[q.i];
    Q.graded = picked !== undefined;
    Q.sel = Q.graded ? picked : -1;
    if (Q.graded) paintAnswer(q, picked);
    $('#btnNext').textContent = Q.ids.length === 1 ? '完成' : (Q.i >= Q.ids.length - 1 ? '完成' : '下一题');
    $('#btnNext').classList.toggle('lock', !Q.graded);
    $('#btnPrev').disabled = Q.i === 0;
    paintTimer();
  }

  function paintAnswer(q, idx) {
    var ok = idx === q.a;
    var opts = $('#qOpts').children;
    for (var i = 0; i < opts.length; i++) {
      opts[i].classList.remove('sel');
      if (i === q.a) opts[i].classList.add('right');
      else if (i === idx) opts[i].classList.add('wrong');
      else opts[i].classList.add('dim');
    }
    var fb = $('#qFb');
    fb.className = 'fb ' + (ok ? 'ok' : 'no');
    fb.innerHTML = '<div class="ttl">' + (ok ? '答对了' : '答错了 · 正确答案 ' + 'ABCD'[q.a]) + '</div>' +
      '<div class="ana">' + esc(q.e || '暂无解析') + '</div>' +
      (q.p && q.p.length ? '<div class="ana tiny" style="color:var(--ink3)">知识点：' + q.p.map(function (i) { return esc(KPS[i]); }).join(' / ') + '</div>' : '') +
      '<div class="ana tiny" style="color:var(--ink3);margin-top:8px">看完解析，点下面的「' + (Q.i >= Q.ids.length - 1 ? '完成' : '下一题') + '」继续</div>';
  }

  function pick(idx) {
    var q = byId[Q.ids[Q.i]];
    if (!q || Q.ans[q.i] !== undefined) return;
    var ok = idx === q.a;
    Q.ans[q.i] = idx;
    Q.graded = true; Q.sel = idx; Q.done++; if (ok) Q.right++;
    record(q, ok, Q.noPos);
    paintAnswer(q, idx);
    $('#btnNext').classList.remove('lock');
  }

  function record(q, ok, noPos) {
    var r = recOf(q.i);
    r.last = Date.now();
    if (ok) {
      r.r++; r.st++;
      if (r.w > 0) {
        if (r.st >= 2) { r.due = 0; }
        else { r.due = Date.now() + [1, 3, 7, 15][Math.min(r.st - 1, 3)] * DAY; }
      }
    } else {
      r.w++; r.st = 0;
      r.due = Date.now() + DAY;
    }
    var d = dayRec(); d.n++; if (ok) d.r++;
    // 记位置：顺序模式记「下一题」，随机模式记整个队列
    if (!noPos) {
      if (ST.set.mode === 'seq') {
        var nx = Q.ids[Q.i + 1];
        ST.set.pos[posKey()] = nx || q.i;
      } else {
        ST.set.rq = { key: posKey(), ids: Q.ids.slice(), at: Q.i + 1 };
      }
    }
    save();
  }

  function nextQ() {
    var id = Q.ids[Q.i];
    if (Q.ans[id] === undefined) { toast('先选一个答案，再点下一题'); return; }
    if (Q.i >= Q.ids.length - 1) { finishSession(true); return; }
    Q.i++; Q.sel = -1; Q.graded = false;
    renderQ(); window.scrollTo(0, 0);
  }
  function prevQ() {
    if (Q.i === 0) return;
    Q.i--; Q.sel = -1; Q.graded = false;
    renderQ(); window.scrollTo(0, 0);
  }

  function exitQuiz() {
    if (!Q.ids.length) { showView('practice', 'practice'); renderFilters(); return; }
    if (Q.done === 0) { showView('practice', 'practice'); renderFilters(); return; }
    finishSession(false);
  }

  function finishSession(complete) {
    var total = Q.done, right = Q.right;
    var sec = TIME.sec;
    if (complete && !Q.noPos) {
      if (ST.set.mode === 'seq') delete ST.set.pos[posKey()];
      else delete ST.set.rq;
      save();
    }
    showView('result', 'practice');
    $('#hTitle').textContent = '本轮结果';
    $('#resCard').innerHTML =
      '<h3>' + esc(Q.title || '') + '</h3>' +
      '<div class="stat">' +
      '<div><div class="n">' + total + '</div><div class="l">做了</div></div>' +
      '<div><div class="n">' + (total ? Math.round(right / total * 100) : 0) + '%</div><div class="l">正确率</div></div>' +
      '<div><div class="n">' + fmtClock(sec) + '</div><div class="l">用时</div></div>' +
      '</div>' +
      '<p class="tiny" style="margin:12px 0 0">答错的题已经进错题本，明天会提醒你复习。</p>';
    $('#btnResList').classList.add('hide');
    $('#resList').innerHTML = '<div class="actions"><button class="btn" id="btnBackP">回到刷题</button></div>';
    $('#btnBackP').onclick = function () { showView('practice', 'practice'); renderFilters(); };
    renderFilters();
  }

  /* ---------------- 错题本 · 收藏夹 ---------------- */
  /* 错题列表：不再自动剔除「已攻克」，只有在错题本里点「移出」才会消失
     page: 'all' 全部（含已攻克）| 'due' 待复习（未攻克）| 'fixed' 已攻克 */
  function wrongItems(dueOnly, subj, page) {
    var out = [], now = Date.now();
    page = page || 'all';
    QS.forEach(function (q) {
      var r = ST.rec[q.i];
      if (!r || !r.w) return;
      if (subj && q._u.s !== subj) return;
      var fixed = r.st >= 2;
      if (dueOnly && fixed) return;
      if (page === 'fixed' && !fixed) return;
      if (page === 'due' && fixed) return;
      if (dueOnly && (r.due || 0) > now) return;
      out.push({ q: q, r: r, fixed: fixed });
    });
    out.sort(function (a, b) {
      if (a.fixed !== b.fixed) return a.fixed ? 1 : -1;   // 已攻克的沉到后面
      return (a.r.due || 0) - (b.r.due || 0);
    });
    return out;
  }

  // 手工移出错题本：只清掉「错题」标记，答题记录留着；以后再答错会自动回来
  function removeWrong(id) {
    var r = ST.rec[id];
    if (r) { r.w = 0; r.st = 0; r.due = 0; }
    save();
    renderWrong();
    toast('已移出错题本');
  }

  var W = { show: 40 }, F = { show: 40 };

  function favIds(subj) {
    var out = [];
    QS.forEach(function (q) {
      if (!ST.fav[q.i]) return;
      if (subj && q._u.s !== subj) return;
      out.push(q.i);
    });
    return out;
  }

  function renderWrong() {
    var s = ST.set;
    var favN = Object.keys(ST.fav).length;
    chipRow($('#wTabs'), [{ v: 'wrong', t: '错题本' }, { v: 'fav', t: '收藏夹' + (favN ? ' · ' + favN : '') }], s.wTab,
      function (v) { s.wTab = v; save(); renderWrong(); });
    $('#wPanel').classList.toggle('hide', s.wTab !== 'wrong');
    $('#favPanel').classList.toggle('hide', s.wTab !== 'fav');
    if (s.wTab === 'fav') { renderFav(); return; }

    var all = wrongItems(false, s.wSubj, 'all');
    var due = wrongItems(true, s.wSubj, 'all');
    var fixed = all.filter(function (x) { return x.fixed; }).length;
    $('#wTotal').textContent = all.length;
    $('#wDue').textContent = due.length;
    $('#wFixed').textContent = fixed;

    var st = s.wState || 'all';
    chipRow($('#wState'), [{ v: 'all', t: '全部' }, { v: 'due', t: '待复习' }, { v: 'fixed', t: '已攻克' }], st,
      function (v) { s.wState = v; W.show = 40; save(); renderWrong(); });

    var items = [{ v: '', t: '全部' }].concat(SUBS.map(function (x) { return { v: x.k, t: x.n }; }));
    chipRow($('#wFilter'), items, ST.set.wSubj, function (v) { ST.set.wSubj = v; W.show = 40; save(); renderWrong(); });

    var list = $('#wList'); list.innerHTML = '';
    if (!all.length) { list.innerHTML = '<div class="empty">还没有错题，去刷题吧</div>'; return; }
    var view = wrongItems(false, s.wSubj, st);
    if (!view.length) {
      list.innerHTML = '<div class="empty">' + (st === 'fixed' ? '还没有已攻克的题，连对两次会标成已攻克' : '没有待复习的错题，都攻克了') + '</div>';
      return;
    }
    var shown = Math.min(view.length, W.show);
    view.slice(0, shown).forEach(function (x, idx) {
      var it = el('div', 'item');
      var overdue = !x.fixed && (x.r.due || 0) <= Date.now();
      it.innerHTML = '<div class="no">' + (idx + 1) + '</div>' +
        '<div class="txt">' + esc(x.q.t.slice(0, 46) + (x.q.t.length > 46 ? '…' : '')) +
        '<div class="tiny" style="margin-top:3px;color:' + (overdue ? 'var(--accent)' : 'var(--ink3)') + '">' +
        esc(subjName(x.q._u.s)) + ' · ' + esc(x.q._u.n.slice(0, 12)) + ' · 错 ' + x.r.w + ' 次' + (overdue ? ' · 该复习了' : '') +
        '</div></div>' +
        '<div class="ops">' +
        (x.fixed ? '<span class="ok-tag">已攻克</span>' : '') +
        '<button class="mini rd">重做</button><button class="mini del">移出</button></div>';
      var delBtn = it.querySelector('.del');
      delBtn.onclick = function (ev) {
        ev.stopPropagation();
        if (!delBtn.getAttribute('data-confirm')) {
          delBtn.setAttribute('data-confirm', '1');
          delBtn.textContent = '再点确认';
          delBtn.classList.add('warn');
          setTimeout(function () {
            if (delBtn.getAttribute('data-confirm') && delBtn.parentNode) {
              delBtn.removeAttribute('data-confirm');
              delBtn.textContent = '移出';
              delBtn.classList.remove('warn');
            }
          }, 3000);
          return;
        }
        removeWrong(x.q.i);
      };
      it.onclick = function () { startSession([x.q.i], '错题重做', 0, true); };
      list.appendChild(it);
    });
    if (view.length > shown) {
      list.insertAdjacentHTML('beforeend',
        '<div style="margin-top:12px"><button class="btn soft" id="wMore">还有 ' + (view.length - shown) + ' 条，加载更多</button>' +
        '<div class="tiny" style="text-align:center;margin-top:6px">共 ' + view.length + ' 条，已显示 ' + shown + ' 条</div></div>');
      $('#wMore').onclick = function () { W.show += 40; renderWrong(); };
    }
  }

  function renderFav() {
    var s = ST.set;
    var ids = favIds(s.fSubj), all = favIds('');
    var done = 0, master = 0;
    ids.forEach(function (id) {
      var r = ST.rec[id];
      if (r && (r.r + r.w) > 0) done++;
      if (r && r.st >= 2) master++;
    });
    $('#fTotal').textContent = all.length;
    $('#fDone').textContent = done;
    $('#fMaster').textContent = master;

    var items = [{ v: '', t: '全部' }].concat(SUBS.map(function (x) { return { v: x.k, t: x.n }; }));
    chipRow($('#fFilter'), items, s.fSubj, function (v) { s.fSubj = v; F.show = 40; save(); renderFav(); });

    var list = $('#fList'); list.innerHTML = '';
    if (!ids.length) {
      list.innerHTML = '<div class="empty">' + (all.length ? '这一科还没有收藏的题' : '还没有收藏。答题时点右上角「☆ 收藏」，题就收到这里') + '</div>';
      return;
    }
    var shown = Math.min(ids.length, F.show);
    ids.slice(0, shown).forEach(function (id, idx) {
      var q = byId[id], r = ST.rec[id] || {};
      var it = el('div', 'item');
      it.innerHTML = '<div class="no">' + (idx + 1) + '</div>' +
        '<div class="txt">' + esc(q.t.slice(0, 46) + (q.t.length > 46 ? '…' : '')) +
        '<div class="tiny" style="margin-top:3px">' + esc(subjName(q._u.s)) + ' · ' + esc(q._u.n.slice(0, 12)) +
        (r.st >= 2 ? ' · <span style="color:var(--ok)">已掌握</span>' : (r.w ? ' · <span style="color:var(--bad)">做错过</span>' : '')) +
        '</div></div><div class="go">做 ›</div>';
      it.onclick = function () { startSession([id], '收藏题', 0, true); };
      list.appendChild(it);
    });
    if (ids.length > shown) {
      list.insertAdjacentHTML('beforeend',
        '<div style="margin-top:12px"><button class="btn soft" id="fMore">还有 ' + (ids.length - shown) + ' 条，加载更多</button>' +
        '<div class="tiny" style="text-align:center;margin-top:6px">共 ' + ids.length + ' 条，已显示 ' + shown + ' 条</div></div>');
      $('#fMore').onclick = function () { F.show += 40; renderFav(); };
    }
  }

  /* ---------------- 背诵 ---------------- */
  var R = { cards: [], i: 0, shown: false, title: '', open: {} };

  function tplBook(t) { return GRADE_CN[t.g] + t.h; }

  function renderRecite() {
    var s = ST.set;
    document.querySelectorAll('#rKind .chip').forEach(function (b) {
      b.classList.toggle('on', b.dataset.kind === s.rKind);
      b.onclick = function () { s.rKind = b.dataset.kind; s.rSubj = ''; s.rBook = ''; save(); renderRecite(); };
    });

    var subs = s.rKind === 'tpl'
      ? SUBS.filter(function (x) { return TPL.some(function (t) { return t.s === x.k; }); })
      : SUBS;
    if (s.rSubj && !subs.some(function (x) { return x.k === s.rSubj; })) { s.rSubj = ''; s.rBook = ''; }

    var subjItems = [{ v: '', t: '全部' }].concat(subs.map(function (x) {
      return { v: x.k, html: '<span class="dot" style="background:' + subjColor(x.k) + '"></span>' + esc(x.n) };
    }));
    chipRow($('#rSubj'), subjItems, s.rSubj, function (v) { s.rSubj = v; s.rBook = ''; save(); renderRecite(); });

    var books;
    if (s.rKind === 'tpl') {
      books = [];
      TPL.forEach(function (t) { if ((!s.rSubj || t.s === s.rSubj)) { var b = tplBook(t); if (books.indexOf(b) < 0) books.push(b); } });
    } else {
      books = booksOf(s.rSubj);
    }
    books.sort(function (a, b) { return bookKey(a) - bookKey(b); });
    var bookItems = [{ v: '', t: '全部' }].concat(books.map(function (b) { return { v: b, t: b }; }));
    chipRow($('#rBook'), bookItems, s.rBook, function (v) { s.rBook = v; save(); renderRecite(); });

    var optItems = [{ v: 0, t: '全部卡片' }, { v: 1, t: '只背不熟的' }];
    chipRow($('#rOpt'), optItems, s.rOnly, function (v) { s.rOnly = v; save(); renderRecite(); });

    var cards = buildCards();
    var txt = cards.length
      ? '共 ' + cards.length + ' 张卡' + (s.rKind === 'tpl' ? '（模板库目前收录七年级上册历史与道法）' : '')
      : '这个范围还没有卡片，换个范围试试';
    var last = ST.set.rPos[rKey()];
    var at = last ? cards.map(function (c) { return c.id; }).indexOf(last) : -1;
    if (at > 0) txt += ' · 上次背到第 ' + (at + 1) + ' 张';
    $('#rInfo').textContent = txt;
  }

  function buildCards() {
    var s = ST.set;
    if (s.rKind === 'tpl') {
      var arr = TPL.filter(function (t) {
        if (s.rSubj && t.s !== s.rSubj) return false;
        if (s.rBook && tplBook(t) !== s.rBook) return false;
        if (s.rOnly) { var rc = ST.rc['tpl:' + t.i]; if (!rc || !rc.no) return false; }
        return true;
      });
      return arr.map(function (t) { return { kind: 'tpl', id: 'tpl:' + t.i, t: t }; });
    }
    // 知识点卡
    var map = {};
    QS.forEach(function (q) {
      var u = q._u;
      if (s.rSubj && u.s !== s.rSubj) return;
      if (s.rBook && bookOf(u) !== s.rBook) return;
      (q.p || []).forEach(function (pid) {
        if (!map[pid]) map[pid] = { kind: 'kp', id: 'kp:' + pid, pid: pid, qs: [] };
        map[pid].qs.push(q);
      });
    });
    var out = Object.keys(map).map(function (k) { return map[k]; });
    if (s.rOnly) out = out.filter(function (c) { var rc = ST.rc[c.id]; return rc && rc.no; });
    out.sort(function (a, b) { return KPS[a.pid].localeCompare(KPS[b.pid], 'zh'); });
    return out;
  }

  function rKey() {
    var s = ST.set;
    return [s.rKind, s.rSubj, s.rBook, s.rOnly].join('|');
  }

  function startRecite() {
    R.cards = buildCards();
    if (!R.cards.length) { toast('这个范围还没有卡片'); return; }
    var last = ST.set.rPos[rKey()];
    var at = last ? R.cards.map(function (c) { return c.id; }).indexOf(last) : -1;
    R.i = at > 0 ? at : 0;
    R.shown = false;
    R.open = {};
    TIME.sec = 0; TIME.paused = false; touch();
    $('#reciteArea').classList.remove('hide');
    showView('recite', 'recite');
    renderFlash();
    if (at > 0) toast('接着上次，第 ' + (at + 1) + ' 张');
    setTimeout(function () {
      var n = $('#reciteArea');
      window.scrollTo(0, Math.max(0, n.offsetTop - 46));
    }, 30);
  }

  function renderFlash() {
    var c = R.cards[R.i], box = $('#flashCard'), act = $('#rActions');
    $('#rBar').style.width = ((R.i + 1) / R.cards.length * 100) + '%';
    if (!c) { box.innerHTML = '<div class="empty">这一轮背完了</div>'; act.innerHTML = ''; return; }
    var head = '';
    if (c.kind === 'tpl') {
      var t = c.t;
      head = '<div class="ftop">' +
        '<span class="tag" style="background:var(--bg);color:var(--ink2);font-size:11.5px;padding:3px 8px;border-radius:6px">' + esc(subjName(t.s)) + ' · ' + esc(tplBook(t)) + '</span>' +
        '<span class="tag type" style="background:var(--bg);color:var(--accent);font-size:11.5px;padding:3px 8px;border-radius:6px">' + esc(t.ty) + ' · ' + t.f + '考</span>' +
        '<span class="timer" data-sess style="margin-left:auto;font-size:12px">00:00</span>' +
        '</div>' + '<div class="fq">' + esc(t.q) + '</div>' +
        '<div class="tiny" style="margin-top:6px">' + esc(t.pt) + ' · 模板 ' + t.no + '</div>';
      if (R.shown) head += tplAnswer(t);
    } else {
      var qs = c.qs;
      head = '<div class="ftop">' +
        '<span class="tag" style="background:var(--bg);color:' + subjColor(qs[0]._u.s) + ';font-size:11.5px;padding:3px 8px;border-radius:6px">' + esc(subjName(qs[0]._u.s)) + ' · ' + esc(bookOf(qs[0]._u)) + '</span>' +
        '<span class="timer" data-sess style="margin-left:auto;font-size:12px">00:00</span>' +
        '</div>' +
        '<div class="fq">' + esc(KPS[c.pid]) + '</div>' +
        '<div class="tiny" style="margin-top:6px">' + esc(qs[0]._u.n) + ' · 本节 ' + qs.length + ' 道题，先自己想，再点「显示答案」</div>';
      head += kpAnswer(c);
    }
    box.innerHTML = head;
    box.querySelectorAll('[data-qa]').forEach(function (b) {
      b.onclick = function () {
        var cc = R.cards[R.i], i = +b.dataset.qa, qq = cc.qs[i];
        R.open[i] = 1;
        var ans = el('div', 'a', '<span class="lb">答</span>' + esc(qq.o[qq.a]));
        b.parentNode.parentNode.replaceChild(ans, b.parentNode);
      };
    });

    var isKp = c.kind === 'kp';
    act.innerHTML = (isKp || R.shown)
      ? '<button class="btn soft" id="rNo">没记住</button><button class="btn" id="rOk">记住了</button>'
      : '<button class="btn" id="rShow">看答案</button>';
    if (isKp || R.shown) {
      $('#rNo').onclick = function () { markCard(false); };
      $('#rOk').onclick = function () { markCard(true); };
    } else {
      $('#rShow').onclick = function () { R.shown = true; renderFlash(); };
    }
    paintTimer();
  }

  function tplAnswer(t) {
    var h = '<div class="ans">';
    (t.a || []).forEach(function (b) {
      if (b.type === 'table') {
        h += '<table><thead><tr>' + (b.head || []).map(function (x) { return '<th>' + esc(x) + '</th>'; }).join('') + '</tr></thead><tbody>' +
          (b.rows || []).map(function (r) { return '<tr>' + r.map(function (x) { return '<td>' + esc(x) + '</td>'; }).join('') + '</tr>'; }).join('') +
          '</tbody></table>';
      } else {
        h += '<div class="blk">' + (b.label ? '<b>' + esc(b.label) + '</b>' : '') + esc(b.text || '') + '</div>';
      }
    });
    if (t.fo) h += '<div class="klabel">答题公式</div><div class="kbox">' + esc(t.fo) + '</div>';
    if (t.mn) h += '<div class="klabel">一句话速记</div><div class="kbox mn">' + esc(t.mn) + '</div>';
    if (t.ti) h += '<div class="klabel">提示</div><div class="kbox">' + esc(t.ti) + '</div>';
    return h + '</div>';
  }

  function kpAnswer(c) {
    var h = '<div class="ans">';
    c.qs.forEach(function (q, i) {
      h += '<div class="qa"><div class="q"><span class="lb">问</span>' + esc(q.t) + '</div>';
      if (R.open[i]) {
        h += '<div class="a"><span class="lb">答</span>' + esc(q.o[q.a]) + '</div>';
      } else {
        h += '<div style="margin-top:9px"><button class="ansbtn" data-qa="' + i + '">显示答案</button></div>';
      }
      h += '</div>';
    });
    return h + '</div>';
  }

  function markCard(ok) {
    var c = R.cards[R.i];
    var rc = ST.rc[c.id] || { ok: 0, no: 0 };
    if (ok) rc.ok++; else rc.no++;
    rc.lastOk = ok ? 1 : 0;
    rc.last = Date.now();
    ST.rc[c.id] = rc;
    save();
    R.i++; R.shown = false; R.open = {};
    ST.set.rPos[rKey()] = R.i < R.cards.length ? R.cards[R.i].id : '';
    save();
    if (R.i >= R.cards.length) {
      var box = $('#flashCard');
      box.innerHTML = '<div class="empty">这一轮背完了<br><span class="tiny">' + R.cards.length + ' 张卡 · 用时 ' + fmtClock(TIME.sec) + '</span></div>';
      $('#rActions').innerHTML = '<button class="btn" id="rAgain">再背一轮</button>';
      $('#rAgain').onclick = function () {
        ST.set.rPos[rKey()] = ''; save();
        startRecite();
      };
      $('#rBar').style.width = '100%';
      return;
    }
    renderFlash();
    window.scrollTo(0, 0);
  }

  /* ---------------- 考试 ---------------- */
  var PRESETS = [
    { k: 'q20', n: 20, min: 10, t: '20题 · 10分钟' },
    { k: 'q50', n: 50, min: 25, t: '50题 · 25分钟' },
    { k: 'q100', n: 100, min: 40, t: '100题 · 40分钟' }
  ];
  var E = null, eTick = null;

  function presetOf(k) {
    for (var i = 0; i < PRESETS.length; i++) if (PRESETS[i].k === k) return PRESETS[i];
    return PRESETS[0];
  }

  function examPool() {
    var s = ST.set;
    return QS.filter(function (q) {
      var u = q._u;
      if (s.eSubj && u.s !== s.eSubj) return false;
      if (s.eBook && bookOf(u) !== s.eBook) return false;
      return true;
    });
  }

  function renderExam() {
    var s = ST.set;
    var subjItems = [{ v: '', t: '四科混合' }].concat(SUBS.map(function (x) { return { v: x.k, t: x.n }; }));
    chipRow($('#eSubj'), subjItems, s.eSubj, function (v) { s.eSubj = v; s.eBook = ''; save(); renderExam(); });
    var books = booksOf(s.eSubj);
    var bookItems = [{ v: '', t: '全部册次' }].concat(books.map(function (b) { return { v: b, t: b }; }));
    chipRow($('#eRange'), bookItems, s.eBook, function (v) { s.eBook = v; save(); renderExam(); });
    chipRow($('#ePreset'), PRESETS.map(function (p) { return { v: p.k, t: p.t }; }), s.ePreset, function (v) { s.ePreset = v; save(); renderExam(); });

    var p = examPool();
    var cfg = presetOf(s.ePreset);
    $('#eInfo').textContent = '题库范围 ' + p.length + ' 题，本场出 ' + Math.min(cfg.n, p.length) + ' 题，限时 ' + cfg.min + ' 分钟';

    var hist = ST.exams.slice(-8).reverse();
    $('#examHistory').innerHTML = '<h3>历史成绩</h3>' + (hist.length
      ? hist.map(function (e) {
        return '<div class="item"><div class="txt">' + esc(e.label) + '<div class="tiny">' + esc(e.date) + ' · 用时 ' + fmtClock(e.used) + '</div></div>' +
          '<div class="go" style="font-weight:700;color:' + (e.score >= 80 ? 'var(--ok)' : e.score >= 60 ? 'var(--accent)' : 'var(--bad)') + '">' + e.score + '</div></div>';
      }).join('')
      : '<div class="empty">还没有考过</div>');
  }

  function buildExamIds(poolQs, n) {
    // 按单元轮转取题，保证覆盖面
    var byUnit = {};
    poolQs.forEach(function (q) { (byUnit[q.u] = byUnit[q.u] || []).push(q.i); });
    var keys = shuffle(Object.keys(byUnit));
    keys.forEach(function (k) { shuffle(byUnit[k]); });
    var out = [], round = 0;
    while (out.length < n) {
      var added = false;
      for (var i = 0; i < keys.length && out.length < n; i++) {
        var arr = byUnit[keys[i]];
        if (arr[round]) { out.push(arr[round]); added = true; }
      }
      if (!added) break;
      round++;
    }
    return shuffle(out);
  }

  function startExam() {
    var s = ST.set;
    var p = examPool();
    var cfg = presetOf(s.ePreset);
    if (!p.length) { toast('这个范围还没有题目'); return; }
    var n = Math.min(cfg.n, p.length);
    var label = (s.eSubj ? subjName(s.eSubj) : '四科') + (s.eBook ? ' · ' + s.eBook : '');
    E = { ids: buildExamIds(p, n), i: 0, ans: {}, endAt: Date.now() + cfg.min * 60000, started: Date.now(), min: cfg.min, label: label };
    TIME.sec = 0; TIME.paused = false; touch();
    $('#hBadge').textContent = label;
    showView('examrun', 'exam');
    renderExamQ();
    clearInterval(eTick);
    eTick = setInterval(function () {
      if (!E) return;
      var left = Math.round((E.endAt - Date.now()) / 1000);
      if (left <= 0) { clearInterval(eTick); toast('时间到，自动交卷'); submitExam(true); return; }
      $('#eTimer').textContent = '剩 ' + fmtClock(left);
    }, 500);
    $('#eTimer').textContent = '剩 ' + fmtClock(cfg.min * 60);
  }

  function renderExamQ() {
    var q = byId[E.ids[E.i]];
    $('#eBar').style.width = ((E.i + 1) / E.ids.length * 100) + '%';
    $('#eIdx').textContent = (E.i + 1) + ' / ' + E.ids.length;
    $('#eSubjTag').innerHTML = '<span style="color:' + subjColor(q._u.s) + '">' + esc(subjName(q._u.s)) + '</span>';
    $('#eStem').textContent = q.t;
    var fig = $('#eFig');
    if (q.f) { fig.innerHTML = q.f; fig.classList.remove('hide'); } else { fig.innerHTML = ''; fig.classList.add('hide'); }
    var box = $('#eOpts'); box.innerHTML = '';
    q.o.forEach(function (text, idx) {
      var b = el('button', 'opt' + (E.ans[q.i] === idx ? ' sel' : ''));
      b.innerHTML = '<span class="k">' + 'ABCD'[idx] + '</span><span class="v">' + esc(text) + '</span>';
      b.onclick = function () {
        E.ans[q.i] = idx;
        Array.prototype.forEach.call(box.children, function (c, j) { c.classList.toggle('sel', j === idx); });
      };
      box.appendChild(b);
    });
    $('#eNext').textContent = E.i >= E.ids.length - 1 ? '最后一题' : '下一题';
    $('#ePrev').disabled = E.i === 0;
    window.scrollTo(0, 0);
  }

  function openSheet() {
    var answered = Object.keys(E.ans).length;
    var html = '<h3 style="margin:0 0 12px;font-size:15px">答题卡 · 已答 ' + answered + '/' + E.ids.length + '</h3><div class="sheet">';
    E.ids.forEach(function (id, idx) {
      html += '<b data-i="' + idx + '" class="' + (E.ans[id] !== undefined ? 'done' : '') + (idx === E.i ? ' cur' : '') + '">' + (idx + 1) + '</b>';
    });
    html += '</div>';
    $('#sheetBox').innerHTML = html;
    $('#sheetBox').classList.add('on');
    $('#mask').classList.add('on');
    $('#sheetBox').querySelectorAll('b').forEach(function (b) {
      b.onclick = function () { E.i = +b.dataset.i; closeSheet(); renderExamQ(); };
    });
  }
  function closeSheet() { $('#sheetBox').classList.remove('on'); $('#mask').classList.remove('on'); }

  /* 通用题号跳转面板：刷题与背诵共用，每段 10 个 */
  var JUMP_PER = 10;
  function openJump(cfg) {
    var total = cfg.total, per = JUMP_PER;
    var segs = Math.max(1, Math.ceil(total / per));
    var curSeg = Math.min(segs - 1, Math.floor(cfg.cur / per));
    var html = '<div class="jbar"><h3>' + esc(cfg.title) + '</h3>' +
      '<button class="mini" id="jClose" style="margin-left:auto">关闭</button></div>' +
      '<div class="jstat">' + esc(cfg.stat || '') + '</div>';
    if (total > per) {
      html += '<div class="jrow"><button class="jseg" id="jPrevSeg" aria-label="上一段">‹</button><div class="jsegs" id="jSegs">';
      for (var s = 0; s < segs; s++) {
        var a = s * per + 1, b = Math.min(total, (s + 1) * per);
        html += '<button class="jseg' + (s === curSeg ? ' on' : '') + '" data-seg="' + s + '">' + a + '-' + b + '</button>';
      }
      html += '</div><button class="jseg" id="jNextSeg" aria-label="下一段">›</button></div>';
    }
    html += '<div class="jgrid" id="jGrid"></div>';
    $('#sheetBox').innerHTML = html;
    $('#sheetBox').classList.add('on');
    $('#mask').classList.add('on');
    $('#jClose').onclick = closeSheet;

    var shownSeg = curSeg;
    function paint(seg) {
      shownSeg = seg;
      var a0 = seg * per, b0 = Math.min(total, a0 + per), h = '';
      for (var i = a0; i < b0; i++) {
        var st = cfg.status ? (cfg.status(i) || '') : '';
        h += '<b data-i="' + i + '" class="' + st + (i === cfg.cur ? ' cur' : '') + '">' + (i + 1) +
          (cfg.flag && cfg.flag(i) ? '<i></i>' : '') + '</b>';
      }
      $('#jGrid').innerHTML = h;
      $('#jGrid').querySelectorAll('b').forEach(function (b) {
        b.onclick = function () { closeSheet(); cfg.onPick(+b.dataset.i); };
      });
      document.querySelectorAll('#jSegs .jseg').forEach(function (x) {
        x.classList.toggle('on', +x.dataset.seg === seg);
      });
    }
    paint(curSeg);
    document.querySelectorAll('#jSegs .jseg').forEach(function (x) {
      if (x.dataset.seg === undefined) return;
      x.onclick = function () { paint(+x.dataset.seg); };
    });
    var shownSeg2 = null;
    function goSeg(d) {
      var s = Math.max(0, Math.min(segs - 1, shownSeg + d));
      paint(s);
    }
    if ($('#jPrevSeg')) $('#jPrevSeg').onclick = function () { goSeg(-1); };
    if ($('#jNextSeg')) $('#jNextSeg').onclick = function () { goSeg(1); };
    var onSeg = document.querySelector('#jSegs .jseg.on');
    if (onSeg && onSeg.scrollIntoView) {
      try { onSeg.scrollIntoView({ inline: 'center', block: 'nearest' }); } catch (e) { onSeg.scrollIntoView(); }
    }
  }

  function qStatus(i) {
    var id = Q.ids[i], q = byId[id];
    if (Q.ans[id] === undefined) return 'blank';
    return (q && Q.ans[id] === q.a) ? 'ok' : 'bad';
  }

  function openQuizJump() {
    if (!Q.ids.length) return;
    var ans = 0, right = 0;
    Q.ids.forEach(function (id) {
      if (Q.ans[id] !== undefined) { ans++; if (byId[id] && Q.ans[id] === byId[id].a) right++; }
    });
    openJump({
      title: '题号 · 共 ' + Q.ids.length + ' 题',
      stat: '已做 ' + ans + ' · 对 ' + right + ' · 错 ' + (ans - right) + '　点数字直接跳过去',
      total: Q.ids.length, cur: Q.i,
      status: qStatus,
      flag: function (i) { return !!ST.flag[Q.ids[i]]; },
      onPick: function (i) { Q.i = i; renderQ(); }
    });
  }

  function rStatus(i) {
    var c = R.cards[i]; if (!c) return '';
    var rc = ST.rc[c.id];
    if (!rc) return 'blank';
    if (rc.lastOk === 1) return 'ok';
    if (rc.lastOk === 0) return 'bad';
    return 'blank';
  }

  function openReciteJump() {
    if (!R.cards.length) return;
    var ok = 0, bad = 0;
    R.cards.forEach(function (c, i) { var s = rStatus(i); if (s === 'ok') ok++; else if (s === 'bad') bad++; });
    openJump({
      title: '卡片 · 共 ' + R.cards.length + ' 张',
      stat: '会了 ' + ok + ' · 没记住 ' + bad + ' · 没看过 ' + (R.cards.length - ok - bad) + '　点数字直接翻过去',
      total: R.cards.length, cur: R.i,
      status: rStatus,
      onPick: function (i) { gotoCard(i); }
    });
  }

  function gotoCard(i) {
    if (!R.cards.length) return;
    R.i = Math.max(0, Math.min(i, R.cards.length - 1));
    R.shown = false; R.open = {};
    ST.set.rPos[rKey()] = R.cards[R.i].id;
    save();
    if ($('#reciteArea').classList.contains('hide')) $('#reciteArea').classList.remove('hide');
    renderFlash();
    if (R.i > 0) toast('第 ' + (R.i + 1) + ' / ' + R.cards.length + ' 张');
  }

  function submitExam(auto) {
    if (!E) return;
    var un = E.ids.length - Object.keys(E.ans).length;
    if (!auto && un > 0 && !confirm('还有 ' + un + ' 题没答，确定交卷？')) return;
    clearInterval(eTick);

    var ids = E.ids.slice(), ans = E.ans, label = E.label;
    var right = 0, wrongIds = [];
    ids.forEach(function (id) {
      if (ans[id] === undefined) return;   // 未答：不计入错题本，也不计做题数
      var q = byId[id];
      var ok = ans[id] === q.a;
      if (ok) right++; else wrongIds.push(id);
      record(q, ok, true);
    });

    var score = Math.round(right / ids.length * 100);
    var used = Math.round((Date.now() - E.started) / 1000);
    var d = new Date();
    ST.exams.push({
      date: dkey(d) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()),
      label: label + ' · ' + ids.length + '题', n: ids.length, right: right, score: score, used: used
    });
    if (ST.exams.length > 40) ST.exams = ST.exams.slice(-40);
    save();
    E = null;

    showView('result', 'exam');
    $('#hTitle').textContent = '考试成绩';
    $('#resCard').innerHTML =
      '<h3>' + esc(label) + '</h3>' +
      '<div class="stat">' +
      '<div><div class="n" style="color:' + (score >= 80 ? 'var(--ok)' : score >= 60 ? 'var(--accent)' : 'var(--bad)') + '">' + score + '</div><div class="l">得分</div></div>' +
      '<div><div class="n">' + right + '/' + ids.length + '</div><div class="l">答对</div></div>' +
      '<div><div class="n">' + fmtClock(used) + '</div><div class="l">用时</div></div>' +
      '</div>' +
      '<p class="tiny" style="margin:12px 0 0">' + (wrongIds.length ? '答错 ' + wrongIds.length + ' 题，已进错题本。' : '没有答错。') +
      (un > 0 ? ' 另有 ' + un + ' 题没作答，不计入错题本。' : '') + '</p>';

    $('#btnResList').classList.remove('hide');
    $('#btnResList').textContent = '展开逐题解析';
    var built = false;
    $('#btnResList').onclick = function () {
      if (built) { $('#resList').innerHTML = ''; built = false; $('#btnResList').textContent = '展开逐题解析'; return; }
      built = true; $('#btnResList').textContent = '收起解析';
      $('#resList').innerHTML = ids.map(function (id, idx) {
        var q = byId[id], picked = ans[id], ok = picked === q.a;
        return '<div class="card"><div class="qmeta"><span class="tag">' + (idx + 1) + '</span>' +
          '<span class="tag" style="color:' + (ok ? 'var(--ok)' : 'var(--bad)') + '">' + (ok ? '对' : '错') + '</span></div>' +
          '<div class="stem" style="font-size:15px;margin:2px 0 8px">' + esc(q.t) + '</div>' +
          (q.f ? '<div class="fig">' + q.f + '</div>' : '') +
          '<div class="tiny">你选：' + (picked !== undefined ? 'ABCD'[picked] + '. ' + esc(q.o[picked]) : '未答') + '</div>' +
          '<div class="tiny" style="color:var(--ok);margin-top:3px">正确：' + 'ABCD'[q.a] + '. ' + esc(q.o[q.a]) + '</div>' +
          '<div class="tiny" style="margin-top:6px;color:var(--ink2)">' + esc(q.e) + '</div></div>';
      }).join('');
    };
  }

  /* ---------------- 我的 ---------------- */
  function totalAttempts() {
    return Object.keys(ST.days).reduce(function (s, k) { return s + (ST.days[k].n || 0); }, 0);
  }
  function totalRight() {
    return Object.keys(ST.days).reduce(function (s, k) { return s + (ST.days[k].r || 0); }, 0);
  }
  function streak() {
    var n = 0, d = new Date();
    for (var i = 0; i < 400; i++) {
      var k = dkey(d);
      var rec = ST.days[k], t = ST.time[k] || 0;
      if ((rec && rec.n > 0) || t > 60) { n++; d = new Date(d.getTime() - DAY); }
      else if (i === 0) { d = new Date(d.getTime() - DAY); }
      else break;
    }
    return n;
  }

  function renderMe() {
    var t = ST.time[today()] || 0;
    $('#mToday').textContent = Math.round(t / 60);
    var att = totalAttempts(), rt = totalRight();
    $('#mDone').textContent = att;
    $('#mAcc').textContent = att ? Math.round(rt / att * 100) + '%' : '0%';

    var weekSec = 0, allSec = sum(Object.keys(ST.time).map(function (k) { return ST.time[k] || 0; }));
    for (var i = 0; i < 7; i++) weekSec += ST.time[dkey(new Date(Date.now() - i * DAY))] || 0;
    $('#mTime').innerHTML = '今日 ' + fmtSec(t) + '　·　近 7 天 ' + fmtSec(weekSec) + '<br>累计 ' + fmtSec(allSec);

    $('#mStreak').innerHTML = '已连续打卡 <b>' + streak() + '</b> 天　·　今日目标 ' + (ST.set.goal || 30) + ' 分钟';

    var favN = Object.keys(ST.fav).length;
    $('#mFav').innerHTML = favN
      ? '已收藏 <b>' + favN + '</b> 道题，可以逐题重做，也可以整组刷。'
      : '答题时点右上角「☆ 收藏」，题会收到「错题 → 收藏夹」里。';

    var bars = SUBS.map(function (x) {
      var qs = QS.filter(function (q) { return q._u.s === x.k; });
      var done = qs.filter(function (q) { return practiced(q.i); }).length;
      var master = qs.filter(function (q) { var r = ST.rec[q.i]; return r && r.st >= 2; }).length;
      var pc = qs.length ? Math.round(master / qs.length * 100) : 0;
      return '<div class="bar"><div class="nm">' + esc(x.n) + '</div>' +
        '<div class="tr"><i style="width:' + pc + '%;background:' + subjColor(x.k) + '"></i></div>' +
        '<div class="pc">' + pc + '%</div></div>' +
        '<div class="tiny" style="margin:-4px 0 6px 96px">已做 ' + done + ' / ' + qs.length + ' 题，掌握 ' + master + '</div>';
    }).join('');
    $('#mBars').innerHTML = bars;

    var maxN = 1, days = [];
    for (var j = 6; j >= 0; j--) {
      var k2 = dkey(new Date(Date.now() - j * DAY));
      var n = (ST.days[k2] || {}).n || 0;
      days.push({ k: k2, n: n, t: ST.time[k2] || 0 });
      if (n > maxN) maxN = n;
    }
    $('#mWeek').innerHTML = days.map(function (x) {
      var pc = Math.round(x.n / maxN * 100);
      return '<div class="bar"><div class="nm">' + x.k.slice(5) + (x.t ? ' · ' + Math.round(x.t / 60) + '分' : '') + '</div>' +
        '<div class="tr"><i style="width:' + Math.max(pc, 2) + '%"></i></div><div class="pc">' + x.n + '</div></div>';
    }).join('');

    // 薄弱单元
    var rows = [];
    UNITS.forEach(function (u, ui) {
      var qs = BY_U[ui] || [];
      var done = 0, right = 0;
      qs.forEach(function (q) { var r = ST.rec[q.i]; if (r) { done += r.r + r.w; right += r.r; } });
      if (done >= 3) rows.push({ u: u, acc: right / done, done: done });
    });
    rows.sort(function (a, b) { return a.acc - b.acc; });
    $('#mWeak').innerHTML = rows.length
      ? rows.slice(0, 6).map(function (x) {
        return '<div class="item"><div class="txt">' + esc(subjName(x.u.s)) + ' · ' + esc(x.u.n.slice(0, 14)) +
          '<div class="tiny">做了 ' + x.done + ' 次 · 正确率 ' + Math.round(x.acc * 100) + '%</div></div>' +
          '<div class="go" style="color:' + (x.acc < .6 ? 'var(--bad)' : x.acc < .8 ? 'var(--accent)' : 'var(--ok)') + '">' + Math.round(x.acc * 100) + '%</div></div>';
      }).join('')
      : '<div class="empty">再刷几道就能看出薄弱章节</div>';

    // 设置
    chipRow($('#mTheme'), [{ v: 'auto', t: '跟随系统' }, { v: 'light', t: '浅色' }, { v: 'dark', t: '深色' }], ST.set.theme,
      function (v) { ST.set.theme = v; save(); applyTheme(); renderMe(); });
    chipRow($('#mSize'), [{ v: 15, t: '小' }, { v: 16, t: '标准' }, { v: 19, t: '大' }, { v: 22, t: '特大' }], ST.set.fs,
      function (v) { ST.set.fs = v; save(); applyTheme(); renderMe(); });
    if ($('#mSizeDemo')) {
      $('#mSizeDemo').innerHTML = '<div class="stem" style="margin:8px 0 0">示例：地球自转产生了昼夜交替。</div>' +
        '<div class="tiny" style="margin-top:4px">上面这行和答题页的题干一样大，选项、解析会按同样比例缩放</div>';
    }
    chipRow($('#mGoal'), [{ v: 20, t: '20 分钟' }, { v: 30, t: '30 分钟' }, { v: 45, t: '45 分钟' }], ST.set.goal,
      function (v) { ST.set.goal = v; save(); renderMe(); });

    // 标记
    var flags = Object.keys(ST.flag);
    $('#mFlag').innerHTML = flags.length
      ? '<div class="tiny" style="margin-bottom:8px">共 ' + flags.length + ' 道，点一下可以取消标记</div>' +
      flags.slice(0, 12).map(function (id) {
        var q = byId[id]; if (!q) return '';
        return '<div class="item"><div class="txt">' + esc(q.t.slice(0, 40)) + (q.t.length > 40 ? '…' : '') +
          '<div class="tiny">' + esc(subjName(q._u.s)) + ' · ' + esc(q._u.n.slice(0, 10)) + '</div></div>' +
          '<div class="go" data-unflag="' + id + '" style="color:var(--accent)">取消</div></div>';
      }).join('')
      : '<div class="empty">答题时点 ⚐ 可以标记可疑题目</div>';
    $('#mFlag').querySelectorAll('[data-unflag]').forEach(function (n) {
      n.onclick = function () { delete ST.flag[n.dataset.unflag]; save(); renderMe(); toast('已取消标记'); };
    });

    // 题库构成
    var cnt = SUBS.map(function (x) {
      return x.n + ' ' + QS.filter(function (q) { return q._u.s === x.k; }).length + ' 题';
    }).join(' · ');
    $('#mSrcs').innerHTML = cnt + '<br>单元 ' + UNITS.length + ' 个 · 知识点 ' + KPS.length + ' 个 · 背诵模板 ' + TPL.length + ' 条' +
      '<div style="margin-top:8px;line-height:1.7">' + esc(QB.credit || '') + '</div>' +
      '<div style="margin-top:6px">数据只存在这台手机的浏览器里，换设备或清理 Safari 数据前请先导出进度。</div>' +
      '<div style="margin-top:8px">当前版本 ' + APP_VER + '　·　' + APP_TIME + ' 更新</div>' +
      '<div style="margin-top:4px">缓存 ' + CACHE_NAME + '　·　整理人　天津市第二十一中学　冯茂茂</div>';
  }

  /* ---------------- 导入导出 ---------------- */
  function exportData() {
    var payload = { app: 'xiaosimen', v: 1, at: new Date().toISOString(), data: ST };
    var name = '小四门进度-' + today().replace(/-/g, '') + '.json';
    var text = JSON.stringify(payload);
    try {
      var file = new File([text], name, { type: 'application/json' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file], title: '小四门进度备份' }).then(function () { toast('已分享/存到文件'); }).catch(function () { });
        return;
      }
    } catch (e) { }
    var blob = new Blob([text], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 800);
    toast('已导出，存到「文件」里就行');
  }

  function importData(file) {
    var fr = new FileReader();
    fr.onload = function () {
      try {
        var o = JSON.parse(fr.result);
        var d = o.data || o;
        if (!d || !d.set) throw new Error('格式不对');
        if (!confirm('导入会覆盖当前进度，确定继续？')) return;
        ['rec', 'fav', 'flag', 'rc', 'days', 'time', 'exams'].forEach(function (k) { if (d[k]) ST[k] = d[k]; });
        Object.keys(DEF.set).forEach(function (k) { if (d.set[k] !== undefined) ST.set[k] = d.set[k]; });
        saveNow(); applyTheme(); renderFilters(); renderMe(); toast('进度已恢复');
      } catch (e) { toast('文件读不出来，确认是小四门导出的 JSON'); }
    };
    fr.readAsText(file);
  }

  /* ---------------- 搜索 ---------------- */
  function doSearch() {
    var kw = ($('#sInput').value || '').trim();
    var box = $('#sList');
    if (!kw) { box.innerHTML = ''; return; }
    var res = [];
    QS.forEach(function (q) {
      if (res.length >= 40) return;
      var where = '';
      if (q.t.indexOf(kw) > -1 || q.o.join(' ').indexOf(kw) > -1) where = '';
      else if (q.e && q.e.indexOf(kw) > -1) where = '解析命中';
      else if ((q.p || []).some(function (pid) { return (KPS[pid] || '').indexOf(kw) > -1; })) where = '知识点命中';
      else return;
      res.push({ q: q, where: where });
    });
    if (!res.length) { box.innerHTML = '<div class="card"><div class="empty">没搜到</div></div>'; return; }
    box.innerHTML = '';
    var card = el('div', 'card');
    card.appendChild(el('div', 'tiny', '找到 ' + res.length + ' 题（题干、选项、解析、知识点都搜）'));
    res.forEach(function (x) {
      var q = x.q;
      var it = el('div', 'item');
      it.innerHTML = '<div class="txt">' + esc(q.t.slice(0, 50)) + (q.t.length > 50 ? '…' : '') +
        '<div class="tiny">' + esc(subjName(q._u.s)) + ' · ' + esc(q._u.n.slice(0, 12)) +
        (x.where ? ' · ' + x.where : '') + '</div></div><div class="go">做 ›</div>';
      it.onclick = function () { startSession([q.i], '搜索结果', 0, true); };
      card.appendChild(it);
    });
    box.appendChild(card);
  }

  /* ---------------- 绑定 ---------------- */
  function bind() {
    document.querySelectorAll('nav button').forEach(function (b) {
      b.onclick = function () {
        var t = b.dataset.tab;
        if (E && t !== 'exam') { if (!confirm('考试还没交卷，离开会丢掉本场作答，确定？')) return; clearInterval(eTick); E = null; }
        if (t === 'practice') { showView('practice', 'practice'); renderFilters(); }
        if (t === 'recite') { showView('recite', 'recite'); renderRecite(); }
        if (t === 'wrong') { showView('wrong', 'wrong'); renderWrong(); }
        if (t === 'exam') { showView('exam', 'exam'); renderExam(); }
        if (t === 'me') { showView('me', 'me'); renderMe(); }
      };
    });

    $('#hSearch').onclick = function () { showView('search', ''); $('#hTitle').textContent = '搜索题库'; $('#sInput').focus(); };
    $('#sInput').oninput = doSearch;

    $('#btnStart').onclick = function () {
      var s = ST.set;
      var p = pool(s.subj, s.book, s.unit);
      if (!p.length) { toast('这个范围还没有题目'); return; }
      var ids = p.map(function (q) { return q.i; });
      var startAt = 0;
      if (s.mode === 'seq') {
        var last = s.pos[posKey()];
        var at = last ? ids.indexOf(last) : -1;
        if (at >= 0) startAt = at;
      } else {
        var rq = randResume(p);
        if (rq) { startSession(rq.ids, scopeLabel(), rq.at); return; }
        var fresh = [], seen = [];
        ids.forEach(function (id) { (practiced(id) ? seen : fresh).push(id); });
        fresh = shuffle(fresh); seen = shuffle(seen);
        if (!fresh.length) ids = seen;
        else {
          var quota = Math.min(seen.length, Math.round(fresh.length / 9));
          ids = fresh.concat(seen.slice(0, quota));
        }
      }
      startSession(ids, scopeLabel(), startAt);
    };

    $('#btnNext').onclick = nextQ;
    $('#btnPrev').onclick = prevQ;
    $('#btnExit').onclick = exitQuiz;
    if ($('#hBack')) $('#hBack').onclick = function () {
      if (PUSHED) { PUSHED = false; try { history.back(); } catch (e) { } }
      backToRoot();
    };
    $('#btnFav').onclick = function () {
      var id = Q.ids[Q.i];
      if (ST.fav[id]) delete ST.fav[id]; else ST.fav[id] = 1;
      save();
      paintFav();
      toast(ST.fav[id] ? '已收藏，在「错题 → 收藏夹」里看' : '已取消收藏');
    };
    $('#btnFlag').onclick = function () {
      var id = Q.ids[Q.i];
      if (ST.flag[id]) delete ST.flag[id]; else ST.flag[id] = Date.now();
      save();
      paintFlag();
      toast(ST.flag[id] ? '已标记，可在「我的」里查看' : '取消标记');
    };

    $('#btnRecite').onclick = startRecite;
    if ($('#btnReciteExit')) $('#btnReciteExit').onclick = function () {
      $('#reciteArea').classList.add('hide');
      window.scrollTo(0, 0);
      toast('已结束这轮背诵');
    };

    $('#btnWReview').onclick = function () {
      var l = wrongItems(true, ST.set.wSubj);
      if (!l.length) { toast('今天没有到期要复习的错题'); return; }
      startSession(l.map(function (x) { return x.q.i; }), '错题复习', 0, true);
    };
    $('#btnWAll').onclick = function () {
      var l = wrongItems(false, ST.set.wSubj);
      if (!l.length) { toast('错题本是空的'); return; }
      startSession(l.map(function (x) { return x.q.i; }), '全部错题', 0, true);
    };

    $('#btnFavStart').onclick = function () {
      var ids = favIds(ST.set.fSubj);
      if (!ids.length) { toast('还没有收藏的题'); return; }
      var fresh = ids.filter(function (id) { return !practiced(id); });
      startSession(fresh.length ? fresh.concat(ids.filter(function (id) { return practiced(id); })) : ids, '收藏题', 0, true);
    };
    $('#btnGoFav').onclick = function () { ST.set.wTab = 'fav'; save(); showView('wrong', 'wrong'); renderWrong(); };

    $('#btnExamStart').onclick = startExam;
    $('#eNext').onclick = function () { if (E.i < E.ids.length - 1) { E.i++; renderExamQ(); } else { submitExam(false); } };
    $('#ePrev').onclick = function () { if (E.i > 0) { E.i--; renderExamQ(); } };
    $('#eSubmit').onclick = function () { submitExam(false); };
    $('#btnSheet').onclick = openSheet;
    $('#mask').onclick = closeSheet;
    $('#qIdx').onclick = openQuizJump;
    if ($('#btnJumpQ')) $('#btnJumpQ').onclick = openQuizJump;
    if ($('#btnReciteJump')) $('#btnReciteJump').onclick = openReciteJump;
    if ($('#btnRecitePrev')) $('#btnRecitePrev').onclick = function () {
      if (!R.cards.length) { toast('先在上面选好范围，点“开始背诵”'); return; }
      if (R.i <= 0) { toast('已经是第一张了'); return; }
      gotoCard(R.i - 1);
    };
    $('#qIdx').style.cursor = 'pointer';

    $('#btnExport').onclick = exportData;
    $('#btnImport').onclick = function () { $('#fileImport').click(); };
    $('#fileImport').onchange = function (e) { if (e.target.files[0]) importData(e.target.files[0]); e.target.value = ''; };
    $('#btnReset').onclick = function () {
      if (!confirm('会清空做题记录、错题本、背诵进度和时长统计，题库不受影响。确定？')) return;
      ST.rec = {}; ST.fav = {}; ST.flag = {}; ST.rc = {}; ST.days = {}; ST.time = {}; ST.exams = []; ST.set.pos = {};
      saveNow(); renderMe(); renderFilters(); toast('已清空');
    };
  }

  /* ---------------- 启动 ---------------- */
  var booted = false;
  function boot() {
    if (booted) return;
    booted = true;
    var SP = window.SPLASH;
    if (SP) SP.set(70);
    applyTheme();
    bind();
    renderFilters();
    renderRecite();
    renderExam();
    renderWrong();
    renderMe();
    if (SP) SP.set(92);
    TIME.last = Date.now();
    // 预填上次范围
    var s = ST.set;
    if (s.subj && !SUBS.some(function (x) { return x.k === s.subj; })) s.subj = '';
    if (s.book && booksOf(s.subj).indexOf(s.book) < 0) s.book = '';
    renderFilters();

    if ('serviceWorker' in navigator && location.protocol === 'https:') {
      var hadCtrl = !!navigator.serviceWorker.controller;
      navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(function (reg) {
        try { reg.update(); } catch (e) { }
      }).catch(function () { });
      var reloaded = false;
      navigator.serviceWorker.addEventListener('controllerchange', function () {
        if (reloaded || !hadCtrl) return;
        reloaded = true;
        location.reload();
      });
    }
    if (SP) SP.done();
  }
  document.addEventListener('DOMContentLoaded', boot);
  if (document.readyState !== 'loading') boot();
})();