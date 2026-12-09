/* KSAN garage — owned vehicles, locked acquisition targets and the dream collection.
   Vehicle data lives in garage-data.js (window.GARAGE). */
(function () {
  var root = document.querySelector('[data-garage]');
  var DATA = window.GARAGE;
  if (!root || !DATA || !DATA.length) return;

  var $ = function (sel, el) { return (el || document).querySelector(sel); };
  var $$ = function (sel, el) { return Array.prototype.slice.call((el || document).querySelectorAll(sel)); };
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'reduce';

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function pad2(n) { return String(n).padStart(2, '0'); }
  function money(n) { return 'CA$' + Math.round(n).toLocaleString('en-CA'); }
  function store(k, v) {
    try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || 'null'); localStorage.setItem(k, JSON.stringify(v)); } catch (e) { return null; }
  }

  /* ---------- savings (logged in this browser, added to "saved" in the data) ---------- */
  var logged = store('ksan.garage.saved') || {};
  function saved(c) { return (+c.saved || 0) + (+logged[c.id] || 0); }
  function progress(c) { return c.price ? Math.min(100, Math.round(saved(c) / c.price * 100)) : 0; }
  function isLocked(c) { return c.category !== 'owned'; }
  /* paint shop: colour overrides kept in this browser */
  var paints = store('ksan.garage.paint') || {};
  function paintOf(c) { return paints[c.id] || c.color || ''; }
  var SWATCH = [['#f2f2f0', 'Alpine white'], ['#c9ccd1', 'GT silver'], ['#5b5f66', 'Gunmetal'], ['#1d1f24', 'Obsidian'], ['#c8c3b8', 'Desert beige'], ['#b3261e', 'Guards red'], ['#2f6fed', 'Electric blue'], ['#0f3b5f', 'Deep navy'], ['#2e6b3f', 'Racing green'], ['#ff7a00', 'Lava orange'], ['#e8c400', 'Signal yellow'], ['#6a2c91', 'Twilight purple']];
  /* performance read-outs, only from numbers written in garage-data.js */
  function num(re, c) { var t = Object.keys(c.specs || {}).filter(function (k) { return re.test(k); }).map(function (k) { return c.specs[k]; }).join(' '); return t; }
  function stats(c) {
    var out = [], o = c.category === 'target' && c.sitsAt ? c.sitsAt.output : num(/output/i, c), hp = (String(o).match(/(\d{2,4})\s*hp/) || [])[1], tq = (String(o).match(/(\d{2,4})\s*lb-ft/) || [])[1];
    if (hp) out.push(['Power', +hp, 650, hp + ' hp' + (c.category === 'target' && c.sitsAt ? ' planned' : '')]);
    if (tq) out.push(['Torque', +tq, 650, tq + ' lb-ft']);
    if (isLocked(c) && c.price) out.push(['Savings', progress(c), 100, progress(c) + '%']);
    if (!isLocked(c)) { var n = (c.needs || []).length, d = (c.needs || []).filter(function (x) { return x.done; }).length; out.push(['Road-ready', n ? Math.round(100 * d / n) : 100, 100, n ? d + ' / ' + n + ' jobs' : 'no open jobs']); }
    return out;
  }
  function statsHTML(c) { var st = stats(c); return st.length ? '<div class="gx-stats">' + st.map(function (x) { return '<div class="gx-stat"><span>' + esc(x[0]) + '</span><b>' + esc(x[3]) + '</b><i><em data-w="' + Math.min(100, Math.round(100 * x[1] / x[2])) + '"></em></i></div>'; }).join('') + '</div>' : ''; }

  /* ---------- side-profile drawings (front of the car on the right) ---------- */
  var SHAPES = {
    sedan: {
      body: 'M40 160 L40 135 Q42 120 70 115 L180 105 Q215 70 260 62 L360 60 Q400 62 440 100 L520 108 Q556 112 560 135 L560 160 Q560 168 550 168 L500 168 A40 40 0 0 0 420 168 L180 168 A40 40 0 0 0 100 168 L50 168 Q40 168 40 160 Z',
      glass: 'M197 104 Q226 76 262 70 L300 69 L300 104 Z M310 69 L358 68 Q392 72 420 103 L310 104 Z',
      lines: 'M70 128 L540 124 M305 106 L305 166 M200 106 L200 160',
      lampF: [536, 115, 20, 8], lampR: [40, 123, 8, 12], wheels: [140, 460], r: 34, wy: 168
    },
    coupe: {
      body: 'M36 160 L36 134 Q38 120 64 114 L170 105 Q218 74 276 66 L330 66 Q372 70 406 100 L478 106 Q552 110 564 134 L564 160 Q564 168 554 168 L506 168 A44 44 0 0 0 414 168 L186 168 A44 44 0 0 0 94 168 L46 168 Q36 168 36 160 Z',
      glass: 'M196 103 Q230 78 272 72 L300 72 L300 103 Z M310 72 L330 72 Q364 76 394 101 L310 103 Z',
      lines: 'M64 128 L548 124 M305 105 L305 160 M86 150 Q140 100 194 150 M406 150 Q460 100 514 150',
      lampF: [540, 114, 20, 7], lampR: [36, 122, 8, 11], wheels: [140, 460], r: 36, wy: 168
    },
    hatch: {
      body: 'M45 160 L45 120 Q48 95 75 88 L120 70 Q150 58 200 56 L330 56 Q380 60 430 98 L515 106 Q552 110 556 135 L556 160 Q556 168 546 168 L500 168 A40 40 0 0 0 420 168 L180 168 A40 40 0 0 0 100 168 L55 168 Q45 168 45 160 Z',
      glass: 'M95 96 L130 72 Q160 64 200 63 L250 63 L250 98 Z M260 63 L328 63 Q370 67 410 98 L260 99 Z',
      lines: 'M60 126 L540 124 M255 100 L255 166',
      lampF: [532, 113, 20, 8], lampR: [45, 104, 7, 16], wheels: [140, 460], r: 34, wy: 168
    },
    suv: {
      body: 'M40 160 L40 105 Q42 90 60 86 L100 80 L140 50 Q150 44 170 44 L380 44 Q400 46 420 62 L460 92 L530 100 Q556 104 560 125 L560 160 Q560 168 550 168 L505 168 A44 44 0 0 0 417 168 L183 168 A44 44 0 0 0 95 168 L50 168 Q40 168 40 160 Z',
      glass: 'M110 84 L145 55 L255 55 L255 88 Z M265 55 L375 55 Q392 57 405 68 L438 92 L265 92 Z',
      lines: 'M50 114 L548 112 M260 94 L260 166',
      lampF: [538, 106, 20, 9], lampR: [40, 98, 8, 18], wheels: [139, 461], r: 37, wy: 168
    }
  };
  var LOCK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2.5"/><path class="shackle" d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
  var PIN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0 1 13 0c0 4.8-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/></svg>';
  var WARN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 2 20h20z"/><path d="M12 10v4.5M12 17v.5"/></svg>';
  var STAR = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="m12 3 2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6-4.5-4.2 6.1-.7z"/></svg>';

  function carSVG(type, mini) {
    var s = SHAPES[type] || SHAPES.sedan, out = '<svg viewBox="0 0 600 220" aria-hidden="true" focusable="false">';
    if (!mini) out += '<ellipse class="shadow" cx="300" cy="' + (s.wy + s.r + 2) + '" rx="255" ry="9"/>';
    out += '<path class="body" d="' + s.body + '"/><path class="glass" d="' + s.glass + '"/><path class="lines" d="' + s.lines + '"/>';
    out += '<rect class="lamp-f" x="' + s.lampF[0] + '" y="' + s.lampF[1] + '" width="' + s.lampF[2] + '" height="' + s.lampF[3] + '" rx="3"/>';
    out += '<rect class="lamp-r" x="' + s.lampR[0] + '" y="' + s.lampR[1] + '" width="' + s.lampR[2] + '" height="' + s.lampR[3] + '" rx="2"/>';
    s.wheels.forEach(function (x) {
      var y = s.wy, sp = '';
      for (var k = 0; k < 5; k++) {
        var a = k * 72 * Math.PI / 180;
        sp += 'M' + (x + 5 * Math.cos(a)).toFixed(1) + ' ' + (y + 5 * Math.sin(a)).toFixed(1) + ' L' + (x + s.r * .5 * Math.cos(a)).toFixed(1) + ' ' + (y + s.r * .5 * Math.sin(a)).toFixed(1) + ' ';
      }
      out += '<g class="wheel"><circle class="tire" cx="' + x + '" cy="' + y + '" r="' + s.r + '"/><circle class="rim" cx="' + x + '" cy="' + y + '" r="' + (s.r * .58).toFixed(1) + '"/><path class="spokes" d="' + sp + '"/></g>';
    });
    return out + '</svg>';
  }
  function visual(c, mini) {
    if (c.photo) return '<img class="car-photo" src="' + esc(c.photo) + '" alt="' + esc(c.year + ' ' + c.make + ' ' + c.model) + '" loading="lazy" decoding="async">';
    if (window.KSANCarSketch) return window.KSANCarSketch(c, { mini: mini, blueprint: c.category === 'target' });
    return carSVG(c.body, mini);
  }

  /* ---------- state ---------- */
  var CATS = ['operational', 'down', 'target', 'dream'];
  var LABEL = { operational: 'Operational', down: 'Non-operational', target: 'Target', dream: 'Dream' };
  var STATUS = { operational: ['active', 'Operational'], attention: ['paused', 'Needs attention'], down: ['down', 'Out of service'] };
  function catOf(c) { var k = c.category || 'owned'; return k === 'owned' ? (c.status === 'operational' ? 'operational' : 'down') : k; }
  var byCat = {};
  CATS.forEach(function (k) { byCat[k] = DATA.filter(function (c) { return catOf(c) === k; }); });
  var cat = (location.hash || '').replace('#', '');
  if (cat === 'owned') cat = 'operational';
  if (CATS.indexOf(cat) < 0) cat = CATS.filter(function (k) { return byCat[k].length; })[0];
  var idx = 0;
  var list = function () { return byCat[cat]; };

  $$('[data-n]').forEach(function (b) { b.textContent = byCat[b.dataset.n].length; });
  var meta = $('[data-g-meta]');
  if (meta) {
    meta.textContent = (byCat.operational.length + byCat.down.length) + ' owned · ' + byCat.operational.length + ' operational · ' + byCat.down.length + ' down · ' + byCat.target.length + ' targets';
  }

  /* ---------- tabs ---------- */
  var tabs = $$('[data-g-tabs] [role=tab]');
  function setCat(k, focus) {
    if (!byCat[k].length) return;
    cat = k; idx = 0;
    tabs.forEach(function (t) {
      var on = t.dataset.cat === k;
      t.setAttribute('aria-selected', on ? 'true' : 'false');
      t.tabIndex = on ? 0 : -1;
      if (on && focus) t.focus();
    });
    try { history.replaceState(null, '', '#' + k); } catch (e) {}
    buildRail();
    render(0);
  }
  tabs.forEach(function (t, i) {
    if (!byCat[t.dataset.cat].length) t.disabled = true;
    t.addEventListener('click', function () { setCat(t.dataset.cat); });
    t.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      e.preventDefault(); e.stopPropagation();
      var j = i;
      do { j = (j + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length; } while (tabs[j].disabled && j !== i);
      setCat(tabs[j].dataset.cat, true);
    });
  });

  /* ---------- rail of cards ---------- */
  var rail = $('[data-g-rail]');
  function railCard(c, i) {
    var locked = isLocked(c);
    var foot = locked
      ? '<span class="gc-prog"><i style="width:' + progress(c) + '%"></i></span><span class="gc-sub">' + progress(c) + '% · ' + esc(c.priority || '') + '</span>'
      : '<span class="gc-sub"><span class="sdot is-' + esc(c.status) + '"></span>' + esc(c.status === 'operational' ? 'Operational' : 'At: ' + (c.location || 'not set')) + '</span>';
    return '<button type="button" class="gcard ' + (locked ? 'is-locked is-' + c.category : '') + (progress(c) >= 100 && locked ? ' is-ready' : '') + '" data-i="' + i + '"' + (paintOf(c) ? ' style="--paint:' + esc(paintOf(c)) + '"' : '') + '>' +
      '<span class="gc-art">' + visual(c, true) + (locked ? '<span class="gc-lock">' + (c.category === 'dream' ? STAR : LOCK) + '</span>' : '') + '</span>' +
      '<span class="gc-name"><b>' + esc(c.make) + ' ' + esc(c.model) + '</b><span>' + esc(c.year) + (c.example ? ' · example' : '') + '</span></span>' + foot + '</button>';
  }
  function buildRail() {
    rail.innerHTML = list().map(railCard).join('');
    $$('.gcard', rail).forEach(function (b) {
      b.addEventListener('click', function () { var i = +b.dataset.i; if (i !== idx) { var d = i > idx ? 1 : -1; idx = i; render(d); } });
      b.addEventListener('dblclick', function () { openDetail(); });
    });
  }

  /* ---------- stage + spec panel ---------- */
  function kv(obj) {
    if (!obj) return '';
    return '<dl class="kv">' + Object.keys(obj).map(function (k) { return '<dt>' + esc(k) + '</dt><dd>' + esc(obj[k]) + '</dd>'; }).join('') + '</dl>';
  }
  function progressBlock(c, big) {
    var p = progress(c);
    return '<div class="g-progress' + (big ? ' big' : '') + '"><div class="row"><span class="label">Acquisition progress</span><b>' + p + '%</b></div>' +
      '<div class="bar-track" role="progressbar" aria-label="Acquisition progress" aria-valuenow="' + p + '" aria-valuemin="0" aria-valuemax="100"><i data-w="' + p + '"></i></div>' +
      '<div class="row muted"><span>' + money(saved(c)) + ' saved</span><span>target ' + money(c.price || 0) + '</span></div></div>';
  }
  function specHTML(c) {
    var h = '';
    if (!isLocked(c)) {
      var st = STATUS[c.status] || STATUS.operational;
      h += '<div class="spec-name"><span class="label">' + esc(c.year) + ' · ' + esc(c.make) + '</span><h2>' + esc(c.model) + '</h2><p>' + esc(c.trim) + '</p></div>';
      h += '<div class="chips"><span class="pill ' + st[0] + '">' + st[1] + '</span><span class="chip">Owned</span>' +
        (c.status !== 'operational' ? '<span class="chip loc">' + PIN + 'Location: ' + esc(c.location || 'not set') + '</span>' : '') + '</div>';
      if (c.note) h += '<p class="g-note">' + esc(c.note) + '</p>';
      h += kv(c.specs);
      var open = (c.needs || []).filter(function (n) { return !n.done; }).length;
      h += '<div><span class="label">Needs · ' + open + ' open</span>' + ((c.needs || []).length ? '<ul class="needs">' +
        c.needs.map(function (n) { return '<li class="' + (n.done ? 'done' : '') + '">' + esc(n.item) + '</li>'; }).join('') + '</ul>' : '<p class="g-fine">Nothing logged. Add items in garage-data.js.</p>') + '</div>';
    } else {
      h += '<div class="spec-name"><span class="label">' + (c.category === 'dream' ? 'Dream · ' : 'Target · ') + esc(c.year) + '</span><h2>' + esc(c.make) + ' ' + esc(c.model) + '</h2><p>' + esc(c.trim) + '</p></div>';
      h += '<div class="chips"><span class="chip lock">' + (c.category === 'dream' ? STAR + 'Dream' : LOCK + 'Locked · not owned') + '</span>' +
        '<span class="chip">Priority: ' + esc(c.priority || '—') + '</span><span class="chip">' + esc(c.timeline || '—') + '</span>' +
        (c.interior ? '<span class="chip">' + esc(c.interior) + '</span>' : '') +
        (c.example ? '<span class="chip example">Example</span>' : '') + '</div>';
      h += progressBlock(c);
      if (c.sitsAt) h += '<div class="g-sits"><span class="label">Planned build · sits at</span><b>' + esc(c.sitsAt.output) + '</b><span>' + esc(c.sitsAt.label) + '</span></div>';
      h += kv(c.specs);
    }
    h = h.replace('</p></div>', '</p></div>' + statsHTML(c));
    h += '<div class="actions g-actions"><button class="btn" type="button" data-g-open>Full details <span class="kbd">↵</span></button>' +
      (c.link ? '<a class="btn" href="' + esc(c.link) + '">Build log →</a>' : '') + '</div>';
    return h;
  }
  function fillBars(el) {
    requestAnimationFrame(function () { $$('[data-w]', el).forEach(function (i) { i.style.width = i.dataset.w + '%'; }); });
  }
  function render(dir) {
    var c = list()[idx], locked = isLocked(c), n = list().length;
    $('[data-g-num]').textContent = pad2(idx + 1);
    $('[data-g-count]').textContent = LABEL[cat].toUpperCase() + ' ' + pad2(idx + 1) + ' / ' + pad2(n);
    var down = !locked && c.status !== 'operational';
    $('[data-g-badge]').innerHTML = locked ? (c.category === 'dream' ? STAR + 'Dream collection' : LOCK + 'Locked') : down ? WARN + 'Out of service' : '';
    $('[data-g-badge]').hidden = !locked && !down;
    var stage = $('[data-g-stage]');
    stage.dataset.cat = cat;
    $('[data-g-prev]').disabled = $('[data-g-next]').disabled = n < 2;

    var car = $('[data-g-car]');
    car.className = 'car' + (locked ? ' is-locked is-' + c.category : '') + (locked && progress(c) >= 100 ? ' is-ready' : '') + (down ? ' is-down' : '');
    if (c.color) car.style.setProperty('--paint', c.color); else car.style.removeProperty('--paint');
    var pc = paintOf(c); if (pc) car.style.setProperty('--paint', pc);
    car.innerHTML = visual(c) + '<div class="car-refl" aria-hidden="true">' + visual(c, true) + '</div>' + (locked ? '<span class="car-lock">' + (c.category === 'dream' ? STAR : LOCK) + '</span>' : '');
    drawPaint(c);
    if (dir && !reduce) { void car.offsetWidth; car.classList.add(dir > 0 ? 'in-next' : 'in-prev'); }

    var spec = $('[data-g-spec]');
    spec.innerHTML = specHTML(c);
    if (!reduce) { spec.classList.remove('in'); void spec.offsetWidth; spec.classList.add('in'); }
    fillBars(spec);
    $('[data-g-open]', spec).addEventListener('click', openDetail);
    $$('.gcard', rail).forEach(function (b, i) { b.setAttribute('aria-current', i === idx ? 'true' : 'false'); });
  }
  var paintEl = $('[data-g-paint]');
  function drawPaint(c) {
    if (!paintEl) return;
    if (c.category === 'target') { paintEl.innerHTML = ''; paintEl.hidden = true; return; }
    paintEl.hidden = false;
    paintEl.innerHTML = '<button type="button" class="gx-pbtn" data-ptog aria-expanded="' + (paintEl.classList.contains('open')) + '">Paint</button><div class="gx-sw">' + SWATCH.map(function (w) { return '<button type="button" style="--c:' + w[0] + '" data-sw="' + w[0] + '" title="' + esc(w[1]) + '" aria-label="' + esc(w[1]) + '"' + (paintOf(c) === w[0] ? ' aria-pressed="true"' : '') + '></button>'; }).join('') + '<button type="button" class="gx-reset" data-sw="" title="Original colour">↺</button></div>';
    $('[data-ptog]', paintEl).addEventListener('click', function () { paintEl.classList.toggle('open'); this.setAttribute('aria-expanded', paintEl.classList.contains('open')); });
    $$('[data-sw]', paintEl).forEach(function (b) { b.addEventListener('click', function () { if (b.dataset.sw) paints[c.id] = b.dataset.sw; else delete paints[c.id]; store('ksan.garage.paint', paints); var car = $('[data-g-car]'); car.style.setProperty('--paint', paintOf(c) || '#c8c3b8'); car.classList.remove('sprayed'); void car.offsetWidth; car.classList.add('sprayed'); drawPaint(c); buildRail(); $$('.gcard', rail).forEach(function (x, i) { x.setAttribute('aria-current', i === idx ? 'true' : 'false'); }); }); });
  }
  function step(d) { var n = list().length; if (n < 2) return; idx = (idx + d + n) % n; render(d); }
  $('[data-g-prev]').addEventListener('click', function () { step(-1); });
  $('[data-g-next]').addEventListener('click', function () { step(1); });

  /* ---------- detail window ---------- */
  var modal = $('[data-g-modal]'), detail = $('[data-g-detail]'), lastFocus = null;
  /* description + stage-by-stage build plan (targets and dream cars) */
  function buildHTML(c) {
    var h = '';
    if (c.about) h += '<span class="label">About this car</span>' + String(c.about).split('\n\n').map(function (t) { return '<p class="g-note g-about">' + esc(t) + '</p>'; }).join('');
    if ((c.build || []).length) {
      var hp = function (b) { var m = String(b.output || '').match(/(\d{3})/); return m ? +m[1] : 0; };
      var top = Math.max.apply(null, c.build.map(hp)) || 1;
      h += '<span class="label">Build plan' + (c.sitsAt ? ' · sits at ' + esc(c.sitsAt.output) : '') + '</span><ol class="g-build">' + c.build.map(function (b) {
        var final = c.sitsAt && b.stage === c.sitsAt.stage;
        return '<li' + (final ? ' class="final"' : '') + '><div class="gb-h"><b>' + esc(b.stage) + (final ? ' <em>target</em>' : '') + '</b><span>' + esc(b.output || '') + '</span></div>' +
          '<span class="gb-bar"><i style="width:' + Math.round(100 * hp(b) / top) + '%"></i></span>' +
          ((b.parts || []).length ? '<ul>' + b.parts.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '') + '</li>';
      }).join('') + '</ol>';
      if (c.buildNote) h += '<p class="g-fine">' + esc(c.buildNote) + '</p>';
    }
    return h;
  }
  function detailHTML(c) {
    var locked = isLocked(c), h = '<div class="gd-hero ' + (locked ? 'is-locked is-' + c.category : '') + '"' + (c.color ? ' style="--paint:' + esc(c.color) + '"' : '') + '><div class="car">' + visual(c) + '</div></div>';
    h += '<div class="gd-head"><div><span class="label">' + esc(LABEL[catOf(c)]) + ' · ' + esc(c.year) + '</span><h2 id="g-detail-title">' + esc(c.make) + ' ' + esc(c.model) + '</h2><p class="muted">' + esc(c.trim) + '</p></div>';
    h += locked ? '<span class="chip lock">' + (c.category === 'dream' ? STAR + 'Dream' : LOCK + 'Not owned') + '</span>' : '<span class="pill ' + (STATUS[c.status] || STATUS.operational)[0] + '">' + (STATUS[c.status] || STATUS.operational)[1] + '</span>';
    h += '</div><div class="gd-grid"><div><span class="label">Specifications</span>' + kv(c.specs) + '</div><div>';
    if (locked) {
      h += progressBlock(c, true);
      h += '<dl class="kv"><dt>Priority</dt><dd>' + esc(c.priority || '—') + '</dd><dt>Timeline</dt><dd>' + esc(c.timeline || '—') + '</dd><dt>Status</dt><dd>' + (progress(c) >= 100 ? 'Target reached. Mark it owned in garage.html once bought.' : 'Saving') + '</dd></dl>';
      h += '<form class="g-log" data-g-log novalidate><label class="label" for="g-amt">Log savings (CAD)</label><div class="row"><input class="input" id="g-amt" name="amt" type="number" inputmode="decimal" min="0" max="1000000" step="50" placeholder="e.g. 500"><button class="btn primary" type="submit">Add</button><button class="btn" type="button" data-g-reset>Reset</button></div><p class="g-msg" data-g-msg aria-live="polite"></p></form>';
      h += buildHTML(c);
      if (c.example) h += '<p class="g-fine">Example target: listed as an idea, not a confirmed purchase plan. Prices are rough used-market targets; edit them in garage.html.</p>';
    } else {
      if (c.note) h += '<p class="g-note">' + esc(c.note) + '</p>';
      if (c.status !== 'operational') h += '<dl class="kv"><dt>Location</dt><dd>' + esc(c.location || 'not set') + '</dd></dl>';
      if ((c.mods || []).length) h += '<span class="label">Modifications</span><ul class="needs mods">' + c.mods.map(function (m) { return '<li class="done">' + esc(m) + '</li>'; }).join('') + '</ul>';
      h += '<span class="label">Needs</span>' + ((c.needs || []).length ? '<ul class="needs">' + c.needs.map(function (n) { return '<li class="' + (n.done ? 'done' : '') + '">' + esc(n.item) + '</li>'; }).join('') + '</ul>' : '<p class="g-fine">Nothing logged.</p>');
    }
    return h + '</div></div>';
  }
  function openDetail() {
    var c = list()[idx];
    lastFocus = document.activeElement;
    $('[data-g-detail-path]').textContent = '~/garage/' + (c.id || 'vehicle') + '.info';
    modal.hidden = false;
    document.body.classList.add('g-modal-open');
    paintDetail(c);
    $('.g-detail [data-g-close]').focus();
  }
  function paintDetail(c) {
    detail.innerHTML = detailHTML(c);
    fillBars(detail);
    var form = $('[data-g-log]', detail);
    if (!form) return;
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var msg = $('[data-g-msg]', form), v = parseFloat(form.amt.value);
      if (!isFinite(v) || v <= 0 || v > 1000000) { msg.textContent = 'Enter an amount between 1 and 1,000,000.'; form.amt.focus(); return; }
      var before = progress(c);
      logged[c.id] = Math.round(((+logged[c.id] || 0) + v) * 100) / 100;
      store('ksan.garage.saved', logged);
      paintDetail(c); buildRail(); render(0);
      $('[data-g-msg]', detail).textContent = money(v) + ' logged.';
      $('#g-amt').focus();
      if (before < 100 && progress(c) >= 100) unlock();
    });
    $('[data-g-reset]', form).addEventListener('click', function () {
      delete logged[c.id]; store('ksan.garage.saved', logged);
      paintDetail(c); buildRail(); render(0);
      $('[data-g-msg]', detail).textContent = 'Logged savings cleared.';
    });
  }
  function closeDetail() {
    modal.hidden = true;
    document.body.classList.remove('g-modal-open');
    if (lastFocus) lastFocus.focus();
  }
  $$('[data-g-close]').forEach(function (b) { b.addEventListener('click', closeDetail); });

  /* unlock animation: plays when logged savings reach the target */
  function unlock() {
    var hero = $('.gd-hero', detail);
    if (!hero || reduce) return;
    hero.classList.add('unlocking');
    var burst = document.createElement('span');
    burst.className = 'unlock-burst';
    burst.innerHTML = LOCK + '<b>Target reached</b>';
    hero.appendChild(burst);
    setTimeout(function () { burst.remove(); hero.classList.remove('unlocking'); }, 2200);
  }

  /* ---------- keyboard ---------- */
  document.addEventListener('keydown', function (e) {
    if (!modal.hidden) {
      if (e.key === 'Escape') { e.preventDefault(); closeDetail(); }
      if (e.key === 'Tab') {   /* keep focus inside the dialog */
        var f = $$('button, input, a[href]', $('.g-detail')).filter(function (x) { return !x.disabled && x.offsetParent; });
        if (!f.length) return;
        if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      }
      return;
    }
    if (/input|textarea|select/i.test(e.target.tagName) || e.target.getAttribute('role') === 'tab') return;
    if (e.key === 'ArrowRight') step(1);
    else if (e.key === 'ArrowLeft') step(-1);
    else if (e.key === 'Enter' && e.target === document.body) openDetail();
    else if ((e.key === 'p' || e.key === 'P') && paintEl && !paintEl.hidden) { paintEl.classList.toggle('open'); }
    else if (/^[1-4]$/.test(e.key) && !e.ctrlKey && !e.altKey && !e.metaKey) { var k = CATS[+e.key - 1]; if (byCat[k].length) setCat(k); }
  });

  window.addEventListener('hashchange', function () {
    var h = location.hash.replace('#', ''); if (h === 'owned') h = 'operational';
    if (CATS.indexOf(h) > -1 && h !== cat) setCat(h);
  });
  setCat(cat);
})();
