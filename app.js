(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var params = new URLSearchParams(location.search);

  /* ---------- reveal ---------- */
  var items = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window && !reduce) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } });
    }, { rootMargin: '0px 0px 6% 0px', threshold: 0.01 });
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

  /* ---------- walk-in camera driver ---------- */
  var walkEl = document.getElementById('walk');
  var bgEl = document.getElementById('walkBg');
  var copyEl = document.getElementById('walkCopy');
  var frames = [].slice.call(document.querySelectorAll('.walk__frame'));
  var stages = [].slice.call(document.querySelectorAll('.stage'));
  var copies = [].slice.call(document.querySelectorAll('.walk__copy .stage__copy'));
  var signboard = document.querySelector('.signboard');
  var hud = document.querySelector('.walk__hud');
  var hudNum = document.getElementById('stageNum');
  var hudName = document.getElementById('stageName');
  var hudBar = document.getElementById('walkBar');
  var N = stages.length;
  var dirs = stages.map(function (s) { return Number(s.getAttribute('data-dir') || 1); });
  var FIXED = params.has('shot') ? (params.has('stage') ? Number(params.get('stage')) - 1 : Number(params.get('p') || 0.42) * Math.max(0, N - 1)) : null;
  var ready = [];
  var current = -1;
  var queued = false;

  function docTop(el) {
    return el.getBoundingClientRect().top + (window.pageYOffset || document.documentElement.scrollTop || 0);
  }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function smooth(x) { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }
  function repaint() { if (!queued) { queued = true; requestAnimationFrame(paint); } }

  function paint() {
    queued = false;
    if (!walkEl || !N) return;
    var vh = window.innerHeight;
    var y = window.pageYOffset || document.documentElement.scrollTop || 0;
    var top = docTop(walkEl);
    var span = Math.max(1, walkEl.offsetHeight - vh);
    var t = FIXED !== null ? FIXED : clamp((y - top) / span, 0, 1) * (N - 1);
    var base = Math.min(N - 1, Math.floor(t));
    var frac = t - base;
    var inView = y > top - vh * 0.9 && y < top + walkEl.offsetHeight - vh * 0.05;
    if (bgEl) { bgEl.style.opacity = inView ? '1' : '0'; bgEl.classList.toggle('is-off', !inView); }
    if (copyEl) { copyEl.style.opacity = inView ? '1' : '0'; copyEl.classList.toggle('is-off', !inView); }

    for (var i = 0; i < N; i++) {
      var f = frames[i];
      var local = t - i;

      if (f) {
        var op;
        if (i < base) op = 0;
        else if (i === base) op = 1;
        else if (i === base + 1) op = ready[i] ? smooth(frac) : 0;
        else op = 0;
        var on = op > 0.002;
        if (f.classList.contains('is-on') !== on) f.classList.toggle('is-on', on);
        f.style.opacity = on ? op.toFixed(3) : '0';
        if (on && !reduce) {
          var px = -local * dirs[i] * 8.5;
          var py = -local * 2.2;
          var sc = 1.055 - local * 0.05;
          f.style.transform = 'translate3d(' + px.toFixed(2) + '%,' + py.toFixed(2) + '%,0) scale(' + sc.toFixed(3) + ')';
        }
      }

      var c = copies[i];
      if (c) {
        var q = local >= 0
          ? smooth(clamp((0.92 - local) / 0.16, 0, 1))
          : smooth(clamp((local + 0.08) / 0.16, 0, 1));
        c.style.setProperty('--q', q.toFixed(3));
        var vis = inView && q > 0.02;
        c.style.visibility = vis ? 'visible' : 'hidden';
        c.classList.toggle('is-live', inView && q > 0.55);
      }
    }

    if (signboard) {
      var sb = clamp(1 - t / 0.52, 0, 1);
      signboard.style.opacity = sb.toFixed(3);
      signboard.style.visibility = sb > 0.02 ? 'visible' : 'hidden';
      signboard.style.transform = 'translateY(' + (-t * 20).toFixed(1) + 'px) scale(' + (1 - t * 0.05).toFixed(3) + ')';
    }

    if (hud) {
      hud.classList.toggle('is-live', inView);
      var idx = clamp(Math.round(t - 0.42), 0, N - 1);
      if (idx !== current) {
        current = idx;
        if (hudNum) hudNum.textContent = String(idx + 1).padStart(2, '0');
        if (hudName) hudName.textContent = stages[idx].getAttribute('data-label') || '';
      }
      if (hudBar) hudBar.style.width = (clamp(t / Math.max(1, N - 1), 0, 1) * 100).toFixed(1) + '%';
    }
  }

  function measure() { repaint(); }

  /* make sure every stage image is fetched and decoded before it can be reached */
  function warmFrames() {
    frames.forEach(function (f, i) {
      var done = function () {
        ready[i] = !!(f.naturalWidth > 0);
        if (f.decode) { f.decode().catch(function () {}); }
        repaint();
      };
      if (f.complete && f.naturalWidth > 0) { ready[i] = true; if (f.decode) f.decode().catch(function () {}); }
      else { f.addEventListener('load', done); f.addEventListener('error', done); }
      try { f.loading = 'eager'; } catch (e) {}
    });
  }

  if (stages.length) {
    warmFrames();
    window.addEventListener('scroll', function () { syncBar(); repaint(); }, { passive: true });
    window.addEventListener('resize', repaint);
    window.addEventListener('orientationchange', function () { setTimeout(repaint, 200); });
    window.addEventListener('load', function () { warmFrames(); repaint(); });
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
