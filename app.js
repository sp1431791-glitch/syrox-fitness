(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var params = new URLSearchParams(location.search);

  /* ---------- reveal ---------- */
  var items = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window && !reduce) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.1 });
    items.forEach(function (el) { io.observe(el); });
  } else {
    items.forEach(function (el) { el.classList.add('is-in'); });
  }

  /* ---------- topbar ---------- */
  var bar = document.getElementById('topbar');
  var stuckState = null;
  function syncBar() {
    var s = window.scrollY > 24;
    if (s !== stuckState) { bar.classList.toggle('is-stuck', s); stuckState = s; }
  }

  /* ---------- walk-in driver ---------- */
  var stages = [].slice.call(document.querySelectorAll('.stage'));
  var hud = document.querySelector('.walk__hud');
  var hudNum = document.getElementById('stageNum');
  var hudName = document.getElementById('stageName');
  var hudBar = document.getElementById('walkBar');
  var walk = document.getElementById('walk');
  var offsets = [];
  var vh = window.innerHeight;
  var current = -1;
  var queued = false;
  var FIXED = params.has('shot') ? Number(params.get('p') || 0.42) : null;

  if (stages.length) stages[0].classList.add('is-first');

  function measure() {
    vh = window.innerHeight;
    offsets = stages.map(function (s) {
      var r = s.getBoundingClientRect();
      var top = r.top + window.scrollY;
      return { top: top, span: Math.max(1, s.offsetHeight - vh) };
    });
  }

  function paint() {
    queued = false;
    var y = window.scrollY;
    var best = 0, bestD = Infinity;
    for (var i = 0; i < stages.length; i++) {
      var o = offsets[i];
      var p = FIXED !== null ? FIXED : (y - o.top) / o.span;
      if (p < 0) p = 0; else if (p > 1) p = 1;
      if (Math.abs(y - o.top) < bestD) { bestD = Math.abs(y - o.top); best = i; }
      if (y > o.top - vh && y < o.top + o.span + vh) {
        stages[i].style.setProperty('--p', p.toFixed(4));
      }
    }
    if (hud) {
      var inWalk = y > offsets[0].top - vh * 0.5 && y < offsets[offsets.length - 1].top + offsets[offsets.length - 1].span;
      hud.classList.toggle('is-live', inWalk);
      if (best !== current) {
        current = best;
        hudNum.textContent = String(best + 1).padStart(2, '0');
        hudName.textContent = stages[best].getAttribute('data-label') || '';
      }
      var last = offsets[offsets.length - 1];
      var overall = Math.min(1, Math.max(0, (y - offsets[0].top) / (last.top + last.span - offsets[0].top)));
      hudBar.style.width = (overall * 100).toFixed(1) + '%';
    }
  }

  function onScroll() {
    syncBar();
    if (reduce) return;
    if (!queued) { queued = true; requestAnimationFrame(paint); }
  }

  if (stages.length && !reduce) {
    measure();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', function () { measure(); paint(); });
    window.addEventListener('orientationchange', function () { setTimeout(function () { measure(); paint(); }, 250); });
    paint();
  }

  /* ---------- member desk demo ---------- */
  var KEY = 'syrox_members_v1';
  var members = [];
  try { members = JSON.parse(localStorage.getItem(KEY) || '[]') || []; } catch (e) { members = []; }

  var form = document.getElementById('memberForm');
  var listEl = document.getElementById('memberList');
  var feeEl = document.getElementById('feeList');
  var attEl = document.getElementById('attList');
  var attCount = document.getElementById('attCount');
  var attDate = document.getElementById('attDate');

  function save() { try { localStorage.setItem(KEY, JSON.stringify(members)); } catch (e) {} }
  function today() { return new Date().toISOString().slice(0, 10); }
  function inr(n) { return '\u20B9' + Number(n || 0).toLocaleString('en-IN'); }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function timeOf(iso) {
    try { return new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }); }
    catch (e) { return ''; }
  }

  function renderMembers() {
    if (!listEl) return;
    if (!members.length) {
      listEl.innerHTML = '<li class="empty">No members yet. Add one above and it appears here with fee and attendance.</li>';
      return;
    }
    listEl.innerHTML = members.map(function (m) {
      var checked = m.visits && m.visits.some(function (v) { return v.date === today(); });
      return '<li class="mrow">' +
        '<span class="mrow__av">' + esc((m.name || '?').trim().charAt(0).toUpperCase()) + '</span>' +
        '<span class="mrow__main">' +
          '<span class="mrow__name">' + esc(m.name) + '</span>' +
          '<span class="mrow__meta">' + esc(m.plan) + ' &middot; ' + inr(m.fee) + ' &middot; ' + esc(m.phone) + '</span>' +
        '</span>' +
        '<span class="mrow__side">' +
          '<button class="pill ' + (m.paid ? 'pill--paid' : 'pill--due') + '" data-act="fee" data-id="' + m.id + '">' + (m.paid ? 'Paid' : 'Due') + '</button>' +
          '<button class="mini" data-act="checkin" data-id="' + m.id + '"' + (checked ? ' disabled' : '') + '>' + (checked ? 'In today' : 'Check in') + '</button>' +
        '</span>' +
      '</li>';
    }).join('');
  }

  function renderFees() {
    if (!feeEl) return;
    if (!members.length) {
      feeEl.innerHTML = '<li class="empty">No fees to show yet. Add a member and set the fee.</li>';
      return;
    }
    var due = members.filter(function (m) { return !m.paid; });
    var paid = members.filter(function (m) { return m.paid; });
    var head = '<li class="mrow"><span class="mrow__main"><span class="mrow__name">' +
      due.length + ' due &middot; ' + paid.length + ' paid</span>' +
      '<span class="mrow__meta">Collected ' + inr(paid.reduce(function (s, m) { return s + Number(m.fee || 0); }, 0)) +
      ' &middot; Pending ' + inr(due.reduce(function (s, m) { return s + Number(m.fee || 0); }, 0)) + '</span></span></li>';
    feeEl.innerHTML = head + members.map(function (m) {
      return '<li class="mrow">' +
        '<span class="mrow__main"><span class="mrow__name">' + esc(m.name) + '</span>' +
        '<span class="mrow__meta">' + esc(m.plan) + ' &middot; joined ' + esc(m.joined) + '</span></span>' +
        '<span class="mrow__side"><span class="mrow__name">' + inr(m.fee) + '</span>' +
        '<button class="pill ' + (m.paid ? 'pill--paid' : 'pill--due') + '" data-act="fee" data-id="' + m.id + '">' + (m.paid ? 'Paid' : 'Mark paid') + '</button></span>' +
      '</li>';
    }).join('');
  }

  function renderAttendance() {
    if (!attEl) return;
    var t = today();
    var rows = [];
    members.forEach(function (m) {
      (m.visits || []).forEach(function (v) { if (v.date === t) rows.push({ m: m, at: v.at }); });
    });
    rows.sort(function (a, b) { return a.at < b.at ? 1 : -1; });
    if (attCount) attCount.textContent = String(rows.length);
    if (attDate) attDate.textContent = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
    if (!attEl) return;
    attEl.innerHTML = rows.length ? rows.map(function (r) {
      return '<li class="mrow"><span class="mrow__av">' + esc(r.m.name.trim().charAt(0).toUpperCase()) + '</span>' +
        '<span class="mrow__main"><span class="mrow__name">' + esc(r.m.name) + '</span>' +
        '<span class="mrow__meta">' + esc(r.m.plan) + '</span></span>' +
        '<span class="mrow__side"><span class="mrow__meta">' + timeOf(r.at) + '</span></span></li>';
    }).join('') : '<li class="empty">No check-ins today yet. Use Check in on a member.</li>';
  }

  function renderAll() { renderMembers(); renderFees(); renderAttendance(); }

  if (form) {
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var d = new FormData(form);
      var name = String(d.get('name') || '').trim();
      var phone = String(d.get('phone') || '').replace(/[^\d]/g, '').slice(-10);
      var plan = String(d.get('plan') || 'Monthly');
      var fee = Math.max(0, Number(d.get('fee') || 0));
      if (name.length < 2 || phone.length !== 10) {
        var ph = form.querySelector('input[name="phone"]');
        ph.style.borderColor = 'rgba(224,30,43,.8)';
        ph.focus();
        return;
      }
      members.unshift({
        id: 'm' + Date.now().toString(36),
        name: name, phone: phone, plan: plan, fee: fee,
        joined: new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }),
        paid: false, visits: []
      });
      save(); renderAll(); form.reset();
      var first = form.querySelector('input[name="name"]');
      if (first) first.focus();
    });
  }

  document.addEventListener('click', function (ev) {
    var btn = ev.target.closest('[data-act]');
    if (!btn) return;
    var id = btn.getAttribute('data-id');
    var m = members.filter(function (x) { return x.id === id; })[0];
    if (!m) return;
    var act = btn.getAttribute('data-act');
    if (act === 'fee') { m.paid = !m.paid; }
    if (act === 'checkin') {
      m.visits = m.visits || [];
      var t = today();
      if (!m.visits.some(function (v) { return v.date === t; })) {
        m.visits.push({ date: t, at: new Date().toISOString() });
      }
    }
    save(); renderAll();
  });

  var tabs = [].slice.call(document.querySelectorAll('.tab'));
  tabs.forEach(function (tab) {
    tab.addEventListener('click', function () {
      tabs.forEach(function (t) { t.classList.remove('is-active'); t.setAttribute('aria-selected', 'false'); });
      tab.classList.add('is-active'); tab.setAttribute('aria-selected', 'true');
      [].slice.call(document.querySelectorAll('.pane')).forEach(function (p) {
        p.classList.toggle('is-active', p.getAttribute('data-pane') === tab.getAttribute('data-tab'));
      });
    });
  });

  renderAll();

  /* ---------- misc ---------- */
  var yr = document.getElementById('yr');
  if (yr) yr.textContent = String(new Date().getFullYear());

  if (params.has('debug')) {
    setTimeout(function () {
      var pin = document.querySelector('.stage .stage__pin');
      var cp = document.querySelector('.stage .stage__copy');
      var sc = document.querySelector('.stage .stage__scene');
      var r = function (e) { if (!e) return null; var b = e.getBoundingClientRect(); return [Math.round(b.top), Math.round(b.bottom), Math.round(b.height)]; };
      var st = [].slice.call(document.querySelectorAll('.stage')).map(function (e) { var b = e.getBoundingClientRect(); return [Math.round(b.top), Math.round(b.height)]; });
      var sb = document.querySelector('.signboard');
      var cs = sb ? getComputedStyle(sb) : null;
      document.title = JSON.stringify({ vh: window.innerHeight, y: window.scrollY, pin: r(pin), scene: r(sc), copy: r(cp), sb: r(sb), sbop: cs && cs.opacity, stages: st, imgs: [].slice.call(document.images).map(function (i) { return [i.getAttribute('src').split('/').pop(), i.complete, i.naturalWidth]; }) });
    }, 800);
  }

  /* screenshot mode: ?shot=1&y=<px> */
  if (params.has('shot')) {
    document.documentElement.classList.add('shot');
    document.documentElement.style.scrollBehavior = 'auto';
    document.querySelectorAll('.reveal').forEach(function (e) { e.classList.add('is-in'); });
    if (params.has('stage')) {
      var keep = Number(params.get('stage')) - 1;
      stages.forEach(function (st, i) { if (i !== keep) st.style.display = 'none'; });
      [].slice.call(document.querySelectorAll('main > section')).forEach(function (sec) {
        if (!sec.classList.contains('walk')) sec.style.display = 'none';
      });
      document.querySelectorAll('.reveal').forEach(function (e) { e.classList.add('is-in'); });
      measure(); paint();
      return;
    }
    if (params.has('solo')) {
      var solo = params.get('solo');
      var target = document.querySelector(solo);
      [].slice.call(document.querySelectorAll('main > section')).forEach(function (sec) {
        if (sec !== target) sec.style.display = 'none';
      });
      var foot = document.querySelector('.foot');
      if (foot && solo !== '.foot') foot.style.display = 'none';
      document.querySelectorAll('.reveal').forEach(function (e) { e.classList.add('is-in'); });
      measure(); paint();
      return;
    }
    if (params.has('sel')) {
      var el = document.querySelector(params.get('sel'));
      requestAnimationFrame(function () {
        if (el) {
          var top = el.getBoundingClientRect().top + window.scrollY;
          window.scrollTo(0, Math.max(0, top - 8));
        }
        measure(); paint();
      });
    } else if (params.has('y')) {
      var target = Number(params.get('y'));
      document.body.style.transform = 'translateY(-' + target + 'px)';
      requestAnimationFrame(function () { measure(); paint(); });
    }
  }
})();
