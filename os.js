/* =====================================================================
   KSAN OS — window manager, apps, widgets, command palette,
   notifications, achievements and settings.
   Content lives in os-data.js. Everything personal you type (tasks,
   notes, events, settings) is saved in this browser only (localStorage).
   ===================================================================== */
(function () {
  'use strict';
  var os = document.querySelector('[data-os]');
  if (!os) return;
  var D = window.KSAN_DATA || {};
  var html = document.documentElement;

  /* ================================================================ helpers */
  function $(s, el) { return (el || document).querySelector(s); }
  function $$(s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); }
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  /* escape, then turn ~X~ into an overbar (Boolean NOT) */
  function fmt(v) { return esc(v).replace(/~([^~]{1,40})~/g, '<span class="ov">$1</span>'); }
  function store(k, v) {
    try {
      if (v === undefined) return JSON.parse(localStorage.getItem(k) || 'null');
      localStorage.setItem(k, JSON.stringify(v));
    } catch (e) { return null; }
  }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function pad(n, w) { return String(n).padStart(w || 2, '0'); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parseDay(s) { var p = String(s).split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function ago(t) {
    var s = Math.round((Date.now() - t) / 1000);
    if (s < 60) return 'just now';
    if (s < 3600) return Math.floor(s / 60) + 'm ago';
    if (s < 86400) return Math.floor(s / 3600) + 'h ago';
    return Math.floor(s / 86400) + 'd ago';
  }
  function clean(s, max) { return String(s || '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max || 200); }
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  /* tiny event bus so widgets and apps stay in sync */
  var bus = {};
  function on(ev, fn) { (bus[ev] = bus[ev] || []).push(fn); }
  function emit(ev, data) { (bus[ev] || []).forEach(function (fn) { try { fn(data); } catch (e) { console.error(e); } }); }

  /* ================================================================ settings */
  var DEFAULTS = { idleLock: false, wallpaper: 'dots', accent: 'orange', clock24: true, plane: true, bigClock: true, icons: true, motion: 'auto', units: 'metric', weather: null };
  var S = Object.assign({}, DEFAULTS, store('ksan.settings') || {});
  function saveSettings() { store('ksan.settings', S); applySettings(); emit('settings'); }
  function reduced() { return S.motion === 'reduce' || window.matchMedia('(prefers-reduced-motion: reduce)').matches; }
  function applySettings() {
    os.dataset.wall = S.wallpaper;
    if (S.accent && S.accent !== 'orange') html.dataset.accent = S.accent; else delete html.dataset.accent;
    if (S.motion === 'reduce') html.dataset.motion = 'reduce'; else delete html.dataset.motion;
    os.classList.toggle('no-bigclock', !S.bigClock);
    os.classList.toggle('no-icons', !S.icons);
    var p = $('[data-plane]'); if (p) p.hidden = !S.plane;
  }
  var WALLS = [['dots', 'Dot grid'], ['grid', 'Drafting grid'], ['blueprint', 'Blueprint'], ['contour', 'Contours'], ['dusk', 'Dusk'], ['plain', 'Plain']];
  var ACCENTS = [['orange', '#ff4f00', 'Safety orange'], ['signal', '#2f6fed', 'Signal blue'], ['green', '#1f9d55', 'Go green'], ['amber', '#e0a100', 'Amber'], ['violet', '#7a5cf0', 'Violet']];
  function theme() { return html.dataset.theme || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'); }
  function setTheme(t) {
    if (t === 'auto') { delete html.dataset.theme; try { localStorage.removeItem('archive-theme'); } catch (e) {} }
    else { html.dataset.theme = t; try { localStorage.setItem('archive-theme', t); } catch (e) {} }
    if (theme() === 'dark') award('night');
    emit('settings');
  }

  /* ================================================================ icons */
  var I = {
    command: '<rect x="3.5" y="3.5" width="7" height="9" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="5" rx="1.5"/><rect x="13.5" y="11.5" width="7" height="9" rx="1.5"/><rect x="3.5" y="15.5" width="7" height="5" rx="1.5"/>',
    planner: '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 9.5h17M8 3v4M16 3v4M8 13h2M12 13h2M16 13h1M8 16.5h2M12 16.5h2"/>',
    projects: '<path d="M3.5 7.5V18a1.5 1.5 0 0 0 1.5 1.5h14a1.5 1.5 0 0 0 1.5-1.5V9a1.5 1.5 0 0 0-1.5-1.5h-7L10 5H5a1.5 1.5 0 0 0-1.5 1.5z"/><path d="M8 12v4M12 11v5M16 13v3"/>',
    library: '<path d="M12 6.5c-2-1.6-4.7-2-8.5-1.8V18c3.8-.2 6.5.2 8.5 1.8 2-1.6 4.7-2 8.5-1.8V4.7c-3.8-.2-6.5.2-8.5 1.8zM12 6.5v13.3"/>',
    analytics: '<path d="M4 20V10M9.5 20V4M15 20v-7M20.5 20V8"/><path d="m4 10 5.5-6L15 13l5.5-5" stroke-dasharray="2 2"/>',
    aviation: '<path d="M10.2 20.5 12 15l-6.8 1.6-1.2-1.5L10.6 10 9 4.4l1.6-.9 4.4 5.6 4.7-.8a1.6 1.6 0 0 1 .5 3.1l-4.5 1.4-1.5 6.2z"/>',
    terminal: '<rect x="3" y="4.5" width="18" height="15" rx="2"/><path d="m7 9.5 3 2.5-3 2.5M12.5 15h4.5"/>',
    gallery: '<rect x="3.5" y="5" width="17" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="m4 17 5-4.5 4 3.5 3-2.5 4 3.5"/>',
    goals: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/>',
    files: '<path d="M3.5 7V18a1.5 1.5 0 0 0 1.5 1.5h14a1.5 1.5 0 0 0 1.5-1.5V9a1.5 1.5 0 0 0-1.5-1.5h-7L10 5H5A1.5 1.5 0 0 0 3.5 6.5z"/>',
    notes: '<path d="M6 3.5h9l4 4v13H6z"/><path d="M15 3.5v4h4M9 12h7M9 15.5h5"/>',
    music: '<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>',
    about: '<circle cx="12" cy="8.5" r="3.5"/><path d="M5 20c1.3-3.6 4-5.4 7-5.4s5.7 1.8 7 5.4"/>',
    resume: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h4"/>',
    contact: '<rect x="3.5" y="6" width="17" height="12" rx="2"/><path d="m4 7 8 6 8-6"/>',
    readme: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m7 10 3 2-3 2M12 15h5"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
    bell: '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
    page: '<path d="M6 3.5h9l4 4v13H6z"/><path d="M15 3.5v4h4"/>',
    garage: '<path d="M3 16v-3.5L5.5 8h11l3.5 4.5V16z"/><circle cx="7.5" cy="16.5" r="1.8"/><circle cx="16.5" cy="16.5" r="1.8"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
    up: '<path d="m6 15 6-6 6 6"/>', down: '<path d="m6 9 6 6 6-6"/>',
    left: '<path d="m15 6-6 6 6 6"/>', right: '<path d="m9 6 6 6-6 6"/>',
    play: '<path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/>', pause: '<path d="M8 5h3v14H8zM13 5h3v14h-3z" fill="currentColor"/>',
    prev: '<path d="M7 5v14M18 5.5v13L9 12z"/>', next: '<path d="M17 5v14M6 5.5v13l9-6.5z"/>',
    star: '<path d="m12 3.5 2.5 5.3 5.8.7-4.3 4 1.1 5.8L12 16.5l-5.1 2.8 1.1-5.8-4.3-4 5.8-.7z"/>',
    plane: '<path d="M2 11.5 21 4l-5.5 16-3.2-6.3z"/><path d="m12.3 13.7 8.7-9.7"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    cloud: '<path d="M7 18.5a4.5 4.5 0 0 1-.4-9 6 6 0 0 1 11.4 1.6A3.8 3.8 0 0 1 17.5 18.5z"/>',
    pulse: '<path d="M3 12h4l2-5 4 10 2-5h6"/>',
    quote: '<path d="M7 11h4v6H5v-4a6 6 0 0 1 3-5M15 11h4v6h-6v-4a6 6 0 0 1 3-5"/>',
    bank: '<path d="M3 9.5 12 4l9 5.5"/><path d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20.5h18"/>',
    radar: '<path d="M3 18a9 9 0 0 1 18 0"/><path d="M7 18a5 5 0 0 1 10 0"/><path d="m12 18 6-8"/><circle cx="15.5" cy="13" r="1" fill="currentColor"/>',
    bench: '<rect x="4" y="9" width="16" height="6" rx="3"/><path d="M1.5 12H4M20 12h2.5M8 9v6M11 9v6M14 9v6"/>',
    focus: '<circle cx="12" cy="13" r="7.5"/><path d="M12 9v4l2.5 1.5M9.5 2.5h5"/>',
    sketch: '<path d="m4 20 3.5-1 11-11-2.5-2.5-11 11z"/><path d="m14.5 6 2.5 2.5"/>',
    pin: '<path d="M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0 1 13 0c0 4.8-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
    grid: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/>',
    flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
    keyboard: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>',
    grip: '<circle cx="9" cy="7" r="1" fill="currentColor"/><circle cx="15" cy="7" r="1" fill="currentColor"/><circle cx="9" cy="12" r="1" fill="currentColor"/><circle cx="15" cy="12" r="1" fill="currentColor"/><circle cx="9" cy="17" r="1" fill="currentColor"/><circle cx="15" cy="17" r="1" fill="currentColor"/>',
  };
  function icon(n, cls) {
    return '<svg class="ic' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + (I[n] || I.page) + '</svg>';
  }

  /* ================================================================ notifications */
  var notifs = store('ksan.notifs') || [];
  var toastBox = $('[data-toasts]');
  function notify(title, body, ic) {
    var n = { id: uid(), title: clean(title, 80), body: clean(body, 160), icon: ic || 'bell', t: Date.now(), read: false };
    notifs.unshift(n); notifs = notifs.slice(0, 40); store('ksan.notifs', notifs);
    var el = document.createElement('div');
    el.className = 'toast';
    el.setAttribute('role', 'status');
    el.innerHTML = '<span class="toast-ic">' + icon(n.icon) + '</span><div><b>' + esc(n.title) + '</b><p>' + esc(n.body) + '</p></div>';
    toastBox.appendChild(el);
    while (toastBox.children.length > 3) toastBox.firstChild.remove();
    setTimeout(function () { el.classList.add('out'); setTimeout(function () { el.remove(); }, 400); }, 4200);
    emit('notifs');
  }
  function unread() { return notifs.filter(function (n) { return !n.read; }).length; }
  var panel = $('[data-notif]');
  function renderNotifs() {
    var b = $('[data-bell-n]');
    if (b) { b.textContent = unread() || ''; b.hidden = !unread(); }
    if (panel.hidden) return;
    $('[data-notif-list]').innerHTML = notifs.length ? notifs.map(function (n) {
      return '<li class="' + (n.read ? '' : 'unread') + '"><span class="toast-ic">' + icon(n.icon) + '</span><div><b>' + esc(n.title) + '</b><p>' + esc(n.body) + '</p><time>' + ago(n.t) + '</time></div></li>';
    }).join('') : '<li class="empty-note">All caught up.</li>';
  }
  function toggleNotifs(force) {
    var show = force === undefined ? panel.hidden : force;
    panel.hidden = !show;
    var btn = $('[data-bell]'); if (btn) btn.setAttribute('aria-expanded', show ? 'true' : 'false');
    if (show) {
      renderNotifs();
      notifs.forEach(function (n) { n.read = true; }); store('ksan.notifs', notifs);
      setTimeout(function () { var b = $('[data-bell-n]'); if (b) b.hidden = true; }, 600);
      $('[data-notif-clear]').focus();
    }
  }
  on('notifs', renderNotifs);

  /* ================================================================ achievements */
  var ACH = [
    ['boot', 'Cleared for takeoff', 'Launch KSAN OS for the first time.', 'plane'],
    ['explorer', 'Explorer', 'Open five different apps.', 'files'],
    ['fullpanel', 'Full panel', 'Open every app at least once.', 'command'],
    ['palette', 'Command & control', 'Use the command palette.', 'search'],
    ['terminal', 'Terminal velocity', 'Run ten terminal commands.', 'terminal'],
    ['decor', 'Interior design', 'Change the wallpaper.', 'gallery'],
    ['night', 'Night ops', 'Switch to the dark theme.', 'clock'],
    ['checklist', 'Checklist complete', 'Tick off three tasks.', 'check'],
    ['scribe', 'Scribe', 'Write a quick note.', 'notes'],
    ['tminus', 'T-minus', 'Create a countdown.', 'clock'],
    ['planner', 'Flight plan filed', 'Add an event to the planner.', 'planner'],
    ['spotter', 'Plane spotter', 'Catch the paper plane.', 'plane'],
    ['dj', 'Cabin audio', 'Play a track in Music.', 'music'],
    ['holding', 'Holding pattern', 'Stay in KSAN OS for ten minutes.', 'clock'],
  ];
  var got = store('ksan.ach') || {};
  var stats = Object.assign({ cmds: 0, ticks: 0, apps: {} }, store('ksan.stats') || {});
  function saveStats() { store('ksan.stats', stats); }
  function award(id) {
    if (got[id]) return;
    var a = ACH.filter(function (x) { return x[0] === id; })[0];
    if (!a) return;
    got[id] = Date.now(); store('ksan.ach', got);
    notify('Achievement unlocked', a[1] + ': ' + a[2], 'star');
    emit('ach');
  }

  /* ================================================================ window manager */
  var layer = $('[data-layer]');
  var tasksBar = document.querySelector('[data-tasks]');
  var APPS = {};          // id -> app definition
  var W = {};             // id -> { el, body, chip }
  var z = 20;
  var positions = store('ksan.winpos') || {};
  var recent = store('ksan.recent') || [];
  var mobile = function () { return window.matchMedia('(max-width: 760px)').matches; };
  var WS_N = 4, curWs = clamp(parseInt(sessionStorage.getItem('ksan.ws') || '1', 10) || 1, 1, WS_N);
  function setWs(n, silent) {
    n = clamp(n, 1, WS_N); if (n === curWs && !silent) return;
    var dir = n > curWs ? 1 : -1; curWs = n;
    try { sessionStorage.setItem('ksan.ws', n); } catch (e) {}
    Object.keys(W).forEach(function (k) {
      var on = +W[k].el.dataset.ws === curWs;
      W[k].el.classList.toggle('off-ws', !on);
      if (W[k].chip) W[k].chip.hidden = !on;
    });
    if (!silent && !reduced()) { layer.classList.remove('ws-in-l', 'ws-in-r'); void layer.offsetWidth; layer.classList.add(dir > 0 ? 'ws-in-r' : 'ws-in-l'); }
    var f = frontId(); if (f) focusWin(f);
    emit('ws');
  }
  function moveToWs(id, n) {
    var w = W[id]; if (!w) return;
    w.el.dataset.ws = clamp(n, 1, WS_N); setWs(curWs, true); emit('ws');
    notify('Window moved', (APPS[id] ? APPS[id].title : id) + ' → workspace ' + n, 'command');
  }

  function app(def) { APPS[def.id] = def; }

  function launchOrigin(id) {
    var d = $('.dock-item[data-open="' + id + '"]') || $('.os-icons [data-open="' + id + '"]');
    return d ? d.getBoundingClientRect() : null;
  }
  function openApp(id, arg) {
    var a = APPS[id];
    if (!a) return;
    var w = W[id];
    if (w) {
      if (+w.el.dataset.ws !== curWs) setWs(+w.el.dataset.ws);
      w.el.hidden = false;
      if (w.chip) w.chip.classList.remove('is-min');
      if (a.onArg && arg !== undefined) a.onArg(w.body, arg);
      focusWin(id); syncDock();
      return w;
    }
    var el = document.createElement('section');
    el.className = 'win os-win';
    el.dataset.app = id;
    el.dataset.ws = curWs;
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', a.title);
    el.innerHTML = '<div class="win-bar" data-drag><span class="win-ic">' + icon(a.icon) + '</span><span class="win-title">' + esc(a.file || a.id + '.app') + '</span>' +
      (a.meta ? '<span class="win-meta" data-wmeta></span>' : '') +
      '<span class="win-ctrl"><button data-min aria-label="Minimize ' + esc(a.title) + '"></button><button data-max aria-label="Maximize ' + esc(a.title) + '"></button><button data-close aria-label="Close ' + esc(a.title) + '"></button></span></div>' +
      '<div class="win-body ' + (a.flush ? 'flush' : '') + '"></div><span class="win-resize" aria-hidden="true"></span>';
    layer.appendChild(el);
    var body = $('.win-body', el);
    w = W[id] = { el: el, body: body, chip: null };

    /* size and position: remembered, or cascaded */
    var area = layer.getBoundingClientRect();
    var p = positions[id];
    var width = Math.min(p && p.w || a.w || 460, area.width - 24);
    var n = Object.keys(W).length - 1;
    var x = p ? p.x : clamp((mobile() ? 12 : 210) + (n % 7) * 34, 12, Math.max(12, area.width - width - 12));
    var y = p ? p.y : clamp(24 + (n % 7) * 30, 8, Math.max(8, area.height - 260));
    el.style.left = clamp(x, -width + 120, area.width - 80) + 'px';
    el.style.top = clamp(y, 0, Math.max(0, area.height - 60)) + 'px';
    el.style.width = width + 'px';
    if (p && p.h) el.style.height = Math.min(p.h, area.height - 20) + 'px';
    else if (a.h) el.style.height = Math.min(a.h, area.height - 70) + 'px';

    /* launch animation from the icon that opened it */
    var o = launchOrigin(id);
    if (o && !reduced() && !mobile()) {
      var r = el.getBoundingClientRect();
      el.style.transformOrigin = (o.left + o.width / 2 - r.left) + 'px ' + (o.top + o.height / 2 - r.top) + 'px';
      el.classList.add('launching');
      setTimeout(function () { el.classList.remove('launching'); }, 420);
    }

    bindWin(id);
    a.render(body, arg, el);
    if (a.meta) a.meta($('[data-wmeta]', el));

    if (tasksBar) {
      var c = w.chip = document.createElement('button');
      c.type = 'button'; c.className = 'task'; c.textContent = a.file || a.id;
      c.addEventListener('click', function () {
        if (el.hidden) { el.hidden = false; c.classList.remove('is-min'); focusWin(id); }
        else if (el.classList.contains('is-front')) minimizeWin(id);
        else focusWin(id);
        syncDock();
      });
      tasksBar.appendChild(c);
    }
    focusWin(id);
    track(id);
    syncDock();
    emit('windows');
    return w;
  }
  function focusWin(id) {
    var w = W[id]; if (!w) return;
    z += 1; w.el.style.zIndex = z;
    Object.keys(W).forEach(function (k) {
      W[k].el.classList.toggle('is-front', k === id);
      if (W[k].chip) W[k].chip.classList.toggle('is-front', k === id);
    });
  }
  function minimizeWin(id) {
    var w = W[id]; if (!w) return;
    w.el.hidden = true;
    if (w.chip) w.chip.classList.add('is-min');
    syncDock(); emit('windows');
  }
  function closeWin(id) {
    var w = W[id]; if (!w) return;
    var a = APPS[id];
    if (a && a.onClose) a.onClose();
    var done = function () { w.el.remove(); if (w.chip) w.chip.remove(); delete W[id]; syncDock(); emit('windows'); };
    if (reduced()) done();
    else { w.el.classList.add('closing'); setTimeout(done, 160); }
  }
  function frontId() {
    var best = null, bz = -1;
    Object.keys(W).forEach(function (k) { var zz = +W[k].el.style.zIndex || 0; if (!W[k].el.hidden && +W[k].el.dataset.ws === curWs && zz > bz) { bz = zz; best = k; } });
    return best;
  }
  function savePos(id) {
    var el = W[id].el;
    positions[id] = { x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.style.height ? el.offsetHeight : 0 };
    store('ksan.winpos', positions);
  }
  function bindWin(id) {
    var el = W[id].el, bar = $('[data-drag]', el);
    el.addEventListener('pointerdown', function () { focusWin(id); });
    $('[data-min]', el).addEventListener('click', function () { minimizeWin(id); });
    $('[data-max]', el).addEventListener('click', function () { el.classList.toggle('is-max'); });
    $('[data-close]', el).addEventListener('click', function () { closeWin(id); });
    bar.addEventListener('dblclick', function (e) { if (!e.target.closest('button')) el.classList.toggle('is-max'); });
    bar.addEventListener('contextmenu', function (e) { e.preventDefault(); e.stopPropagation(); focusWin(id); winMenu(id, e.clientX, e.clientY); });
    bar.addEventListener('pointerdown', function (e) {
      if (e.target.closest('button') || mobile() || el.classList.contains('is-max') || e.button !== 0) return;
      var area = layer.getBoundingClientRect(), r = el.getBoundingClientRect();
      if (el.dataset.snap) {   /* dragging a snapped window restores its old size */
        var pre = JSON.parse(el.dataset.snap); delete el.dataset.snap;
        el.style.width = pre.w + 'px'; el.style.height = pre.h ? pre.h + 'px' : '';
        r = { left: e.clientX - pre.w / 2, top: r.top, width: pre.w };
      }
      var dx = e.clientX - r.left, dy = e.clientY - r.top, zone = null;
      el.classList.add('dragging'); bar.setPointerCapture(e.pointerId);
      function mv(ev) {
        el.style.left = clamp(ev.clientX - area.left - dx, -r.width + 100, area.width - 80) + 'px';
        el.style.top = clamp(ev.clientY - area.top - dy, 0, area.height - 40) + 'px';
        var px = ev.clientX - area.left, py = ev.clientY - area.top;
        zone = px < 14 ? 'left' : px > area.width - 14 ? 'right' : py < 4 ? 'max' : null;
        ghost(zone);
      }
      function up() {
        el.classList.remove('dragging'); bar.removeEventListener('pointermove', mv); bar.removeEventListener('pointerup', up);
        ghost(null); if (zone) snap(id, zone); else savePos(id);
      }
      bar.addEventListener('pointermove', mv); bar.addEventListener('pointerup', up);
    });
    var rz = $('.win-resize', el);
    rz.addEventListener('pointerdown', function (e) {
      if (mobile() || el.classList.contains('is-max')) return;
      e.preventDefault(); e.stopPropagation();
      var sx = e.clientX, sy = e.clientY, sw = el.offsetWidth, sh = el.offsetHeight;
      rz.setPointerCapture(e.pointerId); el.classList.add('dragging');
      function mv(ev) {
        el.style.width = clamp(sw + ev.clientX - sx, 280, 1400) + 'px';
        el.style.height = clamp(sh + ev.clientY - sy, 180, 1200) + 'px';
      }
      function up() { el.classList.remove('dragging'); rz.removeEventListener('pointermove', mv); rz.removeEventListener('pointerup', up); savePos(id); }
      rz.addEventListener('pointermove', mv); rz.addEventListener('pointerup', up);
    });
  }
  /* ---------- snapping ---------- */
  var ghostEl = null;
  function ghost(zone) {
    if (!ghostEl) { ghostEl = document.createElement('div'); ghostEl.className = 'snap-ghost'; layer.appendChild(ghostEl); }
    ghostEl.className = 'snap-ghost' + (zone ? ' z-' + zone : '');
  }
  function snap(id, zone) {
    var el = W[id].el, area = layer.getBoundingClientRect(), h = area.height - 84;
    if (zone === 'max') { el.classList.add('is-max'); return; }
    el.dataset.snap = JSON.stringify({ w: el.offsetWidth, h: el.style.height ? el.offsetHeight : 0 });
    el.classList.remove('is-max');
    var half = Math.floor((area.width - 24) / 2);
    el.style.width = half + 'px'; el.style.height = h + 'px'; el.style.top = '8px';
    el.style.left = (zone === 'left' ? 8 : area.width - half - 8) + 'px';
  }
  /* ---------- title-bar menu ---------- */
  function winMenu(id, x, y) {
    var el = W[id].el, items = [
      ['Minimize', 'down', function () { minimizeWin(id); }],
      [el.classList.contains('is-max') ? 'Restore' : 'Maximize', 'up', function () { el.classList.toggle('is-max'); }],
      ['Snap left', 'left', function () { snap(id, 'left'); }],
      ['Snap right', 'right', function () { snap(id, 'right'); }],
    ];
    for (var n = 1; n <= WS_N; n++) (function (n) { if (n !== +el.dataset.ws) items.push(['Move to workspace ' + n, 'command', function () { moveToWs(id, n); }]); })(n);
    items.push(['Close', 'trash', function () { closeWin(id); }]);
    showMenu(items, x, y, [4, items.length - 1]);
  }
  function track(id) {
    recent = recent.filter(function (r) { return r.id !== id; });
    recent.unshift({ id: id, t: Date.now() });
    recent = recent.slice(0, 12); store('ksan.recent', recent);
    stats.apps[id] = (stats.apps[id] || 0) + 1; saveStats();
    var distinct = Object.keys(stats.apps).filter(function (k) { return APPS[k] && !APPS[k].hidden; });
    if (distinct.length >= 5) award('explorer');
    if (Object.keys(APPS).filter(function (k) { return !APPS[k].hidden; }).every(function (k) { return stats.apps[k]; })) award('fullpanel');
    emit('recent');
  }
  function syncDock() {
    $$('[data-dock] [data-open]').forEach(function (d) { d.classList.toggle('is-open', !!W[d.dataset.open]); });
  }
  function cascade() {
    var i = 0;
    Object.keys(W).filter(function (k) { return +W[k].el.dataset.ws === curWs; }).forEach(function (k) {
      var el = W[k].el; el.hidden = false; el.classList.remove('is-max'); delete el.dataset.snap;
      el.style.left = (210 + i * 32) + 'px'; el.style.top = (20 + i * 28) + 'px'; i++;
      if (W[k].chip) W[k].chip.classList.remove('is-min');
      savePos(k);
    });
    syncDock();
  }
  function closeAll() { Object.keys(W).forEach(closeWin); }

  /* ================================================================ shared stores */
  var tasks = store('ksan.tasks') || [
    { id: uid(), text: 'Trace Civic front speaker wiring', done: false },
    { id: uid(), text: 'Switch the Civic to 5W-30 for winter', done: false },
    { id: uid(), text: 'Test the radar sweep on the bench', done: false },
  ];
  function saveTasks() { store('ksan.tasks', tasks); emit('tasks'); }
  var notes = store('ksan.notes') || [{ id: uid(), title: 'Scratchpad', body: 'Quick notes save automatically in this browser.', t: Date.now() }];
  function saveNotes() { store('ksan.notes', notes); emit('notes'); }
  var myEvents = store('ksan.events') || [];
  function allEvents() {
    return (D.events || []).map(function (e) { return Object.assign({ builtin: true }, e); }).concat(myEvents)
      .sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
  }
  var myCounts = store('ksan.countdowns') || [];
  function allCounts() {
    return (D.countdowns || []).map(function (c) { return Object.assign({ builtin: true }, c); }).concat(myCounts)
      .map(function (c) { return Object.assign({}, c, { ms: new Date(c.date).getTime() }); })
      .filter(function (c) { return isFinite(c.ms); }).sort(function (a, b) { return a.ms - b.ms; });
  }
  function nextCount() { var n = Date.now(); return allCounts().filter(function (c) { return c.ms > n; })[0]; }
  function addCountdown(title, date) {
    myCounts.push({ id: uid(), title: clean(title, 60), date: date });
    store('ksan.countdowns', myCounts); award('tminus'); emit('counts');
  }
  function dhm(ms) {
    if (ms <= 0) return 'now';
    var d = Math.floor(ms / 864e5), h = Math.floor(ms / 36e5) % 24, m = Math.floor(ms / 6e4) % 60;
    return (d ? d + 'd ' : '') + h + 'h ' + pad(m) + 'm';
  }
  function phasePct(p) { return Math.round(100 * p.phases.filter(function (x) { return x[1] === 'done'; }).length / p.phases.length); }

  /* ================================================================ music (generated live; no recordings) */
  var Music = (function () {
    var TRACKS = [
      { title: 'Cruise', sub: 'FL350 · warm pads', root: 220, prog: [[0, 4, 7, 11], [5, 9, 12, 16], [2, 5, 9, 12], [7, 11, 14, 17]], wave: 'sine', len: 4.2 },
      { title: 'Night approach', sub: 'Low and slow', root: 196, prog: [[0, 3, 7, 10], [8, 12, 15, 19], [5, 8, 12, 15], [7, 10, 14, 17]], wave: 'triangle', len: 5 },
      { title: 'Hangar hum', sub: 'Shop ambience', root: 164.8, prog: [[0, 7, 12, 16], [2, 9, 14, 17], [4, 7, 11, 16], [5, 9, 12, 19]], wave: 'sine', len: 3.6 },
    ];
    var ctx = null, master = null, analyser = null, timer = null, step = 0, voices = [];
    var st = { i: 0, playing: false, vol: 0.5 };
    function hz(root, semi) { return root * Math.pow(2, semi / 12); }
    function ensure() {
      if (ctx) return true;
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain(); master.gain.value = st.vol * 0.25;
      analyser = ctx.createAnalyser(); analyser.fftSize = 64;
      master.connect(analyser); analyser.connect(ctx.destination);
      return true;
    }
    function chord() {
      var t = TRACKS[st.i], notes = t.prog[step % t.prog.length], now = ctx.currentTime, L = t.len;
      notes.forEach(function (semi, k) {
        var o = ctx.createOscillator(), g = ctx.createGain();
        o.type = t.wave; o.frequency.value = hz(t.root, semi - (k === 0 ? 12 : 0));
        o.detune.value = (Math.random() - .5) * 8;
        g.gain.setValueAtTime(0, now);
        g.gain.linearRampToValueAtTime(k === 0 ? .22 : .12, now + L * .35);
        g.gain.linearRampToValueAtTime(0, now + L * 1.15);
        o.connect(g); g.connect(master); o.start(now); o.stop(now + L * 1.2);
        voices.push(o);
      });
      voices = voices.slice(-16);
      step++;
    }
    function play() {
      if (!ensure()) { notify('Audio unavailable', 'This browser has no Web Audio support.', 'music'); return; }
      ctx.resume(); st.playing = true; step = 0; chord();
      clearInterval(timer); timer = setInterval(chord, TRACKS[st.i].len * 1000);
      award('dj'); emit('music');
    }
    function pause() {
      st.playing = false; clearInterval(timer);
      if (master && ctx) { master.gain.setTargetAtTime(0, ctx.currentTime, .3); setTimeout(function () { if (!st.playing && master) master.gain.value = st.vol * .25; voices.forEach(function (v) { try { v.stop(); } catch (e) {} }); voices = []; }, 900); }
      emit('music');
    }
    return {
      tracks: TRACKS, state: st,
      toggle: function () { st.playing ? pause() : play(); },
      play: play, pause: pause,
      go: function (d) { var was = st.playing; if (was) pause(); st.i = (st.i + d + TRACKS.length) % TRACKS.length; if (was) setTimeout(play, 950); emit('music'); },
      pick: function (i) { var was = st.playing; if (was) pause(); st.i = i; setTimeout(play, was ? 950 : 0); },
      volume: function (v) { st.vol = v; if (master && ctx) master.gain.setTargetAtTime(v * .25, ctx.currentTime, .05); },
      levels: function () { if (!analyser || !st.playing) return null; var a = new Uint8Array(analyser.frequencyBinCount); analyser.getByteFrequencyData(a); return a; },
    };
  })();

  /* ================================================================ weather (Open-Meteo, no key) */
  var WMO = { 0: ['Clear', 'sun'], 1: ['Mostly clear', 'sun'], 2: ['Partly cloudy', 'cloud'], 3: ['Overcast', 'cloud'], 45: ['Fog', 'fog'], 48: ['Rime fog', 'fog'],
    51: ['Light drizzle', 'rain'], 53: ['Drizzle', 'rain'], 55: ['Heavy drizzle', 'rain'], 56: ['Freezing drizzle', 'rain'], 57: ['Freezing drizzle', 'rain'],
    61: ['Light rain', 'rain'], 63: ['Rain', 'rain'], 65: ['Heavy rain', 'rain'], 66: ['Freezing rain', 'rain'], 67: ['Freezing rain', 'rain'],
    71: ['Light snow', 'snow'], 73: ['Snow', 'snow'], 75: ['Heavy snow', 'snow'], 77: ['Snow grains', 'snow'], 80: ['Showers', 'rain'], 81: ['Showers', 'rain'], 82: ['Heavy showers', 'rain'],
    85: ['Snow showers', 'snow'], 86: ['Snow showers', 'snow'], 95: ['Thunderstorm', 'storm'], 96: ['Thunderstorm', 'storm'], 99: ['Thunderstorm', 'storm'] };
  var WX_IC = {
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/>',
    cloud: I.cloud, fog: '<path d="M4 10h16M6 14h12M8 18h8M7 6h10"/>',
    rain: I.cloud + '<path d="M9 21l1-2M13 21l1-2"/>', snow: I.cloud + '<path d="M9 21h.01M13 21h.01M11 19h.01"/>', storm: I.cloud + '<path d="m12 18-1.5 3h3L12 24"/>'
  };
  function wxIcon(k) { return '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (WX_IC[k] || WX_IC.cloud) + '</svg>'; }
  var wx = { state: 'idle', data: store('ksan.wx') };
  function fetchWeather(force) {
    if (!S.weather) { wx.state = 'unset'; emit('wx'); return; }
    if (!force && wx.data && wx.data.key === S.weather.lat + ',' + S.weather.lon && Date.now() - wx.data.t < 30 * 60e3) { wx.state = 'ok'; emit('wx'); return; }
    if (!navigator.onLine) { wx.state = wx.data ? 'stale' : 'offline'; emit('wx'); return; }
    wx.state = 'loading'; emit('wx');
    var u = 'https://api.open-meteo.com/v1/forecast?latitude=' + encodeURIComponent(S.weather.lat) + '&longitude=' + encodeURIComponent(S.weather.lon) +
      '&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=4' +
      (S.units === 'imperial' ? '&temperature_unit=fahrenheit&wind_speed_unit=mph' : '');
    fetch(u).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (j) {
      if (!j.current || !j.daily) throw new Error('bad data');
      wx.data = { t: Date.now(), key: S.weather.lat + ',' + S.weather.lon, units: S.units, cur: j.current, daily: j.daily };
      store('ksan.wx', wx.data); wx.state = 'ok'; emit('wx');
    }).catch(function () { wx.state = wx.data ? 'stale' : 'error'; emit('wx'); });
  }
  function geocode(q) {
    return fetch('https://geocoding-api.open-meteo.com/v1/search?count=5&language=en&format=json&name=' + encodeURIComponent(clean(q, 60)))
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (j) { return (j.results || []).map(function (x) { return { name: [x.name, x.admin1, x.country_code].filter(Boolean).join(', '), lat: +x.latitude.toFixed(3), lon: +x.longitude.toFixed(3) }; }); });
  }
  function useMyLocation(done) {
    if (!navigator.geolocation) { done('Location isn\'t available in this browser.'); return; }
    navigator.geolocation.getCurrentPosition(function (p) {
      S.weather = { name: 'Current location', lat: +p.coords.latitude.toFixed(2), lon: +p.coords.longitude.toFixed(2) };
      saveSettings(); fetchWeather(true); done();
    }, function () { done('Location permission was denied.'); }, { timeout: 10000, maximumAge: 6e5 });
  }

  /* ================================================================ apps */
  function tabs(body, names, onSel) {
    var bar = '<div class="seg" role="tablist">' + names.map(function (n, i) { return '<button type="button" role="tab" aria-selected="' + (i ? 'false' : 'true') + '" data-tab="' + i + '">' + esc(n) + '</button>'; }).join('') + '</div>';
    return { html: bar, bind: function () {
      var bs = $$('.seg [role=tab]', body);
      bs.forEach(function (b, i) {
        b.addEventListener('click', function () { bs.forEach(function (x) { x.setAttribute('aria-selected', x === b ? 'true' : 'false'); }); onSel(i); });
        b.addEventListener('keydown', function (e) {
          if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
          var j = (i + (e.key === 'ArrowRight' ? 1 : -1) + bs.length) % bs.length; bs[j].focus(); bs[j].click();
        });
      });
      onSel(0);
    } };
  }
  function empty(t) { return '<p class="empty-note">' + esc(t) + '</p>'; }
  function lifetime(body, ev, fn) { on(ev, function () { if (body.isConnected) fn(); }); }

  /* ---------- Command Center ---------- */
  app({ id: 'command', title: 'Command Center', file: 'command.app', icon: 'command', w: 620, dock: true, desk: true, keys: 'dashboard home overview widgets',
    render: function (body) {
      function draw() {
        var h = new Date().getHours(), greet = h < 5 ? 'Late night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
        var open = tasks.filter(function (t) { return !t.done; }).length, nc = nextCount();
        var pins = ['planner', 'projects', 'library', 'aviation', 'terminal', 'notes'];
        var order = widgetOrder();
        body.innerHTML =
          '<div class="cc-head"><div><span class="label">' + esc(new Date().toLocaleDateString('en-CA', { weekday: 'long', month: 'long', day: 'numeric' })) + '</span><h2>' + greet + '.</h2></div>' +
          '<button class="btn" type="button" data-pal>' + icon('search') + 'Search <span class="kbd">Ctrl K</span></button></div>' +
          '<div class="tiles">' +
            '<button type="button" class="tile" data-go="planner"><span class="label">Open tasks</span><b>' + open + '</b><span>' + (tasks.length - open) + ' done</span></button>' +
            '<button type="button" class="tile" data-go="planner"><span class="label">Next countdown</span><b>' + (nc ? esc(dhm(nc.ms - Date.now())) : '—') + '</b><span>' + (nc ? esc(nc.title) : 'none set') + '</span></button>' +
            '<button type="button" class="tile" data-go="projects"><span class="label">Active projects</span><b>' + (D.projects || []).filter(function (p) { return p.status === 'active'; }).length + '</b><span>' + (D.projects || []).length + ' total</span></button>' +
            '<button type="button" class="tile" data-go="goals"><span class="label">Achievements</span><b>' + Object.keys(got).length + '/' + ACH.length + '</b><span>' + unread() + ' unread alerts</span></button>' +
          '</div>' +
          '<div class="cc-grid"><section><span class="label">Quick launch</span><div class="pins">' + pins.map(function (id) { return '<button type="button" data-go="' + id + '">' + icon(APPS[id].icon) + '<span>' + esc(APPS[id].title) + '</span></button>'; }).join('') + '</div>' +
          '<span class="label" style="margin-top:18px">Recently opened</span><ul class="rlist">' + (recent.filter(function (r) { return APPS[r.id] && r.id !== 'command'; }).slice(0, 5).map(function (r) {
            return '<li><button type="button" data-go="' + r.id + '">' + icon(APPS[r.id].icon) + '<span>' + esc(APPS[r.id].title) + '</span><time>' + ago(r.t) + '</time></button></li>';
          }).join('') || '<li class="empty-note">Nothing yet.</li>') + '</ul></section>' +
          '<section><span class="label">Desktop widgets</span><ul class="warrange">' + order.map(function (o, i) {
            var wd = WIDGETS[o.id]; if (!wd) return '';
            return '<li><label><input type="checkbox" data-wtoggle="' + o.id + '"' + (o.on ? ' checked' : '') + '> ' + icon(wd.icon) + esc(wd.title) + '</label>' +
              '<span><button type="button" class="icon-btn" data-wmove="' + i + ',-1" aria-label="Move ' + esc(wd.title) + ' up"' + (i ? '' : ' disabled') + '>' + icon('up') + '</button>' +
              '<button type="button" class="icon-btn" data-wmove="' + i + ',1" aria-label="Move ' + esc(wd.title) + ' down"' + (i < order.length - 1 ? '' : ' disabled') + '>' + icon('down') + '</button></span></li>';
          }).join('') + '</ul></section></div>';
        $$('[data-go]', body).forEach(function (b) { b.addEventListener('click', function () { openApp(b.dataset.go); }); });
        $('[data-pal]', body).addEventListener('click', openPalette);
        $$('[data-wtoggle]', body).forEach(function (c) { c.addEventListener('change', function () { setWidget(c.dataset.wtoggle, c.checked); }); });
        $$('[data-wmove]', body).forEach(function (b) { b.addEventListener('click', function () { var p = b.dataset.wmove.split(','); moveWidget(+p[0], +p[1]); var f = $('[data-wmove="' + (+p[0] + +p[1]) + ',' + p[1] + '"]', body); if (f && !f.disabled) f.focus(); }); });
      }
      draw();
      ['tasks', 'recent', 'widgets', 'notifs', 'counts', 'ach'].forEach(function (ev) { lifetime(body, ev, draw); });
    } });

  /* ---------- Planner ---------- */
  app({ id: 'planner', title: 'Planner', file: 'planner.app', icon: 'planner', w: 700, dock: true, desk: true, keys: 'calendar events tasks schedule countdown milestones',
    render: function (body) {
      var view = new Date(); view.setDate(1);
      var sel = ymd(new Date());
      function draw() {
        var y = view.getFullYear(), m = view.getMonth(), first = (new Date(y, m, 1).getDay() + 6) % 7, days = new Date(y, m + 1, 0).getDate();
        var evs = allEvents(), today = ymd(new Date());
        var cells = '';
        for (var i = 0; i < first; i++) cells += '<span class="cal-pad"></span>';
        for (var d = 1; d <= days; d++) {
          var key = y + '-' + pad(m + 1) + '-' + pad(d), list = evs.filter(function (e) { return e.date === key; });
          cells += '<button type="button" class="cal-day' + (key === today ? ' today' : '') + (key === sel ? ' sel' : '') + '" data-day="' + key + '" aria-label="' + d + ' ' + MONTHS[m] + (list.length ? ', ' + list.length + ' events' : '') + '"' + (key === sel ? ' aria-pressed="true"' : '') + '>' +
            d + (list.length ? '<i>' + list.slice(0, 3).map(function (e) { return '<em class="t-' + esc(e.type) + '"></em>'; }).join('') + '</i>' : '') + '</button>';
        }
        var selList = evs.filter(function (e) { return e.date === sel; });
        var up = evs.filter(function (e) { return e.date >= today; }).slice(0, 6);
        var counts = allCounts().filter(function (c) { return c.ms > Date.now(); });
        body.innerHTML = '<div class="planner"><div class="cal">' +
          '<div class="cal-head"><button type="button" class="icon-btn" data-nav="-1" aria-label="Previous month">' + icon('left') + '</button><b>' + MONTHS[m] + ' ' + y + '</b><button type="button" class="icon-btn" data-nav="1" aria-label="Next month">' + icon('right') + '</button><button type="button" class="btn small" data-today>Today</button></div>' +
          '<div class="cal-dow">' + ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(function (x) { return '<span>' + x + '</span>'; }).join('') + '</div>' +
          '<div class="cal-grid">' + cells + '</div>' +
          '<div class="legend"><span><em class="t-event"></em>event</span><span><em class="t-task"></em>task</span><span><em class="t-milestone"></em>milestone</span></div></div>' +
          '<div class="plan-side"><section><span class="label">' + esc(parseDay(sel).toLocaleDateString('en-CA', { weekday: 'short', month: 'short', day: 'numeric' })) + '</span><ul class="evlist">' +
            (selList.map(function (e) { return '<li><em class="t-' + esc(e.type) + '"></em><span>' + esc(e.title) + (e.example ? ' <small class="ex">example</small>' : '') + '</span>' +
              '<button type="button" class="icon-btn" data-cd="' + esc(e.date) + '|' + esc(e.title) + '" aria-label="Add countdown to ' + esc(e.title) + '">' + icon('clock') + '</button>' +
              (e.builtin ? '' : '<button type="button" class="icon-btn" data-del="' + esc(e.id) + '" aria-label="Delete ' + esc(e.title) + '">' + icon('trash') + '</button>') + '</li>'; }).join('') || '<li class="empty-note">Nothing scheduled.</li>') + '</ul>' +
            '<form class="addform" data-add novalidate><input class="input" name="t" maxlength="60" placeholder="Add to this day…" aria-label="New item title" required><select class="input" name="k" aria-label="Type"><option value="event">Event</option><option value="task">Task</option><option value="milestone">Milestone</option></select><button class="btn primary" type="submit" aria-label="Add">' + icon('plus') + '</button></form></section>' +
          '<section><span class="label">Upcoming</span><ul class="evlist compact">' + (up.map(function (e) { return '<li><em class="t-' + esc(e.type) + '"></em><span>' + esc(e.title) + '</span><time>' + esc(parseDay(e.date).toLocaleDateString('en-CA', { month: 'short', day: 'numeric' })) + '</time></li>'; }).join('') || '<li class="empty-note">Clear skies.</li>') + '</ul></section>' +
          '<section><span class="label">Countdowns</span><ul class="evlist compact">' + (counts.map(function (c) { return '<li>' + icon('clock') + '<span>' + esc(c.title) + '</span><time>' + esc(dhm(c.ms - Date.now())) + '</time>' + (c.builtin ? '' : '<button type="button" class="icon-btn" data-delc="' + esc(c.id) + '" aria-label="Delete countdown">' + icon('trash') + '</button>') + '</li>'; }).join('') || '<li class="empty-note">None yet.</li>') + '</ul></section></div></div>';
        $$('[data-nav]', body).forEach(function (b) { b.addEventListener('click', function () { view.setMonth(view.getMonth() + +b.dataset.nav); draw(); }); });
        $('[data-today]', body).addEventListener('click', function () { view = new Date(); view.setDate(1); sel = ymd(new Date()); draw(); });
        $$('[data-day]', body).forEach(function (b) { b.addEventListener('click', function () { sel = b.dataset.day; draw(); var f = $('[data-day="' + sel + '"]', body); if (f) f.focus(); }); });
        $$('[data-del]', body).forEach(function (b) { b.addEventListener('click', function () { myEvents = myEvents.filter(function (e) { return e.id !== b.dataset.del; }); store('ksan.events', myEvents); emit('events'); }); });
        $$('[data-delc]', body).forEach(function (b) { b.addEventListener('click', function () { myCounts = myCounts.filter(function (c) { return c.id !== b.dataset.delc; }); store('ksan.countdowns', myCounts); emit('counts'); }); });
        $$('[data-cd]', body).forEach(function (b) { b.addEventListener('click', function () { var p = b.dataset.cd.split('|'); addCountdown(p[1], p[0] + 'T09:00'); notify('Countdown added', p[1], 'clock'); }); });
        $('[data-add]', body).addEventListener('submit', function (e) {
          e.preventDefault(); var t = clean(this.t.value, 60);
          if (!t) { this.t.focus(); return; }
          myEvents.push({ id: uid(), date: sel, title: t, type: ['event', 'task', 'milestone'].indexOf(this.k.value) > -1 ? this.k.value : 'event' });
          store('ksan.events', myEvents); award('planner'); emit('events');
          var inp = $('[data-add] [name=t]', body); if (inp) inp.focus();
        });
      }
      draw();
      ['events', 'counts'].forEach(function (ev) { lifetime(body, ev, draw); });
    } });

  /* ---------- Projects Hub ---------- */
  function projectWindow(p) {
    var id = 'prj-' + p.id;
    if (!APPS[id]) app({ id: id, hidden: true, title: p.name, file: p.id + '.prj', icon: 'projects', w: 560,
      render: function (body) {
        var pc = phasePct(p);
        body.innerHTML = '<div class="prj"><div class="prj-head"><span class="label">' + esc(p.code) + '</span><h2>' + esc(p.name) + '</h2><p class="muted">' + fmt(p.summary) + '</p>' +
          '<div class="prj-meter"><span class="pill ' + (p.status === 'active' ? 'active' : p.status === 'paused' ? 'paused' : 'done') + '">' + esc(p.status) + '</span><div class="progress"><i style="--p:' + pc + '%"></i></div><b>' + pc + '%</b></div></div>' +
          '<ol class="phases">' + p.phases.map(function (x) { return '<li class="' + esc(x[1]) + '">' + esc(x[0]) + '</li>'; }).join('') + '</ol>' +
          '<dl class="docs">' + (p.docs || []).map(function (d) { return '<dt>' + esc(d[0]) + '</dt><dd>' + fmt(d[1]) + '</dd>'; }).join('') + '</dl>' +
          '<span class="label">Gallery</span><div class="ph-row">' + (p.gallery || []).map(function (g, i) { return placeholder(g, i); }).join('') + '</div>' +
          '<div class="actions"><a class="btn primary" href="' + esc(p.page) + '">Open full write-up →</a><div class="stack">' + p.tags.map(function (t) { return '<span class="tag plain">' + esc(t) + '</span>'; }).join('') + '</div></div></div>';
      } });
    openApp(id);
  }
  function placeholder(label, i) {
    var pats = ['<path d="M0 30h120M0 60h120M30 0v90M60 0v90M90 0v90" stroke-dasharray="2 4"/><circle cx="60" cy="45" r="16"/><path d="M44 45h32M60 29v32"/>',
      '<rect x="22" y="22" width="76" height="46" rx="4"/><path d="M22 52l20-14 16 12 12-8 28 18"/>',
      '<path d="M10 70 40 30l22 22 16-14 32 32"/><circle cx="88" cy="24" r="7"/>'];
    return '<figure class="ph"><svg viewBox="0 0 120 90" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1">' + pats[i % pats.length] + '</svg><figcaption>' + esc(label) + '<span>photo pending</span></figcaption></figure>';
  }
  app({ id: 'projects', title: 'Projects Hub', file: 'projects.hub', icon: 'projects', w: 640, dock: true, desk: true, keys: 'builds work progress gear civic ac',
    render: function (body) {
      body.innerHTML = '<div class="hub">' + (D.projects || []).map(function (p, i) {
        var pc = phasePct(p), now = (p.phases.filter(function (x) { return x[1] === 'now'; })[0] || ['Complete'])[0];
        return '<button type="button" class="hub-card" data-p="' + i + '"><span class="hub-top"><span class="label">' + esc(p.code) + '</span><span class="pill ' + (p.status === 'active' ? 'active' : p.status === 'paused' ? 'paused' : 'done') + '">' + esc(p.status) + '</span></span>' +
          '<b>' + esc(p.name) + '</b><span class="muted">' + fmt(p.summary) + '</span>' +
          '<span class="ring" style="--p:' + pc + '"><span>' + pc + '%</span></span><span class="hub-now">' + icon('pulse') + esc(now) + '</span></button>';
      }).join('') + '</div><p class="fine">Progress = phases complete. Open a card for docs and gallery.</p>';
      $$('[data-p]', body).forEach(function (b) { b.addEventListener('click', function () { projectWindow(D.projects[+b.dataset.p]); }); });
    } });

  /* ---------- Knowledge Library ---------- */
  app({ id: 'library', title: 'Knowledge Library', file: 'library.app', icon: 'library', w: 720, h: 470, dock: true, desk: true, flush: true, keys: 'notes reference search knowledge boolean arinc',
    render: function (body, arg) {
      var cats = ['All'].concat((D.library || []).map(function (n) { return n.cat; }).filter(function (c, i, a) { return a.indexOf(c) === i; })).concat(['Resources']);
      var cat = 'All', q = '', cur = 0;
      body.innerHTML = '<div class="lib"><nav class="lib-cats" aria-label="Collections">' + cats.map(function (c) { return '<button type="button" data-c="' + esc(c) + '">' + esc(c) + '</button>'; }).join('') + '</nav>' +
        '<div class="lib-list"><input class="input" type="search" placeholder="Search the library…" aria-label="Search the library" data-q maxlength="60"><ul data-list></ul></div><article class="lib-read" data-read aria-live="polite"></article></div>';
      function items() {
        return (D.library || []).filter(function (n) { return (cat === 'All' || n.cat === cat) && (!q || (n.title + ' ' + n.body + ' ' + n.cat).toLowerCase().indexOf(q) > -1); });
      }
      function draw() {
        $$('[data-c]', body).forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.c === cat ? 'true' : 'false'); });
        var L = $('[data-list]', body), R = $('[data-read]', body);
        if (cat === 'Resources') {
          L.innerHTML = (D.resources || []).map(function (r) { return '<li><a href="' + esc(r[1]) + '" target="_blank" rel="noopener noreferrer">' + esc(r[0]) + '<span>' + esc(r[1].replace(/^https?:\/\//, '').split('/')[0]) + ' ↗</span></a></li>'; }).join('');
          R.innerHTML = '<span class="label">Resources</span><h3>Saved references</h3><p class="muted">Official sources worth keeping close. Links open in a new tab.</p>';
          return;
        }
        var it = items(); cur = clamp(cur, 0, Math.max(0, it.length - 1));
        L.innerHTML = it.map(function (n, i) { return '<li><button type="button" data-n="' + i + '"' + (i === cur ? ' aria-current="true"' : '') + '><b>' + esc(n.title) + '</b><span>' + esc(n.cat) + '</span></button></li>'; }).join('') || '<li class="empty-note">No matches.</li>';
        var n = it[cur];
        R.innerHTML = n ? '<span class="label">' + esc(n.cat) + '</span><h3>' + esc(n.title) + '</h3><p>' + fmt(n.body) + '</p>' : '';
        $$('[data-n]', L).forEach(function (b) { b.addEventListener('click', function () { cur = +b.dataset.n; draw(); var f = $('[data-n="' + cur + '"]', body); if (f) f.focus(); }); });
      }
      $$('[data-c]', body).forEach(function (b) { b.addEventListener('click', function () { cat = b.dataset.c; cur = 0; draw(); }); });
      $('[data-q]', body).addEventListener('input', function () { q = clean(this.value, 60).toLowerCase(); cur = 0; draw(); });
      if (arg) { q = String(arg).toLowerCase(); $('[data-q]', body).value = arg; }
      draw();
    } });

  /* ---------- Analytics ---------- */
  app({ id: 'analytics', title: 'Analytics', file: 'analytics.app', icon: 'analytics', w: 660, dock: true, keys: 'stats charts graphs progress usage',
    render: function (body) {
      function draw() {
        var P = D.projects || [], done = tasks.filter(function (t) { return t.done; }).length, tp = tasks.length ? Math.round(done / tasks.length * 100) : 0;
        var M = D.milestones || [], md = M.filter(function (m) { return m.state === 'done'; }).length;
        var usage = Object.keys(stats.apps).filter(function (k) { return APPS[k] && !APPS[k].hidden; }).map(function (k) { return [k, stats.apps[k]]; }).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 6);
        var umax = usage.length ? usage[0][1] : 1;
        var C = 2 * Math.PI * 34;
        body.innerHTML = '<div class="an">' +
          '<div class="tiles">' +
            '<div class="tile"><span class="label">Projects</span><b>' + P.length + '</b><span>' + P.filter(function (p) { return p.status === 'active'; }).length + ' active</span></div>' +
            '<div class="tile"><span class="label">Milestones</span><b>' + md + '/' + M.length + '</b><span>completed</span></div>' +
            '<div class="tile"><span class="label">Notes</span><b>' + notes.length + '</b><span>in this browser</span></div>' +
            '<div class="tile"><span class="label">Achievements</span><b>' + Object.keys(got).length + '</b><span>of ' + ACH.length + '</span></div>' +
          '</div><div class="an-grid">' +
          '<section><span class="label">Project progress · phases complete</span>' + P.map(function (p) { var pc = phasePct(p); return '<div class="hbar"><span>' + esc(p.name) + '</span><div class="progress"><i style="--p:' + pc + '%"></i></div><b>' + pc + '%</b></div>'; }).join('') + '</section>' +
          '<section class="donut-wrap"><span class="label">Task completion</span><svg viewBox="0 0 80 80" class="donut" role="img" aria-label="' + tp + '% of tasks complete"><circle cx="40" cy="40" r="34"/><circle cx="40" cy="40" r="34" class="fg" stroke-dasharray="' + (C * tp / 100).toFixed(1) + ' ' + C.toFixed(1) + '"/><text x="40" y="44">' + tp + '%</text></svg><span class="muted">' + done + ' of ' + tasks.length + ' tasks</span></section>' +
          '<section class="wide"><span class="label">App usage · opens in this browser</span>' + (usage.length ? '<div class="vbars">' + usage.map(function (u) { return '<div><i style="height:' + Math.max(6, u[1] / umax * 100) + '%"></i><b>' + u[1] + '</b><span>' + esc(APPS[u[0]].title.split(' ')[0]) + '</span></div>'; }).join('') + '</div>' : empty('Open a few apps to see usage.')) + '</section>' +
          '<section class="wide"><span class="label">Goal track</span><div class="goal-track">' + M.map(function (m) { return '<span class="gt st-' + esc(m.state) + '" title="' + esc(m.title) + '"></span>'; }).join('') + '</div><p class="fine">Each segment is a milestone from Goals: done, in progress, or locked.</p></section>' +
          '</div><p class="fine">All figures come from os-data.js and from activity in this browser. Nothing is sent anywhere.</p></div>';
      }
      draw();
      ['tasks', 'notes', 'ach', 'recent'].forEach(function (ev) { lifetime(body, ev, draw); });
    } });

  /* ---------- Aviation Center ---------- */
  var PHON = ['Alfa', 'Bravo', 'Charlie', 'Delta', 'Echo', 'Foxtrot', 'Golf', 'Hotel', 'India', 'Juliett', 'Kilo', 'Lima', 'Mike', 'November', 'Oscar', 'Papa', 'Quebec', 'Romeo', 'Sierra', 'Tango', 'Uniform', 'Victor', 'Whiskey', 'X-ray', 'Yankee', 'Zulu'];
  app({ id: 'aviation', title: 'Aviation Center', file: 'aviation.app', icon: 'aviation', w: 680, h: 520, dock: true, desk: true, keys: 'aircraft ata systems isa atmosphere phonetic gear avionics',
    render: function (body) {
      var t = tabs(body, ['Systems', 'Tools', 'Phonetic', 'Gear project'], function (i) {
        var p = $('[data-pane]', body);
        if (i === 0) {
          p.innerHTML = '<p class="muted">ATA 100 chapter numbers organize every maintenance manual. A quick reference to the chapters closest to avionics work:</p><table class="ata"><thead><tr><th>ATA</th><th>System</th><th>Covers</th></tr></thead><tbody>' +
            (D.ata || []).map(function (r) { return '<tr><td class="mono">' + esc(r[0]) + '</td><td>' + esc(r[1]) + '</td><td class="muted">' + esc(r[2]) + '</td></tr>'; }).join('') + '</tbody></table>';
        } else if (i === 1) {
          p.innerHTML = '<div class="tools"><form class="tool" data-isa><span class="label">ISA calculator</span><label>Pressure altitude (ft)<input class="input" name="alt" type="number" min="-2000" max="36000" step="100" value="5000"></label><output data-isa-out></output><p class="fine">Troposphere model, valid up to 36,089 ft.</p></form>' +
            '<form class="tool" data-conv><span class="label">Converter</span><label>Value<input class="input" name="v" type="number" step="any" value="100"></label><label>Convert<select class="input" name="k">' +
            [['kt-kmh', 'knots → km/h'], ['kmh-kt', 'km/h → knots'], ['ft-m', 'feet → metres'], ['m-ft', 'metres → feet'], ['inhg-hpa', 'inHg → hPa'], ['hpa-inhg', 'hPa → inHg'], ['nm-km', 'NM → km'], ['lb-kg', 'lb → kg']].map(function (o) { return '<option value="' + o[0] + '">' + o[1] + '</option>'; }).join('') +
            '</select></label><output data-conv-out></output></form></div>';
          var isa = $('[data-isa]', p), conv = $('[data-conv]', p);
          function calcIsa() {
            var h = clamp(parseFloat(isa.alt.value) || 0, -2000, 36089);
            var T = 15 - 0.0019812 * h, P = 1013.25 * Math.pow(1 - 6.8756e-6 * h, 5.2559);
            $('[data-isa-out]', p).innerHTML = '<span><b>' + T.toFixed(1) + ' °C</b>temperature</span><span><b>' + P.toFixed(1) + ' hPa</b>pressure</span><span><b>' + (P / 33.8639).toFixed(2) + ' inHg</b>pressure</span><span><b>' + (P / 1013.25 * 288.15 / (T + 273.15) * 100).toFixed(1) + ' %</b>density vs sea level</span>';
          }
          var F = { 'kt-kmh': [1.852, 'km/h'], 'kmh-kt': [1 / 1.852, 'kt'], 'ft-m': [0.3048, 'm'], 'm-ft': [1 / 0.3048, 'ft'], 'inhg-hpa': [33.8639, 'hPa'], 'hpa-inhg': [1 / 33.8639, 'inHg'], 'nm-km': [1.852, 'km'], 'lb-kg': [0.45359237, 'kg'] };
          function calcConv() {
            var v = parseFloat(conv.v.value), f = F[conv.k.value];
            $('[data-conv-out]', p).innerHTML = isFinite(v) && f ? '<span><b>' + (v * f[0]).toLocaleString('en-CA', { maximumFractionDigits: 3 }) + ' ' + f[1] + '</b>result</span>' : '<span class="muted">Enter a number.</span>';
          }
          isa.addEventListener('input', calcIsa); conv.addEventListener('input', calcConv);
          isa.addEventListener('submit', function (e) { e.preventDefault(); }); conv.addEventListener('submit', function (e) { e.preventDefault(); });
          calcIsa(); calcConv();
        } else if (i === 2) {
          p.innerHTML = '<label class="spell"><span class="label">Spell it out</span><input class="input" data-spell maxlength="24" placeholder="Type a callsign or registration" aria-label="Text to spell phonetically"></label><p class="spell-out" data-spell-out aria-live="polite"></p><div class="phon">' +
            PHON.map(function (w) { return '<span><b>' + w[0] + '</b>' + w + '</span>'; }).join('') + '</div>';
          $('[data-spell]', p).addEventListener('input', function () {
            var NUM = ['Zero', 'One', 'Two', 'Tree', 'Four', 'Fife', 'Six', 'Seven', 'Eight', 'Niner'];
            $('[data-spell-out]', p).textContent = this.value.toUpperCase().split('').map(function (c) {
              if (c >= 'A' && c <= 'Z') return PHON[c.charCodeAt(0) - 65];
              if (c >= '0' && c <= '9') return NUM[+c];
              return c === '-' ? 'dash' : '';
            }).filter(Boolean).join(' · ');
          });
        } else {
          var gp = (D.projects || []).filter(function (x) { return x.id === 'majin-cb'; })[0];
          p.innerHTML = '<div class="gear-demo"><div><span class="label">Indication panel · live logic</span><p class="muted">Flip the selector and the position switch to see the same logic the firmware runs: GEAR_UNSAFE = S · <span class="ov">N</span>.</p>' +
            '<div class="gear-ctl"><label><input type="checkbox" data-s> Selector DOWN (S)</label><label><input type="checkbox" data-n> Position confirmed (N)</label></div></div>' +
            '<div class="lamps" aria-live="polite"><span class="lamp blue" data-l="up">UP</span><span class="lamp yellow" data-l="cmd">DN CMD</span><span class="lamp green" data-l="ok">DOWN</span><span class="lamp red" data-l="bad">UNSAFE</span></div></div>' +
            (gp ? '<div class="actions"><button type="button" class="btn" data-openprj>Open project</button><a class="btn" href="' + esc(gp.page) + '">Full write-up →</a></div>' : '');
          var s = $('[data-s]', p), n = $('[data-n]', p);
          function lamps() {
            var S1 = s.checked, N1 = n.checked;
            $('[data-l=up]', p).classList.toggle('on', !S1);
            $('[data-l=cmd]', p).classList.toggle('on', S1);
            $('[data-l=ok]', p).classList.toggle('on', N1);
            $('[data-l=bad]', p).classList.toggle('on', S1 && !N1);
          }
          s.addEventListener('change', lamps); n.addEventListener('change', lamps); lamps();
          var op = $('[data-openprj]', p); if (op) op.addEventListener('click', function () { projectWindow(gp); });
        }
      });
      body.innerHTML = t.html + '<div class="pane" data-pane></div>';
      t.bind();
    } });

  /* ---------- Terminal (engine lives in terminal.js) — with tabs ---------- */
  app({ id: 'terminal', title: 'Terminal', file: 'ksh — tty1', icon: 'terminal', w: 880, h: 560, dock: true, desk: true, flush: true, keys: 'shell console cli commands ksh bash',
    render: function (body) {
      if (!window.KSANTerminal) { body.innerHTML = '<p class="empty-note" style="padding:20px">terminal.js failed to load.</p>'; return; }
      body.innerHTML = '<div class="tt"><nav class="tt-bar" data-ttbar role="tablist" aria-label="Terminal tabs"></nav><div class="tt-panes" data-ttp></div></div>';
      var bar = $('[data-ttbar]', body), panes = $('[data-ttp]', body), tabsL = [], cur = 0, seq = 0;
      var ctl = {
        add: function () {
          if (tabsL.length >= 8) { notify('Terminal', 'Up to 8 tabs.', 'terminal'); return; }
          seq++; var pane = document.createElement('div'); pane.className = 'tt-pane'; panes.appendChild(pane);
          tabsL.push({ pane: pane, n: seq });
          window.KSANTerminal(pane, KSANOS, { tabs: ctl, host: 'tty' + seq, primary: tabsL.length === 1 });
          ctl.go(tabsL.length - 1);
        },
        close: function () {
          if (tabsL.length <= 1) { closeWin('terminal'); return; }
          var t = tabsL.splice(cur, 1)[0]; t.pane.remove(); ctl.go(Math.min(cur, tabsL.length - 1));
        },
        next: function () { ctl.go((cur + 1) % tabsL.length); },
        go: function (i) {
          if (!tabsL[i]) return; cur = i;
          tabsL.forEach(function (t, k) { t.pane.hidden = k !== i; });
          draw(); var inp = tabsL[i].pane.querySelector('.term-in input'); if (inp) setTimeout(function () { inp.focus(); }, 0);
          var f = W.terminal && $('.win-title', W.terminal.el); if (f) f.textContent = 'ksh — tty' + tabsL[i].n;
        }
      };
      function draw() {
        bar.innerHTML = tabsL.map(function (t, k) { return '<button type="button" role="tab" aria-selected="' + (k === cur) + '" data-tk="' + k + '">tty' + t.n + (tabsL.length > 1 ? '<span data-tx="' + k + '" aria-label="Close tab" title="Close (Alt+W)">×</span>' : '') + '</button>'; }).join('') +
          '<button type="button" class="tt-add" data-tadd title="New tab (Alt+T)" aria-label="New tab">+</button>';
        $$('[data-tk]', bar).forEach(function (b) { b.addEventListener('click', function (e) { if (e.target.dataset.tx) { cur = +e.target.dataset.tx; ctl.close(); return; } ctl.go(+b.dataset.tk); }); });
        $('[data-tadd]', bar).addEventListener('click', ctl.add);
      }
      ctl.add();
    } });

  /* ---------- Media Gallery ---------- */
  app({ id: 'gallery', title: 'Media Gallery', file: 'media.app', icon: 'gallery', w: 640, h: 480, dock: true, desk: true, keys: 'photos images pictures renders vehicles',
    render: function (body) {
      var M = D.media || [], cats = ['All'].concat(M.map(function (m) { return m.cat; }).filter(function (c, i, a) { return a.indexOf(c) === i; })), cat = 'All', shown = [], cur = 0;
      body.innerHTML = '<div class="gal"><div class="chips-row" role="toolbar" aria-label="Collections">' + cats.map(function (c) { return '<button type="button" class="filter" data-c="' + esc(c) + '">' + esc(c) + '</button>'; }).join('') + '</div><div class="gal-grid" data-grid></div>' +
        '<div class="lightbox" data-lb hidden><button type="button" class="icon-btn lb-x" data-lbx aria-label="Close viewer">✕</button><button type="button" class="icon-btn lb-p" data-lbp aria-label="Previous">' + icon('left') + '</button><div class="lb-view" data-lbv></div><button type="button" class="icon-btn lb-n" data-lbn aria-label="Next">' + icon('right') + '</button></div></div>';
      function tile(m, i) {
        return m.src ? '<figure class="gal-ph"><img src="' + esc(m.src) + '" alt="' + esc(m.title) + '" loading="lazy" decoding="async"><figcaption>' + esc(m.title) + '</figcaption></figure>' : placeholder(m.title, i);
      }
      function draw() {
        shown = M.filter(function (m) { return cat === 'All' || m.cat === cat; });
        $$('[data-c]', body).forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.c === cat ? 'true' : 'false'); });
        $('[data-grid]', body).innerHTML = shown.map(function (m, i) { return '<button type="button" class="gal-item" data-i="' + i + '" aria-label="View ' + esc(m.title) + '">' + tile(m, i) + '<span class="gal-cat">' + esc(m.cat) + '</span></button>'; }).join('');
        $$('[data-i]', body).forEach(function (b) { b.addEventListener('click', function () { cur = +b.dataset.i; lb(true); }); });
      }
      function lb(show) {
        var L = $('[data-lb]', body); L.hidden = !show;
        if (show) { var m = shown[cur]; $('[data-lbv]', body).innerHTML = tile(m, cur) + '<p><b>' + esc(m.title) + '</b> · ' + esc(m.cat) + ' · ' + (cur + 1) + '/' + shown.length + '</p>'; $('[data-lbx]', body).focus(); }
      }
      $$('[data-c]', body).forEach(function (b) { b.addEventListener('click', function () { cat = b.dataset.c; draw(); }); });
      $('[data-lbx]', body).addEventListener('click', function () { lb(false); });
      $('[data-lbp]', body).addEventListener('click', function () { cur = (cur - 1 + shown.length) % shown.length; lb(true); });
      $('[data-lbn]', body).addEventListener('click', function () { cur = (cur + 1) % shown.length; lb(true); });
      $('[data-lb]', body).addEventListener('keydown', function (e) {
        if (e.key === 'Escape') { e.stopPropagation(); lb(false); }
        if (e.key === 'ArrowRight') $('[data-lbn]', body).click();
        if (e.key === 'ArrowLeft') $('[data-lbp]', body).click();
      });
      draw();
    } });

  /* ---------- Goals & Achievements ---------- */
  app({ id: 'goals', title: 'Goals & Achievements', file: 'goals.app', icon: 'goals', w: 620, h: 520, dock: true, keys: 'milestones badges achievements career licence',
    render: function (body) {
      function draw() {
        var M = D.milestones || [], done = M.filter(function (m) { return m.state === 'done'; }).length, pc = M.length ? Math.round(done / M.length * 100) : 0;
        body.innerHTML = '<div class="goals"><div class="g-over"><span class="ring big" style="--p:' + pc + '"><span>' + pc + '%</span></span><div><span class="label">Milestones</span><h3>' + done + ' of ' + M.length + ' complete</h3><p class="muted">Career milestones from os-data.js. Achievements below unlock as you use KSAN.</p></div></div>' +
          '<ol class="timeline">' + M.map(function (m) { return '<li class="st-' + esc(m.state) + '"><span class="tl-dot">' + (m.state === 'done' ? icon('check') : m.state === 'locked' ? icon('lock') : '') + '</span><div><b>' + esc(m.title) + '</b><span>' + esc(m.note || '') + '</span></div><small>' + (m.state === 'done' ? 'complete' : m.state === 'progress' ? 'in progress' : 'locked') + '</small></li>'; }).join('') + '</ol>' +
          '<span class="label">Achievements · ' + Object.keys(got).length + '/' + ACH.length + '</span><div class="badges">' + ACH.map(function (a) {
            var g = got[a[0]];
            return '<div class="badge' + (g ? ' got' : '') + '" title="' + esc(a[2]) + '"><span class="b-ic">' + icon(g ? a[3] : 'lock') + '</span><b>' + esc(a[1]) + '</b><span>' + esc(g ? 'Unlocked ' + ago(g) : a[2]) + '</span></div>';
          }).join('') + '</div></div>';
      }
      draw(); lifetime(body, 'ach', draw);
    } });

  /* ---------- System Settings ---------- */
  app({ id: 'settings', title: 'System Settings', file: 'settings.app', icon: 'settings', w: 640, h: 540, dock: true, desk: true, keys: 'preferences theme wallpaper accent widgets weather location reset',
    onArg: function (body, arg) { var s = $('[data-sec="' + arg + '"]', body); if (s) s.scrollIntoView({ block: 'start' }); },
    render: function (body, arg) {
      function draw() {
        var order = widgetOrder();
        body.innerHTML = '<div class="set">' +
          '<section data-sec="appearance"><h3>Appearance</h3><div class="row"><span>Theme</span><div class="seg" role="radiogroup" aria-label="Theme">' + ['auto', 'light', 'dark'].map(function (t) {
            var cur = html.dataset.theme || 'auto'; return '<button type="button" role="radio" aria-checked="' + (cur === t) + '" data-theme-set="' + t + '">' + t + '</button>'; }).join('') + '</div></div>' +
          '<div class="row"><span>Accent</span><div class="swatches" role="radiogroup" aria-label="Accent colour">' + ACCENTS.map(function (a) { return '<button type="button" role="radio" aria-checked="' + (S.accent === a[0]) + '" data-accent-set="' + a[0] + '" style="--sw:' + a[1] + '" aria-label="' + a[2] + '" title="' + a[2] + '"></button>'; }).join('') + '</div></div>' +
          '<div class="row col"><span>Wallpaper</span><div class="walls" role="radiogroup" aria-label="Wallpaper">' + WALLS.map(function (w) { return '<button type="button" role="radio" aria-checked="' + (S.wallpaper === w[0]) + '" data-wall-set="' + w[0] + '"><span class="wall-thumb" data-wall="' + w[0] + '"></span>' + w[1] + '</button>'; }).join('') + '</div></div></section>' +
          '<section data-sec="desktop"><h3>Desktop</h3>' +
            sw('bigClock', 'Large desktop clock') + sw('icons', 'Desktop icons') + sw('plane', 'Paper plane follows the cursor') + sw('clock24', '24-hour clock') + sw('idleLock', 'Lock after 10 minutes idle') + '</section>' +
          '<section data-sec="widgets"><h3>Widgets</h3><div class="wtoggles">' + order.map(function (o) { var wd = WIDGETS[o.id]; return wd ? '<label class="switch"><input type="checkbox" data-wtoggle="' + o.id + '"' + (o.on ? ' checked' : '') + '><span></span>' + esc(wd.title) + '</label>' : ''; }).join('') + '</div><p class="fine">Reorder widgets in Command Center, or drag them by their header on the desktop.</p></section>' +
          '<section data-sec="weather"><h3>Weather</h3><p class="muted">' + (S.weather ? 'Showing weather for <b>' + esc(S.weather.name) + '</b>.' : 'No location set. Weather is fetched from Open-Meteo; nothing else is shared.') + '</p>' +
            '<form class="addform" data-geo novalidate><input class="input" name="q" maxlength="60" placeholder="Search a city" aria-label="City"><button class="btn" type="submit">Search</button><button class="btn" type="button" data-loc>Use my location</button></form><ul class="geo" data-geo-list></ul>' +
            '<div class="row"><span>Units</span><div class="seg" role="radiogroup" aria-label="Units">' + ['metric', 'imperial'].map(function (u) { return '<button type="button" role="radio" aria-checked="' + (S.units === u) + '" data-units="' + u + '">' + u + '</button>'; }).join('') + '</div></div>' +
            (S.weather ? '<button class="btn small" type="button" data-wx-clear>Remove location</button>' : '') + '</section>' +
          '<section data-sec="access"><h3>Accessibility</h3><div class="row"><span>Motion</span><div class="seg" role="radiogroup" aria-label="Motion">' + [['auto', 'follow system'], ['reduce', 'reduce']].map(function (m) { return '<button type="button" role="radio" aria-checked="' + (S.motion === m[0]) + '" data-motion="' + m[0] + '">' + m[1] + '</button>'; }).join('') + '</div></div></section>' +
          '<section data-sec="data"><h3>Data</h3><p class="muted">Tasks, notes, events, settings and achievements are stored only in this browser.</p><div class="actions"><button class="btn" type="button" data-export>Export my data</button><button class="btn danger" type="button" data-reset>Reset KSAN OS</button></div></section></div>';
        function sw(k, label) { return '<label class="switch"><input type="checkbox" data-set="' + k + '"' + (S[k] ? ' checked' : '') + '><span></span>' + esc(label) + '</label>'; }
        $$('[data-theme-set]', body).forEach(function (b) { b.addEventListener('click', function () { setTheme(b.dataset.themeSet); draw(); }); });
        $$('[data-accent-set]', body).forEach(function (b) { b.addEventListener('click', function () { S.accent = b.dataset.accentSet; saveSettings(); draw(); }); });
        $$('[data-wall-set]', body).forEach(function (b) { b.addEventListener('click', function () { S.wallpaper = b.dataset.wallSet; saveSettings(); award('decor'); draw(); }); });
        $$('[data-set]', body).forEach(function (c) { c.addEventListener('change', function () { S[c.dataset.set] = c.checked; saveSettings(); }); });
        $$('[data-wtoggle]', body).forEach(function (c) { c.addEventListener('change', function () { setWidget(c.dataset.wtoggle, c.checked); }); });
        $$('[data-units]', body).forEach(function (b) { b.addEventListener('click', function () { S.units = b.dataset.units; saveSettings(); fetchWeather(true); draw(); }); });
        $$('[data-motion]', body).forEach(function (b) { b.addEventListener('click', function () { S.motion = b.dataset.motion; saveSettings(); draw(); }); });
        var geo = $('[data-geo]', body), gl = $('[data-geo-list]', body);
        geo.addEventListener('submit', function (e) {
          e.preventDefault(); var q = clean(geo.q.value, 60); if (q.length < 2) { gl.innerHTML = '<li class="empty-note">Type at least two letters.</li>'; return; }
          gl.innerHTML = '<li class="empty-note">Searching…</li>';
          geocode(q).then(function (rs) {
            gl.innerHTML = rs.map(function (r, i) { return '<li><button type="button" class="btn small" data-g="' + i + '">' + esc(r.name) + '</button></li>'; }).join('') || '<li class="empty-note">No matches.</li>';
            $$('[data-g]', gl).forEach(function (b) { b.addEventListener('click', function () { S.weather = rs[+b.dataset.g]; saveSettings(); fetchWeather(true); draw(); }); });
          }).catch(function () { gl.innerHTML = '<li class="empty-note">Weather service unreachable right now.</li>'; });
        });
        $('[data-loc]', body).addEventListener('click', function () { useMyLocation(function (err) { if (err) gl.innerHTML = '<li class="empty-note">' + esc(err) + '</li>'; else draw(); }); });
        var wc = $('[data-wx-clear]', body); if (wc) wc.addEventListener('click', function () { S.weather = null; store('ksan.wx', null); wx.data = null; saveSettings(); fetchWeather(); draw(); });
        $('[data-export]', body).addEventListener('click', function () {
          var dump = {}; ['settings', 'tasks', 'notes', 'events', 'countdowns', 'ach', 'stats', 'garage.saved'].forEach(function (k) { dump[k] = store('ksan.' + k); });
          var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(dump, null, 2)], { type: 'application/json' }));
          a.download = 'ksan-data.json'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
        });
        $('[data-reset]', body).addEventListener('click', function () {
          var b = this;
          if (b.dataset.confirm !== '1') { b.dataset.confirm = '1'; b.textContent = 'Click again to erase everything'; return; }
          try { Object.keys(localStorage).forEach(function (k) { if (k.indexOf('ksan.') === 0) localStorage.removeItem(k); }); } catch (e) {}
          location.reload();
        });
      }
      draw(); lifetime(body, 'settings', draw);
      if (arg) setTimeout(function () { var s = $('[data-sec="' + arg + '"]', body); if (s) s.scrollIntoView({ block: 'start' }); }, 30);
    } });

  /* ---------- Files ---------- */
  var FS = {
    'Home': [['desktop.html', 'page', 'Desktop'], ['journal.html', 'page', 'Journal'], ['projects.html', 'page', 'Projects'], ['garage.html', 'garage', 'Garage']],
    'Projects': (D.projects || []).map(function (p) { return [p.page, 'page', p.name]; }),
    'Garage': [['garage.html#owned', 'garage', 'Owned'], ['garage.html#target', 'garage', 'Targets'], ['garage.html#dream', 'garage', 'Dream collection']],
    'Applications': null,
  };
  app({ id: 'files', title: 'Files', file: 'files.app', icon: 'files', w: 600, h: 400, dock: true, desk: true, flush: true, keys: 'explorer finder archive pages folders',
    render: function (body) {
      var place = 'Home';
      body.innerHTML = '<div class="fx"><nav class="fx-side" aria-label="Places">' + Object.keys(FS).map(function (k) { return '<button type="button" data-pl="' + k + '">' + icon(k === 'Applications' ? 'command' : k === 'Garage' ? 'garage' : 'files') + k + '</button>'; }).join('') + '</nav>' +
        '<div class="fx-main"><div class="fx-crumb" data-crumb></div><ul class="fx-list" data-fl role="list"></ul></div></div>';
      function items() {
        if (place === 'Applications') return Object.keys(APPS).filter(function (k) { return !APPS[k].hidden; }).map(function (k) { return ['app:' + k, APPS[k].icon, APPS[k].title]; });
        return FS[place];
      }
      function draw() {
        $$('[data-pl]', body).forEach(function (b) { b.setAttribute('aria-current', b.dataset.pl === place ? 'true' : 'false'); });
        $('[data-crumb]', body).innerHTML = '<span>ksan</span> / <b>' + esc(place.toLowerCase()) + '</b><span class="muted">' + items().length + ' items</span>';
        $('[data-fl]', body).innerHTML = items().map(function (f) {
          var isApp = f[0].indexOf('app:') === 0;
          return '<li>' + (isApp ? '<button type="button" data-app="' + esc(f[0].slice(4)) + '">' : '<a href="' + esc(f[0]) + '">') + icon(f[1]) + '<span>' + esc(f[2]) + '</span><small>' + (isApp ? 'application' : esc(f[0].split('#')[0])) + '</small>' + (isApp ? '</button>' : '</a>') + '</li>';
        }).join('');
        $$('[data-app]', body).forEach(function (b) { b.addEventListener('click', function () { openApp(b.dataset.app); }); });
      }
      $$('[data-pl]', body).forEach(function (b) { b.addEventListener('click', function () { place = b.dataset.pl; draw(); }); });
      draw();
    } });

  /* ---------- Quick Notes ---------- */
  app({ id: 'notes', title: 'Quick Notes', file: 'notes.app', icon: 'notes', w: 560, h: 380, dock: true, desk: true, flush: true, keys: 'notes write memo scratch',
    render: function (body, arg) {
      var cur = notes[0] ? notes[0].id : null, timer = null;
      body.innerHTML = '<div class="qn"><div class="qn-side"><button type="button" class="btn small" data-new>' + icon('plus') + 'New note</button><ul data-nl></ul></div>' +
        '<div class="qn-edit" data-ed></div></div>';
      function list() {
        $('[data-nl]', body).innerHTML = notes.map(function (n) { return '<li><button type="button" data-id="' + n.id + '"' + (n.id === cur ? ' aria-current="true"' : '') + '><b>' + esc(n.title || 'Untitled') + '</b><span>' + ago(n.t) + '</span></button></li>'; }).join('') || '<li class="empty-note">No notes.</li>';
        $$('[data-id]', body).forEach(function (b) { b.addEventListener('click', function () { cur = b.dataset.id; list(); edit(); }); });
      }
      function edit() {
        var n = notes.filter(function (x) { return x.id === cur; })[0], ed = $('[data-ed]', body);
        if (!n) { ed.innerHTML = empty('Create a note to start writing.'); return; }
        ed.innerHTML = '<input class="qn-title" maxlength="60" aria-label="Note title" value="' + esc(n.title) + '"><textarea class="qn-body" maxlength="5000" aria-label="Note text" placeholder="Write here…">' + esc(n.body) + '</textarea><div class="qn-foot"><span data-saved>saved</span><button type="button" class="btn small" data-del>' + icon('trash') + 'Delete</button></div>';
        var ti = $('.qn-title', ed), tb = $('.qn-body', ed), sv = $('[data-saved]', ed);
        function save() { sv.textContent = 'saving…'; clearTimeout(timer); timer = setTimeout(function () { n.title = clean(ti.value, 60); n.body = String(tb.value).slice(0, 5000); n.t = Date.now(); notes.sort(function (a, b) { return b.t - a.t; }); saveNotes(); award('scribe'); sv.textContent = 'saved'; list(); }, 450); }
        ti.addEventListener('input', save); tb.addEventListener('input', save);
        $('[data-del]', ed).addEventListener('click', function () { notes = notes.filter(function (x) { return x.id !== cur; }); cur = notes[0] ? notes[0].id : null; saveNotes(); list(); edit(); });
      }
      $('[data-new]', body).addEventListener('click', function () { newNote(); });
      function newNote(text) { var n = { id: uid(), title: 'New note', body: text || '', t: Date.now() }; notes.unshift(n); cur = n.id; saveNotes(); list(); edit(); var t = $('.qn-body', body); if (t) t.focus(); }
      list(); edit();
      if (arg === 'new') newNote();
    },
    onArg: function (body, arg) { if (arg === 'new') { var b = $('[data-new]', body); if (b) b.click(); } } });

  /* ---------- Music ---------- */
  app({ id: 'music', title: 'Music', file: 'music.app', icon: 'music', w: 360, dock: true, keys: 'audio player ambient sound',
    render: function (body) {
      body.innerHTML = '<div class="player" data-player><div class="viz" data-viz aria-hidden="true">' + new Array(16).join('<i></i>') + '<i></i></div>' +
        '<div class="np"><span class="label">Now playing · generated live</span><b data-tt></b><span class="muted" data-ts></span></div>' +
        '<div class="controls"><button class="icon-btn" type="button" data-pv aria-label="Previous track">' + icon('prev') + '</button><button class="play" type="button" data-pp aria-label="Play">' + icon('play') + '</button><button class="icon-btn" type="button" data-nx aria-label="Next track">' + icon('next') + '</button></div>' +
        '<label class="vol"><span class="label">Volume</span><input type="range" min="0" max="1" step="0.05" value="' + Music.state.vol + '" data-vol aria-label="Volume"></label>' +
        '<ol class="tracks">' + Music.tracks.map(function (t, i) { return '<li><button type="button" data-t="' + i + '"><b>' + esc(t.title) + '</b><span>' + esc(t.sub) + '</span></button></li>'; }).join('') + '</ol>' +
        '<p class="fine">Original ambient tracks synthesized in your browser with Web Audio. No recordings are used.</p></div>';
      function sync() {
        var st = Music.state, t = Music.tracks[st.i];
        $('[data-tt]', body).textContent = t.title; $('[data-ts]', body).textContent = t.sub;
        var pp = $('[data-pp]', body); pp.innerHTML = icon(st.playing ? 'pause' : 'play'); pp.setAttribute('aria-label', st.playing ? 'Pause' : 'Play');
        $('[data-player]', body).classList.toggle('playing', st.playing);
        $$('[data-t]', body).forEach(function (b, i) { b.setAttribute('aria-current', i === st.i ? 'true' : 'false'); });
      }
      $('[data-pp]', body).addEventListener('click', Music.toggle);
      $('[data-pv]', body).addEventListener('click', function () { Music.go(-1); });
      $('[data-nx]', body).addEventListener('click', function () { Music.go(1); });
      $('[data-vol]', body).addEventListener('input', function () { Music.volume(+this.value); });
      $$('[data-t]', body).forEach(function (b) { b.addEventListener('click', function () { Music.pick(+b.dataset.t); }); });
      var bars = $$('[data-viz] i', body);
      (function loop() {
        if (!body.isConnected) return;
        var lv = Music.levels();
        bars.forEach(function (b, i) { b.style.transform = 'scaleY(' + (lv ? Math.max(.06, lv[i + 2] / 255) : .06) + ')'; });
        requestAnimationFrame(loop);
      })();
      sync(); lifetime(body, 'music', sync);
    } });

  /* ---------- About / Resume / Contact / Readme ---------- */
  app({ id: 'about', title: 'About', file: 'about.app', icon: 'about', w: 440, desk: false, dock: false, keys: 'profile bio who',
    render: function (body) {
      var P = D.profile || {};
      body.innerHTML = '<div class="about-head"><div class="avatar" aria-hidden="true"><span class="brand-mark"></span></div><div><h2>KSAN</h2><p class="muted">' + esc(P.tagline) + '</p></div></div>' +
        '<p class="lede about-bio">' + esc(P.bio) + '</p><dl class="kv">' + (P.facts || []).map(function (f) { return '<dt>' + esc(f[0]) + '</dt><dd>' + esc(f[1]) + '</dd>'; }).join('') + '</dl>' +
        '<div class="actions"><button type="button" class="btn" data-go="resume">Resume</button>' + (P.email ? '<button type="button" class="btn" data-go="contact">Contact</button>' : '') + '</div>';
      $$('[data-go]', body).forEach(function (b) { b.addEventListener('click', function () { openApp(b.dataset.go); }); });
    } });
  app({ id: 'resume', title: 'Resume', file: 'resume.app', icon: 'resume', w: 480, keys: 'cv experience education',
    render: function (body) {
      body.innerHTML = '<div class="cv">' + (D.resume || []).map(function (sec) {
        return '<span class="label">' + esc(sec[0]) + '</span>' + sec[1].map(function (r) { return '<div class="cv-row"><time>' + esc(r[0]) + '</time><div><b>' + esc(r[1]) + '</b><p>' + esc(r[2]) + '</p></div></div>'; }).join('');
      }).join('') + '</div>';
    } });
  if (D.profile && D.profile.email) app({ id: 'contact', title: 'Contact', file: 'contact.app', icon: 'contact', w: 400, keys: 'email message mail',
    render: function (body) {
      body.innerHTML = '<form class="contact" data-cf novalidate><label><span class="label">Name</span><input class="input" name="n" maxlength="60" required autocomplete="name"></label><label><span class="label">Message</span><textarea class="input" name="m" rows="5" maxlength="2000" required></textarea></label><p class="g-msg" data-cm aria-live="polite"></p><button class="btn primary" type="submit">Open in email →</button></form>';
      $('[data-cf]', body).addEventListener('submit', function (e) {
        e.preventDefault(); var n = clean(this.n.value, 60), m = String(this.m.value).trim().slice(0, 2000);
        if (!n || m.length < 5) { $('[data-cm]', body).textContent = 'Add your name and a message (5+ characters).'; return; }
        location.href = 'mailto:' + encodeURIComponent(D.profile.email).replace('%40', '@') + '?subject=' + encodeURIComponent('Hello from ' + n) + '&body=' + encodeURIComponent(m);
      });
    } });
  app({ id: 'readme', title: 'Readme', file: 'readme.txt', icon: 'readme', w: 380, desk: true, keys: 'help welcome shortcuts keyboard',
    render: function (body) {
      body.innerHTML = '<p class="prompt"><b>operator@ksan</b>:~$ cat readme.txt</p><p class="note-lede">Welcome to KSAN OS.</p>' +
        '<p class="muted">Open apps from the dock, the desktop or the command palette. Windows drag, resize from the corner, and park in the taskbar.</p>' +
        '<ul class="note-list">' + [['Ctrl K', 'command palette'], ['/', 'palette (when not typing)'], ['Esc', 'close the front window'], ['Right-click', 'desktop menu'], ['Dbl-click', 'title bar to maximize'], ['Alt ⇧ N', 'new quick note']].map(function (k) { return '<li><span class="kbd-k">' + esc(k[0]) + '</span>' + esc(k[1]) + '</li>'; }).join('') + '</ul>' +
        '<div class="actions"><button type="button" class="btn" data-go="about">About KSAN</button><button type="button" class="btn" data-go="command">Command Center</button></div>';
      $$('[data-go]', body).forEach(function (b) { b.addEventListener('click', function () { openApp(b.dataset.go); }); });
    } });

  /* ---------- Radar (ESP32 sweeping radar dashboard) ---------- */
  app({ id: 'radar', title: 'Radar', file: 'radar.dash', icon: 'radar', w: 640, h: 500, dock: true, desk: true, keys: 'esp32 radar sweep sensor dashboard servo ultrasonic',
    render: function (body) {
      body.innerHTML = '<div class="rd"><canvas class="rd-cv" data-cv aria-label="Radar scope"></canvas>' +
        '<div class="rd-side"><div class="rd-read"><span><small>Angle</small><b data-ra>0°</b></span><span><small>Last echo</small><b data-rd>—</b></span><span><small>Mode</small><b data-rm>sim</b></span></div>' +
        '<label><span class="label">Range (cm)</span><input type="range" min="40" max="400" step="10" value="200" data-rr aria-label="Range"><output data-rro>200</output></label>' +
        '<label><span class="label">Sweep speed (°/s)</span><input type="range" min="10" max="180" step="5" value="60" data-rs aria-label="Sweep speed"><output data-rso>60</output></label>' +
        '<form class="rd-link" data-rl novalidate><span class="label">Live link (WebSocket)</span><input class="input" name="u" placeholder="ws://192.168.x.x:81" maxlength="80" aria-label="ESP32 WebSocket address"><div class="row"><button class="btn small primary" type="submit">Connect</button><button class="btn small" type="button" data-rdis>Simulate</button></div><p class="fine" data-rmsg>Sends "angle,distance" or {"a":..,"d":..} per step. Browsers block ws:// from an https page, so live mode works when KSAN is opened over http or locally.</p></form></div></div>';
      if (!window.KSANRadar) { body.innerHTML = empty('Radar engine failed to load.'); return; }
      var scope = window.KSANRadar($('[data-cv]', body)), sock = null;
      scope.onTick(function (a, e) {
        $('[data-ra]', body).textContent = Math.round(a) + '°';
        if (e) $('[data-rd]', body).textContent = Math.round(e.d) + ' cm';
      });
      $('[data-rr]', body).addEventListener('input', function () { scope.setRange(+this.value); $('[data-rro]', body).textContent = this.value; });
      $('[data-rs]', body).addEventListener('input', function () { scope.setSpeed(+this.value); $('[data-rso]', body).textContent = this.value; });
      function msg(t) { $('[data-rmsg]', body).textContent = t; }
      $('[data-rl]', body).addEventListener('submit', function (e) {
        e.preventDefault(); var u = clean(this.u.value, 80);
        if (!/^wss?:\/\/[\w.\-:]+(\/[\w.\-\/]*)?$/.test(u)) { msg('Use an address like ws://192.168.1.50:81'); return; }
        if (sock) try { sock.close(); } catch (x) {}
        try { sock = new WebSocket(u); } catch (x) { msg('Blocked by the browser: ' + (x.message || 'insecure address from a secure page') + '.'); return; }
        msg('Connecting…');
        sock.onopen = function () { msg('Live: receiving from ' + u); $('[data-rm]', body).textContent = 'live'; };
        sock.onerror = function () { msg('Could not reach ' + u + '.'); };
        sock.onclose = function () { $('[data-rm]', body).textContent = 'sim'; scope.reset(); };
        sock.onmessage = function (m) {
          var a, d, t = String(m.data).slice(0, 200);
          try { var j = JSON.parse(t); a = +j.a; d = +j.d; } catch (x) { var p = t.split(/[,\s]+/); a = +p[0]; d = +p[1]; }
          scope.feed(a, d);
        };
      });
      $('[data-rdis]', body).addEventListener('click', function () { if (sock) try { sock.close(); } catch (x) {} sock = null; scope.reset(); $('[data-rm]', body).textContent = 'sim'; msg('Simulating.'); });
    },
    onClose: function () {} });

  /* ---------- Bench (electronics calculators) ---------- */
  var BANDS = [['black', '#1b1b1b', 0, 1], ['brown', '#7a4a21', 1, 10], ['red', '#d23b2f', 2, 100], ['orange', '#ef7d22', 3, 1e3], ['yellow', '#f2cf1d', 4, 1e4], ['green', '#2f9e55', 5, 1e5], ['blue', '#2f6fed', 6, 1e6], ['violet', '#7a5cf0', 7, 1e7], ['grey', '#8a8a8a', 8, 1e8], ['white', '#f4f4f4', 9, 1e9], ['gold', '#c9a43a', -1, .1], ['silver', '#b9bcc2', -1, .01]];
  var TOL = [['brown', '±1%'], ['red', '±2%'], ['green', '±0.5%'], ['blue', '±0.25%'], ['violet', '±0.1%'], ['gold', '±5%'], ['silver', '±10%']];
  function ohms(v) { return v >= 1e6 ? +(v / 1e6).toFixed(2) + ' MΩ' : v >= 1e3 ? +(v / 1e3).toFixed(2) + ' kΩ' : +v.toFixed(2) + ' Ω'; }
  app({ id: 'bench', title: 'Bench', file: 'bench.app', icon: 'bench', w: 600, h: 500, dock: true, desk: true, keys: 'resistor colour code ohm voltage divider led calculator electronics',
    render: function (body) {
      var t = tabs(body, ['Resistor code', "Ohm's law", 'Divider', 'LED resistor'], function (i) {
        var p = $('[data-pane]', body);
        if (i === 0) {
          var sel = function (n, list, v) { return '<label><span class="label">' + n + '</span><select class="input" data-b="' + n + '">' + list.map(function (b) { return '<option value="' + b[0] + '"' + (b[0] === v ? ' selected' : '') + '>' + b[0] + '</option>'; }).join('') + '</select></label>'; };
          var digits = BANDS.filter(function (b) { return b[2] >= 0; });
          p.innerHTML = '<div class="res"><svg viewBox="0 0 300 70" class="res-svg" aria-hidden="true"><path d="M0 35h52M248 35h52" stroke="currentColor" stroke-width="3"/><rect x="52" y="12" width="196" height="46" rx="22" class="res-body"/><rect data-band="0" x="86" y="12" width="14" height="46"/><rect data-band="1" x="114" y="12" width="14" height="46"/><rect data-band="2" x="142" y="12" width="14" height="46"/><rect data-band="3" x="206" y="12" width="14" height="46"/></svg>' +
            '<output class="res-out" data-ro></output></div><div class="res-sel">' + sel('Band 1', digits, 'brown') + sel('Band 2', digits, 'black') + sel('Multiplier', BANDS, 'red') + sel('Tolerance', TOL, 'gold') + '</div>';
          function calc() {
            var v = $$('[data-b]', p).map(function (s) { return s.value; });
            var f = function (n) { return BANDS.filter(function (b) { return b[0] === n; })[0]; };
            var val = (f(v[0])[2] * 10 + f(v[1])[2]) * f(v[2])[3];
            $$('[data-band]', p).forEach(function (r, i) { r.setAttribute('fill', f(v[i])[1]); });
            $('[data-ro]', p).innerHTML = '<b>' + ohms(val) + '</b><span>' + TOL.filter(function (x) { return x[0] === v[3]; })[0][1] + '</span>';
          }
          $$('[data-b]', p).forEach(function (s) { s.addEventListener('change', calc); }); calc();
        } else if (i === 1) {
          p.innerHTML = '<p class="muted">Fill any two, the rest are worked out.</p><form class="calc" data-ohm novalidate>' + [['V', 'Voltage (V)'], ['I', 'Current (A)'], ['R', 'Resistance (Ω)'], ['P', 'Power (W)']].map(function (f) { return '<label><span class="label">' + f[1] + '</span><input class="input" type="number" step="any" min="0" name="' + f[0] + '"></label>'; }).join('') + '</form><div class="row"><button type="button" class="btn small" data-oc>Clear</button><span class="fine" data-om></span></div>';
          var F = $('[data-ohm]', p);
          function solve(e) {
            var src = e && e.target && e.target.name, v = {};
            ['V', 'I', 'R', 'P'].forEach(function (k) { var x = parseFloat(F[k].value); if (isFinite(x) && x > 0 && F[k].dataset.auto !== '1') v[k] = x; });
            if (src) F[src].dataset.auto = '';
            var V = v.V, I = v.I, R = v.R, P = v.P;
            if (V && I) { R = V / I; P = V * I; } else if (V && R) { I = V / R; P = V * I; } else if (I && R) { V = I * R; P = V * I; }
            else if (P && V) { I = P / V; R = V / I; } else if (P && I) { V = P / I; R = V / I; } else if (P && R) { I = Math.sqrt(P / R); V = I * R; }
            else { $('[data-om]', p).textContent = 'Enter two values.'; return; }
            [['V', V], ['I', I], ['R', R], ['P', P]].forEach(function (k) { if (!v[k[0]]) { F[k[0]].value = +k[1].toPrecision(4); F[k[0]].dataset.auto = '1'; } });
            $('[data-om]', p).textContent = 'Solved.';
          }
          F.addEventListener('change', solve);
          $('[data-oc]', p).addEventListener('click', function () { ['V', 'I', 'R', 'P'].forEach(function (k) { F[k].value = ''; F[k].dataset.auto = ''; }); $('[data-om]', p).textContent = ''; });
        } else if (i === 2) {
          p.innerHTML = '<form class="calc" data-div novalidate><label><span class="label">Vin (V)</span><input class="input" type="number" step="any" name="vin" value="5"></label><label><span class="label">R1 (Ω)</span><input class="input" type="number" step="any" name="r1" value="10000"></label><label><span class="label">R2 (Ω)</span><input class="input" type="number" step="any" name="r2" value="20000"></label></form><output class="big-out" data-do></output><p class="fine">Vout = Vin × R2 / (R1 + R2), unloaded. Handy for bringing 5 V signals down to the ESP32\'s 3.3 V.</p>';
          var D2 = $('[data-div]', p);
          function dv() { var a = +D2.vin.value, b = +D2.r1.value, c = +D2.r2.value; $('[data-do]', p).innerHTML = a > 0 && b > 0 && c > 0 ? '<b>' + (a * c / (b + c)).toFixed(3) + ' V</b><span>out · ' + (a / (b + c) * 1000).toFixed(3) + ' mA through the divider</span>' : '<span>Enter positive values.</span>'; }
          D2.addEventListener('input', dv); dv();
        } else {
          p.innerHTML = '<form class="calc" data-led novalidate><label><span class="label">Supply (V)</span><input class="input" type="number" step="any" name="vs" value="3.3"></label><label><span class="label">LED forward voltage (V)</span><input class="input" type="number" step="any" name="vf" value="2.0"></label><label><span class="label">LED current (mA)</span><input class="input" type="number" step="any" name="ma" value="10"></label></form><output class="big-out" data-lo></output><p class="fine">R = (Vs − Vf) / I. Pick the next standard value up.</p>';
          var L = $('[data-led]', p), E12 = [10, 12, 15, 18, 22, 27, 33, 39, 47, 56, 68, 82];
          function std(r) { var m = Math.pow(10, Math.floor(Math.log10(r))); for (var k = 0; k < E12.length; k++) if (E12[k] * m / 10 >= r) return E12[k] * m / 10; return 100 * m / 10; }
          function led() { var vs = +L.vs.value, vf = +L.vf.value, i = +L.ma.value / 1000; if (!(vs > vf && i > 0)) { $('[data-lo]', p).innerHTML = '<span>Supply must be above the LED voltage.</span>'; return; } var r = (vs - vf) / i; $('[data-lo]', p).innerHTML = '<b>' + ohms(r) + '</b><span>use ' + ohms(std(r)) + ' (E12) · ' + ((vs - vf) * i * 1000).toFixed(1) + ' mW in the resistor</span>'; }
          L.addEventListener('input', led); led();
        }
      });
      body.innerHTML = t.html + '<div class="pane" data-pane></div>'; t.bind();
    } });

  /* ---------- Focus (work / break timer) ---------- */
  var Focus = { mode: 'focus', left: 25 * 60, running: false, t: null, done: +(store('ksan.focus') || 0) };
  app({ id: 'focus', title: 'Focus', file: 'focus.app', icon: 'focus', w: 360, dock: true, keys: 'pomodoro timer focus break study',
    render: function (body) {
      var C = 2 * Math.PI * 70;
      body.innerHTML = '<div class="fc"><div class="seg" role="radiogroup" aria-label="Mode">' + [['focus', 'Focus 25'], ['short', 'Break 5'], ['long', 'Break 15']].map(function (m) { return '<button type="button" role="radio" data-fm="' + m[0] + '">' + m[1] + '</button>'; }).join('') + '</div>' +
        '<svg viewBox="0 0 160 160" class="fc-ring" aria-hidden="true"><circle cx="80" cy="80" r="70"/><circle cx="80" cy="80" r="70" class="fg" data-fr stroke-dasharray="' + C + ' ' + C + '"/></svg><b class="fc-time" data-ft aria-live="off"></b>' +
        '<div class="controls"><button class="play" type="button" data-fp aria-label="Start"></button><button class="btn small" type="button" data-fx>Reset</button></div><p class="fine" data-fd></p></div>';
      var LEN = { focus: 1500, short: 300, long: 900 };
      function draw() {
        if (!body.isConnected) return;
        $('[data-ft]', body).textContent = pad(Math.floor(Focus.left / 60)) + ':' + pad(Focus.left % 60);
        $('[data-fr]', body).style.strokeDashoffset = (C * (1 - Focus.left / LEN[Focus.mode])).toFixed(1);
        var pp = $('[data-fp]', body); pp.innerHTML = icon(Focus.running ? 'pause' : 'play'); pp.setAttribute('aria-label', Focus.running ? 'Pause' : 'Start');
        $$('[data-fm]', body).forEach(function (b) { b.setAttribute('aria-checked', b.dataset.fm === Focus.mode ? 'true' : 'false'); });
        $('[data-fd]', body).textContent = Focus.done + ' focus session' + (Focus.done === 1 ? '' : 's') + ' completed in this browser';
      }
      function tickF() {
        Focus.left--;
        if (Focus.left <= 0) {
          clearInterval(Focus.t); Focus.running = false;
          if (Focus.mode === 'focus') { Focus.done++; store('ksan.focus', Focus.done); notify('Focus complete', 'Take a break.', 'focus'); Focus.mode = 'short'; }
          else { notify('Break over', 'Back to it.', 'focus'); Focus.mode = 'focus'; }
          Focus.left = LEN[Focus.mode];
        }
        draw(); emit('focus');
      }
      $('[data-fp]', body).addEventListener('click', function () {
        Focus.running = !Focus.running; clearInterval(Focus.t);
        if (Focus.running) Focus.t = setInterval(tickF, 1000);
        draw(); emit('focus');
      });
      $('[data-fx]', body).addEventListener('click', function () { clearInterval(Focus.t); Focus.running = false; Focus.left = LEN[Focus.mode]; draw(); emit('focus'); });
      $$('[data-fm]', body).forEach(function (b) { b.addEventListener('click', function () { clearInterval(Focus.t); Focus.running = false; Focus.mode = b.dataset.fm; Focus.left = LEN[Focus.mode]; draw(); emit('focus'); }); });
      draw(); lifetime(body, 'focus', draw);
    } });

  /* ---------- Sketch (canvas pad) ---------- */
  app({ id: 'sketch', title: 'Sketch', file: 'sketch.app', icon: 'sketch', w: 620, h: 480, dock: true, flush: true, keys: 'draw sketch canvas whiteboard diagram',
    render: function (body) {
      body.innerHTML = '<div class="sk"><div class="sk-bar"><div class="swatches" role="radiogroup" aria-label="Ink">' + ['ink', '#ff4f00', '#2f6fed', '#1f9d55', 'erase'].map(function (c, i) { return '<button type="button" role="radio" aria-checked="' + (i === 0) + '" data-ink="' + c + '" aria-label="' + (c === 'ink' ? 'Default ink' : c === 'erase' ? 'Eraser' : c) + '" style="--sw:' + (c === 'ink' ? 'var(--text)' : c === 'erase' ? 'var(--surface)' : c) + '"></button>'; }).join('') + '</div>' +
        '<label class="sk-size"><span class="label">Size</span><input type="range" min="1" max="24" value="3" data-sz aria-label="Brush size"></label><span class="sk-sp"></span><button type="button" class="btn small" data-sku>Undo</button><button type="button" class="btn small" data-skc>Clear</button><button type="button" class="btn small" data-sks>Save PNG</button></div><canvas class="sk-cv" data-cv aria-label="Sketch canvas"></canvas></div>';
      var cv = $('[data-cv]', body), cx = cv.getContext('2d'), ink = 'ink', size = 3, drawing = false, hist = [];
      function fit() {
        var r = cv.getBoundingClientRect(); if (!r.width) return;
        var keep = cv.width ? cv.toDataURL() : store('ksan.sketch');
        var dpr = Math.min(2, devicePixelRatio || 1); cv.width = r.width * dpr; cv.height = r.height * dpr; cx.setTransform(dpr, 0, 0, dpr, 0, 0);
        if (keep) { var im = new Image(); im.onload = function () { cx.drawImage(im, 0, 0, r.width, r.height); }; im.src = keep; }
      }
      function color() { var st = getComputedStyle(cv); return ink === 'ink' ? st.getPropertyValue('--text') : ink === 'erase' ? null : ink; }
      cv.addEventListener('pointerdown', function (e) {
        drawing = true; cv.setPointerCapture(e.pointerId); hist.push(cv.toDataURL()); hist = hist.slice(-20);
        var r = cv.getBoundingClientRect(); cx.beginPath(); cx.moveTo(e.clientX - r.left, e.clientY - r.top);
        cx.globalCompositeOperation = ink === 'erase' ? 'destination-out' : 'source-over';
        cx.strokeStyle = color() || '#000'; cx.lineWidth = ink === 'erase' ? size * 4 : size; cx.lineCap = cx.lineJoin = 'round';
      });
      cv.addEventListener('pointermove', function (e) { if (!drawing) return; var r = cv.getBoundingClientRect(); cx.lineTo(e.clientX - r.left, e.clientY - r.top); cx.stroke(); });
      cv.addEventListener('pointerup', function () { drawing = false; try { store('ksan.sketch', cv.toDataURL('image/png')); } catch (x) {} });
      $$('[data-ink]', body).forEach(function (b) { b.addEventListener('click', function () { ink = b.dataset.ink; $$('[data-ink]', body).forEach(function (x) { x.setAttribute('aria-checked', x === b ? 'true' : 'false'); }); }); });
      $('[data-sz]', body).addEventListener('input', function () { size = +this.value; });
      $('[data-sku]', body).addEventListener('click', function () { var prev = hist.pop(); if (!prev) return; var r = cv.getBoundingClientRect(), im = new Image(); im.onload = function () { cx.globalCompositeOperation = 'source-over'; cx.clearRect(0, 0, r.width, r.height); cx.drawImage(im, 0, 0, r.width, r.height); store('ksan.sketch', cv.toDataURL()); }; im.src = prev; });
      $('[data-skc]', body).addEventListener('click', function () { hist.push(cv.toDataURL()); var r = cv.getBoundingClientRect(); cx.clearRect(0, 0, r.width, r.height); store('ksan.sketch', null); });
      $('[data-sks]', body).addEventListener('click', function () { var a = document.createElement('a'); a.href = cv.toDataURL('image/png'); a.download = 'ksan-sketch.png'; document.body.appendChild(a); a.click(); a.remove(); });
      setTimeout(fit, 30);
      if (window.ResizeObserver) { var t0; new ResizeObserver(function () { clearTimeout(t0); t0 = setTimeout(fit, 120); }).observe(cv); }
    } });

  /* ---------- Garage (status board from garage-data.js) ---------- */
  app({ id: 'garage', title: 'Garage', file: 'garage.sys', icon: 'garage', w: 560, dock: true, desk: true, keys: 'cars vehicles camry civic bmw 328i c300 320i status',
    render: function (body) {
      var G = window.GARAGE || [];
      var groups = [['Operational', G.filter(function (c) { return c.category === 'owned' && c.status === 'operational'; }), 'ok'],
        ['Non-operational', G.filter(function (c) { return c.category === 'owned' && c.status !== 'operational'; }), 'down'],
        ['Targets', G.filter(function (c) { return c.category === 'target'; }), 'target']];
      body.innerHTML = '<div class="gb">' + groups.map(function (g) {
        return '<section><span class="label"><span class="sdot is-' + (g[2] === 'ok' ? 'operational' : g[2] === 'down' ? 'down' : 'target') + '"></span>' + g[0] + ' · ' + g[1].length + '</span>' + (g[1].length ? '<ul>' + g[1].map(function (c) {
          var open = (c.needs || []).filter(function (n) { return !n.done; });
          return '<li class="gb-' + g[2] + '"><div><b>' + esc(c.year + ' ' + c.make + ' ' + c.model) + '</b><span>' + esc(c.trim || '') + '</span></div>' +
            (g[2] === 'down' ? '<p class="gb-loc">' + icon('pin') + 'Location: ' + esc(c.location || 'not set') + '</p>' + (open.length ? '<p class="gb-need">' + esc(open.map(function (n) { return n.item; }).join(' · ')) + '</p>' : '') : '') +
            (g[2] === 'target' ? '<p class="gb-need">' + esc([c.interior, c.priority, c.timeline].filter(Boolean).join(' · ')) + '</p>' : '') + '</li>';
        }).join('') + '</ul>' : '<p class="empty-note">None.</p>') + '</section>';
      }).join('') + '<div class="actions"><a class="btn primary" href="garage.html">Open the showroom →</a></div></div>';
    } });

  /* ---------- eBank (hidden: opens only from the terminal with `ebank`) ----------
     Budget tracker: accounts and cards (last 4 digits only), balances, a
     monthly budget, and a calendar of expected income. Stored in this
     browser only (localStorage key ksan.ebank). */
  function ebankLoad() { return Object.assign({ accounts: [], budget: [], spend: [], income: [] }, store('ksan.ebank') || {}); }
  function ebankSave(B) { store('ksan.ebank', B); emit('ebank'); }
  function cad(v) { v = +v || 0; return (v < 0 ? '-' : '') + 'CA$' + Math.abs(v).toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function addDays(d, n) { var x = new Date(d); x.setDate(x.getDate() + n); return x; }
  function lastDay(y, m) { return new Date(y, m + 1, 0).getDate(); }
  /* expand recurring income into dated occurrences from today through `days` ahead */
  window.KSANEbankSchedule = function (income, days, fromDate) {
    var start0 = fromDate ? parseDay(fromDate) : new Date(new Date().setHours(0, 0, 0, 0)), end = addDays(start0, days), out = [];
    (income || []).forEach(function (it) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(it.start || '')) return;
      var d = parseDay(it.start), amt = +it.amount || 0, guard = 0;
      function push(x) { if (x >= start0 && x <= end) out.push({ date: ymd(x), label: it.label, amount: amt, id: it.id }); }
      if (it.repeat === 'once') { push(d); return; }
      if (it.repeat === 'semimonthly') {   /* 15th and last day of each month */
        var c = new Date(Math.max(start0, d)); c.setDate(1);
        while (c <= end && guard++ < 60) {
          [15, lastDay(c.getFullYear(), c.getMonth())].forEach(function (day) { var x = new Date(c.getFullYear(), c.getMonth(), day); if (x >= d) push(x); });
          c.setMonth(c.getMonth() + 1);
        }
        return;
      }
      if (it.repeat === 'monthly') {
        var dom = d.getDate(), m = new Date(d.getFullYear(), d.getMonth(), 1);
        while (m <= end && guard++ < 400) { var x = new Date(m.getFullYear(), m.getMonth(), Math.min(dom, lastDay(m.getFullYear(), m.getMonth()))); if (x >= d) push(x); m.setMonth(m.getMonth() + 1); }
        return;
      }
      var step = it.repeat === 'weekly' ? 7 : 14;
      while (d < start0 && guard++ < 2000) d = addDays(d, step);
      while (d <= end && guard++ < 4000) { push(d); d = addDays(d, step); }
    });
    return out.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
  };
  var ACCT_TYPES = [['chequing', 'Chequing'], ['savings', 'Savings'], ['credit', 'Credit card'], ['cash', 'Cash'], ['investment', 'Investment']];
  var CARD_TONES = ['#1d1f24', '#2f4a7a', '#7a2f3b', '#2f6b4f', '#6b5a2f', '#4b2f7a'];
  app({ id: 'ebank', hidden: true, title: 'eBank', file: 'ebank.secure', icon: 'bank', w: 780, h: 600, flush: true,
    render: function (body) {
      var B = ebankLoad(), tab = 0, calView = new Date(); calView.setDate(1);
      var calSel = ymd(new Date());
      body.innerHTML = '<div class="eb"><header class="eb-head"><div><span class="eb-lock">' + icon('lock') + '</span><b>eBank</b><span class="eb-sub">terminal access · stored in this browser only</span></div>' +
        '<div class="seg" role="tablist" aria-label="eBank sections">' + ['Overview', 'Accounts', 'Budget', 'Calendar'].map(function (t, i) { return '<button type="button" role="tab" data-et="' + i + '" aria-selected="' + (i === 0) + '">' + t + '</button>'; }).join('') + '</div></header>' +
        '<div class="eb-body" data-eb></div><footer class="eb-foot">Never enter full card numbers, PINs or passwords. Only the last 4 digits are stored.</footer></div>';
      var host = $('[data-eb]', body);
      $$('[data-et]', body).forEach(function (b) { b.addEventListener('click', function () { tab = +b.dataset.et; $$('[data-et]', body).forEach(function (x) { x.setAttribute('aria-selected', x === b ? 'true' : 'false'); }); draw(); }); });
      function totals() {
        var cash = 0, owing = 0, limit = 0;
        B.accounts.forEach(function (a) { var v = +a.balance || 0; if (a.type === 'credit') { owing += v; limit += +a.limit || 0; } else cash += v; });
        return { cash: cash, owing: owing, net: cash - owing, util: limit ? owing / limit : 0, limit: limit };
      }
      function monthKey(d) { return d.slice(0, 7); }
      function spentThisMonth(cat) { var mk = ymd(new Date()).slice(0, 7); return B.spend.filter(function (s) { return monthKey(s.date) === mk && (!cat || s.cat === cat); }).reduce(function (t, s) { return t + (+s.amount || 0); }, 0); }
      function cardHTML(a, i) {
        return '<div class="eb-card" style="--tone:' + esc(a.color || CARD_TONES[i % CARD_TONES.length]) + '"><span class="eb-chip"></span><span class="eb-type">' + esc((ACCT_TYPES.filter(function (t) { return t[0] === a.type; })[0] || ['', a.type])[1]) + '</span>' +
          '<b class="eb-bal">' + cad(a.balance) + '</b>' + (a.type === 'credit' && +a.limit ? '<span class="eb-lim">of ' + cad(a.limit) + ' limit</span>' : '') +
          '<span class="eb-name">' + esc(a.name) + '</span><span class="eb-num">' + (a.last4 ? '•••• ' + esc(a.last4) : '') + '</span></div>';
      }
      function draw() {
        var T = totals(), nextIn = window.KSANEbankSchedule(B.income, 60);
        if (tab === 0) {
          var bud = B.budget.reduce(function (t, b) { return t + (+b.limit || 0); }, 0), sp = spentThisMonth();
          host.innerHTML = '<div class="eb-tiles"><div><span>Cash &amp; savings</span><b>' + cad(T.cash) + '</b></div><div><span>Credit owing</span><b class="neg">' + cad(T.owing) + '</b>' + (T.limit ? '<small>' + Math.round(T.util * 100) + '% of limits used</small>' : '') + '</div>' +
            '<div><span>Net position</span><b class="' + (T.net < 0 ? 'neg' : 'pos') + '">' + cad(T.net) + '</b></div><div><span>Next money in</span><b>' + (nextIn[0] ? cad(nextIn[0].amount) : '—') + '</b><small>' + (nextIn[0] ? esc(nextIn[0].label) + ' · ' + esc(parseDay(nextIn[0].date).toLocaleDateString('en-CA', { weekday: 'short', month: 'short', day: 'numeric' })) : 'add income in Calendar') + '</small></div></div>' +
            '<span class="label">Cards &amp; accounts</span><div class="eb-cards">' + (B.accounts.map(cardHTML).join('') || '<button type="button" class="eb-card add" data-goto="1">+ Add your first account</button>') + '</div>' +
            '<div class="eb-2"><section><span class="label">This month · budget</span>' + (B.budget.length ? '<div class="eb-meter"><div class="progress"><i style="--p:' + Math.min(100, bud ? sp / bud * 100 : 0) + '%"></i></div><b>' + cad(sp) + '</b><span>of ' + cad(bud) + '</span></div>' : '<p class="empty-note">No budget set.</p>') + '</section>' +
            '<section><span class="label">Coming in · 30 days</span><ul class="eb-list">' + (window.KSANEbankSchedule(B.income, 30).map(function (x) { return '<li><time>' + esc(parseDay(x.date).toLocaleDateString('en-CA', { month: 'short', day: 'numeric' })) + '</time><span>' + esc(x.label) + '</span><b class="pos">' + cad(x.amount) + '</b></li>'; }).join('') || '<li class="empty-note">Nothing expected.</li>') + '</ul></section></div>';
          var g = $('[data-goto]', host); if (g) g.addEventListener('click', function () { $('[data-et="1"]', body).click(); });
        } else if (tab === 1) {
          host.innerHTML = '<div class="eb-cards">' + (B.accounts.map(function (a, i) { return '<div class="eb-wrap">' + cardHTML(a, i) + '<div class="eb-acts"><button type="button" class="btn small" data-ed="' + i + '">Edit</button><button type="button" class="btn small" data-rm="' + i + '">Remove</button></div></div>'; }).join('') || '<p class="empty-note">No accounts yet.</p>') + '</div>' +
            '<form class="eb-form" data-af novalidate><span class="label" data-af-t>Add an account or card</span><div class="eb-grid">' +
            '<label>Name<input class="input" name="name" maxlength="40" placeholder="e.g. Everyday chequing" required></label>' +
            '<label>Type<select class="input" name="type">' + ACCT_TYPES.map(function (t) { return '<option value="' + t[0] + '">' + t[1] + '</option>'; }).join('') + '</select></label>' +
            '<label>Last 4 digits <small>(optional)</small><input class="input" name="last4" inputmode="numeric" maxlength="4" pattern="\\d{4}" placeholder="1234"></label>' +
            '<label>Balance (CA$)<input class="input" name="balance" type="number" step="0.01" placeholder="0.00" required></label>' +
            '<label data-lim>Credit limit (CA$)<input class="input" name="limit" type="number" step="0.01" min="0" placeholder="0.00"></label>' +
            '<label>Card colour<select class="input" name="color">' + CARD_TONES.map(function (c, i) { return '<option value="' + c + '">' + ['Graphite', 'Navy', 'Burgundy', 'Forest', 'Bronze', 'Plum'][i] + '</option>'; }).join('') + '</select></label>' +
            '</div><p class="g-msg" data-am aria-live="polite"></p><div class="row"><button class="btn primary" type="submit">Save account</button><button class="btn" type="reset" data-cancel>Clear</button></div></form>';
          var F = $('[data-af]', host), editing = -1;
          function syncLim() { $('[data-lim]', host).style.display = F.type.value === 'credit' ? '' : 'none'; }
          F.type.addEventListener('change', syncLim); syncLim();
          F.addEventListener('reset', function () { editing = -1; $('[data-af-t]', host).textContent = 'Add an account or card'; setTimeout(syncLim); });
          $$('[data-ed]', host).forEach(function (b) { b.addEventListener('click', function () {
            var a = B.accounts[+b.dataset.ed]; editing = +b.dataset.ed;
            F.name.value = a.name; F.type.value = a.type; F.last4.value = a.last4 || ''; F.balance.value = a.balance; F.limit.value = a.limit || ''; F.color.value = a.color || CARD_TONES[0];
            $('[data-af-t]', host).textContent = 'Edit ' + a.name; syncLim(); F.name.focus();
          }); });
          $$('[data-rm]', host).forEach(function (b) { b.addEventListener('click', function () {
            if (b.dataset.confirm !== '1') { b.dataset.confirm = '1'; b.textContent = 'Confirm'; return; }
            B.accounts.splice(+b.dataset.rm, 1); ebankSave(B); draw();
          }); });
          F.addEventListener('submit', function (e) {
            e.preventDefault(); var m = $('[data-am]', host), name = clean(F.name.value, 40), last4 = F.last4.value.trim(), bal = parseFloat(F.balance.value), lim = parseFloat(F.limit.value);
            if (!name) { m.textContent = 'Give it a name.'; F.name.focus(); return; }
            if (last4 && !/^\d{4}$/.test(last4)) { m.textContent = 'Last 4 digits only: exactly four numbers.'; F.last4.focus(); return; }
            if (!isFinite(bal) || Math.abs(bal) > 1e9) { m.textContent = 'Enter a balance.'; F.balance.focus(); return; }
            var acct = { id: editing > -1 ? B.accounts[editing].id : uid(), name: name, type: ACCT_TYPES.some(function (t) { return t[0] === F.type.value; }) ? F.type.value : 'chequing', last4: last4, balance: Math.round(bal * 100) / 100, limit: F.type.value === 'credit' && isFinite(lim) ? Math.max(0, Math.round(lim * 100) / 100) : 0, color: CARD_TONES.indexOf(F.color.value) > -1 ? F.color.value : CARD_TONES[0] };
            if (editing > -1) B.accounts[editing] = acct; else B.accounts.push(acct);
            ebankSave(B); draw();
          });
        } else if (tab === 2) {
          var mk = ymd(new Date()).slice(0, 7), mspend = B.spend.filter(function (s) { return monthKey(s.date) === mk; });
          host.innerHTML = '<div class="eb-2"><section><span class="label">Monthly budget · ' + esc(new Date().toLocaleDateString('en-CA', { month: 'long', year: 'numeric' })) + '</span><ul class="eb-bud">' +
            (B.budget.map(function (b, i) { var s = spentThisMonth(b.cat), p = b.limit ? s / b.limit * 100 : 0; return '<li><div><b>' + esc(b.cat) + '</b><span class="' + (p > 100 ? 'neg' : '') + '">' + cad(s) + ' / ' + cad(b.limit) + '</span></div><div class="progress' + (p > 100 ? ' over' : '') + '"><i style="--p:' + Math.min(100, p) + '%"></i></div><button type="button" class="icon-btn" data-brm="' + i + '" aria-label="Remove ' + esc(b.cat) + '">' + icon('trash') + '</button></li>'; }).join('') || '<li class="empty-note">Add categories like Fuel, Groceries, Car parts.</li>') + '</ul>' +
            '<form class="addform" data-bf novalidate><input class="input" name="cat" maxlength="30" placeholder="Category" aria-label="Category"><input class="input" name="lim" type="number" step="1" min="0" placeholder="Monthly limit" aria-label="Monthly limit"><button class="btn primary" type="submit" aria-label="Add category">' + icon('plus') + '</button></form></section>' +
            '<section><span class="label">Log spending</span><form class="eb-form tight" data-sf novalidate><div class="eb-grid">' +
            '<label>Amount (CA$)<input class="input" name="amt" type="number" step="0.01" min="0" required></label><label>Category<select class="input" name="cat">' + (B.budget.map(function (b) { return '<option>' + esc(b.cat) + '</option>'; }).join('') || '<option>Other</option>') + '</select></label>' +
            '<label>Date<input class="input" name="date" type="date" value="' + ymd(new Date()) + '"></label><label>Note<input class="input" name="note" maxlength="60" placeholder="optional"></label></div>' +
            '<label class="switch"><input type="checkbox" name="deduct"' + (B.accounts.length ? '' : ' disabled') + '><span></span>Deduct from an account</label><select class="input" name="acct" aria-label="Account">' + B.accounts.map(function (a, i) { return '<option value="' + i + '">' + esc(a.name) + (a.last4 ? ' ••' + esc(a.last4) : '') + '</option>'; }).join('') + '</select>' +
            '<p class="g-msg" data-sm aria-live="polite"></p><button class="btn primary" type="submit">Log it</button></form>' +
            '<span class="label">This month</span><ul class="eb-list">' + (mspend.slice().reverse().slice(0, 12).map(function (s) { return '<li><time>' + esc(s.date.slice(5)) + '</time><span>' + esc(s.cat) + (s.note ? ' · ' + esc(s.note) : '') + '</span><b class="neg">−' + cad(s.amount) + '</b></li>'; }).join('') || '<li class="empty-note">Nothing logged.</li>') + '</ul></section></div>';
          $$('[data-brm]', host).forEach(function (b) { b.addEventListener('click', function () { B.budget.splice(+b.dataset.brm, 1); ebankSave(B); draw(); }); });
          $('[data-bf]', host).addEventListener('submit', function (e) { e.preventDefault(); var c = clean(this.cat.value, 30), l = parseFloat(this.lim.value); if (!c || !(l >= 0)) { this.cat.focus(); return; } B.budget.push({ id: uid(), cat: c, limit: Math.round(l) }); ebankSave(B); draw(); });
          $('[data-sf]', host).addEventListener('submit', function (e) {
            e.preventDefault(); var a = parseFloat(this.amt.value), m = $('[data-sm]', host);
            if (!(a > 0) || a > 1e7) { m.textContent = 'Enter an amount.'; this.amt.focus(); return; }
            var d = /^\d{4}-\d{2}-\d{2}$/.test(this.date.value) ? this.date.value : ymd(new Date());
            B.spend.push({ id: uid(), date: d, cat: clean(this.cat.value, 30) || 'Other', amount: Math.round(a * 100) / 100, note: clean(this.note.value, 60) });
            if (this.deduct.checked && B.accounts[+this.acct.value]) { var ac = B.accounts[+this.acct.value]; ac.balance = Math.round(((+ac.balance || 0) + (ac.type === 'credit' ? a : -a)) * 100) / 100; }
            B.spend = B.spend.slice(-600); ebankSave(B); draw();
          });
        } else {
          var y = calView.getFullYear(), mo = calView.getMonth(), first = (new Date(y, mo, 1).getDay() + 6) % 7, days = lastDay(y, mo);
          var occ = window.KSANEbankSchedule(B.income, 400, y + '-' + pad(mo + 1) + '-01').filter(function (x) { return x.date.slice(0, 7) === y + '-' + pad(mo + 1); });
          var monthTotal = occ.reduce(function (t, x) { return t + x.amount; }, 0), cells = '';
          for (var k = 0; k < first; k++) cells += '<span class="cal-pad"></span>';
          for (var d = 1; d <= days; d++) {
            var key = y + '-' + pad(mo + 1) + '-' + pad(d), hits = occ.filter(function (x) { return x.date === key; }), sum = hits.reduce(function (t, x) { return t + x.amount; }, 0);
            cells += '<button type="button" class="cal-day eb-day' + (key === ymd(new Date()) ? ' today' : '') + (key === calSel ? ' sel' : '') + (hits.length ? ' pay' : '') + '" data-day="' + key + '" aria-label="' + d + (hits.length ? ', ' + cad(sum) + ' expected' : '') + '">' + d + (hits.length ? '<small>+' + Math.round(sum).toLocaleString('en-CA') + '</small>' : '') + '</button>';
          }
          var selHits = occ.filter(function (x) { return x.date === calSel; });
          host.innerHTML = '<div class="eb-2 wide"><section><div class="cal-head"><button type="button" class="icon-btn" data-cn="-1" aria-label="Previous month">' + icon('left') + '</button><b>' + MONTHS[mo] + ' ' + y + '</b><button type="button" class="icon-btn" data-cn="1" aria-label="Next month">' + icon('right') + '</button></div>' +
            '<div class="cal-dow">' + ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(function (x) { return '<span>' + x + '</span>'; }).join('') + '</div><div class="cal-grid">' + cells + '</div>' +
            '<p class="eb-month">Expected this month: <b class="pos">' + cad(monthTotal) + '</b></p></section>' +
            '<section><span class="label">' + esc(parseDay(calSel).toLocaleDateString('en-CA', { weekday: 'long', month: 'short', day: 'numeric' })) + '</span><ul class="eb-list">' + (selHits.map(function (x) { return '<li><span>' + esc(x.label) + '</span><b class="pos">' + cad(x.amount) + '</b></li>'; }).join('') || '<li class="empty-note">Nothing expected.</li>') + '</ul>' +
            '<span class="label">Expected income</span><ul class="eb-list">' + (B.income.map(function (it, i) { return '<li><span>' + esc(it.label) + '<small>' + esc({ once: 'one-time', weekly: 'weekly', biweekly: 'every 2 weeks', semimonthly: '15th & month-end', monthly: 'monthly' }[it.repeat] || it.repeat) + ' · from ' + esc(it.start) + '</small></span><b class="pos">' + cad(it.amount) + '</b><button type="button" class="icon-btn" data-irm="' + i + '" aria-label="Remove ' + esc(it.label) + '">' + icon('trash') + '</button></li>'; }).join('') || '<li class="empty-note">Add paydays and other deposits below.</li>') + '</ul>' +
            '<form class="eb-form tight" data-if novalidate><span class="label">Add expected money</span><div class="eb-grid">' +
            '<label>Label<input class="input" name="label" maxlength="30" placeholder="e.g. Paycheque" required></label><label>Amount (CA$)<input class="input" name="amt" type="number" step="0.01" min="0" required></label>' +
            '<label>Next date<input class="input" name="start" type="date" value="' + calSel + '"></label><label>Repeats<select class="input" name="rep"><option value="biweekly">Every 2 weeks</option><option value="weekly">Weekly</option><option value="semimonthly">15th &amp; month-end</option><option value="monthly">Monthly</option><option value="once">One time</option></select></label>' +
            '</div><p class="g-msg" data-im aria-live="polite"></p><button class="btn primary" type="submit">Add to calendar</button></form></section></div>';
          $$('[data-cn]', host).forEach(function (b) { b.addEventListener('click', function () { calView.setMonth(calView.getMonth() + +b.dataset.cn); draw(); }); });
          $$('[data-day]', host).forEach(function (b) { b.addEventListener('click', function () { calSel = b.dataset.day; draw(); var f = $('[data-day="' + calSel + '"]', host); if (f) f.focus(); }); });
          $$('[data-irm]', host).forEach(function (b) { b.addEventListener('click', function () { B.income.splice(+b.dataset.irm, 1); ebankSave(B); draw(); }); });
          $('[data-if]', host).addEventListener('submit', function (e) {
            e.preventDefault(); var l = clean(this.label.value, 30), a = parseFloat(this.amt.value), s = this.start.value, m = $('[data-im]', host);
            if (!l) { m.textContent = 'Add a label.'; this.label.focus(); return; }
            if (!(a > 0) || a > 1e8) { m.textContent = 'Enter an amount.'; this.amt.focus(); return; }
            if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) { m.textContent = 'Pick a date.'; return; }
            B.income.push({ id: uid(), label: l, amount: Math.round(a * 100) / 100, start: s, repeat: ['once', 'weekly', 'biweekly', 'semimonthly', 'monthly'].indexOf(this.rep.value) > -1 ? this.rep.value : 'once' });
            ebankSave(B); draw();
          });
        }
      }
      draw();
    } });

  /* ================================================================ widgets */
  var wrail = $('[data-widgets]');
  var WIDGETS = {};
  function widget(def) { WIDGETS[def.id] = def; }
  var WDEFAULT = ['clock', 'weather', 'tasks', 'countdown', 'status', 'quote', 'music', 'recent', 'notes'];
  function widgetOrder() {
    var saved = store('ksan.widgets');
    var list = Array.isArray(saved) ? saved.filter(function (o) { return WIDGETS[o.id]; }) : WDEFAULT.map(function (id) { return { id: id, on: ['notes', 'recent'].indexOf(id) < 0 }; });
    Object.keys(WIDGETS).forEach(function (id) { if (!list.some(function (o) { return o.id === id; })) { if (id === 'priority') list.unshift({ id: id, on: false }); else list.push({ id: id, on: false }); } });
    return list;
  }
  function setWidget(id, onOff) { var o = widgetOrder(); o.forEach(function (x) { if (x.id === id) x.on = onOff; }); store('ksan.widgets', o); drawWidgets(); emit('widgets'); }
  function moveWidget(i, d) { var o = widgetOrder(), j = i + d; if (j < 0 || j >= o.length) return; var t = o[i]; o[i] = o[j]; o[j] = t; store('ksan.widgets', o); drawWidgets(); emit('widgets'); }
  function drawWidgets() {
    wrail.innerHTML = '';
    widgetOrder().filter(function (o) { return o.on; }).forEach(function (o) {
      var wd = WIDGETS[o.id], el = document.createElement('section');
      el.className = 'widget w-' + o.id; el.dataset.w = o.id; el.setAttribute('aria-label', wd.title);
      el.innerHTML = '<header class="w-head" draggable="true" title="Drag to reorder">' + icon(wd.icon) + '<span>' + esc(wd.title) + '</span>' + (wd.open ? '<button type="button" class="w-open" aria-label="Open ' + esc(wd.title) + '">' + icon('right') + '</button>' : '') + '</header><div class="w-body"></div>';
      wrail.appendChild(el);
      var b = $('.w-body', el);
      wd.render(b);
      if (wd.open) $('.w-open', el).addEventListener('click', function () { openApp(wd.open); });
      var head = $('.w-head', el);
      head.addEventListener('dragstart', function (e) { e.dataTransfer.setData('text/plain', o.id); e.dataTransfer.effectAllowed = 'move'; el.classList.add('dragging'); });
      head.addEventListener('dragend', function () { el.classList.remove('dragging'); });
      el.addEventListener('dragover', function (e) { e.preventDefault(); el.classList.add('drop'); });
      el.addEventListener('dragleave', function () { el.classList.remove('drop'); });
      el.addEventListener('drop', function (e) {
        e.preventDefault(); el.classList.remove('drop');
        var from = e.dataTransfer.getData('text/plain'), ord = widgetOrder(), fi = -1, ti = -1;
        ord.forEach(function (x, i) { if (x.id === from) fi = i; if (x.id === o.id) ti = i; });
        if (fi < 0 || ti < 0 || fi === ti) return;
        var item = ord.splice(fi, 1)[0]; ord.splice(ti, 0, item); store('ksan.widgets', ord); drawWidgets(); emit('widgets');
      });
    });
  }
  function wb(id) { var el = $('.w-' + id + ' .w-body', wrail); return el; }

  widget({ id: 'clock', title: 'Clock', icon: 'clock', render: function (b) {
    var ticks = ''; for (var i = 0; i < 12; i++) ticks += '<line x1="50" y1="6" x2="50" y2="' + (i % 3 ? 10 : 13) + '" transform="rotate(' + i * 30 + ' 50 50)"/>';
    b.innerHTML = '<div class="clk"><svg viewBox="0 0 100 100" class="dial" aria-hidden="true"><circle cx="50" cy="50" r="46"/><g class="tk">' + ticks + '</g><line class="hh" x1="50" y1="50" x2="50" y2="28"/><line class="mh" x1="50" y1="50" x2="50" y2="16"/><line class="sh" x1="50" y1="56" x2="50" y2="12"/><circle cx="50" cy="50" r="2.4" class="hub"/></svg>' +
      '<div><b data-ct></b><span data-cd></span><span class="utc" data-cu></span></div></div>';
  }, tick: function (b, now) {
    var h = now.getHours(), m = now.getMinutes(), s = now.getSeconds();
    $('.hh', b).setAttribute('transform', 'rotate(' + ((h % 12) * 30 + m * .5) + ' 50 50)');
    $('.mh', b).setAttribute('transform', 'rotate(' + (m * 6 + s * .1) + ' 50 50)');
    $('.sh', b).setAttribute('transform', 'rotate(' + s * 6 + ' 50 50)');
    $('[data-ct]', b).textContent = now.toLocaleTimeString(S.clock24 ? 'en-GB' : 'en-US', { hour: '2-digit', minute: '2-digit' });
    $('[data-cd]', b).textContent = now.toLocaleDateString('en-CA', { weekday: 'long', month: 'short', day: 'numeric' });
    $('[data-cu]', b).textContent = pad(now.getUTCHours()) + ':' + pad(now.getUTCMinutes()) + 'Z';
  } });

  widget({ id: 'weather', title: 'Weather', icon: 'cloud', render: function (b) {
    var d = wx.data;
    if (wx.state === 'unset' || !S.weather) {
      b.innerHTML = '<p class="w-empty">No location set.</p><div class="w-acts"><button type="button" class="btn small" data-wloc>Use my location</button><button type="button" class="btn small" data-wset>Choose city</button></div>';
      $('[data-wloc]', b).addEventListener('click', function () { useMyLocation(function (err) { if (err) notify('Weather', err, 'cloud'); }); });
      $('[data-wset]', b).addEventListener('click', function () { openApp('settings', 'weather'); });
      return;
    }
    if (!d || d.key !== S.weather.lat + ',' + S.weather.lon) { b.innerHTML = '<p class="w-empty">' + (wx.state === 'loading' ? 'Fetching weather…' : wx.state === 'offline' ? 'Offline. Weather will load when you reconnect.' : 'Weather service unreachable.') + '</p>'; return; }
    var c = d.cur, w = WMO[c.weather_code] || ['—', 'cloud'], u = d.units === 'imperial' ? '°F' : '°C';
    b.innerHTML = '<div class="wx"><span class="wx-ic">' + wxIcon(w[1]) + '</span><div><b>' + Math.round(c.temperature_2m) + u + '</b><span>' + esc(w[0]) + '</span></div><div class="wx-meta"><span>' + esc(S.weather.name) + '</span><span>feels ' + Math.round(c.apparent_temperature) + '° · wind ' + Math.round(c.wind_speed_10m) + (d.units === 'imperial' ? ' mph' : ' km/h') + '</span></div></div>' +
      '<div class="wx-days">' + d.daily.time.slice(1, 4).map(function (t, i) { var k = WMO[d.daily.weather_code[i + 1]] || ['', 'cloud']; return '<span><small>' + esc(parseDay(t).toLocaleDateString('en-CA', { weekday: 'short' })) + '</small>' + wxIcon(k[1]) + '<b>' + Math.round(d.daily.temperature_2m_max[i + 1]) + '°</b><em>' + Math.round(d.daily.temperature_2m_min[i + 1]) + '°</em></span>'; }).join('') + '</div>' +
      (wx.state === 'stale' ? '<p class="fine">Last updated ' + ago(d.t) + '.</p>' : '');
  } });

  widget({ id: 'tasks', title: 'Tasks', icon: 'check', open: 'planner', render: function (b) {
    b.innerHTML = '<ul class="tk-list">' + tasks.map(function (t) { return '<li class="' + (t.done ? 'done' : '') + '"><label><input type="checkbox" data-tk="' + t.id + '"' + (t.done ? ' checked' : '') + '><span>' + esc(t.text) + '</span></label><button type="button" class="icon-btn" data-tkd="' + t.id + '" aria-label="Delete task: ' + esc(t.text) + '">' + icon('trash') + '</button></li>'; }).join('') + '</ul>' +
      '<form class="tk-add" data-tka novalidate><input class="input" name="t" maxlength="80" placeholder="Add a task…" aria-label="New task"><button class="btn small" type="submit" aria-label="Add task">' + icon('plus') + '</button></form>';
    $$('[data-tk]', b).forEach(function (c) { c.addEventListener('change', function () {
      tasks.forEach(function (t) { if (t.id === c.dataset.tk) t.done = c.checked; });
      if (tasks.filter(function (t) { return t.done; }).length >= 3) award('checklist');
      saveTasks();
    }); });
    $$('[data-tkd]', b).forEach(function (x) { x.addEventListener('click', function () { tasks = tasks.filter(function (t) { return t.id !== x.dataset.tkd; }); saveTasks(); }); });
    $('[data-tka]', b).addEventListener('submit', function (e) { e.preventDefault(); var v = clean(this.t.value, 80); if (!v) return; tasks.push({ id: uid(), text: v, done: false }); saveTasks(); var i = $('.w-tasks [name=t]'); if (i) i.focus(); });
  } });

  widget({ id: 'countdown', title: 'Countdown', icon: 'clock', open: 'planner', render: function (b) {
    var c = nextCount();
    b.innerHTML = (c ? '<div class="cdn"><span class="label">' + esc(c.title) + '</span><div class="cdn-n" data-cdn></div><span class="fine">' + esc(new Date(c.ms).toLocaleString('en-CA', { dateStyle: 'medium', timeStyle: 'short' })) + '</span></div>' : '<p class="w-empty">No upcoming countdowns.</p>') +
      '<details class="cdn-add"><summary>New countdown</summary><form data-cda novalidate><input class="input" name="t" maxlength="60" placeholder="Title" aria-label="Countdown title"><input class="input" name="d" type="datetime-local" aria-label="Date and time"><button class="btn small" type="submit">Add</button><p class="g-msg" data-cdm aria-live="polite"></p></form></details>';
    $('[data-cda]', b).addEventListener('submit', function (e) {
      e.preventDefault(); var t = clean(this.t.value, 60), d = this.d.value, ms = new Date(d).getTime();
      if (!t || !isFinite(ms)) { $('[data-cdm]', b).textContent = 'Add a title and a date.'; return; }
      if (ms < Date.now()) { $('[data-cdm]', b).textContent = 'Pick a time in the future.'; return; }
      addCountdown(t, d);
    });
  }, tick: function (b) {
    var el = $('[data-cdn]', b), c = nextCount(); if (!el || !c) return;
    var ms = c.ms - Date.now(), d = Math.floor(ms / 864e5), h = Math.floor(ms / 36e5) % 24, m = Math.floor(ms / 6e4) % 60, s = Math.floor(ms / 1e3) % 60;
    el.innerHTML = [[d, 'd'], [h, 'h'], [m, 'm'], [s, 's']].map(function (x) { return '<span><b>' + pad(x[0]) + '</b>' + x[1] + '</span>'; }).join('');
  } });

  var fps = [], lastF = performance.now(), frames = 0;
  widget({ id: 'status', title: 'System status', icon: 'pulse', render: function (b) {
    b.innerHTML = '<div class="sys"><svg viewBox="0 0 120 30" preserveAspectRatio="none" class="spark" aria-hidden="true"><polyline data-spark points=""/></svg><dl class="sys-kv" data-sys></dl></div>';
  }, tick: function (b) {
    var used = 0; try { Object.keys(localStorage).forEach(function (k) { if (k.indexOf('ksan.') === 0) used += (localStorage.getItem(k) || '').length; }); } catch (e) {}
    var mem = performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) + ' MB' : (navigator.deviceMemory ? '~' + navigator.deviceMemory + ' GB dev' : 'n/a');
    var f = fps.length ? fps[fps.length - 1] : 0;
    $('[data-sys]', b).innerHTML = [['Frame rate', f + ' fps'], ['Windows', Object.keys(W).filter(function (k) { return !W[k].el.hidden; }).length + ' open'], ['JS heap', mem], ['Local data', (used / 1024).toFixed(1) + ' KB'], ['Network', navigator.onLine ? 'online' : 'offline'], ['Session', uptime()]]
      .map(function (r) { return '<dt>' + r[0] + '</dt><dd>' + esc(r[1]) + '</dd>'; }).join('');
    var max = 70; $('[data-spark]', b).setAttribute('points', fps.map(function (v, i) { return (i * 120 / 29).toFixed(1) + ',' + (30 - clamp(v, 0, max) / max * 26 - 2).toFixed(1); }).join(' '));
  } });

  var qi = Math.floor(Math.random() * ((D.maxims || []).length || 1));
  widget({ id: 'quote', title: 'Maxim', icon: 'quote', render: function (b) {
    var M = D.maxims || ['Aviate, navigate, communicate.'];
    b.innerHTML = '<blockquote class="mx">' + esc(M[qi % M.length]) + '</blockquote><button type="button" class="btn small" data-mx>Next</button>';
    $('[data-mx]', b).addEventListener('click', function () { qi++; WIDGETS.quote.render(b); });
  } });

  widget({ id: 'music', title: 'Now playing', icon: 'music', open: 'music', render: function (b) {
    var st = Music.state, t = Music.tracks[st.i];
    b.innerHTML = '<div class="mini-np"><button type="button" class="play small" data-mp aria-label="' + (st.playing ? 'Pause' : 'Play') + '">' + icon(st.playing ? 'pause' : 'play') + '</button><div><b>' + esc(t.title) + '</b><span>' + esc(t.sub) + '</span></div><button type="button" class="icon-btn" data-mn aria-label="Next track">' + icon('next') + '</button></div>';
    $('[data-mp]', b).addEventListener('click', Music.toggle);
    $('[data-mn]', b).addEventListener('click', function () { Music.go(1); });
  } });

  widget({ id: 'recent', title: 'Recently used', icon: 'clock', render: function (b) {
    var r = recent.filter(function (x) { return APPS[x.id]; }).slice(0, 5);
    b.innerHTML = r.length ? '<ul class="rlist">' + r.map(function (x) { return '<li><button type="button" data-ro="' + esc(x.id) + '">' + icon(APPS[x.id].icon) + '<span>' + esc(APPS[x.id].title) + '</span><time>' + ago(x.t) + '</time></button></li>'; }).join('') + '</ul>' : '<p class="w-empty">Nothing opened yet.</p>';
    $$('[data-ro]', b).forEach(function (x) { x.addEventListener('click', function () { openApp(x.dataset.ro); }); });
  } });

  widget({ id: 'notes', title: 'Quick note', icon: 'notes', open: 'notes', render: function (b) {
    var n = notes[0];
    b.innerHTML = (n ? '<p class="qn-prev"><b>' + esc(n.title) + '</b>' + esc(n.body.slice(0, 120)) + (n.body.length > 120 ? '…' : '') + '</p>' : '') +
      '<form class="tk-add" data-qn novalidate><input class="input" name="t" maxlength="200" placeholder="Jot something…" aria-label="Quick note"><button class="btn small" type="submit" aria-label="Save note">' + icon('plus') + '</button></form>';
    $('[data-qn]', b).addEventListener('submit', function (e) { e.preventDefault(); var v = clean(this.t.value, 200); if (!v) return; notes.unshift({ id: uid(), title: v.slice(0, 40), body: v, t: Date.now() }); saveNotes(); award('scribe'); });
  } });

  function rerender(id) { var b = wb(id); if (b && WIDGETS[id]) { WIDGETS[id].render(b); if (WIDGETS[id].tick) WIDGETS[id].tick(b, new Date()); } }
  on('tasks', function () { rerender('tasks'); });
  on('counts', function () { rerender('countdown'); });
  on('events', function () {});
  on('wx', function () { rerender('weather'); });
  on('music', function () { rerender('music'); });
  on('recent', function () { rerender('recent'); });
  on('notes', function () { rerender('notes'); });
  on('settings', function () { rerender('clock'); });

  /* ================================================================ command palette */
  var pal = $('[data-palette]'), palIn = $('[data-pal-in]'), palList = $('[data-pal-list]'), palSel = 0, palItems = [], palReturn = null;
  var PAGES = [['desktop.html', 'Desktop'], ['journal.html', 'Journal'], ['projects.html', 'Projects'], ['garage.html', 'Garage'], ['garage.html#target', 'Garage · targets'], ['garage.html#dream', 'Garage · dream collection']]
    .concat((D.projects || []).map(function (p) { return [p.page, p.name + ' write-up']; }));
  function actions() {
    return [
      ['Toggle light / dark theme', 'settings', function () { setTheme(theme() === 'dark' ? 'light' : 'dark'); }],
      ['Next wallpaper', 'gallery', function () { var ids = WALLS.map(function (w) { return w[0]; }); S.wallpaper = ids[(ids.indexOf(S.wallpaper) + 1) % ids.length]; saveSettings(); award('decor'); }],
      ['New quick note', 'notes', function () { openApp('notes', 'new'); }],
      ['New countdown', 'clock', function () { openApp('planner'); }],
      ['Arrange windows', 'command', cascade],
      ['Show all windows (overview)', 'grid', overview],
      ['Lock screen', 'lock', lock],
      ['Keyboard shortcuts', 'keyboard', showHelp],
      ['Next workspace', 'right', function () { setWs(curWs % WS_N + 1); }],
      ['Close all windows', 'trash', closeAll],
      ['Show notifications', 'bell', function () { toggleNotifs(true); }],
      [Music.state.playing ? 'Pause music' : 'Play music', 'music', Music.toggle],
      ['Sign out', 'lock', function () { try { sessionStorage.removeItem('archive-auth'); } catch (e) {} location.href = 'index.html'; }],
    ];
  }
  function palCandidates(q) {
    var all = Object.keys(APPS).filter(function (k) { return !APPS[k].hidden; }).map(function (k) { var a = APPS[k]; return { kind: 'App', label: a.title, ic: a.icon, keys: a.keys || '', run: function () { openApp(k); } }; })
      .concat(PAGES.map(function (p) { return { kind: 'Page', label: p[1], ic: 'page', keys: p[0], run: function () { location.href = p[0]; } }; }))
      .concat(actions().map(function (a) { return { kind: 'Action', label: a[0], ic: a[1], keys: '', run: a[2] }; }))
      .concat((D.library || []).map(function (n) { return { kind: 'Library', label: n.title, ic: 'library', keys: n.cat + ' ' + n.body, run: function () { openApp('library', n.title); } }; }))
      .concat((D.projects || []).map(function (p) { return { kind: 'Project', label: p.name, ic: 'projects', keys: p.tags.join(' ') + ' ' + p.summary, run: function () { projectWindow(p); } }; }))
      .concat((window.GARAGE || []).map(function (c) { return { kind: 'Vehicle', label: c.year + ' ' + c.make + ' ' + c.model, ic: 'garage', keys: (c.category || '') + ' ' + (c.status || '') + ' ' + (c.trim || ''), run: function () { location.href = 'garage.html#' + (c.category === 'owned' ? (c.status === 'operational' ? 'operational' : 'down') : c.category); } }; }));
    if (!q) return all.filter(function (x) { return x.kind === 'App' || x.kind === 'Action'; }).slice(0, 14);
    return all.map(function (x) {
      var l = x.label.toLowerCase(), s = l.indexOf(q) === 0 ? 3 : l.indexOf(q) > -1 ? 2 : (x.keys.toLowerCase().indexOf(q) > -1 ? 1 : 0);
      return { x: x, s: s };
    }).filter(function (r) { return r.s; }).sort(function (a, b) { return b.s - a.s; }).slice(0, 12).map(function (r) { return r.x; });
  }
  function drawPal() {
    palItems = palCandidates(clean(palIn.value, 60).toLowerCase());
    palSel = clamp(palSel, 0, Math.max(0, palItems.length - 1));
    palList.innerHTML = palItems.map(function (x, i) { return '<li role="option" id="pal-' + i + '" aria-selected="' + (i === palSel) + '" data-pi="' + i + '">' + icon(x.ic) + '<span>' + esc(x.label) + '</span><small>' + x.kind + '</small></li>'; }).join('') || '<li class="empty-note">No results.</li>';
    palIn.setAttribute('aria-activedescendant', palItems.length ? 'pal-' + palSel : '');
    $$('[data-pi]', palList).forEach(function (li) {
      li.addEventListener('mousemove', function () { if (palSel !== +li.dataset.pi) { palSel = +li.dataset.pi; drawPal(); } });
      li.addEventListener('click', function () { palSel = +li.dataset.pi; runPal(); });
    });
    var s = $('[aria-selected=true]', palList); if (s) s.scrollIntoView({ block: 'nearest' });
  }
  function openPalette() { palReturn = document.activeElement; pal.hidden = false; palIn.value = ''; palSel = 0; drawPal(); palIn.focus(); award('palette'); }
  function closePalette() { pal.hidden = true; if (palReturn && palReturn.focus) palReturn.focus(); }
  function runPal() { var x = palItems[palSel]; closePalette(); if (x) x.run(); }
  palIn.addEventListener('input', function () { palSel = 0; drawPal(); });
  palIn.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowDown') { e.preventDefault(); palSel = (palSel + 1) % Math.max(1, palItems.length); drawPal(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); palSel = (palSel - 1 + palItems.length) % Math.max(1, palItems.length); drawPal(); }
    else if (e.key === 'Enter') { e.preventDefault(); runPal(); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closePalette(); }
    else if (e.key === 'Tab') e.preventDefault();
  });
  $('[data-pal-scrim]').addEventListener('click', closePalette);

  /* ================================================================ context menu */
  var ctx = $('[data-ctx]');
  function ctxItems() {
    return [['New quick note', 'notes', function () { openApp('notes', 'new'); }], ['Command palette', 'search', openPalette], ['Next wallpaper', 'gallery', actions()[1][2]],
      ['Show all windows', 'grid', overview], ['Arrange windows', 'command', cascade], ['Widgets…', 'command', function () { openApp('settings', 'widgets'); }], ['Settings', 'settings', function () { openApp('settings'); }],
      ['Lock screen', 'lock', lock], ['Keyboard shortcuts', 'keyboard', showHelp]];
  }
  function showMenu(items, x, y, seps) {
    seps = seps || [];
    ctx.innerHTML = items.map(function (m, i) { return (seps.indexOf(i) > -1 ? '<li role="separator"></li>' : '') + '<li role="none"><button type="button" role="menuitem" data-ci="' + i + '">' + icon(m[1]) + esc(m[0]) + '</button></li>'; }).join('');
    ctx.hidden = false;
    var r = ctx.getBoundingClientRect();
    ctx.style.left = clamp(x, 6, innerWidth - r.width - 6) + 'px';
    ctx.style.top = clamp(y, 6, innerHeight - r.height - 6) + 'px';
    $$('[data-ci]', ctx).forEach(function (b) { b.addEventListener('click', function () { closeCtx(); items[+b.dataset.ci][2](); }); });
    $('[data-ci]', ctx).focus();
  }
  function openCtx(x, y) { showMenu(ctxItems(), x, y, [3, 5, 7]); }
  function closeCtx() { ctx.hidden = true; }
  ctx.addEventListener('keydown', function (e) {
    var bs = $$('[data-ci]', ctx), i = bs.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); bs[(i + 1) % bs.length].focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); bs[(i - 1 + bs.length) % bs.length].focus(); }
    else if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); closeCtx(); os.focus(); }
  });
  os.addEventListener('contextmenu', function (e) {
    if (e.target.closest('.os-win, .widget, .dock, input, textarea, [data-palette], [data-notif]')) return;
    e.preventDefault(); openCtx(e.clientX, e.clientY);
  });
  document.addEventListener('pointerdown', function (e) {
    if (!ctx.hidden && !e.target.closest('[data-ctx]')) closeCtx();
    if (!panel.hidden && !e.target.closest('[data-notif], [data-bell]')) toggleNotifs(false);
  });

  /* ================================================================ chrome: icons, dock, tray */
  var SHORT = { command: 'command', projects: 'projects', planner: 'planner', library: 'library', aviation: 'aviation', terminal: 'terminal', gallery: 'media', notes: 'notes', files: 'files', settings: 'settings', readme: 'readme.txt', radar: 'radar', bench: 'bench', garage: 'garage' };
  var DESK = ['command', 'projects', 'planner', 'garage', 'radar', 'aviation', 'bench', 'library', 'terminal', 'gallery', 'notes', 'files', 'settings', 'readme'];
  var DOCK = ['command', 'planner', 'projects', 'garage', 'radar', 'aviation', 'bench', 'library', 'terminal', 'focus', 'notes', 'sketch', 'music', 'settings'];
  $('[data-icons]').innerHTML = DESK.filter(function (k) { return APPS[k]; }).map(function (k) { return '<button class="d-icon" type="button" data-open="' + k + '"><span class="d-tile' + (k === 'command' ? ' accent' : '') + '">' + icon(APPS[k].icon) + '</span>' + esc(SHORT[k] || k) + '</button>'; }).join('');
  $('[data-dock]').innerHTML = '<button class="dock-item launch" type="button" data-launch aria-label="All apps"><span class="tip">All apps</span>' + icon('grid') + '</button><span class="dock-sep" aria-hidden="true"></span>' + DOCK.filter(function (k) { return APPS[k]; }).map(function (k) { return '<button class="dock-item" type="button" data-open="' + k + '" aria-label="' + esc(APPS[k].title) + '"><span class="tip">' + esc(APPS[k].title) + '</span>' + icon(APPS[k].icon) + '</button>'; }).join('') +
    '<span class="dock-sep" aria-hidden="true"></span><button class="dock-item" type="button" data-open="files" aria-label="Files"><span class="tip">Files</span>' + icon('files') + '</button>';
  $$('[data-open]').forEach(function (b) { b.addEventListener('click', function () { openApp(b.dataset.open); }); });
  $('[data-launch]').addEventListener('click', function () { openLauncher(); });
  var sb = $('[data-search]'); if (sb) sb.addEventListener('click', openPalette);
  var bell = $('[data-bell]'); if (bell) bell.addEventListener('click', function () { toggleNotifs(); });
  $('[data-notif-clear]').addEventListener('click', function () { notifs = []; store('ksan.notifs', notifs); renderNotifs(); });

  /* ================================================================ keyboard */
  document.addEventListener('keydown', function (e) {
    var typing = /input|textarea|select/i.test(e.target.tagName) || e.target.isContentEditable;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); pal.hidden ? openPalette() : closePalette(); return; }
    if (e.altKey && e.shiftKey && e.key.toLowerCase() === 'n') { e.preventDefault(); openApp('notes', 'new'); return; }
    if (e.key === '/' && !typing && pal.hidden) { e.preventDefault(); openPalette(); return; }
    if (e.ctrlKey && e.altKey && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { e.preventDefault(); setWs(curWs + (e.key === 'ArrowRight' ? 1 : -1)); return; }
    if (e.ctrlKey && e.altKey && /^[1-4]$/.test(e.key)) { e.preventDefault(); setWs(+e.key); return; }
    if (e.ctrlKey && e.altKey && e.key.toLowerCase() === 'l') { e.preventDefault(); lock(); return; }
    if (e.key === 'F3' || (e.ctrlKey && e.key === 'ArrowUp' && !typing)) { e.preventDefault(); os.classList.contains('overview') ? endOverview() : overview(); return; }
    if (e.altKey && (e.key === '`' || e.code === 'Backquote')) { e.preventDefault(); switcherStep(e.shiftKey ? -1 : 1); return; }
    if (e.key === '?' && !typing && pal.hidden) { e.preventDefault(); showHelp(); return; }
    if (e.key === 'Escape') {
      if (!lockEl.hidden) return;
      if (!helpEl.hidden) { helpEl.hidden = true; return; }
      if (!launchEl.hidden) { closeLauncher(); return; }
      if (os.classList.contains('overview')) { endOverview(); return; }
      if (!pal.hidden) { closePalette(); return; }
      if (!ctx.hidden) { closeCtx(); return; }
      if (!panel.hidden) { toggleNotifs(false); if (bell) bell.focus(); return; }
      var f = frontId(); if (f) { e.preventDefault(); closeWin(f); }
    }
    if (e.shiftKey && e.key === 'F10' && !typing) { e.preventDefault(); openCtx(innerWidth / 2 - 100, innerHeight / 3); }
  });

  /* ================================================================ big clock + ticking */
  var bigT = $('[data-os-time]'), bigD = $('[data-os-date]'), start = Date.now();
  function uptime() { var s = Math.floor((Date.now() - start) / 1000); return pad(Math.floor(s / 3600)) + ':' + pad(Math.floor(s / 60) % 60) + ':' + pad(s % 60); }
  function tick() {
    var now = new Date();
    bigT.textContent = now.toLocaleTimeString(S.clock24 ? 'en-GB' : 'en-US', { hour: '2-digit', minute: '2-digit' }).replace(/\s?[AP]M$/i, '');
    bigD.textContent = now.toLocaleDateString('en-CA', { weekday: 'long', month: 'long', day: 'numeric' });
    widgetOrder().forEach(function (o) { if (o.on && WIDGETS[o.id].tick) { var b = wb(o.id); if (b) WIDGETS[o.id].tick(b, now); } });
    if (Date.now() - start > 600000) award('holding');
    lockTick();
    if (S.idleLock && lockEl.hidden && Date.now() - idleT > 10 * 60e3) lock();
    allCounts().forEach(function (c) {   /* countdown reached → notification, once */
      var k = 'ksan.cd-done.' + c.title + c.ms;
      if (c.ms <= Date.now() && c.ms > Date.now() - 864e5 && !store(k)) { store(k, 1); notify('Countdown reached', c.title, 'clock'); }
    });
  }
  (function measure(t) {   /* frame-rate sampler for the status widget */
    frames++;
    if (t - lastF >= 1000) { fps.push(Math.round(frames * 1000 / (t - lastF))); fps = fps.slice(-30); frames = 0; lastF = t; }
    requestAnimationFrame(measure);
  })(performance.now());

  /* ================================================================ paper plane */
  var plane = $('[data-plane]');
  if (plane && window.matchMedia('(pointer: fine)').matches) {
    var px = innerWidth / 2, py = innerHeight / 2, tx = px, ty = py, ang = 0, landed = false;
    document.addEventListener('pointermove', function (e) { tx = e.clientX + 18; ty = e.clientY + 18; plane.classList.add('on'); });
    plane.addEventListener('click', function () { landed = !landed; plane.classList.toggle('landed', landed); award('spotter'); });
    (function fly() {
      if (!landed && !plane.hidden && !reduced()) {
        var vx = (tx - px) * .07, vy = (ty - py) * .07; px += vx; py += vy;
        if (Math.abs(vx) + Math.abs(vy) > .4) { var tg = Math.atan2(vy, vx) * 180 / Math.PI + 22, df = ((tg - ang + 540) % 360) - 180; ang += df * .15; }
        plane.style.transform = 'translate(' + px.toFixed(1) + 'px,' + py.toFixed(1) + 'px) translate(-50%,-50%) rotate(' + ang.toFixed(1) + 'deg)';
      }
      requestAnimationFrame(fly);
    })();
  } else if (plane) plane.hidden = true;

  /* ================================================================ system layer */
  function mk(cls, html, attrs) { var el = document.createElement('div'); el.className = cls; el.innerHTML = html || ''; Object.keys(attrs || {}).forEach(function (k) { el.setAttribute(k, attrs[k]); }); document.body.appendChild(el); return el; }

  /* ---- workspace switcher in the taskbar ---- */
  var wsBox = document.querySelector('.taskbar-label');
  if (wsBox) {
    wsBox.className = 'ws-switch'; wsBox.setAttribute('role', 'tablist'); wsBox.setAttribute('aria-label', 'Workspaces');
    function drawWs() {
      wsBox.innerHTML = [1, 2, 3, 4].map(function (n) {
        var cnt = Object.keys(W).filter(function (k) { return +W[k].el.dataset.ws === n; }).length;
        return '<button type="button" role="tab" aria-selected="' + (n === curWs) + '" data-ws="' + n + '" title="Workspace ' + n + ' · Ctrl Alt ' + n + '">' + n + (cnt ? '<i></i>' : '') + '</button>';
      }).join('');
      $$('[data-ws]', wsBox).forEach(function (b) { b.addEventListener('click', function () { setWs(+b.dataset.ws); }); });
    }
    on('ws', drawWs); on('windows', drawWs); drawWs();
  }

  /* ---- overview (all windows in this workspace, tiled) ---- */
  function overview() {
    var ids = Object.keys(W).filter(function (k) { return +W[k].el.dataset.ws === curWs; });
    if (!ids.length) { notify('Overview', 'No windows open on this workspace.', 'grid'); return; }
    closeCtx(); os.classList.add('overview');
    var area = layer.getBoundingClientRect(), n = ids.length, cols = Math.ceil(Math.sqrt(n)), rows = Math.ceil(n / cols);
    var cw = (area.width - 60) / cols, ch = (area.height - 130) / rows;
    ids.forEach(function (k, i) {
      var el = W[k].el; el.hidden = false; if (W[k].chip) W[k].chip.classList.remove('is-min');
      var c = i % cols, r = Math.floor(i / cols), ew = el.offsetWidth, eh = el.offsetHeight;
      var sc = Math.min(.92 * cw / ew, .86 * ch / eh, 1);
      var tx = 30 + c * cw + (cw - ew * sc) / 2 - el.offsetLeft, ty = 30 + r * ch + (ch - eh * sc) / 2 - el.offsetTop;
      el.style.transformOrigin = '0 0'; el.style.transform = 'translate(' + tx + 'px,' + ty + 'px) scale(' + sc + ')';
      el.dataset.ovLabel = APPS[k] ? APPS[k].title : k;
    });
    syncDock();
  }
  function endOverview(pick) {
    os.classList.remove('overview');
    Object.keys(W).forEach(function (k) { W[k].el.style.transform = ''; W[k].el.style.transformOrigin = ''; });
    if (pick) focusWin(pick);
  }
  layer.addEventListener('click', function (e) {
    if (!os.classList.contains('overview')) return;
    var w = e.target.closest('.os-win'); e.preventDefault(); e.stopPropagation();
    endOverview(w ? w.dataset.app : null);
  }, true);

  /* ---- Alt + ` window switcher ---- */
  var swEl = mk('switcher', '', { hidden: '', role: 'listbox', 'aria-label': 'Switch window' }), swList = [], swI = 0;
  function switcherStep(d) {
    if (swEl.hidden) {
      swList = Object.keys(W).filter(function (k) { return +W[k].el.dataset.ws === curWs; }).sort(function (a, b) { return (+W[b].el.style.zIndex || 0) - (+W[a].el.style.zIndex || 0); });
      if (swList.length < 2) { if (swList[0]) focusWin(swList[0]); return; }
      swI = 0; swEl.hidden = false;
    }
    swI = (swI + d + swList.length) % swList.length;
    swEl.innerHTML = swList.map(function (k, i) { return '<div role="option" aria-selected="' + (i === swI) + '">' + icon(APPS[k].icon) + '<span>' + esc(APPS[k].title) + '</span></div>'; }).join('');
  }
  document.addEventListener('keyup', function (e) {
    if (e.key === 'Alt' && !swEl.hidden) { swEl.hidden = true; var k = swList[swI]; if (k && W[k]) { W[k].el.hidden = false; if (W[k].chip) W[k].chip.classList.remove('is-min'); focusWin(k); syncDock(); } }
  });

  /* ---- lock screen ---- */
  var lockEl = mk('lock', '<div class="lk-inner"><span class="brand-mark" aria-hidden="true"></span><b class="lk-time" data-lt></b><span class="lk-date" data-ld></span><p class="lk-prio" data-lp></p><button type="button" class="btn" data-lu>Unlock <span class="kbd">↵</span></button></div>', { hidden: '', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Locked' });
  function lockTick() {
    if (lockEl.hidden) return; var d = new Date();
    $('[data-lt]', lockEl).textContent = d.toLocaleTimeString(S.clock24 ? 'en-GB' : 'en-US', { hour: '2-digit', minute: '2-digit' }).replace(/\s?[AP]M$/i, '');
    $('[data-ld]', lockEl).textContent = d.toLocaleDateString('en-CA', { weekday: 'long', month: 'long', day: 'numeric' });
  }
  function lock() {
    closeCtx(); var C = window.KSAN_CONFIG;
    $('[data-lp]', lockEl).textContent = C && C.priority ? 'Top priority · ' + C.priority.title : '';
    lockEl.hidden = false; lockTick(); $('[data-lu]', lockEl).focus();
  }
  function unlock() { if (lockEl.hidden) return; lockEl.classList.add('out'); setTimeout(function () { lockEl.hidden = true; lockEl.classList.remove('out'); }, reduced() ? 0 : 380); }
  $('[data-lu]', lockEl).addEventListener('click', unlock);
  lockEl.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') { e.preventDefault(); unlock(); } });
  var idleT = Date.now();
  ['pointermove', 'keydown', 'pointerdown'].forEach(function (ev) { document.addEventListener(ev, function () { idleT = Date.now(); }, { passive: true }); });

  /* ---- keyboard shortcut sheet ---- */
  var helpEl = mk('helpsheet', '<div class="hs-box" role="dialog" aria-modal="true" aria-label="Keyboard shortcuts"><header><b>Keyboard shortcuts</b><button type="button" class="icon-btn" data-hx aria-label="Close">✕</button></header><dl>' +
    [['Ctrl K  or  /', 'Command palette'], ['F3  or  Ctrl ↑', 'Overview of all windows'], ['Alt `', 'Switch windows (hold Alt)'], ['Ctrl Alt ← →', 'Previous / next workspace'], ['Ctrl Alt 1–4', 'Jump to a workspace'],
      ['Ctrl Alt L', 'Lock screen'], ['Alt Shift N', 'New quick note'], ['Esc', 'Close the front window'], ['Drag to an edge', 'Snap a window left / right / full'], ['Right-click', 'Desktop and title-bar menus'], ['?', 'This sheet']]
      .map(function (k) { return '<dt>' + esc(k[0]) + '</dt><dd>' + esc(k[1]) + '</dd>'; }).join('') + '</dl></div>', { hidden: '' });
  function showHelp() { closeCtx(); helpEl.hidden = false; $('[data-hx]', helpEl).focus(); }
  $('[data-hx]', helpEl).addEventListener('click', function () { helpEl.hidden = true; });
  helpEl.addEventListener('click', function (e) { if (e.target === helpEl) helpEl.hidden = true; });

  /* ---- launcher (all apps grid) ---- */
  var launchEl = mk('launcher', '<div class="ln-box" role="dialog" aria-modal="true" aria-label="All apps"><input class="input ln-q" data-lq placeholder="Search apps…" aria-label="Search apps" maxlength="40"><div class="ln-grid" data-lg></div></div>', { hidden: '' });
  function drawLauncher(q) {
    q = (q || '').toLowerCase();
    $('[data-lg]', launchEl).innerHTML = Object.keys(APPS).filter(function (k) { var a = APPS[k]; return !a.hidden && (!q || (a.title + ' ' + (a.keys || '')).toLowerCase().indexOf(q) > -1); })
      .map(function (k, i) { return '<button type="button" data-la="' + k + '" style="--d:' + (i * 18) + 'ms"><span class="d-tile">' + icon(APPS[k].icon) + '</span>' + esc(APPS[k].title) + '</button>'; }).join('') || '<p class="empty-note">No apps match.</p>';
    $$('[data-la]', launchEl).forEach(function (b) { b.addEventListener('click', function () { closeLauncher(); openApp(b.dataset.la); }); });
  }
  function openLauncher() { launchEl.hidden = false; var q = $('[data-lq]', launchEl); q.value = ''; drawLauncher(''); q.focus(); }
  function closeLauncher() { launchEl.hidden = true; }
  $('[data-lq]', launchEl).addEventListener('input', function () { drawLauncher(clean(this.value, 40)); });
  $('[data-lq]', launchEl).addEventListener('keydown', function (e) { if (e.key === 'Enter') { var b = $('[data-la]', launchEl); if (b) b.click(); } });
  launchEl.addEventListener('click', function (e) { if (e.target === launchEl) closeLauncher(); });

  /* ---- top priority: desktop card + widget ---- */
  var CFG = window.KSAN_CONFIG || {};
  function prioHTML(compact) {
    var P = CFG.priority; if (!P) return '<p class="w-empty">Set a priority in ksan-config.js.</p>';
    var lvl = /^(high|medium|low)$/.test(P.level) ? P.level : 'high', due = '';
    if (P.due && /^\d{4}-\d{2}-\d{2}$/.test(P.due)) { var dd = Math.ceil((new Date(P.due + 'T23:59') - new Date()) / 864e5); due = dd >= 0 ? dd + 'd left' : Math.abs(dd) + 'd overdue'; }
    return '<div class="pr lvl-' + lvl + '"><span class="pr-k"><i></i>Top priority' + (P.category ? ' · ' + esc(P.category) : '') + (due ? ' · ' + esc(due) : '') + '</span><b>' + esc(P.title) + '</b>' +
      (compact ? '' : '<p>' + esc(P.detail || '') + '</p>') + ((CFG.next || []).length ? '<ol>' + CFG.next.slice(0, 3).map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ol>' : '') +
      (P.link && /^[\w\-./#]+$/.test(P.link) ? '<a class="pr-go" href="' + esc(P.link) + '">open →</a>' : '') + '</div>';
  }
  var prioCard = document.createElement('section');
  prioCard.className = 'os-prio'; prioCard.setAttribute('aria-label', 'Top priority'); prioCard.innerHTML = prioHTML(false);
  os.insertBefore(prioCard, $('[data-icons]'));
  widget({ id: 'priority', title: 'Priority', icon: 'flag', render: function (b) { b.innerHTML = prioHTML(true); } });


  /* ---- boot sequence (once per browser session) ---- */
  function boot() {
    var seen = false; try { seen = sessionStorage.getItem('ksan.booted') === '1'; sessionStorage.setItem('ksan.booted', '1'); } catch (e) {}
    if (seen || reduced()) return;
    var b = mk('bootscr', '<div class="bt-in"><span class="brand-mark" aria-hidden="true"></span><b>KSAN OS</b><div class="bt-bar"><i></i></div><ol class="bt-log"></ol><span class="bt-skip">press any key to skip</span></div>', { 'aria-hidden': 'true' });
    var lines = ['window manager', 'workspaces ×4', Object.keys(APPS).filter(function (k) { return !APPS[k].hidden; }).length + ' applications', 'widgets', 'notification bus'], i = 0;
    var t = setInterval(function () {
      if (i < lines.length) { var li = document.createElement('li'); li.innerHTML = esc(lines[i]) + ' <b>ok</b>'; $('.bt-log', b).appendChild(li); $('.bt-bar i', b).style.width = ((i + 1) / lines.length * 100) + '%'; i++; }
      else end();
    }, 170);
    function end() { clearInterval(t); b.classList.add('out'); setTimeout(function () { b.remove(); }, 450); document.removeEventListener('keydown', end); b.removeEventListener('click', end); }
    document.addEventListener('keydown', end); b.addEventListener('click', end);
  }

  /* ================================================================ API for terminal.js */
  var KSANOS = {
    D: D, S: S, APPS: APPS, W: W, ACH: ACH, WALLS: WALLS, ACCENTS: ACCENTS, PHON: PHON, WMO: WMO,
    esc: esc, fmt: fmt, clean: clean, store: store, on: on, emit: emit, icon: icon,
    openApp: openApp, closeWin: closeWin, focusWin: focusWin, projectWindow: projectWindow, phasePct: phasePct,
    saveSettings: saveSettings, setTheme: setTheme, theme: theme, notify: notify, award: award,
    setWs: setWs, curWs: function () { return curWs; }, lock: lock, overview: overview, cascade: cascade, uptime: uptime,
    tasks: function () { return tasks; }, setTasks: function (t) { tasks = t; saveTasks(); },
    notes: function () { return notes; }, setNotes: function (n) { notes = n; saveNotes(); },
    events: allEvents, addEvent: function (e) { myEvents.push(e); store('ksan.events', myEvents); emit('events'); },
    counts: allCounts, addCountdown: addCountdown,
    notifs: function () { return notifs; }, got: function () { return got; }, stats: function () { return stats; },
    bumpCmd: function () { stats.cmds = (stats.cmds || 0) + 1; saveStats(); if (stats.cmds >= 10) award('terminal'); },
    wx: function () { return wx; }, fetchWeather: fetchWeather,
    cfg: function () { return window.KSAN_CONFIG || {}; }, garage: function () { return window.GARAGE || []; },
  };

  /* ================================================================ boot */
  applySettings();
  setWs(curWs, true);
  boot();
  drawWidgets();
  renderNotifs();
  tick(); setInterval(tick, 1000);
  fetchWeather();
  window.addEventListener('online', function () { fetchWeather(true); });
  window.addEventListener('offline', function () { if (wx.data) { wx.state = 'stale'; emit('wx'); } });
  if (!got.boot) award('boot');
  /* KSAN OS opens to the terminal (after terminal.js has loaded) */
  function openTerminal() {
    var w = openApp('terminal');
    if (w && !mobile()) {
      var area = layer.getBoundingClientRect(), ww = Math.min(880, area.width - 40), hh = Math.min(560, area.height - 110);
      if (!positions.terminal) { w.el.style.width = ww + 'px'; w.el.style.height = hh + 'px'; w.el.style.left = Math.max(110, (area.width - ww) / 2 - (innerWidth > 1180 ? 130 : 0)) + 'px'; w.el.style.top = Math.max(12, (area.height - hh) / 2 - 40) + 'px'; }
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', openTerminal); else setTimeout(openTerminal, 0);
})();
