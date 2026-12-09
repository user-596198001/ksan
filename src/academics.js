/* =====================================================================
   KSAN Academics — one hub for school: Year → Term → Course grades,
   SAIT letter grades and GPA, deadlines, study tools and the counter lab.
   window.KSANAcademics(host, ctx) mounts it. The same module runs on
   academics.html and as the "Academics" app inside KSAN OS; both read
   and write the same browser storage key (ksan.academics).
   ===================================================================== */
(function () {
  'use strict';
  var KEY = 'ksan.academics';

  /* SAIT grading scale (percent floor → letter, grade points) */
  var SCALE = [[90, 'A+', 4.0], [85, 'A', 4.0], [80, 'A-', 3.7], [77, 'B+', 3.3], [73, 'B', 3.0], [70, 'B-', 2.7], [67, 'C+', 2.3], [63, 'C', 2.0], [60, 'C-', 1.7], [55, 'D+', 1.3], [50, 'D', 1.0], [0, 'F', 0]];
  function grade(p) { if (p == null || !isFinite(p)) return null; for (var i = 0; i < SCALE.length; i++) if (p >= SCALE[i][0]) return { L: SCALE[i][1], gp: SCALE[i][2] }; return { L: 'F', gp: 0 }; }

  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function clean(s, n) { return String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n || 120); }
  function uid() { return Math.random().toString(36).slice(2, 9); }
  function ymd(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function f1(x) { return x == null || !isFinite(x) ? '—' : (Math.round(x * 10) / 10).toFixed(1); }
  function f2(x) { return x == null || !isFinite(x) ? '—' : (Math.round(x * 100) / 100).toFixed(2); }

  /* a score can be typed as 84, 84%, or 42/50 */
  function parseScore(v) {
    v = String(v == null ? '' : v).trim(); if (!v) return null;
    var m = v.match(/^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/); if (m) { var d = +m[2]; return d > 0 ? Math.min(150, 100 * +m[1] / d) : null; }
    var n = parseFloat(v.replace('%', '')); return isFinite(n) ? Math.max(0, Math.min(150, n)) : null;
  }

  /* ---------- starting structure: course codes only; every grade is yours to enter ---------- */
  function C(code, name) { return { id: uid(), code: code, name: name || '', credits: 3, comps: [], final: '', notes: '' }; }
  function seed() {
    return {
      v: 1, program: 'Avionics Technology', school: 'SAIT', open: {},
      years: [
        { id: 'y1', name: 'Year 1', terms: [
          { id: 't1', name: 'Term 1 · Spring/Summer 2026', courses: [C('ELCM 355', 'Comm & nav systems'), C('ELCM 356', 'Nav systems & ramp checks'), C('ELTR 235', 'DC/AC circuits'), C('ELTR 236', 'Circuits lab'), C('ELEC 214', 'Aircraft electrical'), C('AERO 220', 'Aerodynamics'), C('STDP 215', 'Standard practices')] },
          { id: 't2', name: 'Term 2 · Fall 2026', courses: [C('AREG 250', 'Intro to Canadian Aviation Regulatory Requirements'), C('ELTR 260', 'Semiconductors'), C('DFTG 250', 'Aircraft Electrical Drawing I'), C('DIGI 235', 'Digital I Theory'), C('DIGI 236', 'Digital I project'), C('DATA 310', 'Air data, compass & gyro systems')] }
        ] },
        { id: 'y2', name: 'Year 2', terms: [] }
      ],
      deadlines: []
    };
  }
  function load(store) { var d = store(KEY); if (!d || !d.years) { d = seed(); store(KEY, d); } d.deadlines = d.deadlines || []; d.open = d.open || {}; return d; }

  /* ---------- maths ---------- */
  function courseCalc(c) {
    var scored = c.comps.filter(function (x) { return parseScore(x.score) != null && +x.weight > 0; });
    var wAll = c.comps.reduce(function (a, x) { return a + (+x.weight > 0 ? +x.weight : 0); }, 0);
    var wDone = scored.reduce(function (a, x) { return a + +x.weight; }, 0);
    var earned = scored.reduce(function (a, x) { return a + +x.weight * parseScore(x.score) / 100; }, 0);
    var over = parseScore(c.final), pct = over != null ? over : wDone > 0 ? 100 * earned / wDone : null;
    return { pct: pct, final: over != null || (wAll >= 99.99 && wDone >= wAll - 1e-9), over: over != null, wAll: wAll, wDone: wDone, earned: earned, g: grade(pct) };
  }
  function needed(c, target) {   /* average needed on the remaining weight to finish at `target` % */
    var k = courseCalc(c), total = k.wAll > 0 ? Math.max(100, k.wAll) : 100, rem = total - k.wDone;
    if (k.over || rem <= 0) return null;
    return (target * total / 100 - k.earned) / rem * 100;
  }
  function gpaOf(courses) {
    var cr = 0, pts = 0, pc = 0, pw = 0, n = 0;
    courses.forEach(function (c) { var k = courseCalc(c), w = +c.credits > 0 ? +c.credits : 0; if (k.pct == null || !w) return; n++; cr += w; pts += w * k.g.gp; pw += w * k.pct; pc += w; });
    return { gpa: cr ? pts / cr : null, avg: pc ? pw / pc : null, credits: cr, n: n };
  }
  function allCourses(D) { var o = []; D.years.forEach(function (y) { y.terms.forEach(function (t) { t.courses.forEach(function (c) { o.push(c); }); }); }); return o; }

  /* ---------- the counter lab is a separate file, loaded when first shown ---------- */
  function loadScript(src) {
    if (document.querySelector('script[data-src="' + src + '"]')) return new Promise(function (r) { setTimeout(r, 250); });
    return new Promise(function (res, rej) { var s = document.createElement('script'); s.src = src; s.dataset.src = src; s.onload = res; s.onerror = function () { rej(new Error('Could not load ' + src)); }; document.head.appendChild(s); });
  }

  var TOOLS = [
    ['counter', 'Counter lab', 'Range counter + MOD-N · 74112, 74LS20, 7447', 'local'],
    ['study', 'Flashcards', 'Aviation study decks & quizzes', 'os'],
    ['library', 'Library', 'Notes, references, manuals', 'os'],
    ['aviation', 'Aviation Centre', 'METAR, E6B, conversions', 'os'],
    ['bench', 'Electronics Lab', 'Ohm\'s law, resistor codes, RC', 'os'],
    ['calculator', 'Calculator', 'Scientific calculator', 'os'],
    ['focus', 'Focus timer', 'Pomodoro study sessions', 'os'],
    ['tasks', 'Tasks', 'Everything else on your plate', 'os'],
  ];

  window.KSANAcademics = function (host, ctx) {
    ctx = ctx || {};
    var store = ctx.store || function (k, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || 'null'); localStorage.setItem(k, JSON.stringify(v)); } catch (e) { return null; } };
    var D = load(store), view = ctx.view || 'overview', sel = null;
    function save() { store(KEY, D); try { window.dispatchEvent(new CustomEvent('ksan:academics')); } catch (e) {} if (ctx.changed) ctx.changed(D); }
    function openTool(id) { if (id === 'counter') return go('counter'); if (ctx.openApp) return ctx.openApp(id); location.href = 'os.html#app=' + id; }
    function find(id) { var r = null; D.years.forEach(function (y) { y.terms.forEach(function (t) { t.courses.forEach(function (c) { if (c.id === id) r = { y: y, t: t, c: c }; }); }); }); return r; }

    host.classList.add('ac');
    host.innerHTML = '<div class="ac-top"><div class="ac-tabs" role="tablist" aria-label="Academics">' +
      [['overview', 'Overview'], ['grades', 'Grades'], ['deadlines', 'Deadlines'], ['tools', 'Study tools'], ['counter', 'Counter lab']].map(function (t) { return '<button type="button" role="tab" data-v="' + t[0] + '">' + t[1] + '</button>'; }).join('') +
      '</div><span class="ac-prog">' + esc(D.school + ' · ' + D.program) + '</span></div><div class="ac-body" data-acb></div>';
    var body = host.querySelector('[data-acb]');
    host.querySelectorAll('[data-v]').forEach(function (b) { b.addEventListener('click', function () { go(b.dataset.v); }); });

    function go(v, arg) { view = v; if (arg) sel = arg; host.querySelectorAll('[data-v]').forEach(function (b) { b.setAttribute('aria-selected', b.dataset.v === v); }); draw(); }

    function draw() {
      if (view === 'overview') return drawOverview();
      if (view === 'grades') return drawGrades();
      if (view === 'deadlines') return drawDeadlines();
      if (view === 'tools') return drawTools();
      if (view === 'counter') return drawCounter();
    }

    /* ---------------------------------------------------------------- overview */
    function stat(label, val, sub) { return '<div class="ac-stat"><small>' + label + '</small><b>' + val + '</b>' + (sub ? '<span>' + sub + '</span>' : '') + '</div>'; }
    function gpaRing(g) {
      var p = g == null ? 0 : g / 4, r = 46, c = 2 * Math.PI * r;
      return '<svg class="ac-ring" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="' + r + '" class="tr"/><circle cx="60" cy="60" r="' + r + '" class="fg" stroke-dasharray="' + (c * p).toFixed(1) + ' ' + c.toFixed(1) + '"/></svg>';
    }
    function drawOverview() {
      var all = allCourses(D), G = gpaOf(all), up = D.deadlines.filter(function (d) { return !d.done; }).sort(function (a, b) { return a.due < b.due ? -1 : 1; }).slice(0, 5);
      var graded = all.filter(function (c) { return courseCalc(c).pct != null; }).length;
      var h = '<section class="ac-hero"><div class="ac-gpa">' + gpaRing(G.gpa) + '<div><small>Cumulative GPA</small><b>' + f2(G.gpa) + '</b><span>out of 4.00</span></div></div>' +
        '<div class="ac-stats">' + stat('Overall average', G.avg == null ? '—' : f1(G.avg) + '%', G.avg == null ? 'enter grades to see it' : grade(G.avg).L + ' on the SAIT scale') +
        stat('Credits graded', G.credits || 0, graded + ' of ' + all.length + ' courses') + stat('Open deadlines', D.deadlines.filter(function (d) { return !d.done; }).length, up[0] ? 'next: ' + esc(up[0].title) : 'nothing due') + '</div></section>';
      h += '<div class="ac-cols"><section class="ac-card"><header><b>By term</b><button type="button" class="ac-link" data-go="grades">Edit grades →</button></header>';
      D.years.forEach(function (y) {
        var yc = []; y.terms.forEach(function (t) { yc = yc.concat(t.courses); }); var YG = gpaOf(yc);
        h += '<div class="ac-yr"><div class="ac-yrh"><b>' + esc(y.name) + '</b><span>' + (YG.gpa == null ? 'no grades yet' : 'GPA ' + f2(YG.gpa) + ' · ' + f1(YG.avg) + '%') + '</span></div>';
        if (!y.terms.length) h += '<p class="ac-dim">No terms yet. Add one in Grades.</p>';
        y.terms.forEach(function (t) {
          var TG = gpaOf(t.courses);
          h += '<button type="button" class="ac-term" data-term="' + t.id + '"><span>' + esc(t.name) + '</span><i style="--p:' + (TG.gpa == null ? 0 : TG.gpa / 4 * 100) + '%"></i><b>' + (TG.gpa == null ? '—' : f2(TG.gpa)) + '</b></button>';
        });
        h += '</div>';
      });
      h += '</section><section class="ac-card"><header><b>Coming up</b><button type="button" class="ac-link" data-go="deadlines">All deadlines →</button></header>' +
        (up.length ? '<ul class="ac-up">' + up.map(function (d) { var days = Math.round((new Date(d.due + 'T00:00') - new Date(ymd(new Date()) + 'T00:00')) / 864e5); return '<li><span class="ac-kind k-' + esc(d.kind) + '">' + esc(d.kind) + '</span><b>' + esc(d.title) + '</b><small>' + esc(d.course || '') + '</small><em class="' + (days < 0 ? 'late' : days <= 3 ? 'soon' : '') + '">' + (days === 0 ? 'today' : days === 1 ? 'tomorrow' : days < 0 ? -days + 'd late' : 'in ' + days + 'd') + '</em></li>'; }).join('') + '</ul>' : '<p class="ac-dim">No deadlines yet. Add exams, quizzes and labs so they show up here and on the calendar.</p>') +
        '<div class="ac-quick">' + TOOLS.slice(0, 4).map(function (t) { return '<button type="button" data-tool="' + t[0] + '">' + esc(t[1]) + '</button>'; }).join('') + '</div></section></div>';
      h += '<p class="ac-foot">SAIT scale: A+ 90–100 (4.0) · A 85 · A− 80 (3.7) · B+ 77 (3.3) · B 73 (3.0) · B− 70 (2.7) · C+ 67 (2.3) · C 63 (2.0) · C− 60 (1.7) · D+ 55 (1.3) · D 50 (1.0) · F below 50. GPA is credit-weighted. Check credits and rounding against your official transcript.</p>';
      body.innerHTML = h;
      body.querySelectorAll('[data-go]').forEach(function (b) { b.addEventListener('click', function () { go(b.dataset.go); }); });
      body.querySelectorAll('[data-term]').forEach(function (b) { b.addEventListener('click', function () { D.open[b.dataset.term] = true; save(); go('grades'); }); });
      body.querySelectorAll('[data-tool]').forEach(function (b) { b.addEventListener('click', function () { openTool(b.dataset.tool); }); });
    }

    /* ---------------------------------------------------------------- grades */
    function drawGrades() {
      var h = '<div class="ac-gbar"><span class="ac-dim">Year → term → course. Type a score as 84, 84% or 42/50. Leave blank what isn\'t marked yet.</span><span><button type="button" class="ac-btn" data-addyear>+ Year</button><button type="button" class="ac-btn" data-export>Export</button><label class="ac-btn">Import<input type="file" accept="application/json" data-import hidden></label></span></div>';
      D.years.forEach(function (y) {
        var yc = []; y.terms.forEach(function (t) { yc = yc.concat(t.courses); }); var YG = gpaOf(yc);
        h += '<section class="ac-year"><header><input class="ac-name" data-yname="' + y.id + '" value="' + esc(y.name) + '" aria-label="Year name" maxlength="40"><span>' + (YG.gpa == null ? '' : 'GPA <b>' + f2(YG.gpa) + '</b> · ' + f1(YG.avg) + '%') + '</span><button type="button" class="ac-btn" data-addterm="' + y.id + '">+ Term</button>' + (y.terms.length ? '' : '<button type="button" class="ac-x" data-rmyear="' + y.id + '" aria-label="Remove year">×</button>') + '</header>';
        y.terms.forEach(function (t) {
          var TG = gpaOf(t.courses), open = D.open[t.id] !== false;
          h += '<div class="ac-tblock' + (open ? ' open' : '') + '"><div class="ac-th"><button type="button" class="ac-tog" data-tog="' + t.id + '" aria-expanded="' + open + '">▸</button><input class="ac-name" data-tname="' + t.id + '" value="' + esc(t.name) + '" aria-label="Term name" maxlength="60"><span class="ac-tg">' + (TG.gpa == null ? '<em>no grades yet</em>' : 'Term GPA <b>' + f2(TG.gpa) + '</b> · avg ' + f1(TG.avg) + '% · ' + TG.credits + ' cr') + '</span></div>';
          if (open) {
            h += '<div class="ac-rows"><div class="ac-row ac-rh"><span>Course</span><span>Credits</span><span>Grade %</span><span>Letter</span><span>Points</span><span></span></div>';
            t.courses.forEach(function (c) {
              var k = courseCalc(c), isSel = sel === c.id;
              h += '<div class="ac-row' + (isSel ? ' sel' : '') + '" data-cid="' + c.id + '"><button type="button" class="ac-cname" data-edit="' + c.id + '"><b>' + esc(c.code) + '</b><small>' + esc(c.name) + '</small></button>' +
                '<input class="ac-in" type="number" min="0" max="12" step="0.5" value="' + esc(c.credits) + '" data-cr="' + c.id + '" aria-label="' + esc(c.code) + ' credits">' +
                '<span class="ac-pct">' + (k.pct == null ? '<em>—</em>' : f1(k.pct) + '%' + (!k.final ? '<small>so far</small>' : '')) + '</span>' +
                '<span class="ac-let ' + (k.g ? 'l-' + k.g.L.charAt(0) : '') + '">' + (k.g ? k.g.L.replace('-', '−') : '—') + '</span><span class="ac-gp">' + (k.g ? k.g.gp.toFixed(1) : '—') + '</span>' +
                '<button type="button" class="ac-btn" data-edit="' + c.id + '">' + (isSel ? 'Close' : 'Edit') + '</button></div>';
              if (isSel) h += editor(c);
            });
            h += '<div class="ac-addc"><button type="button" class="ac-btn" data-addc="' + t.id + '">+ Course</button>' + (t.courses.length ? '' : '<button type="button" class="ac-btn" data-rmterm="' + t.id + '">Remove term</button>') + '</div></div>';
          }
          h += '</div>';
        });
        h += '</section>';
      });
      var G = gpaOf(allCourses(D));
      h += '<div class="ac-total"><span>Cumulative</span><b>GPA ' + f2(G.gpa) + '</b><b>' + (G.avg == null ? '—' : f1(G.avg) + '%') + '</b><span>' + G.credits + ' credits graded</span></div>';
      body.innerHTML = h; wireGrades();
    }
    function editor(c) {
      var k = courseCalc(c), need = [90, 85, 80, 70, 50].map(function (t) { var n = needed(c, t); return n == null ? '' : '<span class="' + (n > 100 ? 'no' : n <= 0 ? 'ok' : '') + '">' + grade(t).L.replace('-', '−') + ' <b>' + (n <= 0 ? 'locked in' : n > 100 ? 'out of reach' : f1(n) + '%') + '</b></span>'; }).join('');
      return '<div class="ac-ed" data-ed="' + c.id + '">' +
        '<div class="ac-edrow"><label>Code<input data-f="code" value="' + esc(c.code) + '" maxlength="12"></label><label class="grow">Course name<input data-f="name" value="' + esc(c.name) + '" maxlength="80"></label></div>' +
        '<table class="ac-comps"><thead><tr><th>Assessment</th><th>Weight %</th><th>Score</th><th></th></tr></thead><tbody>' +
        (c.comps.length ? c.comps.map(function (x, i) { var s = parseScore(x.score); return '<tr><td><input data-cn="' + i + '" value="' + esc(x.name) + '" maxlength="40" aria-label="Assessment name"></td><td><input type="number" min="0" max="100" step="0.5" data-cw="' + i + '" value="' + esc(x.weight) + '" aria-label="Weight"></td><td><input data-cs="' + i + '" value="' + esc(x.score) + '" placeholder="—" maxlength="12" aria-label="Score">' + (s != null && /\//.test(x.score) ? '<small>' + f1(s) + '%</small>' : '') + '</td><td><button type="button" class="ac-x" data-crm="' + i + '" aria-label="Remove">×</button></td></tr>'; }).join('') : '<tr><td colspan="4" class="ac-dim">No assessments yet. Add them from your course outline, or just type a final grade below.</td></tr>') +
        '</tbody></table><div class="ac-edrow"><button type="button" class="ac-btn" data-cadd>+ Assessment</button>' + (c.comps.length ? '' : '<button type="button" class="ac-btn" data-ctpl>Use a starter layout</button>') +
        '<span class="ac-dim">Weights entered: ' + f1(k.wAll) + '%' + (k.wAll && Math.abs(k.wAll - 100) > .01 ? ' <em class="warn">(should total 100)</em>' : '') + '</span></div>' +
        '<div class="ac-edrow"><label>Final grade % <small>(overrides the breakdown)</small><input data-f="final" value="' + esc(c.final) + '" placeholder="e.g. 94" maxlength="8"></label>' +
        '<div class="ac-res"><small>Course grade</small><b>' + (k.pct == null ? '—' : f1(k.pct) + '%') + '</b><span>' + (k.g ? k.g.L.replace('-', '−') + ' · ' + k.g.gp.toFixed(1) + ' pts' : 'not graded') + (k.pct != null && !k.final ? ' · so far, on ' + f1(k.wDone) + '% of the course' : '') + '</span></div></div>' +
        (need ? '<div class="ac-need"><small>Average needed on what\'s left to finish with</small>' + need + '</div>' : '') +
        '<label class="ac-notes">Notes<textarea data-f="notes" rows="2" maxlength="600" placeholder="Instructor, room, exam format, anything worth remembering">' + esc(c.notes) + '</textarea></label>' +
        '<div class="ac-edrow end"><button type="button" class="ac-btn danger" data-crmcourse>Delete course</button></div></div>';
    }
    function wireGrades() {
      var $$ = function (s) { return body.querySelectorAll(s); };
      $$('[data-yname]').forEach(function (i) { i.addEventListener('change', function () { D.years.forEach(function (y) { if (y.id === i.dataset.yname) y.name = clean(i.value, 40) || y.name; }); save(); }); });
      $$('[data-tname]').forEach(function (i) { i.addEventListener('change', function () { D.years.forEach(function (y) { y.terms.forEach(function (t) { if (t.id === i.dataset.tname) t.name = clean(i.value, 60) || t.name; }); }); save(); }); });
      $$('[data-tog]').forEach(function (b) { b.addEventListener('click', function () { D.open[b.dataset.tog] = D.open[b.dataset.tog] === false; save(); drawGrades(); }); });
      $$('[data-addyear]').forEach(function (b) { b.addEventListener('click', function () { D.years.push({ id: uid(), name: 'Year ' + (D.years.length + 1), terms: [] }); save(); drawGrades(); }); });
      $$('[data-rmyear]').forEach(function (b) { b.addEventListener('click', function () { D.years = D.years.filter(function (y) { return y.id !== b.dataset.rmyear; }); save(); drawGrades(); }); });
      $$('[data-addterm]').forEach(function (b) { b.addEventListener('click', function () { D.years.forEach(function (y) { if (y.id === b.dataset.addterm) y.terms.push({ id: uid(), name: 'Term ' + (y.terms.length + 1), courses: [] }); }); save(); drawGrades(); }); });
      $$('[data-rmterm]').forEach(function (b) { b.addEventListener('click', function () { D.years.forEach(function (y) { y.terms = y.terms.filter(function (t) { return t.id !== b.dataset.rmterm; }); }); save(); drawGrades(); }); });
      $$('[data-addc]').forEach(function (b) { b.addEventListener('click', function () { var c = C('NEW 100', ''); D.years.forEach(function (y) { y.terms.forEach(function (t) { if (t.id === b.dataset.addc) t.courses.push(c); }); }); sel = c.id; save(); drawGrades(); var i = body.querySelector('[data-ed] [data-f=code]'); if (i) { i.focus(); i.select(); } }); });
      $$('[data-cr]').forEach(function (i) { i.addEventListener('change', function () { var r = find(i.dataset.cr); if (r) { r.c.credits = Math.max(0, Math.min(12, +i.value || 0)); save(); drawGrades(); } }); });
      $$('[data-edit]').forEach(function (b) { b.addEventListener('click', function () { sel = sel === b.dataset.edit ? null : b.dataset.edit; drawGrades(); var e = body.querySelector('[data-ed]'); if (e && e.scrollIntoView) e.scrollIntoView({ block: 'nearest' }); }); });
      $$('[data-export]').forEach(function (b) { b.addEventListener('click', function () { var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(D, null, 2)], { type: 'application/json' })); a.download = 'ksan-academics-' + ymd(new Date()) + '.json'; a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000); }); });
      $$('[data-import]').forEach(function (i) { i.addEventListener('change', function () { var f = i.files[0]; if (!f) return; f.text().then(function (t) { var x = JSON.parse(t); if (!x || !Array.isArray(x.years)) throw new Error('not an academics file'); D = Object.assign(seed(), x); save(); drawGrades(); }).catch(function (e) { alert('Import failed: ' + e.message); }); }); });
      var ed = body.querySelector('[data-ed]'); if (!ed) return;
      var r = find(ed.dataset.ed), c = r.c;
      function redraw(focusSel) { save(); var a = document.activeElement, key = focusSel || (a && a.closest('[data-ed]') ? ['data-cn', 'data-cw', 'data-cs', 'data-f'].filter(function (x) { return a.hasAttribute(x); }).map(function (x) { return '[' + x + '="' + a.getAttribute(x) + '"]'; })[0] : null); drawGrades(); if (key) { var n = body.querySelector('[data-ed] ' + key); if (n) { n.focus(); try { n.setSelectionRange(n.value.length, n.value.length); } catch (e) {} } } }
      ed.querySelectorAll('[data-f]').forEach(function (i) { i.addEventListener('change', function () { var f = i.dataset.f; c[f] = f === 'notes' ? String(i.value).slice(0, 600) : clean(i.value, f === 'name' ? 80 : 12); if (f === 'code') c.code = c.code.toUpperCase(); redraw(); }); });
      ed.querySelectorAll('[data-cn]').forEach(function (i) { i.addEventListener('change', function () { c.comps[+i.dataset.cn].name = clean(i.value, 40); save(); }); });
      ed.querySelectorAll('[data-cw]').forEach(function (i) { i.addEventListener('change', function () { c.comps[+i.dataset.cw].weight = Math.max(0, Math.min(100, +i.value || 0)); redraw(); }); });
      ed.querySelectorAll('[data-cs]').forEach(function (i) { i.addEventListener('change', function () { c.comps[+i.dataset.cs].score = clean(i.value, 12); redraw(); }); });
      ed.querySelectorAll('[data-crm]').forEach(function (b) { b.addEventListener('click', function () { c.comps.splice(+b.dataset.crm, 1); redraw(); }); });
      ed.querySelector('[data-cadd]').addEventListener('click', function () { c.comps.push({ name: 'Assessment ' + (c.comps.length + 1), weight: 0, score: '' }); redraw('[data-cn="' + (c.comps.length - 1) + '"]'); });
      var tpl = ed.querySelector('[data-ctpl]'); if (tpl) tpl.addEventListener('click', function () { c.comps = [{ name: 'Assignments', weight: 20, score: '' }, { name: 'Quizzes', weight: 20, score: '' }, { name: 'Midterm', weight: 25, score: '' }, { name: 'Final exam', weight: 35, score: '' }]; redraw(); });
      ed.querySelector('[data-crmcourse]').addEventListener('click', function () { if (!confirm('Delete ' + c.code + ' and its grades?')) return; r.t.courses = r.t.courses.filter(function (x) { return x.id !== c.id; }); sel = null; save(); drawGrades(); });
    }

    /* ---------------------------------------------------------------- deadlines */
    function drawDeadlines() {
      var codes = allCourses(D).map(function (c) { return c.code; });
      var list = D.deadlines.slice().sort(function (a, b) { return (a.done - b.done) || (a.due < b.due ? -1 : 1); });
      body.innerHTML = '<form class="ac-dl-add" data-dladd><input name="title" placeholder="What is due? (e.g. Quiz 6 · A/D and D/A)" maxlength="80" required aria-label="Title">' +
        '<select name="course" aria-label="Course"><option value="">General</option>' + codes.map(function (c) { return '<option>' + esc(c) + '</option>'; }).join('') + '</select>' +
        '<select name="kind" aria-label="Type"><option>exam</option><option>quiz</option><option>assignment</option><option>lab</option><option>project</option></select>' +
        '<input name="due" type="date" required aria-label="Due date" value="' + ymd(new Date(Date.now() + 7 * 864e5)) + '"><button class="ac-btn pri">Add</button></form>' +
        (list.length ? '<ul class="ac-dl">' + list.map(function (d) { return '<li class="' + (d.done ? 'done' : '') + '"><label><input type="checkbox" data-dd="' + d.id + '"' + (d.done ? ' checked' : '') + '><span class="ac-kind k-' + esc(d.kind) + '">' + esc(d.kind) + '</span><b>' + esc(d.title) + '</b></label><small>' + esc(d.course || 'General') + '</small><time>' + esc(d.due) + '</time><button type="button" class="ac-x" data-drm="' + d.id + '" aria-label="Delete">×</button></li>'; }).join('') + '</ul>' : '<p class="ac-dim">Nothing yet.</p>') +
        '<p class="ac-foot">' + (ctx.openApp ? 'Deadlines also appear on the KSAN OS calendar and in the assistant.' : 'Deadlines also appear on the KSAN OS calendar.') + '</p>';
      body.querySelector('[data-dladd]').addEventListener('submit', function (e) {
        e.preventDefault(); var f = e.target, t = clean(f.title.value, 80), due = f.due.value;
        if (!t || !/^\d{4}-\d{2}-\d{2}$/.test(due)) return;
        D.deadlines.push({ id: uid(), title: t, course: f.course.value, kind: f.kind.value, due: due, done: false }); save(); drawDeadlines();
      });
      body.querySelectorAll('[data-dd]').forEach(function (i) { i.addEventListener('change', function () { D.deadlines.forEach(function (d) { if (d.id === i.dataset.dd) d.done = i.checked; }); save(); drawDeadlines(); }); });
      body.querySelectorAll('[data-drm]').forEach(function (b) { b.addEventListener('click', function () { D.deadlines = D.deadlines.filter(function (d) { return d.id !== b.dataset.drm; }); save(); drawDeadlines(); }); });
    }

    /* ---------------------------------------------------------------- tools */
    function drawTools() {
      body.innerHTML = '<p class="ac-dim">Everything for school in one place. ' + (ctx.openApp ? 'Each opens as a window.' : 'OS tools open inside KSAN OS.') + '</p><div class="ac-tools">' +
        TOOLS.map(function (t) { return '<button type="button" data-tool="' + t[0] + '"><b>' + esc(t[1]) + '</b><span>' + esc(t[2]) + '</span><i>' + (t[3] === 'local' ? 'here' : 'OS') + '</i></button>'; }).join('') + '</div>';
      body.querySelectorAll('[data-tool]').forEach(function (b) { b.addEventListener('click', function () { openTool(b.dataset.tool); }); });
    }

    /* ---------------------------------------------------------------- counter */
    function drawCounter() {
      var mode = store('ksan.academics.counter') || 'range';
      body.innerHTML = '<div class="cl-switch" role="group" aria-label="Counter"><button type="button" data-cm="range">Range counter · 7447</button><button type="button" data-cm="mod">MOD-N · up / down</button></div><div class="ac-counter" data-cnt><p class="ac-dim">Loading the counter lab…</p></div>';
      body.querySelectorAll('[data-cm]').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.cm === mode); b.addEventListener('click', function () { store('ksan.academics.counter', b.dataset.cm); drawCounter(); }); });
      var el = body.querySelector('[data-cnt]'), base = (ctx.counterSrc || 'counter.js').replace(/[^/]*$/, '');
      var file = mode === 'range' ? 'range-counter.js' : 'counter.js', fn = mode === 'range' ? 'KSANRangeCounter' : 'KSANCounter';
      (window[fn] ? Promise.resolve() : loadScript(base + file)).then(function () { if (el.isConnected) window[fn](el); }).catch(function (e) { el.innerHTML = '<p class="ac-dim">' + esc(e.message) + '</p>'; });
    }

    go(view);
    return { go: go, data: function () { return D; } };
  };

  /* shared helpers for other parts of KSAN (assistant, calendar, widgets) */
  window.KSANAcademics.summary = function (store) {
    store = store || function (k, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || 'null'); localStorage.setItem(k, JSON.stringify(v)); } catch (e) { return null; } };
    var D = load(store);
    var all = allCourses(D), G = gpaOf(all);
    return { gpa: G.gpa, avg: G.avg, credits: G.credits, graded: G.n, courses: all.map(function (c) { var k = courseCalc(c); return { code: c.code, name: c.name, pct: k.pct, letter: k.g && k.g.L, final: k.final }; }), deadlines: (D.deadlines || []).filter(function (d) { return !d.done; }).sort(function (a, b) { return a.due < b.due ? -1 : 1; }) };
  };
  window.KSANAcademics.grade = grade;
  window.KSANAcademics.ensure = function (store) { return load(store); };
})();
