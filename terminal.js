/* =====================================================================
   KSAN terminal — ksh 2.0
   A small shell for KSAN OS: virtual file system, pipes, redirects,
   variables, aliases, history, tab completion, scripts and an editor,
   plus a library of 100+ commands. Loaded by os.html after os.js.
   ===================================================================== */
(function () {
  'use strict';

  window.KSANTerminal = function (body, api, opts) {
    opts = opts || {};
    var $ = function (s, el) { return (el || body).querySelector(s); };
    var esc = api.esc, clean = api.clean, store = api.store;
    var D = api.D || {};

    /* ============================================================ UI */
    var TH = store('ksan.term') || { theme: 'ksan', size: 13.5 };
    body.innerHTML =
      '<div class="term" data-term data-tt="' + esc(TH.theme) + '" style="--tsize:' + (+TH.size || 13.5) + 'px">' +
      '<div class="term-out" data-out role="log" aria-live="polite" aria-label="Terminal output"></div>' +
      '<form class="term-in" data-in autocomplete="off"><label class="term-ps" for="term-cmd" data-ps></label>' +
      '<input name="c" spellcheck="false" autocapitalize="off" autocomplete="off" maxlength="400" aria-label="Terminal command" placeholder="type a command · F1 for the list"></form>' +
      '<div class="term-hint" data-hint aria-hidden="true"></div>' +
      '<button type="button" class="term-cmdbtn" data-drawer-btn aria-expanded="false" title="Command list (F1)"><span>⌘</span> commands</button>' +
      '<aside class="term-drawer" data-drawer hidden aria-label="Command list"><input class="term-dq" data-dq placeholder="filter commands…" aria-label="Filter commands" maxlength="30"><div class="term-dl" data-dl></div><p class="term-dfoot">click to insert · double-click to run · Esc to close</p></aside></div>';
    var term = $('[data-term]'), out = $('[data-out]'), form = $('[data-in]'), input = form.c, psEl = $('[data-ps]'), hintEl = $('[data-hint]');
    input.id = 'term-cmd-' + Math.random().toString(36).slice(2, 7); psEl.setAttribute('for', input.id);
    if (opts.primary !== false && !document.getElementById('term-cmd')) { input.id = 'term-cmd'; psEl.setAttribute('for', 'term-cmd'); }

    function line(html, cls) {
      var d = document.createElement('div');
      if (cls) d.className = cls;
      d.innerHTML = html;
      out.appendChild(d);
      while (out.children.length > 1500) out.firstChild.remove();
      out.scrollTop = out.scrollHeight;
      return d;
    }
    function scroll() { out.scrollTop = out.scrollHeight; }

    /* ============================================================ helpers */
    var C = {   /* colour helpers: return escaped, wrapped html */
      ok: function (s) { return '<span class="c-ok">' + esc(s) + '</span>'; },
      err: function (s) { return '<span class="c-err">' + esc(s) + '</span>'; },
      warn: function (s) { return '<span class="c-warn">' + esc(s) + '</span>'; },
      acc: function (s) { return '<span class="c-acc">' + esc(s) + '</span>'; },
      dim: function (s) { return '<span class="c-dim">' + esc(s) + '</span>'; },
      b: function (s) { return '<b>' + esc(s) + '</b>'; },
      blue: function (s) { return '<span class="c-blue">' + esc(s) + '</span>'; },
      link: function (s, cmd) { return '<button type="button" class="t-run" data-run="' + esc(cmd) + '">' + esc(s) + '</button>'; },
    };
    function pad(s, n) { s = String(s); return s.length >= n ? s : s + ' '.repeat(n - s.length); }
    function lpad(s, n) { s = String(s); return s.length >= n ? s : ' '.repeat(n - s.length) + s; }
    function strip(h) { var t = document.createElement('div'); t.innerHTML = String(h).replace(/<br\s*\/?>/g, '\n'); return t.textContent; }
    function table(rows, head) {   /* rows of plain strings → aligned, escaped text */
      var all = head ? [head].concat(rows) : rows, w = [];
      all.forEach(function (r) { r.forEach(function (c, i) { w[i] = Math.max(w[i] || 0, String(c).length); }); });
      return all.map(function (r, ri) {
        var s = r.map(function (c, i) { return i === r.length - 1 ? String(c) : pad(c, w[i] + 2); }).join('');
        return ri === 0 && head ? C.dim(s) : esc(s);
      }).join('\n');
    }
    function fail(msg) { var e = new Error(msg); e.ksh = true; throw e; }
    function need(a, n, usage) { if (a.length < n) fail('usage: ' + usage); }
    function num(v, name) { var x = parseFloat(v); if (!isFinite(x)) fail((name || 'value') + ' must be a number'); return x; }
    function flags(a) {   /* split -x flags from args */
      var f = {}, rest = [];
      a.forEach(function (x) { if (/^-[a-zA-Z]+$/.test(x)) x.slice(1).split('').forEach(function (k) { f[k] = true; }); else if (/^--[\w-]+$/.test(x)) f[x.slice(2)] = true; else rest.push(x); });
      return { f: f, a: rest };
    }
    function slug(s) { return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'untitled'; }
    function fmtDate(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }

    /* ============================================================ environment */
    var HOME = '/home/operator';
    var env = Object.assign({ USER: 'operator', HOME: HOME, HOST: opts.host || 'tty1', SHELL: '/bin/ksh', TERM: 'ksan-256color', LANG: 'en_CA.UTF-8', EDITOR: 'nano' }, store('ksan.env') || {});
    var aliases = Object.assign({ ll: 'ls -l', la: 'ls -a', cls: 'clear', '..': 'cd ..', h: 'history', q: 'exit', gs: 'garage status', pri: 'priority' }, store('ksan.aliases') || {});
    var hist = store('ksan.history') || [], hi = hist.length;
    var cwd = HOME, lastStatus = 0;
    function saveEnv() { var e = {}; Object.keys(env).forEach(function (k) { if (['USER', 'HOME', 'HOST', 'SHELL', 'TERM', 'LANG', 'EDITOR', 'PWD', 'OLDPWD'].indexOf(k) < 0) e[k] = env[k]; }); store('ksan.env', e); }

    /* ============================================================ virtual file system
       Generated, read-only views of site data + a writable overlay saved in
       localStorage (ksan.vfs). ~/notes maps to the Quick Notes app. */
    var overlay = store('ksan.vfs') || { files: {}, dirs: [] };
    function saveOverlay() { store('ksan.vfs', overlay); }
    function F(content, opts) { return Object.assign({ type: 'file', content: content }, opts || {}); }
    function Dir(children, opts) { return Object.assign({ type: 'dir', children: children || {} }, opts || {}); }

    function buildFS() {
      var P = D.projects || [], G = api.garage() || [], CFG = api.cfg() || {};
      var projects = {}, garage = {}, notesDir = {}, lib = {}, apps = {}, proc = {};
      P.forEach(function (p) {
        projects[p.id + '.md'] = F('# ' + p.name + '\n' + p.code + ' · ' + p.status + ' · ' + api.phasePct(p) + '% of phases complete\n\n' + p.summary + '\n\n## Phases\n' +
          p.phases.map(function (x) { return (x[1] === 'done' ? '[x] ' : x[1] === 'now' ? '[>] ' : '[ ] ') + x[0]; }).join('\n') + '\n\n## Notes\n' +
          (p.docs || []).map(function (d) { return '- ' + d[0] + ': ' + d[1].replace(/~([^~]+)~/g, 'NOT $1'); }).join('\n') + '\n\nPage: ' + p.page + '\n', { ro: true });
      });
      G.forEach(function (c) {
        var lines = [c.year + ' ' + c.make + ' ' + c.model + (c.trim ? ' (' + c.trim + ')' : ''), 'category: ' + (c.category || 'owned') + (c.status ? ' · status: ' + c.status : '')];
        if (c.status && c.status !== 'operational') lines.push('location: ' + (c.location || 'not set'));
        Object.keys(c.specs || {}).forEach(function (k) { lines.push(k.toLowerCase() + ': ' + c.specs[k]); });
        if (c.price) lines.push('target price: CA$' + c.price.toLocaleString('en-CA'));
        if (c.interior) lines.push('interior: ' + c.interior);
        (c.needs || []).forEach(function (n) { lines.push((n.done ? '[x] ' : '[ ] ') + n.item); });
        garage[c.id + '.txt'] = F(lines.join('\n') + '\n', { ro: true });
      });
      api.notes().forEach(function (n) { notesDir[slug(n.title) + '.txt'] = F(n.body, { note: n.id }); });
      (D.library || []).forEach(function (n) {
        var k = slug(n.cat); lib[k] = lib[k] || Dir({}, { ro: true });
        lib[k].children[slug(n.title) + '.txt'] = F(n.title + '\n\n' + n.body.replace(/~([^~]+)~/g, 'NOT $1') + '\n', { ro: true });
      });
      Object.keys(api.APPS).filter(function (k) { return !api.APPS[k].hidden; }).forEach(function (k) {
        apps[k] = F('#!/bin/ksh\n# ' + api.APPS[k].title + '\nopen ' + k + '\n', { ro: true, exec: k });
      });
      proc.uptime = F(function () { return api.uptime() + '\n'; }, { ro: true });
      proc.windows = F(function () { return Object.keys(api.W).map(function (k) { return k + ' ws' + api.W[k].el.dataset.ws + (api.W[k].el.hidden ? ' minimized' : ''); }).join('\n') + '\n'; }, { ro: true });
      proc.meminfo = F(function () { return 'JSHeapUsed: ' + (performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) + ' MB' : 'n/a') + '\nLocalData: ' + (localBytes() / 1024).toFixed(1) + ' KB\n'; }, { ro: true });
      var P0 = CFG.priority || {};
      var home = {
        'readme.txt': F('Welcome to ksh on KSAN OS.\n\nType `help` for every command, `tour` for a walkthrough,\nand `man <command>` for details on any one of them.\n', { ro: true }),
        'priority.txt': F((P0.title ? 'TOP PRIORITY: ' + P0.title + '\n' + (P0.detail || '') + '\n' : 'No priority set.\n') + ((CFG.next || []).length ? '\nAfter that:\n' + CFG.next.map(function (t, i) { return (i + 1) + '. ' + t; }).join('\n') + '\n' : ''), { ro: true }),
        'todo.txt': F(function () { return api.tasks().map(function (t) { return (t.done ? '[x] ' : '[ ] ') + t.text; }).join('\n') + '\n'; }, { ro: true }),
        projects: Dir(projects, { ro: true }),
        garage: Dir(garage, { ro: true }),
        notes: Dir(notesDir, { notes: true }),
        library: Dir(lib, { ro: true }),
        scripts: Dir({ 'morning.sh': F('# a sample script: run it with `source ~/scripts/morning.sh`\necho "Good morning, $USER."\ndate\npriority\ntodo\nweather\n', { ro: true }) }, {}),
      };
      var root = Dir({
        home: Dir({ operator: Dir(home) }, { ro: true }),
        apps: Dir(apps, { ro: true }),
        etc: Dir({
          hostname: F('ksan\n', { ro: true }),
          motd: F('KSAN OS · ksh 2.0\n', { ro: true }),
          'os-release': F('NAME="KSAN OS"\nVERSION="2.0"\nID=ksan\nPRETTY_NAME="KSAN OS 2.0"\n', { ro: true }),
        }, { ro: true }),
        proc: Dir(proc, { ro: true }),
        var: Dir({ log: Dir({ 'ksan.log': F(function () { return api.notifs().slice().reverse().map(function (n) { return new Date(n.t).toISOString().slice(0, 19).replace('T', ' ') + '  ' + n.title + ': ' + n.body; }).join('\n') + '\n'; }, { ro: true }) }, { ro: true }) }, { ro: true }),
        tmp: Dir({}),
      }, { ro: true });
      /* overlay: user dirs + files */
      overlay.dirs.forEach(function (p) { mkdirp(root, p); });
      Object.keys(overlay.files).forEach(function (p) {
        var parts = p.split('/').filter(Boolean), name = parts.pop(), d = mkdirp(root, '/' + parts.join('/'));
        if (d && !d.children[name]) d.children[name] = F(overlay.files[p], { user: true, path: p });
        else if (d && d.children[name] && d.children[name].user) d.children[name].content = overlay.files[p];
      });
      return root;
    }
    function mkdirp(root, p) {
      var node = root;
      p.split('/').filter(Boolean).forEach(function (seg) {
        if (!node || node.type !== 'dir') { node = null; return; }
        if (!node.children[seg]) node.children[seg] = Dir({}, { user: true });
        node = node.children[seg];
      });
      return node && node.type === 'dir' ? node : null;
    }
    var FS = buildFS();
    function refreshFS() { FS = buildFS(); }
    api.on('notes', refreshFS); api.on('tasks', refreshFS);

    function norm(p) {
      p = String(p || '').replace(/^~(?=$|\/)/, HOME);
      var abs = p.charAt(0) === '/' ? p : cwd + '/' + p, out2 = [];
      abs.split('/').forEach(function (s) { if (!s || s === '.') return; if (s === '..') out2.pop(); else out2.push(s); });
      return '/' + out2.join('/');
    }
    function node(p) {
      var n = FS;
      var parts = norm(p).split('/').filter(Boolean);
      for (var i = 0; i < parts.length; i++) { if (!n || n.type !== 'dir') return null; n = n.children[parts[i]]; }
      return n || null;
    }
    function read(n) { return typeof n.content === 'function' ? n.content() : String(n.content); }
    function pretty(p) { return p === HOME ? '~' : p.indexOf(HOME + '/') === 0 ? '~' + p.slice(HOME.length) : p; }
    function writable(path) {
      var p = norm(path);
      if (p.indexOf(HOME + '/notes/') === 0) return 'note';
      if (p.indexOf('/tmp/') === 0) return 'tmp';
      if (p.indexOf(HOME + '/') !== 0) return false;
      var gen = ['projects', 'garage', 'library'].some(function (d) { return p.indexOf(HOME + '/' + d + '/') === 0 || p === HOME + '/' + d; });
      if (gen) return false;
      return ['readme.txt', 'priority.txt', 'todo.txt'].indexOf(p.slice(HOME.length + 1)) > -1 ? false : 'user';
    }
    function writeFile(path, text, append) {
      var p = norm(path), w = writable(p);
      if (!w) fail(pretty(p) + ': read-only (generated from your site data)');
      var parent = p.slice(0, p.lastIndexOf('/')) || '/', pn = node(parent);
      if (!pn || pn.type !== 'dir') fail(pretty(parent) + ': no such directory');
      var ex = node(p);
      if (ex && ex.type === 'dir') fail(pretty(p) + ': is a directory');
      text = String(text).slice(0, 20000);
      if (w === 'note') {
        var name = p.split('/').pop().replace(/\.txt$/, ''), notes = api.notes(), hit = notes.filter(function (n) { return slug(n.title) === name; })[0];
        if (hit) { hit.body = append ? hit.body + text : text; hit.t = Date.now(); }
        else notes.unshift({ id: Date.now().toString(36), title: name.replace(/-/g, ' '), body: text, t: Date.now() });
        api.setNotes(notes);
      } else {
        overlay.files[p] = append && overlay.files[p] != null ? overlay.files[p] + text : (append && ex ? read(ex) + text : text);
        saveOverlay();
      }
      refreshFS();
    }
    function removePath(p, recursive) {
      p = norm(p);
      var n = node(p); if (!n) fail(pretty(p) + ': no such file or directory');
      var w = writable(p);
      if (!w && !(p.indexOf('/tmp/') === 0)) fail(pretty(p) + ': read-only');
      if (n.type === 'dir') {
        if (!recursive) fail(pretty(p) + ': is a directory (use rm -r)');
        Object.keys(overlay.files).forEach(function (f) { if (f.indexOf(p + '/') === 0) delete overlay.files[f]; });
        overlay.dirs = overlay.dirs.filter(function (d) { return d !== p && d.indexOf(p + '/') !== 0; });
      } else if (w === 'note') {
        var name = p.split('/').pop().replace(/\.txt$/, '');
        api.setNotes(api.notes().filter(function (x) { return slug(x.title) !== name; }));
      } else delete overlay.files[p];
      saveOverlay(); refreshFS();
    }
    function glob(arg) {   /* expand * and ? in the last path segment */
      if (!/[*?]/.test(arg)) return [arg];
      var p = norm(arg), dir = p.slice(0, p.lastIndexOf('/')) || '/', pat = p.slice(p.lastIndexOf('/') + 1);
      var re = new RegExp('^' + pat.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$');
      var dn = node(dir); if (!dn || dn.type !== 'dir') return [arg];
      var hits = Object.keys(dn.children).filter(function (k) { return re.test(k); }).sort().map(function (k) { return (dir === '/' ? '' : dir) + '/' + k; });
      return hits.length ? hits : [arg];
    }
    function localBytes() { var u = 0; try { Object.keys(localStorage).forEach(function (k) { if (k.indexOf('ksan.') === 0) u += (localStorage.getItem(k) || '').length; }); } catch (e) {} return u; }

    /* ============================================================ parser
       line := pipeline ( ( ';' | '&&' | '||' ) pipeline )*
       pipeline := command ( '|' command )*  [ '>' | '>>' file ]       */
    function tokenize(s) {
      var toks = [], cur = '', q = null, i, ch, any = false;
      for (i = 0; i < s.length; i++) {
        ch = s[i];
        if (q) { if (ch === q) { q = null; } else if (ch === '\\' && q === '"' && i + 1 < s.length) { cur += s[++i]; } else cur += (q === "'" && ch === '$' ? '\u0001' : ch); continue; }
        if (ch === '"' || ch === "'") { q = ch; any = true; continue; }
        if (ch === '\\' && i + 1 < s.length) { cur += s[++i]; any = true; continue; }
        if (/\s/.test(ch)) { if (cur || any) { toks.push(cur); cur = ''; any = false; } continue; }
        var two = s.substr(i, 2);
        if (two === '&&' || two === '||' || two === '>>') { if (cur || any) { toks.push(cur); cur = ''; any = false; } toks.push({ op: two }); i++; continue; }
        if (ch === '|' || ch === ';' || ch === '>') { if (cur || any) { toks.push(cur); cur = ''; any = false; } toks.push({ op: ch }); continue; }
        cur += ch;
      }
      if (q) fail('unterminated quote');
      if (cur || any) toks.push(cur);
      return toks;
    }
    function expand(t) {
      return t.replace(/\$\?/g, String(lastStatus)).replace(/\$\{?([A-Za-z_][A-Za-z0-9_]*)\}?/g, function (m, k) { return k === 'PWD' ? cwd : env[k] != null ? env[k] : ''; })
        .replace(/\u0001/g, '$').replace(/^~(?=$|\/)/, HOME);
    }
    function parse(lineStr) {
      var toks = tokenize(lineStr), seq = [], pipe = [], cmd = [], redir = null, next = ';';
      function endCmd() { if (cmd.length) pipe.push(cmd); cmd = []; }
      function endPipe(op) { endCmd(); if (pipe.length) seq.push({ pipe: pipe, redir: redir, join: next }); pipe = []; redir = null; next = op; }
      for (var i = 0; i < toks.length; i++) {
        var t = toks[i];
        if (typeof t === 'object') {
          if (t.op === '|') endCmd();
          else if (t.op === '>' || t.op === '>>') { var f = toks[++i]; if (typeof f !== 'string') fail('syntax error near ' + t.op); redir = { file: expand(f), append: t.op === '>>' }; }
          else endPipe(t.op === ';' ? ';' : t.op);
        } else cmd.push(expand(t));
      }
      endPipe(';');
      return seq;
    }
    function resolveAlias(argv, depth) {
      if (depth > 5 || !aliases[argv[0]]) return argv;
      var exp = tokenize(aliases[argv[0]]).filter(function (x) { return typeof x === 'string'; }).map(expand);
      return resolveAlias(exp.concat(argv.slice(1)), (depth || 0) + 1);
    }

    /* ============================================================ runner */
    var CMD = {};        // name -> { fn, d, u, c, x }
    var busy = null;     // { cancel } while a long command runs
    function def(name, cat, usage, desc, fn, extra) { CMD[name] = Object.assign({ fn: fn, c: cat, u: usage, d: desc }, extra || {}); }
    function ctx(stdin, live) { return { stdin: stdin, live: live, tty: !stdin }; }

    function runPipeline(p) {
      var data = null, i = 0, liveEl = null;
      function step() {
        if (i >= p.pipe.length) return Promise.resolve(data);
        var argv = resolveAlias(p.pipe[i]), name = argv[0], last = i === p.pipe.length - 1 && !p.redir;
        if (/^\.?\.?\//.test(name) || name.indexOf('/') > -1) {   /* run a path: an app launcher or a script */
          var n = node(name);
          if (!n) return Promise.reject(Object.assign(new Error(name + ': no such file'), { ksh: true }));
          if (n.exec) argv = ['open', n.exec];
          else argv = ['source', name];
          name = argv[0];
        }
        var c = CMD[name];
        if (!c) {
          var near = Object.keys(CMD).filter(function (k) { return lev(k, name) <= 2; }).slice(0, 3);
          return Promise.reject(Object.assign(new Error(name + ': command not found' + (near.length ? '. Did you mean: ' + near.join(', ') + '?' : '. Try `help`.')), { ksh: true }));
        }
        if (last) liveEl = line('', 't-res');
        var r;
        try { r = c.fn(argv.slice(1).reduce(function (acc, a) { return acc.concat(c.noglob ? [a] : glob(a)); }, []), ctx(data, last ? liveEl : null)); }
        catch (e) { if (liveEl) liveEl.remove(); return Promise.reject(e); }
        return Promise.resolve(r).then(function (res) {
          i++;
          if (last) {
            if (res == null || res === '') { if (!liveEl.innerHTML) liveEl.remove(); }
            else if (!liveEl.dataset.live) liveEl.innerHTML = res;
            scroll();
            return null;
          }
          data = res == null ? '' : strip(res);
          return step();
        }, function (e) { if (liveEl && !liveEl.innerHTML) liveEl.remove(); throw e; });
      }
      return step().then(function (d) {
        if (p.redir) {
          if (d == null) d = '';
          writeFile(p.redir.file, d.replace(/\n?$/, '\n'), p.redir.append);
        }
      });
    }
    function exec(lineStr, quiet) {
      var seq;
      try { seq = parse(lineStr); } catch (e) { line(C.err('ksh: ' + e.message)); lastStatus = 2; return Promise.resolve(); }
      var k = 0;
      function nextP() {
        if (k >= seq.length) return Promise.resolve();
        var p = seq[k++];
        if ((p.join === '&&' && lastStatus !== 0) || (p.join === '||' && lastStatus === 0)) return nextP();
        return runPipeline(p).then(function () { lastStatus = 0; }, function (e) {
          lastStatus = 1;
          if (e && e.cancel) line(C.dim('^C'));
          else line(C.err((e && e.ksh ? '' : 'ksh: ') + (e && e.message ? e.message : String(e))));
        }).then(nextP);
      }
      return nextP();
    }
    function lev(a, b) {   /* edit distance, for "did you mean" */
      if (Math.abs(a.length - b.length) > 3) return 9;
      var m = [], i, j;
      for (i = 0; i <= a.length; i++) { m[i] = [i]; }
      for (j = 0; j <= b.length; j++) m[0][j] = j;
      for (i = 1; i <= a.length; i++) for (j = 1; j <= b.length; j++) m[i][j] = Math.min(m[i - 1][j] + 1, m[i][j - 1] + 1, m[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      return m[a.length][b.length];
    }

    /* ============================================================ prompt + input */
    function ps() { return '<span class="p-u">' + esc(env.USER) + '@' + esc(env.HOST) + '</span>:<span class="p-d">' + esc(pretty(cwd)) + '</span>$'; }
    function drawPrompt() { psEl.innerHTML = ps(); }
    function submit(raw) {
      var text = String(raw || '').slice(0, 400);
      line(ps() + ' ' + esc(text), 'echo');
      if (!text.trim()) return Promise.resolve();
      /* history expansion: !! and !n */
      if (/^!!/.test(text)) { if (!hist.length) { line(C.err('ksh: no history')); return Promise.resolve(); } text = hist[hist.length - 1] + text.slice(2); line(C.dim(text)); }
      else if (/^!\d+/.test(text)) { var n = parseInt(text.slice(1), 10); if (!hist[n - 1]) { line(C.err('ksh: !' + n + ': event not found')); return Promise.resolve(); } text = hist[n - 1]; line(C.dim(text)); }
      if (hist[hist.length - 1] !== text) { hist.push(text); hist = hist.slice(-300); store('ksan.history', hist); }
      hi = hist.length;
      api.bumpCmd();
      form.classList.add('busy');
      return exec(text).then(function () { form.classList.remove('busy'); drawPrompt(); scroll(); });
    }
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (busy) return;
      var v = input.value; input.value = ''; hintEl.textContent = '';
      submit(v);
    });
    var rsearch = null;
    input.addEventListener('keydown', function (e) {
      if (e.ctrlKey && e.key.toLowerCase() === 'c') {
        if (busy) { e.preventDefault(); busy.cancel(); busy = null; return; }
        if (!window.getSelection().toString()) { e.preventDefault(); line(ps() + ' ' + esc(input.value) + C.dim('^C'), 'echo'); input.value = ''; return; }
      }
      if (e.ctrlKey && e.key.toLowerCase() === 'l') { e.preventDefault(); out.innerHTML = ''; return; }
      if (e.ctrlKey && e.key.toLowerCase() === 'u') { e.preventDefault(); input.value = ''; return; }
      if (e.ctrlKey && e.key.toLowerCase() === 'r') {
        e.preventDefault();
        var q = rsearch == null ? input.value : rsearch; rsearch = q;
        for (var k = (hi > 0 ? hi : hist.length) - 1; k >= 0; k--) if (hist[k].indexOf(q) > -1) { hi = k; input.value = hist[k]; hintEl.textContent = '(reverse-search) ' + q; return; }
        hintEl.textContent = '(reverse-search) no match for ' + q; return;
      }
      if (e.key !== 'Tab') rsearch = null;
      if (e.key === 'ArrowUp') { e.preventDefault(); hi = Math.max(0, hi - 1); input.value = hist[hi] || ''; }
      else if (e.key === 'ArrowDown') { e.preventDefault(); hi = Math.min(hist.length, hi + 1); input.value = hist[hi] || ''; }
      else if (e.key === 'Tab') { e.preventDefault(); complete(); }
      else if (e.key === 'Escape') { input.value = ''; hintEl.textContent = ''; }
    });
    input.addEventListener('input', function () {   /* inline usage hint */
      var w = input.value.trim().split(/\s+/)[0], c = CMD[w] || CMD[(aliases[w] || '').split(' ')[0]];
      hintEl.textContent = c && input.value.indexOf(' ') > -1 ? c.u : '';
    });
    function complete() {
      var v = input.value, parts = v.split(/\s+/), word = parts[parts.length - 1], first = parts.length === 1, pool;
      if (first) pool = Object.keys(CMD).concat(Object.keys(aliases));
      else if (/^(open|close|kill|launch|man|help|which|type)$/.test(parts[0]) && word.indexOf('/') < 0) pool = parts[0] === 'man' || parts[0] === 'help' || parts[0] === 'which' || parts[0] === 'type' ? Object.keys(CMD) : Object.keys(api.APPS).filter(function (k) { return !api.APPS[k].hidden; });
      else {
        var base = word.lastIndexOf('/') > -1 ? word.slice(0, word.lastIndexOf('/') + 1) : '', dn = node(base || '.');
        pool = dn && dn.type === 'dir' ? Object.keys(dn.children).map(function (k) { return base + k + (dn.children[k].type === 'dir' ? '/' : ''); }) : [];
      }
      var m = pool.filter(function (c) { return c.indexOf(word) === 0; }).sort();
      if (!m.length) return;
      if (m.length === 1) { parts[parts.length - 1] = m[0] + (/\/$/.test(m[0]) ? '' : ' '); input.value = parts.join(' '); return; }
      var pre = m.reduce(function (a, b) { var i = 0; while (i < a.length && a[i] === b[i]) i++; return a.slice(0, i); });
      if (pre.length > word.length) { parts[parts.length - 1] = pre; input.value = parts.join(' '); }
      else line(ps() + ' ' + esc(v), 'echo'), line(C.dim(m.join('   ')));
    }
    out.addEventListener('click', function (e) {
      var b = e.target.closest('[data-run]');
      if (b && !busy) { submit(b.dataset.run); return; }
      if (!window.getSelection().toString()) input.focus();
    });
    body.addEventListener('click', function (e) { if (!e.target.closest('a,button,textarea,input') && !window.getSelection().toString()) input.focus(); });

    /* ---- command drawer (F1) ---- */
    var drawer = $('[data-drawer]'), dbtn = $('[data-drawer-btn]'), dq = $('[data-dq]'), dl = $('[data-dl]');
    function drawDrawer() {
      var q = (dq.value || '').toLowerCase().trim(), cats = {};
      Object.keys(CMD).filter(function (k) { return k.length > 1 || k === '='; }).sort().forEach(function (k) {
        var c = CMD[k]; if (q && (k + ' ' + c.d + ' ' + c.c).toLowerCase().indexOf(q) < 0) return;
        (cats[c.c] = cats[c.c] || []).push(k);
      });
      dl.innerHTML = Object.keys(cats).map(function (cat) {
        return '<section><h4>' + esc(cat) + ' <span>' + cats[cat].length + '</span></h4>' + cats[cat].map(function (k) { return '<button type="button" data-ins="' + esc(k) + '" title="' + esc(CMD[k].u) + '"><b>' + esc(k) + '</b><span>' + esc(CMD[k].d) + '</span></button>'; }).join('') + '</section>';
      }).join('') || '<p class="term-dfoot">no match</p>';
    }
    function toggleDrawer(show) {
      show = show === undefined ? drawer.hidden : show;
      drawer.hidden = !show; dbtn.setAttribute('aria-expanded', show ? 'true' : 'false'); term.classList.toggle('drawer-open', show);
      if (show) { drawDrawer(); dq.focus(); } else input.focus();
    }
    dbtn.addEventListener('click', function () { toggleDrawer(); });
    dq.addEventListener('input', drawDrawer);
    dq.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); toggleDrawer(false); } if (e.key === 'Enter') { var b = dl.querySelector('[data-ins]'); if (b) b.click(); } });
    dl.addEventListener('click', function (e) { var b = e.target.closest('[data-ins]'); if (!b) return; input.value = b.dataset.ins + ' '; hintEl.textContent = CMD[b.dataset.ins] ? CMD[b.dataset.ins].u : ''; toggleDrawer(false); input.setSelectionRange(input.value.length, input.value.length); });
    dl.addEventListener('dblclick', function (e) { var b = e.target.closest('[data-ins]'); if (!b) return; toggleDrawer(false); input.value = ''; submit(b.dataset.ins); });
    term.addEventListener('keydown', function (e) {
      if (e.key === 'F1') { e.preventDefault(); toggleDrawer(); }
      if (e.altKey && opts.tabs) {
        var k = e.key.toLowerCase();
        if (k === 't') { e.preventDefault(); opts.tabs.add(); } else if (k === 'w') { e.preventDefault(); opts.tabs.close(); } else if (/^[1-9]$/.test(k)) { e.preventDefault(); opts.tabs.go(+k - 1); }
      }
    });

    /* long-running commands register here so Ctrl+C can stop them */
    function longRun(setup) {
      return new Promise(function (resolve, reject) {
        var stop = setup(function () { busy = null; resolve(); });
        busy = { cancel: function () { if (stop) stop(); busy = null; reject({ cancel: true }); } };
      });
    }

    /* ============================================================ SHELL */
    var CATS = ['shell', 'system', 'files', 'text', 'productivity', 'data', 'engineering', 'aviation', 'security', 'network', 'fun'];
    def('help', 'shell', 'help [command|category]', 'List commands, or show help for one.', function (a) {
      if (a[0] && CMD[a[0]]) return CMD.man.fn(a);
      var only = a[0] && CATS.indexOf(a[0]) > -1 ? [a[0]] : CATS;
      var h = only.length > 1 ? C.b('ksh') + C.dim(' · ' + Object.keys(CMD).length + ' commands · click any name for its manual · F1 opens the command list') + '\n' : '';
      only.forEach(function (cat) {
        var names = Object.keys(CMD).filter(function (k) { return CMD[k].c === cat; }).sort();
        h += '\n' + C.acc(cat.toUpperCase()) + '  ' + names.map(function (n) { return C.link(n, 'man ' + n); }).join('  ');
      });
      return h + '\n\n' + C.dim('Tips: Tab completes · ↑↓ history · Ctrl+R search · Ctrl+C stop · Ctrl+L clear · cmd | grep x · cmd > file');
    });
    def('man', 'shell', 'man <command>', 'Show the manual for a command.', function (a) {
      need(a, 1, 'man <command>');
      var c = CMD[a[0]] || (aliases[a[0]] && CMD[aliases[a[0]].split(' ')[0]]);
      if (!c) fail('man: no entry for ' + a[0]);
      return C.b(a[0].toUpperCase()) + C.dim('  [' + c.c + ']') + '\n\n' + C.dim('USAGE  ') + esc(c.u) + '\n' + C.dim('ABOUT  ') + esc(c.d) + (c.x ? '\n' + C.dim('EXAMPLES') + '\n' + c.x.map(function (x) { return '  ' + C.link(x, x); }).join('\n') : '');
    });
    def('clear', 'shell', 'clear', 'Clear the screen (Ctrl+L).', function () { out.innerHTML = ''; return null; });
    def('history', 'shell', 'history [n] | history -c', 'Show recent commands; -c clears.', function (a) {
      if (a[0] === '-c') { hist = []; hi = 0; store('ksan.history', hist); return C.ok('history cleared'); }
      var n = a[0] ? Math.max(1, parseInt(a[0], 10) || 20) : 25;
      return hist.slice(-n).map(function (h, i) { var idx = hist.length - Math.min(n, hist.length) + i + 1; return C.dim(lpad(idx, 4)) + '  ' + C.link(h, h); }).join('\n');
    }, { x: ['history 10', '!!', '!3'] });
    def('alias', 'shell', 'alias [name=command]', 'List or create shortcuts.', function (a) {
      if (!a.length) return table(Object.keys(aliases).sort().map(function (k) { return [k, aliases[k]]; }));
      var m = a.join(' ').match(/^([\w.\-]+)=(.+)$/); if (!m) fail("usage: alias name='command'");
      if (CMD[m[1]]) fail('alias: ' + m[1] + ' is already a command');
      aliases[m[1]] = m[2].slice(0, 200); store('ksan.aliases', aliases); return C.ok('alias ' + m[1] + " → " + m[2]);
    }, { noglob: true, x: ["alias gm='source ~/scripts/morning.sh'", 'alias'] });
    def('unalias', 'shell', 'unalias <name>', 'Remove an alias.', function (a) { need(a, 1, 'unalias <name>'); if (!aliases[a[0]]) fail('unalias: ' + a[0] + ': not found'); delete aliases[a[0]]; store('ksan.aliases', aliases); return C.ok('removed ' + a[0]); });
    def('env', 'shell', 'env', 'List environment variables.', function () { var e = Object.assign({}, env, { PWD: cwd }); return table(Object.keys(e).sort().map(function (k) { return [k, e[k]]; })); });
    def('export', 'shell', 'export NAME=value', 'Set a variable (saved in this browser). Use it as $NAME.', function (a) {
      var m = a.join(' ').match(/^([A-Za-z_]\w*)=(.*)$/); if (!m) fail('usage: export NAME=value');
      if (['USER', 'HOME', 'HOST', 'SHELL'].indexOf(m[1]) > -1) fail('export: ' + m[1] + ' is read-only');
      env[m[1]] = m[2].slice(0, 200); saveEnv(); return null;
    }, { x: ['export CAR=Camry', 'echo My car is $CAR'] });
    def('unset', 'shell', 'unset NAME', 'Remove a variable.', function (a) { need(a, 1, 'unset NAME'); delete env[a[0]]; saveEnv(); return null; });
    def('echo', 'shell', 'echo [-n] text…', 'Print text. Works with variables and redirects.', function (a) { return esc(a.join(' ')); }, { x: ['echo hello $USER', 'echo "buy fuses" >> ~/shopping.txt'] });
    def('sleep', 'shell', 'sleep <seconds>', 'Wait (Ctrl+C to stop).', function (a) {
      var s = Math.min(600, Math.max(0, num(a[0] || 1, 'seconds')));
      return longRun(function (done) { var t = setTimeout(done, s * 1000); return function () { clearTimeout(t); }; }).then(function () { return null; });
    });
    def('source', 'shell', 'source <file>', 'Run each line of a file as a command (also: . file).', function (a) {
      need(a, 1, 'source <file>');
      var n = node(a[0]); if (!n || n.type !== 'file') fail(a[0] + ': no such file');
      var lines = read(n).split('\n').map(function (l) { return l.trim(); }).filter(function (l) { return l && l[0] !== '#'; }).slice(0, 100);
      return lines.reduce(function (p, l) { return p.then(function () { return exec(l); }); }, Promise.resolve()).then(function () { return null; });
    }, { x: ['source ~/scripts/morning.sh'] });
    CMD['.'] = CMD.source;
    def('which', 'shell', 'which <command>', 'Show what a name runs.', function (a) {
      need(a, 1, 'which <command>');
      return a.map(function (x) { return aliases[x] ? x + ': aliased to ' + aliases[x] : CMD[x] ? '/bin/' + x : node('/apps/' + x) ? '/apps/' + x : x + ' not found'; }).map(esc).join('\n');
    });
    CMD.type = CMD.which;
    def('true', 'shell', 'true', 'Do nothing, successfully.', function () { return null; });
    def('false', 'shell', 'false', 'Do nothing, unsuccessfully.', function () { fail(''); });
    def('exit', 'shell', 'exit', 'Close the terminal window.', function () { setTimeout(function () { api.closeWin('terminal'); }, 60); return null; });
    def('reset', 'shell', 'reset', 'Clear the screen and show the welcome banner.', function () { out.innerHTML = ''; motd(); return null; });
    def('tour', 'shell', 'tour', 'A quick guided walkthrough.', function () {
      var steps = [['Look around', 'ls', 'list your home folder'], ['Your priority', 'priority', 'from ksan-config.js'], ['Vehicles', 'garage', 'status of every car'], ['Read a file', 'cat ~/garage/camry.txt', 'files are views of your data'],
        ['Pipes', 'help | grep calc', 'chain commands with |'], ['Write a file', 'echo "first note" > ~/notes/first.txt', 'saves to Quick Notes'], ['Engineering', 'ohm V=12 R=470', "Ohm's law solver"],
        ['Aviation', 'metar CYYC 062300Z 27015G25KT 15SM FEW040 M05/M12 A2992', 'decode a METAR'], ['Logic', 'truth "S & !N"', 'truth tables, NOT shown with an overbar'], ['Launch apps', 'open radar', 'any app by name']];
      return C.b('TOUR') + C.dim(' · click a command to run it') + '\n\n' + steps.map(function (s, i) { return C.dim(lpad(i + 1, 2) + '. ') + pad(s[0], 16) + C.link(s[1], s[1]) + C.dim('  ' + s[2]); }).join('\n');
    });

    /* ============================================================ SYSTEM */
    def('whoami', 'system', 'whoami', 'Print the current user.', function () { return esc(env.USER); });
    def('id', 'system', 'id', 'User and group info.', function () { return esc('uid=1000(' + env.USER + ') gid=1000(operator) groups=1000(operator),27(avionics),44(garage)'); });
    def('hostname', 'system', 'hostname', 'Print the host name.', function () { return esc(env.HOST); });
    def('uname', 'system', 'uname [-a]', 'System information.', function (a) { return a[0] === '-a' ? esc('KSAN-OS 2.0 ksan ' + navigator.platform + ' ksh/2.0 ' + (navigator.userAgentData && navigator.userAgentData.brands ? navigator.userAgentData.brands.map(function (b) { return b.brand; }).filter(function (b) { return !/Not/.test(b); }).join('/') : 'browser')) : 'KSAN-OS'; });
    def('uptime', 'system', 'uptime', 'How long this session has been running.', function () { return esc('up ' + api.uptime() + ', ' + Object.keys(api.W).length + ' windows, workspace ' + api.curWs()); });
    def('date', 'system', 'date [-u | +iso]', 'Current date and time.', function (a) { var d = new Date(); return esc(a[0] === '-u' ? d.toUTCString() : a[0] === '+iso' ? d.toISOString() : d.toString()); });
    def('cal', 'system', 'cal [month] [year]', 'Print a month calendar.', function (a) {
      var now = new Date(), m = a[0] ? clampI(parseInt(a[0], 10), 1, 12) - 1 : now.getMonth(), y = a[1] ? parseInt(a[1], 10) : now.getFullYear();
      var first = (new Date(y, m, 1).getDay() + 6) % 7, days = new Date(y, m + 1, 0).getDate(), evs = api.events().map(function (e) { return e.date; });
      var s = C.b(lpad(new Date(y, m).toLocaleDateString('en-CA', { month: 'long', year: 'numeric' }), 14)) + '\n' + C.dim('Mo Tu We Th Fr Sa Su') + '\n' + '   '.repeat(first);
      for (var d = 1; d <= days; d++) {
        var key = y + '-' + String(m + 1).padStart(2, '0') + '-' + String(d).padStart(2, '0'), txt = lpad(d, 2);
        s += (y === now.getFullYear() && m === now.getMonth() && d === now.getDate()) ? '<span class="c-inv">' + txt + '</span>' : evs.indexOf(key) > -1 ? C.acc(txt) : txt;
        s += ((first + d) % 7 === 0) ? '\n' : ' ';
      }
      return s + '\n' + C.dim('today inverted · events in colour');
    });
    function clampI(v, a, b) { return isFinite(v) ? Math.max(a, Math.min(b, v)) : a; }
    def('neofetch', 'system', 'neofetch', 'System summary with logo.', function () {
      var logo = ['  ┌───────────┐', '  │           │', '  │           │', '  │      ▄▄▄  │', '  │      ███  │', '  └───────────┘'];
      var info = [C.acc(env.USER + '@' + env.HOST), C.dim('─────────────────'), C.dim('os      ') + 'KSAN OS 2.0', C.dim('shell   ') + 'ksh 2.0 · ' + Object.keys(CMD).length + ' commands', C.dim('wm      ') + Object.keys(api.W).length + ' windows · ws ' + api.curWs() + '/4',
        C.dim('theme   ') + esc(api.theme() + ' · ' + api.S.accent + ' · ' + api.S.wallpaper), C.dim('uptime  ') + esc(api.uptime()), C.dim('apps    ') + Object.keys(api.APPS).filter(function (k) { return !api.APPS[k].hidden; }).length, C.dim('storage ') + (localBytes() / 1024).toFixed(1) + ' KB local'];
      return logo.map(function (l, i) { return (i === 3 || i === 4 ? esc(l.slice(0, 9)) + C.acc(l.slice(9, 12)) + esc(l.slice(12)) : esc(l)) + '   ' + (info[i] || ''); }).concat(info.slice(logo.length).map(function (x) { return ' '.repeat(18) + x; })).join('\n') +
        '\n' + ' '.repeat(18) + ['ok', 'warn', 'err', 'acc', 'blue', 'dim'].map(function (c) { return '<span class="c-' + c + '">███</span>'; }).join('');
    });
    CMD.sysinfo = CMD.neofetch;
    def('ps', 'system', 'ps', 'List open windows (processes).', function () {
      var k = Object.keys(api.W);
      if (!k.length) return C.dim('no windows open');
      return table(k.map(function (id, i) { var w = api.W[id].el; return [String(100 + i), id, 'ws' + w.dataset.ws, w.hidden ? 'minimized' : w.classList.contains('is-front') ? 'focused' : 'open']; }), ['PID', 'APP', 'WS', 'STATE']);
    });
    def('kill', 'system', 'kill <app|pid>', 'Close a window.', function (a) {
      need(a, 1, 'kill <app|pid>');
      var ids = Object.keys(api.W), id = /^\d+$/.test(a[0]) ? ids[+a[0] - 100] : a[0];
      if (!id || !api.W[id]) fail('kill: ' + a[0] + ': no such process');
      if (id === 'terminal') fail('kill: refusing to kill the terminal you are typing in (use exit)');
      api.closeWin(id); return C.ok('closed ' + id);
    });
    def('top', 'system', 'top', 'Live system monitor (Ctrl+C to stop).', function (a, cx) {
      var el = cx.live; if (!el) fail('top: needs a terminal');
      el.dataset.live = '1';
      var fps = 0, fr = 0, t0 = performance.now(), raf;
      (function loop(t) { fr++; if (t - t0 >= 1000) { fps = fr; fr = 0; t0 = t; } raf = requestAnimationFrame(loop); })(t0);
      function draw() {
        var mem = performance.memory ? (performance.memory.usedJSHeapSize / 1048576).toFixed(1) + ' MB' : 'n/a';
        var bar = function (v, max) { var n = Math.round(Math.min(1, v / max) * 20); return '[' + C.acc('|'.repeat(n)) + ' '.repeat(20 - n) + ']'; };
        el.innerHTML = C.b('top') + C.dim(' · ' + new Date().toLocaleTimeString('en-GB') + ' · Ctrl+C to quit') + '\n' +
          'fps   ' + bar(fps, 60) + ' ' + fps + '\nheap  ' + esc(mem) + '\nlocal ' + (localBytes() / 1024).toFixed(1) + ' KB\nnet   ' + (navigator.onLine ? C.ok('online') : C.err('offline')) + '\nup    ' + esc(api.uptime()) + '\n\n' + CMD.ps.fn([]);
        scroll();
      }
      draw();
      return longRun(function () { var t = setInterval(draw, 1000); return function () { clearInterval(t); cancelAnimationFrame(raf); }; });
    });
    def('free', 'system', 'free', 'Memory and storage in use.', function () {
      return table([['js heap', performance.memory ? (performance.memory.usedJSHeapSize / 1048576).toFixed(1) + ' MB' : 'n/a', performance.memory ? (performance.memory.jsHeapSizeLimit / 1048576).toFixed(0) + ' MB' : '—'], ['local data', (localBytes() / 1024).toFixed(1) + ' KB', '~5 MB'], ['device', navigator.deviceMemory ? navigator.deviceMemory + ' GB' : 'n/a', '—']], ['', 'USED', 'LIMIT']);
    });
    def('df', 'system', 'df', 'Space used by each KSAN data store.', function () {
      var rows = [];
      try { Object.keys(localStorage).filter(function (k) { return k.indexOf('ksan.') === 0; }).sort().forEach(function (k) { rows.push([k, ((localStorage.getItem(k) || '').length / 1024).toFixed(2) + ' KB']); }); } catch (e) {}
      return rows.length ? table(rows, ['STORE', 'SIZE']) : C.dim('nothing stored yet');
    });
    def('apps', 'system', 'apps', 'List every app you can open.', function () {
      return Object.keys(api.APPS).filter(function (k) { return !api.APPS[k].hidden; }).sort().map(function (k) { return C.link(pad(k, 11), 'open ' + k) + C.dim(api.APPS[k].title); }).join('\n');
    });
    def('open', 'system', 'open <app|file|page>', 'Open an app, a file or a site page.', function (a) {
      need(a, 1, 'open <app|file|page>');
      var t = a[0];
      if (api.APPS[t] && !api.APPS[t].hidden) { api.openApp(t); return C.ok('launching ' + t); }
      if (/\.html(#[\w-]+)?$/.test(t) && /^[\w\-.#]+$/.test(t)) { setTimeout(function () { location.href = t; }, 150); return C.ok('opening ' + t); }
      var n = node(t);
      if (n && n.exec) { api.openApp(n.exec); return C.ok('launching ' + n.exec); }
      if (n && norm(t).indexOf(HOME + '/notes/') === 0) { api.openApp('notes'); return C.ok('opening Quick Notes'); }
      if (n && norm(t).indexOf(HOME + '/projects/') === 0) { var p = (D.projects || []).filter(function (x) { return x.id + '.md' === t.split('/').pop(); })[0]; if (p) { api.projectWindow(p); return C.ok('opening ' + p.name); } }
      if (n && n.type === 'file') return CMD.cat.fn([t], {});
      fail('open: ' + t + ': not an app, page or file. Try `apps`.');
    }, { x: ['open radar', 'open garage.html#down', 'open ~/projects/majin-cb.md'] });
    CMD.launch = CMD.open;
    def('close', 'system', 'close <app|all>', 'Close a window, or all of them.', function (a) {
      need(a, 1, 'close <app|all>');
      if (a[0] === 'all') { Object.keys(api.W).filter(function (k) { return k !== 'terminal'; }).forEach(api.closeWin); return C.ok('closed all other windows'); }
      return CMD.kill.fn(a);
    });
    def('theme', 'system', 'theme [light|dark|auto]', 'Show or set the colour theme.', function (a) {
      if (!a[0]) return 'theme: ' + esc(api.theme());
      if (['light', 'dark', 'auto'].indexOf(a[0]) < 0) fail('usage: theme light|dark|auto');
      api.setTheme(a[0]); return C.ok('theme → ' + a[0]);
    });
    def('accent', 'system', 'accent [name]', 'Show or set the accent colour.', function (a) {
      var ids = api.ACCENTS.map(function (x) { return x[0]; });
      if (!a[0]) return api.ACCENTS.map(function (x) { return '<span style="color:' + x[1] + '">●</span> ' + (x[0] === api.S.accent ? C.b(x[0]) : esc(x[0])); }).join('   ');
      if (ids.indexOf(a[0]) < 0) fail('accent: choose ' + ids.join(', '));
      api.S.accent = a[0]; api.saveSettings(); return C.ok('accent → ' + a[0]);
    });
    def('wallpaper', 'system', 'wallpaper [name|next]', 'Show or change the wallpaper.', function (a) {
      var ids = api.WALLS.map(function (w) { return w[0]; });
      if (!a[0]) return ids.map(function (w) { return w === api.S.wallpaper ? C.b('▸ ' + w) : '  ' + esc(w); }).join('\n');
      var v = a[0] === 'next' ? ids[(ids.indexOf(api.S.wallpaper) + 1) % ids.length] : a[0];
      if (ids.indexOf(v) < 0) fail('wallpaper: choose ' + ids.join(', '));
      api.S.wallpaper = v; api.saveSettings(); api.award('decor'); return C.ok('wallpaper → ' + v);
    });
    def('ws', 'system', 'ws [1-4]', 'Show or switch workspace.', function (a) {
      if (!a[0]) return 'workspace ' + api.curWs() + ' of 4';
      var n = parseInt(a[0], 10); if (!(n >= 1 && n <= 4)) fail('usage: ws 1-4');
      api.setWs(n); return C.ok('workspace → ' + n);
    });
    def('overview', 'system', 'overview', 'Show all windows on this workspace.', function () { setTimeout(api.overview, 60); return null; });
    def('lock', 'system', 'lock', 'Lock the screen.', function () { api.lock(); return null; });
    def('logout', 'system', 'logout', 'Sign out of KSAN.', function () { if (opts.sandbox) return C.dim('logout is switched off in the demo sandbox'); try { sessionStorage.removeItem('archive-auth'); } catch (e) {} setTimeout(function () { location.href = 'index.html'; }, 300); return C.warn('signing out…'); });
    def('reboot', 'system', 'reboot', 'Reload KSAN OS with the boot sequence.', function () { if (opts.sandbox) return C.dim('reboot is switched off in the demo sandbox'); try { sessionStorage.removeItem('ksan.booted'); } catch (e) {} setTimeout(function () { location.reload(); }, 400); return C.warn('rebooting…'); });
    def('settings', 'system', 'settings [get|set key value]', 'Read or change OS settings.', function (a) {
      var keys = ['wallpaper', 'accent', 'clock24', 'plane', 'bigClock', 'icons', 'motion', 'units', 'idleLock'];
      if (!a[0] || a[0] === 'get') return table(keys.filter(function (k) { return !a[1] || k === a[1]; }).map(function (k) { return [k, JSON.stringify(api.S[k])]; }));
      if (a[0] === 'set') {
        need(a, 3, 'settings set <key> <value>');
        if (keys.indexOf(a[1]) < 0) fail('settings: unknown key. Keys: ' + keys.join(', '));
        var v = a[2] === 'true' ? true : a[2] === 'false' ? false : a[2];
        if (typeof api.S[a[1]] === 'boolean' && typeof v !== 'boolean') fail(a[1] + ' must be true or false');
        api.S[a[1]] = v; api.saveSettings(); return C.ok(a[1] + ' = ' + JSON.stringify(v));
      }
      if (a[0] === 'open') { api.openApp('settings'); return null; }
      fail('usage: settings [get [key] | set key value | open]');
    });
    def('notify', 'system', 'notify <text>', 'Send yourself a desktop notification.', function (a) { need(a, 1, 'notify <text>'); api.notify('Terminal', a.join(' '), 'terminal'); return null; });
    def('motd', 'system', 'motd', 'Show the welcome message.', function () { motd(); return null; });
    def('term', 'system', 'term theme <ksan|phosphor|amber|paper> | term size <11-20>', 'Change the terminal colours or text size.', function (a) {
      if (a[0] === 'theme' && /^(ksan|phosphor|amber|paper)$/.test(a[1])) { TH.theme = a[1]; term.dataset.tt = a[1]; store('ksan.term', TH); return C.ok('terminal theme → ' + a[1]); }
      if (a[0] === 'size') { var s = clampI(parseFloat(a[1]), 11, 20); TH.size = s; term.style.setProperty('--tsize', s + 'px'); store('ksan.term', TH); return C.ok('text size → ' + s + 'px'); }
      fail('usage: term theme ksan|phosphor|amber|paper · term size 11-20');
    }, { x: ['term theme phosphor', 'term theme amber', 'term size 15'] });
    def('sudo', 'system', 'sudo <command>', 'Run a command as root (sort of).', function (a) {
      if (/^rm\b/.test(a.join(' ')) && /-r|\*|\//.test(a.join(' '))) return C.err('Nice try. KSAN keeps its own files, thanks.');
      if (!a.length) return C.warn('usage: sudo <command>');
      line(C.dim('[sudo] password for ' + env.USER + ': ') + C.dim('******') + '\n' + C.ok('access granted (it\'s a browser, everything already runs as you)'));
      return exec(a.join(' ')).then(function () { return null; });
    }, { noglob: true });

    /* ============================================================ FILES */
    def('pwd', 'files', 'pwd', 'Print the current folder.', function () { return esc(cwd); });
    def('cd', 'files', 'cd [dir]', 'Change folder (~ home, .. up, - previous).', function (a) {
      var target = !a[0] ? HOME : a[0] === '-' ? (env.OLDPWD || HOME) : a[0], n = node(target);
      if (!n) fail('cd: ' + target + ': no such folder');
      if (n.type !== 'dir') fail('cd: ' + target + ': not a folder');
      env.OLDPWD = cwd; cwd = norm(target); drawPrompt(); return null;
    });
    def('ls', 'files', 'ls [-l] [-a] [path…]', 'List a folder.', function (a) {
      var fa = flags(a), paths = fa.a.length ? fa.a : ['.'];
      return paths.map(function (p) {
        var n = node(p); if (!n) fail('ls: ' + p + ': no such file or folder');
        if (n.type === 'file') return esc(p);
        var names = Object.keys(n.children).sort(function (x, y) { var dx = n.children[x].type === 'dir', dy = n.children[y].type === 'dir'; return dx === dy ? x.localeCompare(y) : dx ? -1 : 1; });
        if (fa.f.a) names = ['.', '..'].concat(names);
        var head = paths.length > 1 ? C.b(p + ':') + '\n' : '';
        var full = function (k) { return (norm(p) === '/' ? '' : norm(p)) + '/' + k; };
        if (fa.f.l) return head + names.map(function (k) {
          var c = n.children[k] || { type: 'dir' }, isD = c.type === 'dir', sz = isD ? Object.keys(c.children || {}).length + ' items' : read(c).length + ' B';
          var mode = isD ? 'drwx' : (c.ro ? '-r--' : '-rw-') + (c.exec ? 'x' : '-');
          var nm = isD ? C.blue(k + '/') : c.exec ? C.ok(k + '*') : esc(k);
          return C.dim(pad(mode, 6)) + pad(sz, 11) + C.dim(pad(c.ro ? 'system' : c.note ? 'notes' : 'you', 8)) + (isD && k !== '.' && k !== '..' ? '<button type="button" class="t-run" data-run="cd ' + esc(full(k)) + '">' + nm + '</button>' : nm);
        }).join('\n');
        return head + (names.map(function (k) {
          var c = n.children[k] || { type: 'dir' };
          if (c.type === 'dir') return k === '.' || k === '..' ? C.blue(k + '/') : '<button type="button" class="t-run" data-run="cd ' + esc(full(k)) + ' && ls">' + C.blue(k + '/') + '</button>';
          return '<button type="button" class="t-run" data-run="' + (c.exec ? 'open ' + c.exec : 'cat ' + esc(full(k))) + '">' + (c.exec ? C.ok(k + '*') : esc(k)) + '</button>';
        }).join('   ') || C.dim('(empty)'));
      }).join('\n\n');
    });
    CMD.dir = CMD.ls;
    def('tree', 'files', 'tree [path]', 'Show a folder as a tree.', function (a) {
      var start = a[0] || '.', n = node(start), lines = [C.blue(pretty(norm(start)))], count = { d: 0, f: 0 };
      if (!n || n.type !== 'dir') fail('tree: ' + start + ': not a folder');
      (function walk(d, pre, depth) {
        var ks = Object.keys(d.children).sort();
        ks.forEach(function (k, i) {
          var c = d.children[k], lastK = i === ks.length - 1;
          lines.push(C.dim(pre + (lastK ? '└── ' : '├── ')) + (c.type === 'dir' ? C.blue(k) : c.exec ? C.ok(k) : esc(k)));
          if (c.type === 'dir') { count.d++; if (depth < 5) walk(c, pre + (lastK ? '    ' : '│   '), depth + 1); } else count.f++;
        });
      })(n, '', 0);
      return lines.join('\n') + '\n\n' + C.dim(count.d + ' folders, ' + count.f + ' files');
    });
    def('cat', 'files', 'cat <file…>', 'Print files (or piped text).', function (a, cx) {
      if (!a.length) { if (cx.stdin != null) return esc(cx.stdin); fail('usage: cat <file>'); }
      return a.map(function (p) { var n = node(p); if (!n) fail('cat: ' + p + ': no such file'); if (n.type === 'dir') fail('cat: ' + p + ': is a folder'); return esc(read(n)).replace(/\n$/, ''); }).join('\n');
    }, { x: ['cat ~/priority.txt', 'cat ~/garage/civic.txt'] });
    def('head', 'files', 'head [-n N] [file]', 'First lines of a file or piped text.', function (a, cx) { return slice(a, cx, true); });
    def('tail', 'files', 'tail [-n N] [file]', 'Last lines of a file or piped text.', function (a, cx) { return slice(a, cx, false); });
    function srcText(a, cx, name) {
      if (a.length) { var n = node(a[0]); if (!n || n.type !== 'file') fail(name + ': ' + a[0] + ': no such file'); return read(n); }
      if (cx.stdin != null) return cx.stdin;
      fail(name + ': needs a file or piped input');
    }
    function slice(a, cx, head) {
      var n = 10, rest = [];
      for (var i = 0; i < a.length; i++) { if (a[i] === '-n') n = clampI(parseInt(a[++i], 10), 0, 9999); else if (/^-\d+$/.test(a[i])) n = +a[i].slice(1); else rest.push(a[i]); }
      var ls = srcText(rest, cx, head ? 'head' : 'tail').replace(/\n$/, '').split('\n');
      return esc((head ? ls.slice(0, n) : ls.slice(-n)).join('\n'));
    }
    def('touch', 'files', 'touch <file>', 'Create an empty file.', function (a) { need(a, 1, 'touch <file>'); a.forEach(function (p) { if (!node(p)) writeFile(p, ''); }); return null; });
    def('mkdir', 'files', 'mkdir <folder>', 'Create a folder (in ~ or /tmp).', function (a) {
      need(a, 1, 'mkdir <folder>');
      a.forEach(function (p) {
        var q = norm(p); if (node(q)) fail('mkdir: ' + p + ': already exists');
        if (writable(q + '/x') !== 'user' && writable(q + '/x') !== 'tmp') fail('mkdir: ' + p + ': read-only location');
        overlay.dirs.push(q); saveOverlay();
      });
      refreshFS(); return null;
    });
    def('rm', 'files', 'rm [-r] <path…>', 'Delete files you made (and notes).', function (a) {
      var fa = flags(a); need(fa.a, 1, 'rm [-r] <path>');
      fa.a.forEach(function (p) { if (norm(p) === '/' || norm(p) === HOME) fail('rm: refusing to remove ' + p); removePath(p, fa.f.r || fa.f.R || fa.f.rf); });
      return null;
    });
    def('rmdir', 'files', 'rmdir <folder>', 'Delete an empty folder.', function (a) {
      need(a, 1, 'rmdir <folder>'); var n = node(a[0]);
      if (!n || n.type !== 'dir') fail('rmdir: ' + a[0] + ': not a folder');
      if (Object.keys(n.children).length) fail('rmdir: ' + a[0] + ': not empty');
      removePath(a[0], true); return null;
    });
    def('cp', 'files', 'cp <from> <to>', 'Copy a file.', function (a) {
      need(a, 2, 'cp <from> <to>'); var s = node(a[0]); if (!s || s.type !== 'file') fail('cp: ' + a[0] + ': no such file');
      var dst = node(a[1]) && node(a[1]).type === 'dir' ? norm(a[1]) + '/' + norm(a[0]).split('/').pop() : a[1];
      writeFile(dst, read(s)); return null;
    });
    def('mv', 'files', 'mv <from> <to>', 'Move or rename a file you made.', function (a) {
      need(a, 2, 'mv <from> <to>'); CMD.cp.fn(a); removePath(a[0], false); return null;
    });
    def('stat', 'files', 'stat <path>', 'Details about a file or folder.', function (a) {
      need(a, 1, 'stat <path>'); var n = node(a[0]); if (!n) fail('stat: ' + a[0] + ': no such file');
      return table([['path', norm(a[0])], ['type', n.type === 'dir' ? 'folder' : n.exec ? 'app launcher' : 'file'], ['size', n.type === 'dir' ? Object.keys(n.children).length + ' items' : read(n).length + ' bytes'], ['access', n.ro ? 'read-only (site data)' : n.note ? 'read/write (Quick Notes)' : 'read/write (this browser)']]);
    });
    def('find', 'files', 'find [path] -name <pattern>', 'Find files by name.', function (a) {
      var start = a[0] && a[0] !== '-name' ? a[0] : '.', pi = a.indexOf('-name'), pat = pi > -1 ? a[pi + 1] : '*';
      var re = new RegExp('^' + String(pat).replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$', 'i'), res = [];
      var n = node(start); if (!n) fail('find: ' + start + ': no such folder');
      (function walk(d, p) { Object.keys(d.children || {}).forEach(function (k) { var c = d.children[k], q = (p === '/' ? '' : p) + '/' + k; if (re.test(k)) res.push(q); if (c.type === 'dir') walk(c, q); }); })(n, norm(start));
      return res.length ? res.map(function (r) { return C.link(pretty(r), 'cat ' + r); }).join('\n') : C.dim('no matches');
    }, { noglob: true, x: ['find ~ -name "*.txt"', 'find / -name "*civic*"'] });
    def('grep', 'text', 'grep [-i] [-n] [-v] [-c] <pattern> [file…]', 'Search text in files or piped input.', function (a, cx) {
      var fa = flags(a); need(fa.a, 1, 'grep <pattern> [file]');
      var re; try { re = new RegExp(fa.a[0], fa.f.i ? 'i' : ''); } catch (e) { fail('grep: bad pattern'); }
      var sources = fa.a.length > 1 ? fa.a.slice(1).map(function (p) { var n = node(p); if (!n) fail('grep: ' + p + ': no such file'); if (n.type === 'dir') return null; return [p, read(n)]; }).filter(Boolean) : [[null, cx.stdin != null ? cx.stdin : fail('grep: needs a file or piped input')]];
      var hits = [], cnt = 0;
      sources.forEach(function (s) {
        s[1].split('\n').forEach(function (l, i) {
          if (re.test(l) !== !!fa.f.v && l !== '') { cnt++; if (!fa.f.c) hits.push((sources.length > 1 ? C.blue(s[0]) + C.dim(':') : '') + (fa.f.n ? C.dim((i + 1) + ':') : '') + (fa.f.v ? esc(l) : esc(l).replace(new RegExp('(' + fa.a[0].replace(/[&<>"']/g, '') + ')', fa.f.i ? 'gi' : 'g'), '<mark>$1</mark>'))); }
        });
      });
      if (fa.f.c) return String(cnt);
      if (!hits.length) fail('');
      return hits.join('\n');
    }, { noglob: true, x: ['help | grep -i calc', 'grep -n alternator ~/garage/civic.txt', 'cat ~/todo.txt | grep -v "\\[x\\]"'] });
    def('wc', 'text', 'wc [-l|-w|-c] [file]', 'Count lines, words and characters.', function (a, cx) {
      var fa = flags(a), t = srcText(fa.a, cx, 'wc'), l = t.replace(/\n$/, '').split('\n').length, w = (t.match(/\S+/g) || []).length, c = t.length;
      return fa.f.l ? String(l) : fa.f.w ? String(w) : fa.f.c ? String(c) : esc(lpad(l, 6) + lpad(w, 7) + lpad(c, 8) + (fa.a[0] ? ' ' + fa.a[0] : ''));
    });
    def('sort', 'text', 'sort [-r] [-n] [file]', 'Sort lines.', function (a, cx) {
      var fa = flags(a), ls = srcText(fa.a, cx, 'sort').replace(/\n$/, '').split('\n');
      ls.sort(fa.f.n ? function (x, y) { return parseFloat(x) - parseFloat(y); } : function (x, y) { return x.localeCompare(y); });
      if (fa.f.r) ls.reverse(); return esc(ls.join('\n'));
    });
    def('uniq', 'text', 'uniq [-c] [file]', 'Drop repeated adjacent lines.', function (a, cx) {
      var fa = flags(a), ls = srcText(fa.a, cx, 'uniq').replace(/\n$/, '').split('\n'), res = [];
      ls.forEach(function (l) { if (res.length && res[res.length - 1][0] === l) res[res.length - 1][1]++; else res.push([l, 1]); });
      return esc(res.map(function (r) { return fa.f.c ? lpad(r[1], 4) + ' ' + r[0] : r[0]; }).join('\n'));
    });
    def('rev', 'text', 'rev [file]', 'Reverse each line.', function (a, cx) { return esc(srcText(a, cx, 'rev').replace(/\n$/, '').split('\n').map(function (l) { return l.split('').reverse().join(''); }).join('\n')); });
    def('upper', 'text', 'upper [text]', 'UPPERCASE text or piped input.', function (a, cx) { return esc((a.length ? a.join(' ') : cx.stdin || '').toUpperCase()); });
    def('lower', 'text', 'lower [text]', 'lowercase text or piped input.', function (a, cx) { return esc((a.length ? a.join(' ') : cx.stdin || '').toLowerCase()); });
    def('nl', 'text', 'nl [file]', 'Number lines.', function (a, cx) { return srcText(a, cx, 'nl').replace(/\n$/, '').split('\n').map(function (l, i) { return C.dim(lpad(i + 1, 4) + '  ') + esc(l); }).join('\n'); });
    def('tee', 'text', 'tee <file>', 'Save piped text to a file and pass it on.', function (a, cx) { need(a, 1, 'tee <file>'); var t = cx.stdin || ''; writeFile(a[0], t); return esc(t); });
    def('edit', 'files', 'edit <file>', 'Edit a file in the built-in editor (also: nano).', function (a) { need(a, 1, 'edit <file>'); return editor(a[0]); }, { x: ['edit ~/shopping.txt', 'nano ~/notes/ideas.txt'] });
    CMD.nano = CMD.edit; CMD.vi = CMD.edit; CMD.vim = CMD.edit;

    /* built-in editor: covers the terminal, Ctrl+S saves, Esc quits */
    function editor(path) {
      var p = norm(path), n = node(p), w = writable(p);
      if (n && n.type === 'dir') fail('edit: ' + path + ': is a folder');
      var ed = document.createElement('div');
      ed.className = 'term-ed';
      ed.innerHTML = '<header><b>' + esc(pretty(p)) + '</b><span>' + (w ? 'Ctrl+S save · Esc close' : 'read-only · Esc close') + '</span></header><textarea spellcheck="false" aria-label="Edit ' + esc(pretty(p)) + '"' + (w ? '' : ' readonly') + '></textarea><footer data-st>' + (n ? read(n).length + ' bytes' : 'new file') + '</footer>';
      term.appendChild(ed);
      var ta = ed.querySelector('textarea'), st = ed.querySelector('[data-st]'), dirty = false;
      ta.value = n ? read(n) : '';
      ta.focus();
      return new Promise(function (resolve) {
        function close(saved) { ed.remove(); input.focus(); resolve(saved ? C.ok('saved ' + pretty(p)) : C.dim('closed ' + pretty(p) + (dirty ? ' (unsaved changes dropped)' : ''))); }
        ta.addEventListener('input', function () { dirty = true; st.textContent = ta.value.length + ' bytes · modified'; });
        ta.addEventListener('keydown', function (e) {
          if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); if (!w) { st.textContent = 'read-only'; return; } try { writeFile(p, ta.value); dirty = false; close(true); } catch (x) { st.textContent = x.message; } }
          else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(false); }
          else if (e.key === 'Tab') { e.preventDefault(); var s = ta.selectionStart; ta.value = ta.value.slice(0, s) + '  ' + ta.value.slice(ta.selectionEnd); ta.selectionStart = ta.selectionEnd = s + 2; }
        });
      });
    }

    /* ============================================================ PRODUCTIVITY */
    def('todo', 'productivity', 'todo [add <text> | done <n> | undo <n> | rm <n> | clear]', 'Your task list (shared with the Tasks widget).', function (a) {
      var t = api.tasks(), sub = a[0];
      if (sub === 'add') { need(a, 2, 'todo add <text>'); t.push({ id: Date.now().toString(36), text: clean(a.slice(1).join(' '), 80), done: false }); api.setTasks(t); return C.ok('added: ' + a.slice(1).join(' ')); }
      if (/^(done|undo|rm)$/.test(sub)) {
        var i = parseInt(a[1], 10) - 1; if (!t[i]) fail('todo: no task #' + a[1]);
        if (sub === 'rm') { var gone = t.splice(i, 1)[0]; api.setTasks(t); return C.warn('removed: ' + gone.text); }
        t[i].done = sub === 'done'; api.setTasks(t);
        if (t.filter(function (x) { return x.done; }).length >= 3) api.award('checklist');
        return C.ok((sub === 'done' ? '✓ ' : '○ ') + t[i].text);
      }
      if (sub === 'clear') { api.setTasks(t.filter(function (x) { return !x.done; })); return C.ok('cleared finished tasks'); }
      if (!t.length) return C.dim('no tasks. try: todo add buy alternator');
      return t.map(function (x, i) { return C.dim(lpad(i + 1, 2) + '. ') + (x.done ? C.ok('[x] ') + C.dim(x.text) : '[ ] ' + esc(x.text)) + ' ' + (x.done ? '' : C.link('done', 'todo done ' + (i + 1))); }).join('\n') + '\n' + C.dim(t.filter(function (x) { return !x.done; }).length + ' open');
    }, { noglob: true, x: ['todo', 'todo add order the Civic alternator', 'todo done 1'] });
    def('note', 'productivity', 'note [text] | note list | note cat <n> | note rm <n>', 'Quick notes (shared with the Notes app).', function (a) {
      var ns = api.notes();
      if (!a.length || a[0] === 'list') return ns.length ? ns.map(function (n, i) { return C.dim(lpad(i + 1, 2) + '. ') + C.link(n.title, 'note cat ' + (i + 1)) + C.dim('  ' + new Date(n.t).toLocaleDateString('en-CA')); }).join('\n') : C.dim('no notes');
      if (a[0] === 'cat' || a[0] === 'rm') {
        var n = ns[parseInt(a[1], 10) - 1]; if (!n) fail('note: no note #' + a[1]);
        if (a[0] === 'rm') { api.setNotes(ns.filter(function (x) { return x !== n; })); return C.warn('deleted ' + n.title); }
        return C.b(n.title) + '\n' + esc(n.body);
      }
      var text = clean(a.join(' '), 500); ns.unshift({ id: Date.now().toString(36), title: text.slice(0, 40), body: text, t: Date.now() }); api.setNotes(ns); api.award('scribe');
      return C.ok('note saved');
    }, { noglob: true });
    def('agenda', 'productivity', 'agenda [days]', 'Upcoming events, countdowns and open tasks.', function (a) {
      var days = clampI(parseInt(a[0], 10) || 14, 1, 365), today = fmtDate(new Date()), lim = fmtDate(new Date(Date.now() + days * 864e5));
      var ev = api.events().filter(function (e) { return e.date >= today && e.date <= lim; });
      var cd = api.counts().filter(function (c) { return c.ms > Date.now(); }).slice(0, 3);
      var t = api.tasks().filter(function (x) { return !x.done; });
      var inc = ebankIncomeIn(days);
      return C.b('AGENDA') + C.dim(' · next ' + days + ' days') + '\n\n' + C.acc('events') + '\n' + (ev.length ? ev.map(function (e) { return '  ' + C.dim(e.date) + '  ' + esc(e.title); }).join('\n') : C.dim('  none')) +
        '\n' + C.acc('countdowns') + '\n' + (cd.length ? cd.map(function (c) { return '  ' + esc(c.title) + C.dim(' · ' + dhm(c.ms - Date.now())); }).join('\n') : C.dim('  none')) +
        (inc.length ? '\n' + C.acc('money in') + '\n' + inc.map(function (x) { return '  ' + C.dim(x.date) + '  ' + esc(x.label) + '  ' + C.ok(money(x.amount)); }).join('\n') : '') +
        '\n' + C.acc('tasks') + '\n' + (t.length ? t.map(function (x) { return '  [ ] ' + esc(x.text); }).join('\n') : C.dim('  all clear'));
    });
    function dhm(ms) { var d = Math.floor(ms / 864e5), h = Math.floor(ms / 36e5) % 24, m = Math.floor(ms / 6e4) % 60; return (d ? d + 'd ' : '') + h + 'h ' + m + 'm'; }
    def('event', 'productivity', 'event add <YYYY-MM-DD> <title> | event list', 'Planner events.', function (a) {
      if (a[0] === 'add') {
        need(a, 3, 'event add <YYYY-MM-DD> <title>'); if (!/^\d{4}-\d{2}-\d{2}$/.test(a[1]) || isNaN(new Date(a[1]))) fail('event: date must be YYYY-MM-DD');
        api.addEvent({ id: Date.now().toString(36), date: a[1], title: clean(a.slice(2).join(' '), 60), type: 'event' }); api.award('planner'); return C.ok('added to the planner on ' + a[1]);
      }
      return api.events().filter(function (e) { return e.date >= fmtDate(new Date()); }).slice(0, 15).map(function (e) { return C.dim(e.date) + '  ' + esc(e.title) + (e.example ? C.dim(' (example)') : ''); }).join('\n') || C.dim('no upcoming events');
    }, { noglob: true });
    def('countdown', 'productivity', 'countdown [add <YYYY-MM-DD> <title>]', 'List or add countdowns.', function (a) {
      if (a[0] === 'add') {
        need(a, 3, 'countdown add <YYYY-MM-DD> <title>'); var d = new Date(a[1] + 'T09:00');
        if (!/^\d{4}-\d{2}-\d{2}$/.test(a[1]) || isNaN(d) || d < new Date()) fail('countdown: give a future date as YYYY-MM-DD');
        api.addCountdown(a.slice(2).join(' '), a[1] + 'T09:00'); return C.ok('countdown added');
      }
      var cs = api.counts().filter(function (c) { return c.ms > Date.now(); });
      return cs.length ? cs.map(function (c) { return pad(c.title, 28) + C.acc(dhm(c.ms - Date.now())); }).join('\n') : C.dim('none. try: countdown add 2027-01-01 New Year');
    }, { noglob: true });
    def('timer', 'productivity', 'timer <minutes> [label]', 'A countdown timer in the terminal (Ctrl+C to stop).', function (a, cx) {
      var m = num(a[0], 'minutes'); if (m <= 0 || m > 600) fail('timer: 0–600 minutes');
      var label = a.slice(1).join(' ') || 'Timer', end = Date.now() + m * 6e4, el = cx.live; if (el) el.dataset.live = '1';
      return longRun(function (done) {
        var t = setInterval(function () {
          var left = Math.max(0, end - Date.now()), s = Math.ceil(left / 1000);
          if (el) { var n = Math.round((1 - left / (m * 6e4)) * 30); el.innerHTML = esc(label) + '  ' + C.acc(lpad(Math.floor(s / 60), 2) + ':' + String(s % 60).padStart(2, '0')) + '  [' + C.acc('#'.repeat(n)) + ' '.repeat(30 - n) + ']'; }
          if (left <= 0) { clearInterval(t); api.notify(label, 'Time is up.', 'focus'); if (el) el.innerHTML += '  ' + C.ok('done'); done(); }
        }, 250);
        return function () { clearInterval(t); };
      }).then(function () { return null; });
    }, { x: ['timer 25 study', 'timer 0.5'] });
    def('stopwatch', 'productivity', 'stopwatch', 'Count up until Ctrl+C.', function (a, cx) {
      var t0 = Date.now(), el = cx.live; if (el) el.dataset.live = '1';
      return longRun(function () { var t = setInterval(function () { var ms = Date.now() - t0; if (el) el.innerHTML = C.acc(String(Math.floor(ms / 6e4)).padStart(2, '0') + ':' + String(Math.floor(ms / 1000) % 60).padStart(2, '0') + '.' + String(Math.floor(ms / 10) % 100).padStart(2, '0')) + C.dim('  Ctrl+C to stop'); }, 50); return function () { clearInterval(t); }; });
    });
    def('remind', 'productivity', 'remind <minutes> <text>', 'Send a notification later (while KSAN stays open).', function (a) {
      need(a, 2, 'remind <minutes> <text>'); var m = num(a[0], 'minutes'); if (m <= 0 || m > 1440) fail('remind: 1–1440 minutes');
      var txt = clean(a.slice(1).join(' '), 120); setTimeout(function () { api.notify('Reminder', txt, 'bell'); }, m * 6e4);
      return C.ok('reminder set for ' + new Date(Date.now() + m * 6e4).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }));
    }, { noglob: true });
    def('focus', 'productivity', 'focus', 'Open the Focus timer.', function () { api.openApp('focus'); return null; });
    def('priority', 'productivity', 'priority', 'Your current top priority (ksan-config.js).', function () {
      var CF = api.cfg() || {}, P = CF.priority; if (!P) return C.dim('no priority set in ksan-config.js');
      return C.acc('▲ TOP PRIORITY') + C.dim(' · ' + (P.category || '') + (P.level ? ' · ' + P.level : '')) + '\n' + C.b(P.title) + '\n' + esc(P.detail || '') + ((CF.next || []).length ? '\n\n' + C.dim('after that') + '\n' + CF.next.map(function (t, i) { return C.dim((i + 1) + '. ') + esc(t); }).join('\n') : '');
    });
    def('goals', 'productivity', 'goals', 'Career milestones.', function () {
      return (D.milestones || []).map(function (m) { return (m.state === 'done' ? C.ok('[x]') : m.state === 'progress' ? C.warn('[~]') : C.dim('[ ]')) + ' ' + esc(m.title) + C.dim('  ' + (m.note || '')); }).join('\n');
    });
    def('ach', 'productivity', 'ach', 'Achievements unlocked in this browser.', function () {
      var g = api.got();
      return api.ACH.map(function (x) { return (g[x[0]] ? C.ok('★ ') + esc(x[1]) : C.dim('☆ ' + x[1])) + C.dim('  ' + x[2]); }).join('\n') + '\n' + C.dim(Object.keys(g).length + '/' + api.ACH.length + ' unlocked');
    });

    /* ============================================================ DATA */
    def('projects', 'data', 'projects', 'All projects with progress.', function () {
      return (D.projects || []).map(function (p) { var pc = api.phasePct(p), n = Math.round(pc / 5); return C.dim(p.code) + '  ' + C.link(pad(p.name, 24), 'project ' + p.id) + '[' + C.acc('■'.repeat(n)) + C.dim('·'.repeat(20 - n)) + '] ' + lpad(pc, 3) + '%  ' + (p.status === 'done' ? C.ok(p.status) : p.status === 'active' ? C.acc(p.status) : C.warn(p.status)); }).join('\n');
    });
    def('project', 'data', 'project <id>', 'One project in detail (opens its window with -o).', function (a) {
      var fa = flags(a); need(fa.a, 1, 'project <id>');
      var p = (D.projects || []).filter(function (x) { return x.id === fa.a[0] || x.code.toLowerCase() === fa.a[0].toLowerCase(); })[0];
      if (!p) fail('project: unknown id. ids: ' + (D.projects || []).map(function (x) { return x.id; }).join(', '));
      if (fa.f.o) { api.projectWindow(p); return null; }
      return esc(read(node(HOME + '/projects/' + p.id + '.md'))).replace(/^# (.*)$/m, '<b>$1</b>') + '\n' + C.link('open window', 'project -o ' + p.id) + '  ' + C.link('open page', 'open ' + p.page);
    });
    def('garage', 'data', 'garage [status|targets|<id>]', 'Vehicle status from garage-data.js.', function (a) {
      var G = api.garage() || [];
      if (a[0] && a[0] !== 'status' && a[0] !== 'targets') { var c = G.filter(function (x) { return x.id === a[0]; })[0]; if (!c) fail('garage: ids are ' + G.map(function (x) { return x.id; }).join(', ')); return esc(read(node(HOME + '/garage/' + c.id + '.txt'))); }
      var own = G.filter(function (c) { return c.category === 'owned'; }), tg = G.filter(function (c) { return c.category === 'target'; });
      var s = a[0] === 'targets' ? '' : own.map(function (c) { return (c.status === 'operational' ? C.ok('[ OK ]') : C.err('[DOWN]')) + ' ' + C.link(pad(c.year + ' ' + c.make + ' ' + c.model, 26), 'garage ' + c.id) + (c.status !== 'operational' ? C.dim('@ ' + (c.location || 'location not set') + ' · ') + C.warn((c.needs || []).filter(function (n) { return !n.done; }).map(function (n) { return n.item; }).join(', ')) : C.dim('daily driver')); }).join('\n');
      var t = tg.map(function (c) { return C.dim('[LOCK]') + ' ' + pad(c.make + ' ' + c.model + ' ' + c.trim.split(' · ')[0], 26) + C.dim((c.interior || '') + ' · ' + (c.timeline || '')); }).join('\n');
      return (s ? C.acc('OWNED') + '\n' + s + '\n\n' : '') + C.acc('TARGETS') + '\n' + t;
    });
    CMD.car = CMD.garage;
    def('stats', 'data', 'stats', 'Usage stats for this browser.', function () {
      var st = api.stats(), apps = Object.keys(st.apps || {}).sort(function (x, y) { return st.apps[y] - st.apps[x]; }).slice(0, 8);
      return table([['commands run', String(st.cmds || 0)], ['notes', String(api.notes().length)], ['tasks', api.tasks().length + ' (' + api.tasks().filter(function (t) { return t.done; }).length + ' done)'], ['achievements', Object.keys(api.got()).length + '/' + api.ACH.length]]) + '\n\n' + C.dim('most opened') + '\n' + apps.map(function (k) { return pad(k, 12) + C.acc('▇'.repeat(Math.min(30, st.apps[k]))) + ' ' + st.apps[k]; }).join('\n');
    });
    def('weather', 'data', 'weather [refresh]', 'Current weather (set a location in Settings).', function (a) {
      if (a[0] === 'refresh') api.fetchWeather(true);
      var S = api.S, d = api.wx().data; if (!S.weather) return C.warn('no location set: ') + C.link('open settings', 'settings open');
      if (!d) return C.dim('no data yet; try again in a moment');
      var W = api.WMO[d.cur.weather_code] || ['—'], u = d.units === 'imperial' ? '°F' : '°C';
      return C.b(S.weather.name) + '\n' + C.acc(Math.round(d.cur.temperature_2m) + u) + '  ' + esc(W[0]) + C.dim('  feels ' + Math.round(d.cur.apparent_temperature) + '° · wind ' + Math.round(d.cur.wind_speed_10m)) + '\n' +
        d.daily.time.slice(1, 4).map(function (t, i) { return C.dim(new Date(t + 'T12:00').toLocaleDateString('en-CA', { weekday: 'short' })) + ' ' + Math.round(d.daily.temperature_2m_max[i + 1]) + '°/' + Math.round(d.daily.temperature_2m_min[i + 1]) + '° ' + esc((api.WMO[d.daily.weather_code[i + 1]] || ['—'])[0]); }).join('   ');
    });

    /* ============================================================ ENGINEERING */
    /* safe expression parser: + - * / ^ % ( ) and sqrt sin cos tan asin acos atan log ln abs round floor ceil, pi e */
    function evalExpr(src, vars) {
      var s = String(src).replace(/\s+/g, ''), i = 0;
      var FN = { sqrt: Math.sqrt, sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan, log: Math.log10, ln: Math.log, abs: Math.abs, round: Math.round, floor: Math.floor, ceil: Math.ceil, exp: Math.exp };
      function peek() { return s[i]; }
      function expr() { var v = term2(); while (peek() === '+' || peek() === '-') { var o = s[i++], r = term2(); v = o === '+' ? v + r : v - r; } return v; }
      function term2() { var v = power(); while (peek() === '*' || peek() === '/' || peek() === '%') { var o = s[i++], r = power(); v = o === '*' ? v * r : o === '/' ? v / r : v % r; } return v; }
      function power() { var b = unary(); if (peek() === '^') { i++; return Math.pow(b, power()); } return b; }
      function unary() { if (peek() === '-') { i++; return -unary(); } if (peek() === '+') { i++; return unary(); } return atom(); }
      function atom() {
        if (peek() === '(') { i++; var v = expr(); if (s[i++] !== ')') fail('calc: missing )'); return v; }
        var m = s.slice(i).match(/^(\d+\.?\d*(?:e[+-]?\d+)?|\.\d+)([kKmMuµn]?)(?![a-z])/);
        if (m) { i += m[0].length; return parseFloat(m[1]) * ({ k: 1e3, K: 1e3, M: 1e6, m: 1e-3, u: 1e-6, 'µ': 1e-6, n: 1e-9 }[m[2]] || 1); }
        var w = s.slice(i).match(/^[a-zA-Z_]\w*/);
        if (w) {
          i += w[0].length; var k = w[0];
          if (FN[k.toLowerCase()]) { if (s[i++] !== '(') fail('calc: ' + k + ' needs ( )'); var x = expr(); if (s[i++] !== ')') fail('calc: missing )'); return FN[k.toLowerCase()](x); }
          if (k === 'pi') return Math.PI; if (k === 'e') return Math.E;
          if (vars && k in vars) return vars[k];
          fail('calc: unknown name ' + k);
        }
        fail('calc: unexpected ' + (peek() || 'end of input'));
      }
      var r = expr(); if (i < s.length) fail('calc: unexpected ' + s[i]); return r;
    }
    function nice(v) { if (!isFinite(v)) return String(v); var a = Math.abs(v); return (a !== 0 && (a < 1e-4 || a >= 1e9) ? v.toExponential(4) : +v.toPrecision(10)).toString(); }
    function si(v, unit) { var a = Math.abs(v), P = [[1e9, 'G'], [1e6, 'M'], [1e3, 'k'], [1, ''], [1e-3, 'm'], [1e-6, 'µ'], [1e-9, 'n']]; for (var k = 0; k < P.length; k++) if (a >= P[k][0] || k === P.length - 1) return +(v / P[k][0]).toPrecision(4) + ' ' + P[k][1] + unit; }
    var lastAns = 0;
    def('calc', 'engineering', 'calc <expression>', 'Calculator. Supports k/M/m/u suffixes, functions, ans.', function (a, cx) {
      var ex = a.join(' ') || (cx.stdin || '').trim(); need([ex].filter(Boolean), 1, 'calc <expression>');
      lastAns = evalExpr(ex, { ans: lastAns }); return C.dim(esc(ex) + ' =') + ' ' + C.acc(nice(lastAns));
    }, { noglob: true, x: ['calc 2^10', 'calc 12/4.7k', 'calc sqrt(3^2+4^2)', 'calc ans*2'] });
    CMD['='] = CMD.calc;
    def('ohm', 'engineering', 'ohm V=<v> I=<a> R=<Ω> P=<w>  (any two)', "Ohm's law and power solver.", function (a) {
      var v = {}; a.forEach(function (x) { var m = x.match(/^([VIRPvirp])=(.+)$/); if (m) v[m[1].toUpperCase()] = evalExpr(m[2]); });
      var V = v.V, I = v.I, R = v.R, P = v.P;
      if (V != null && I != null) { R = V / I; P = V * I; } else if (V != null && R != null) { I = V / R; P = V * I; } else if (I != null && R != null) { V = I * R; P = V * I; }
      else if (P != null && V != null) { I = P / V; R = V / I; } else if (P != null && I != null) { V = P / I; R = V / I; } else if (P != null && R != null) { I = Math.sqrt(P / R); V = I * R; }
      else fail('usage: ohm V=12 R=470  (give any two of V, I, R, P)');
      return table([['V', si(V, 'V')], ['I', si(I, 'A')], ['R', si(R, 'Ω')], ['P', si(P, 'W')]]);
    }, { x: ['ohm V=12 R=470', 'ohm V=3.3 I=20m', 'ohm P=0.25 R=1k'] });
    def('divider', 'engineering', 'divider <Vin> <R1> <R2>', 'Voltage divider output.', function (a) {
      need(a, 3, 'divider <Vin> <R1> <R2>'); var vin = evalExpr(a[0]), r1 = evalExpr(a[1]), r2 = evalExpr(a[2]);
      if (!(r1 > 0 && r2 > 0)) fail('divider: resistors must be positive');
      return 'Vout = ' + C.acc(si(vin * r2 / (r1 + r2), 'V')) + C.dim('  · ' + si(vin / (r1 + r2), 'A') + ' through the pair');
    }, { x: ['divider 5 10k 20k'] });
    def('led', 'engineering', 'led <Vsupply> <Vf> <mA>', 'Series resistor for an LED.', function (a) {
      need(a, 3, 'led <Vsupply> <Vf> <mA>'); var vs = num(a[0]), vf = num(a[1]), i = num(a[2]) / 1000; if (!(vs > vf && i > 0)) fail('led: supply must exceed Vf, current > 0');
      var r = (vs - vf) / i, E12 = [10, 12, 15, 18, 22, 27, 33, 39, 47, 56, 68, 82], m = Math.pow(10, Math.floor(Math.log10(r))), std = null;
      for (var k = 0; k < E12.length && !std; k++) if (E12[k] * m / 10 >= r) std = E12[k] * m / 10;
      std = std || 10 * m;
      return 'R = ' + C.acc(si(r, 'Ω')) + C.dim(' → use ') + C.b(si(std, 'Ω')) + C.dim(' (E12) · ' + si((vs - vf) * i, 'W') + ' in the resistor');
    }, { x: ['led 3.3 2.0 10', 'led 5 2.1 20'] });
    var RC = ['black', 'brown', 'red', 'orange', 'yellow', 'green', 'blue', 'violet', 'grey', 'white'], RCH = ['#1b1b1b', '#7a4a21', '#d23b2f', '#ef7d22', '#f2cf1d', '#2f9e55', '#2f6fed', '#7a5cf0', '#8a8a8a', '#f4f4f4'];
    def('resistor', 'engineering', 'resistor <value> | resistor <band1> <band2> <multiplier> [tolerance]', 'Resistor colour code, both directions.', function (a) {
      need(a, 1, 'resistor 4.7k  or  resistor yellow violet red gold');
      var sw = function (c) { var i = RC.indexOf(c); return i > -1 ? '<span style="color:' + RCH[i] + '">█</span>' : c === 'gold' ? '<span style="color:#c9a43a">█</span>' : c === 'silver' ? '<span style="color:#b9bcc2">█</span>' : '█'; };
      if (RC.indexOf(a[0]) > -1 || a.length >= 3) {
        var d1 = RC.indexOf(a[0]), d2 = RC.indexOf(a[1]), mul = a[2] === 'gold' ? .1 : a[2] === 'silver' ? .01 : Math.pow(10, RC.indexOf(a[2]));
        if (d1 < 0 || d2 < 0 || (RC.indexOf(a[2]) < 0 && a[2] !== 'gold' && a[2] !== 'silver')) fail('resistor: colours are ' + RC.join(', ') + ', gold, silver');
        var tol = { brown: '±1%', red: '±2%', green: '±0.5%', blue: '±0.25%', violet: '±0.1%', gold: '±5%', silver: '±10%' }[a[3]] || (a[3] ? '?' : '±20%');
        return a.slice(0, 4).map(sw).join(' ') + '  ' + C.acc(si((d1 * 10 + d2) * mul, 'Ω')) + ' ' + C.dim(tol);
      }
      var v = evalExpr(a[0]); if (!(v >= 1)) fail('resistor: value must be at least 1 Ω');
      var e = Math.floor(Math.log10(v)) - 1, digits = Math.round(v / Math.pow(10, e));
      if (digits >= 100) { digits = Math.round(digits / 10); e++; }
      var bands = [RC[Math.floor(digits / 10)], RC[digits % 10], RC[e] || (e === -1 ? 'gold' : 'silver'), 'gold'];
      return bands.map(sw).join(' ') + '  ' + esc(bands.join(' · ')) + C.dim('  = ' + si(digits * Math.pow(10, e), 'Ω') + ' ±5%');
    }, { x: ['resistor 4.7k', 'resistor 220', 'resistor yellow violet red gold'] });
    def('base', 'engineering', 'base <number> (0x.. 0b.. 0o.. or decimal)', 'Convert between bin, oct, dec and hex.', function (a) {
      need(a, 1, 'base <number>'); var s = a[0].toLowerCase(), v = /^0x/.test(s) ? parseInt(s.slice(2), 16) : /^0b/.test(s) ? parseInt(s.slice(2), 2) : /^0o/.test(s) ? parseInt(s.slice(2), 8) : parseInt(s, 10);
      if (!isFinite(v)) fail('base: not a number');
      var b = (v >>> 0).toString(2);
      return table([['dec', String(v)], ['hex', '0x' + v.toString(16).toUpperCase()], ['oct', '0o' + v.toString(8)], ['bin', '0b' + b.replace(/\B(?=(\d{4})+(?!\d))/g, '_')], ['ascii', v >= 32 && v < 127 ? String.fromCharCode(v) : '—']]);
    }, { x: ['base 255', 'base 0xFF', 'base 0b1011'] });
    /* boolean truth tables: AND & · *, OR | +, XOR ^, NOT ! ~ ' ; shown with overbars */
    function boolParse(src) {
      var s = src.replace(/\s+/g, ''), i = 0, vars = [];
      function orE() { var l = xorE(); while (s[i] === '|' || s[i] === '+') { i++; var r = xorE(), L = l; l = function (e) { return L(e) || r(e); }; } return l; }
      function xorE() { var l = andE(); while (s[i] === '^') { i++; var r = andE(), L = l; l = function (e) { return L(e) !== r(e); }; } return l; }
      function andE() { var l = notE(); while (s[i] === '&' || s[i] === '·' || s[i] === '*' || (s[i] && /[A-Za-z(!~]/.test(s[i]))) { if (/[&·*]/.test(s[i])) i++; var r = notE(), L = l; l = function (e) { return L(e) && r(e); }; } return l; }
      function notE() { if (s[i] === '!' || s[i] === '~') { i++; var x = notE(); return post(function (e) { return !x(e); }); } return post(prim()); }
      function post(f) { while (s[i] === "'") { i++; var g = f; f = function (e) { return !g(e); }; } return f; }
      function prim() {
        if (s[i] === '(') { i++; var v = orE(); if (s[i++] !== ')') fail('truth: missing )'); return v; }
        if (s[i] === '0' || s[i] === '1') { var c = s[i++] === '1'; return function () { return c; }; }
        var m = s.slice(i).match(/^[A-Za-z]/); if (!m) fail('truth: unexpected ' + (s[i] || 'end'));
        i++; var n = m[0].toUpperCase(); if (vars.indexOf(n) < 0) vars.push(n); return function (e) { return e[n]; };
      }
      var f = orE(); if (i < s.length) fail('truth: unexpected ' + s[i]);
      return { f: f, vars: vars.sort() };
    }
    function overbar(src) { return esc(src.toUpperCase()).replace(/[!~]([A-Z])/g, '<span class="ov">$1</span>').replace(/([A-Z])'/g, '<span class="ov">$1</span>').replace(/&amp;|\*/g, '·').replace(/\|/g, '+'); }
    def('truth', 'engineering', 'truth "<expression>"', 'Truth table. AND: & · or adjacent, OR: | +, XOR: ^, NOT: ! ~ or trailing \'.', function (a) {
      need(a, 1, 'truth "S & !N"'); var src = a.join(' '), p = boolParse(src);
      if (p.vars.length > 6) fail('truth: up to 6 variables');
      var rows = [], n = p.vars.length, ones = 0;
      for (var k = 0; k < (1 << n); k++) {
        var e = {}; p.vars.forEach(function (v, j) { e[v] = !!(k & (1 << (n - 1 - j))); });
        var r = p.f(e); if (r) ones++;
        rows.push(p.vars.map(function (v) { return e[v] ? '1' : '0'; }).join('   ') + '   │ ' + (r ? C.ok('1') : C.dim('0')));
      }
      return C.dim(p.vars.join('   ') + '   │ ') + C.b('') + '<b>' + overbar(src) + '</b>\n' + C.dim('─'.repeat(n * 4) + '──┼──') + '\n' + rows.join('\n') + '\n' + C.dim(ones + ' of ' + rows.length + ' rows true');
    }, { noglob: true, x: ['truth "S & !N"', "truth \"A'B + AB'\"", 'truth "(A|B)^C"'] });
    def('hash', 'engineering', 'hash <text>', 'SHA-256 of text (or piped input).', function (a, cx) {
      var t = a.length ? a.join(' ') : (cx.stdin || ''); if (!window.ksanSha256) fail('hash: unavailable');
      return window.ksanSha256(t).then(function (h) { return C.acc(h); });
    }, { noglob: true });
    def('uuid', 'engineering', 'uuid', 'Generate a random UUID.', function () { return crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) { var r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); }); });
    def('random', 'engineering', 'random [min] [max]', 'Random integer (default 1–100).', function (a) { var lo = a[0] ? num(a[0]) : 1, hi2 = a[1] ? num(a[1]) : 100; return String(Math.floor(lo + Math.random() * (hi2 - lo + 1))); });
    def('gpio', 'engineering', 'gpio', 'Pin map for the gear project (from the build log).', function () {
      return table([['GPIO4', 'gear selector (SPDT)'], ['GPIO5', 'position switch A'], ['GPIO14', 'position switch B'], ['GPIO13', 'servo 1 signal'], ['GPIO19', 'servo 2 signal'], ['GPIO25', 'green LED'], ['GPIO26', 'blue LED'], ['GPIO27', 'yellow LED'], ['GPIO32', 'red LED'], ['GPIO33', 'buzzer']], ['PIN', 'M.A.J.I.N CB']);
    });
    def('radar', 'engineering', 'radar [sweep]', 'Open the Radar app, or draw a quick ASCII sweep.', function (a, cx) {
      if (a[0] !== 'sweep') { api.openApp('radar'); return C.ok('launching radar'); }
      var el = cx.live; if (!el) fail('radar: needs a terminal'); el.dataset.live = '1';
      var W2 = 41, H = 20, ang = 0, dir = 1, blips = [[35, 14], [80, 7], [120, 16], [150, 10]];
      return longRun(function (done) {
        var t = setInterval(function () {
          var g = []; for (var y = 0; y <= H; y++) { g.push(new Array(W2 * 2 + 1).join(' ').split('')); }
          for (var r = 0; r <= H; r += 5) for (var d = 0; d <= 180; d += 3) { var x = Math.round(W2 + Math.cos(d * Math.PI / 180) * r * 2), yy = H - Math.round(Math.sin(d * Math.PI / 180) * r); if (g[yy] && g[yy][x] === ' ') g[yy][x] = '·'; }
          for (r = 0; r <= H; r++) { var x2 = Math.round(W2 + Math.cos(ang * Math.PI / 180) * r * 2), y2 = H - Math.round(Math.sin(ang * Math.PI / 180) * r); if (g[y2]) g[y2][x2] = '\u0002'; }
          blips.forEach(function (b) { if (Math.abs(b[0] - ang) < 25) { var xb = Math.round(W2 + Math.cos(b[0] * Math.PI / 180) * b[1] * 2), yb = H - Math.round(Math.sin(b[0] * Math.PI / 180) * b[1]); if (g[yb]) g[yb][xb] = '\u0003'; } });
          el.innerHTML = g.map(function (rw) { return esc(rw.join('')).replace(/\u0002/g, '<span class="c-acc">*</span>').replace(/\u0003/g, '<span class="c-ok">●</span>'); }).join('\n') + '\n' + C.dim('angle ' + lpad(ang, 3) + '° · Ctrl+C to stop');
          ang += 6 * dir; if (ang >= 180 || ang <= 0) dir = -dir;
        }, 60);
        return function () { clearInterval(t); };
      });
    });

    /* ============================================================ AVIATION */
    var PH = api.PHON, NUMS = ['Zero', 'One', 'Two', 'Tree', 'Four', 'Fife', 'Six', 'Seven', 'Eight', 'Niner'];
    def('spell', 'aviation', 'spell <text>', 'Spell out in the ICAO phonetic alphabet.', function (a, cx) {
      var t = (a.join(' ') || cx.stdin || '').toUpperCase();
      return esc(t.split('').map(function (c) { return c >= 'A' && c <= 'Z' ? PH[c.charCodeAt(0) - 65] : c >= '0' && c <= '9' ? NUMS[+c] : c === ' ' ? '/' : c === '-' ? 'dash' : c === '.' ? 'decimal' : ''; }).filter(Boolean).join(' '));
    }, { noglob: true, x: ['spell C-GKSN', 'spell 121.5'] });
    CMD.phonetic = CMD.spell;
    var WX = { RA: 'rain', SN: 'snow', DZ: 'drizzle', FG: 'fog', BR: 'mist', HZ: 'haze', TS: 'thunderstorm', SH: 'showers', FZ: 'freezing', GR: 'hail', GS: 'small hail', PL: 'ice pellets', SG: 'snow grains', IC: 'ice crystals', BL: 'blowing', DR: 'drifting', MI: 'shallow', BC: 'patches', PR: 'partial', FU: 'smoke', DU: 'dust', SA: 'sand', VC: 'in the vicinity', UP: 'unknown precip', SQ: 'squalls', FC: 'funnel cloud' };
    var CLD = { FEW: 'few', SCT: 'scattered', BKN: 'broken', OVC: 'overcast', VV: 'vertical visibility' };
    def('metar', 'aviation', 'metar <METAR text>', 'Decode a METAR weather report.', function (a, cx) {
      var raw = (a.join(' ') || cx.stdin || '').toUpperCase().replace(/=$/, '').trim(); need([raw].filter(Boolean), 1, 'metar CYYC 062300Z 27015G25KT 15SM FEW040 M05/M12 A2992');
      var toks = raw.split(/\s+/), out2 = [], i = 0;
      if (/^(METAR|SPECI)$/.test(toks[0])) out2.push(['type', toks[i++]]);
      if (/^[A-Z]{4}$/.test(toks[i])) out2.push(['station', toks[i++]]);
      var tm = (toks[i] || '').match(/^(\d{2})(\d{2})(\d{2})Z$/); if (tm) { out2.push(['time', 'day ' + tm[1] + ', ' + tm[2] + ':' + tm[3] + ' UTC']); i++; }
      if (toks[i] === 'AUTO' || toks[i] === 'COR') out2.push(['report', toks[i++] === 'AUTO' ? 'automated' : 'corrected']);
      for (; i < toks.length; i++) {
        var t = toks[i], m;
        if (t === 'RMK') { out2.push(['remarks', toks.slice(i + 1).join(' ')]); break; }
        if ((m = t.match(/^(\d{3}|VRB)(\d{2,3})(?:G(\d{2,3}))?(KT|MPS)$/))) { out2.push(['wind', (m[1] === 'VRB' ? 'variable' : m[1] + '°') + ' at ' + +m[2] + ' ' + (m[4] === 'KT' ? 'kt' : 'm/s') + (m[3] ? ', gusting ' + +m[3] : '')]); continue; }
        if ((m = t.match(/^(\d{3})V(\d{3})$/))) { out2.push(['wind varies', m[1] + '° to ' + m[2] + '°']); continue; }
        if ((m = t.match(/^(M|P)?(\d+)?\s*(\d\/\d)?SM$/)) || (m = t.match(/^(\d+)SM$/))) { out2.push(['visibility', t.replace('SM', ' statute miles').replace(/^P/, 'more than ').replace(/^M/, 'less than ')]); continue; }
        if (/^\d$/.test(t) && /^\d\/\dSM$/.test(toks[i + 1] || '')) { out2.push(['visibility', t + ' ' + toks[++i].replace('SM', '') + ' statute miles']); continue; }
        if ((m = t.match(/^(\d{4})$/))) { out2.push(['visibility', m[1] === '9999' ? '10 km or more' : +m[1] + ' m']); continue; }
        if (t === 'CAVOK') { out2.push(['conditions', 'ceiling and visibility OK']); continue; }
        if (t === 'SKC' || t === 'CLR' || t === 'NSC') { out2.push(['sky', 'clear']); continue; }
        if ((m = t.match(/^(FEW|SCT|BKN|OVC|VV)(\d{3})(CB|TCU)?$/))) { out2.push(['cloud', CLD[m[1]] + ' at ' + (+m[2] * 100).toLocaleString('en-CA') + ' ft' + (m[3] ? (m[3] === 'CB' ? ' (cumulonimbus)' : ' (towering cumulus)') : '') + (m[1] === 'BKN' || m[1] === 'OVC' || m[1] === 'VV' ? ' · ceiling' : '')]); continue; }
        if ((m = t.match(/^(M?\d{2})\/(M?\d{2})?$/))) { var tc = +m[1].replace('M', '-'), dc = m[2] ? +m[2].replace('M', '-') : null; out2.push(['temp / dew', tc + ' °C / ' + (dc == null ? '—' : dc + ' °C') + (dc != null ? ' · spread ' + (tc - dc) + '°' : '')]); continue; }
        if ((m = t.match(/^A(\d{4})$/))) { out2.push(['altimeter', (+m[1] / 100).toFixed(2) + ' inHg · ' + Math.round(+m[1] / 100 * 33.8639) + ' hPa']); continue; }
        if ((m = t.match(/^Q(\d{4})$/))) { out2.push(['altimeter', +m[1] + ' hPa · ' + (+m[1] / 33.8639).toFixed(2) + ' inHg']); continue; }
        if ((m = t.match(/^([+-]|VC)?((?:MI|BC|PR|DR|BL|SH|TS|FZ)?)((?:DZ|RA|SN|SG|IC|PL|GR|GS|UP|BR|FG|FU|VA|DU|SA|HZ|PO|SQ|FC|SS|DS)+)$/))) {
          var parts2 = []; if (m[1] === '-') parts2.push('light'); if (m[1] === '+') parts2.push('heavy');
          (m[2] + m[3]).match(/../g).forEach(function (c) { parts2.push(WX[c] || c); }); if (m[1] === 'VC') parts2.push('in the vicinity');
          out2.push(['weather', parts2.join(' ')]); continue;
        }
        out2.push(['?', t]);
      }
      return table(out2.map(function (r) { return [r[0], r[1]]; }));
    }, { noglob: true, x: ['metar CYYC 062300Z 27015G25KT 15SM FEW040 BKN120 M05/M12 A2992', 'metar KJFK 061751Z 31012KT 10SM -SN OVC015 M02/M05 A3001'] });
    def('isa', 'aviation', 'isa <pressure altitude ft>', 'International Standard Atmosphere at an altitude.', function (a) {
      var h = num(a[0] || 0, 'altitude'); if (h < -2000 || h > 36089) fail('isa: troposphere model, -2000 to 36089 ft');
      var T = 15 - .0019812 * h, P = 1013.25 * Math.pow(1 - 6.8756e-6 * h, 5.2559);
      return table([['temperature', T.toFixed(1) + ' °C'], ['pressure', P.toFixed(1) + ' hPa · ' + (P / 33.8639).toFixed(2) + ' inHg'], ['density ratio', (P / 1013.25 * 288.15 / (T + 273.15)).toFixed(3)]]);
    });
    def('da', 'aviation', 'da <elevation ft> <OAT °C> <altimeter inHg>', 'Pressure and density altitude (rule of thumb).', function (a) {
      need(a, 3, 'da 3557 25 29.92'); var el = num(a[0]), oat = num(a[1]), alt = num(a[2]);
      var pa = el + (29.92 - alt) * 1000, isaT = 15 - 2 * pa / 1000, daV = pa + 118.8 * (oat - isaT);
      return table([['pressure altitude', Math.round(pa).toLocaleString('en-CA') + ' ft'], ['ISA temp at PA', isaT.toFixed(1) + ' °C'], ['density altitude', Math.round(daV).toLocaleString('en-CA') + ' ft']]) + '\n' + C.dim('DA ≈ PA + 118.8 × (OAT − ISA). Planning aid only; use the POH.');
    });
    def('xwind', 'aviation', 'xwind <runway> <wind dir> <wind kt> [gust]', 'Headwind and crosswind components.', function (a) {
      need(a, 3, 'xwind 29 270 15 [25]'); var rw = num(a[0]), hdg = rw <= 36 ? rw * 10 : rw, wd = num(a[1]), ws = num(a[2]), g = a[3] ? num(a[3]) : null;
      var d = ((wd - hdg + 540) % 360 - 180) * Math.PI / 180;
      function comp(s) { return { h: s * Math.cos(d), x: s * Math.sin(d) }; }
      var c = comp(ws), r = [['angle off', Math.abs(Math.round(d * 180 / Math.PI)) + '°'], [c.h >= 0 ? 'headwind' : 'tailwind', Math.abs(c.h).toFixed(1) + ' kt'], ['crosswind', Math.abs(c.x).toFixed(1) + ' kt from the ' + (c.x >= 0 ? 'right' : 'left')]];
      if (g) { var cg = comp(g); r.push(['gust crosswind', Math.abs(cg.x).toFixed(1) + ' kt']); }
      return table(r);
    }, { x: ['xwind 29 270 15', 'xwind 17 220 12 22'] });
    def('conv', 'aviation', 'conv <value> <from> <to>', 'Unit converter (kt, kmh, mph, ms, ft, m, nm, km, mi, inhg, hpa, psi, lb, kg, c, f, gal, l).', function (a) {
      need(a, 3, 'conv 250 kt kmh'); var v = num(a[0]), f = a[1].toLowerCase(), t = a[2].toLowerCase();
      if ((f === 'c' || f === 'f') && (t === 'c' || t === 'f')) return C.acc((f === t ? v : f === 'c' ? v * 9 / 5 + 32 : (v - 32) * 5 / 9).toFixed(2) + ' °' + t.toUpperCase());
      var U = { kt: [1.852 / 3.6, 's'], kmh: [1 / 3.6, 's'], mph: [0.44704, 's'], ms: [1, 's'], ft: [0.3048, 'l'], m: [1, 'l'], nm: [1852, 'l'], km: [1000, 'l'], mi: [1609.344, 'l'], in: [0.0254, 'l'], inhg: [33.8639, 'p'], hpa: [1, 'p'], psi: [68.9476, 'p'], lb: [0.45359237, 'w'], kg: [1, 'w'], gal: [3.785411784, 'v'], l: [1, 'v'], usgal: [3.785411784, 'v'] };
      if (!U[f] || !U[t]) fail('conv: units are ' + Object.keys(U).join(', ') + ', c, f');
      if (U[f][1] !== U[t][1]) fail('conv: can\'t convert ' + f + ' to ' + t);
      return esc(v + ' ' + f + ' = ') + C.acc(nice(v * U[f][0] / U[t][0]) + ' ' + t);
    }, { x: ['conv 250 kt kmh', 'conv 29.92 inhg hpa', 'conv -40 c f'] });
    def('squawk', 'aviation', 'squawk [code]', 'Transponder codes and what they mean.', function (a) {
      var K = { '7500': 'unlawful interference (hijack)', '7600': 'radio communication failure', '7700': 'general emergency', '1200': 'VFR (North America)', '2000': 'entering SSR airspace without a code (ICAO)', '7000': 'VFR (many ICAO states)', '1000': 'IFR conspicuity / Mode S (some regions)' };
      if (!a[0]) return table(Object.keys(K).map(function (k) { return [k, K[k]]; }));
      if (!/^[0-7]{4}$/.test(a[0])) fail('squawk: codes are four octal digits (0–7)');
      return K[a[0]] ? C.acc(a[0]) + '  ' + esc(K[a[0]]) : C.dim(a[0] + ' is a discrete code assigned by ATC');
    });
    def('ata', 'aviation', 'ata [chapter]', 'ATA 100 chapter reference.', function (a) {
      var A = D.ata || [];
      if (a[0]) { var r = A.filter(function (x) { return x[0] === a[0]; })[0]; return r ? C.acc('ATA ' + r[0]) + '  ' + C.b(r[1]) + '\n' + esc(r[2]) : C.dim('chapter ' + a[0] + ' not in the quick reference'); }
      return table(A.map(function (r) { return [r[0], r[1], r[2]]; }), ['CH', 'SYSTEM', 'COVERS']);
    });
    def('zulu', 'aviation', 'zulu', 'Current UTC (Zulu) time.', function () { var d = new Date(); return C.acc(String(d.getUTCHours()).padStart(2, '0') + String(d.getUTCMinutes()).padStart(2, '0') + 'Z') + C.dim('  ' + d.toUTCString()); });

    /* ============================================================ NETWORK */
    def('ping', 'network', 'ping <host> [count]', 'Round-trip time to a website (HTTPS).', function (a, cx) {
      need(a, 1, 'ping <host>'); var host = a[0].replace(/^https?:\/\//, '').replace(/\/.*$/, ''), n = clampI(parseInt(a[1], 10) || 4, 1, 10);
      if (!/^[\w.-]+\.[a-z]{2,}$/i.test(host)) fail('ping: give a host like github.com');
      var el = cx.live; if (el) { el.dataset.live = '1'; el.innerHTML = C.dim('PING ' + host + ' (https)'); }
      var times = [], k = 0, stopped = false;
      return longRun(function (done) {
        (function one() {
          if (stopped || k >= n) { if (el) el.innerHTML += '\n' + C.dim('--- ' + host + ' ---') + '\n' + times.length + ' ok / ' + n + ' sent' + (times.length ? ', avg ' + Math.round(times.reduce(function (x, y) { return x + y; }, 0) / times.length) + ' ms' : ''); done(); return; }
          var t0 = performance.now(); k++;
          fetch('https://' + host + '/favicon.ico?ksan=' + Date.now(), { mode: 'no-cors', cache: 'no-store' }).then(function () {
            var ms = Math.round(performance.now() - t0); times.push(ms); if (el) el.innerHTML += '\nreply from ' + esc(host) + ': seq=' + k + ' time=' + C.acc(ms + ' ms');
          }, function () { if (el) el.innerHTML += '\n' + C.err('seq=' + k + ' unreachable'); }).then(function () { scroll(); setTimeout(one, 600); });
        })();
        return function () { stopped = true; };
      });
    });
    def('online', 'network', 'online', 'Network status.', function () { var c = navigator.connection; return (navigator.onLine ? C.ok('online') : C.err('offline')) + (c && c.effectiveType ? C.dim(' · ' + c.effectiveType + (c.downlink ? ' · ~' + c.downlink + ' Mbps' : '')) : ''); });
    def('search', 'network', 'search <query>', 'Search the web in a new tab.', function (a) { need(a, 1, 'search <query>'); window.open('https://duckduckgo.com/?q=' + encodeURIComponent(a.join(' ')), '_blank', 'noopener'); return C.ok('opened search'); }, { noglob: true });
    def('wiki', 'network', 'wiki <topic>', 'Look something up on Wikipedia in a new tab.', function (a) { need(a, 1, 'wiki <topic>'); window.open('https://en.wikipedia.org/wiki/Special:Search?search=' + encodeURIComponent(a.join(' ')), '_blank', 'noopener'); return C.ok('opened Wikipedia'); }, { noglob: true });
    def('url', 'network', 'url <https://…>', 'Open a link in a new tab.', function (a) { need(a, 1, 'url <https://…>'); if (!/^https:\/\/[\w.-]+\.[a-z]{2,}(\/\S*)?$/i.test(a[0])) fail('url: only https:// links'); window.open(a[0], '_blank', 'noopener'); return C.ok('opened'); });

    /* ============================================================ FUN */
    def('fortune', 'fun', 'fortune', 'A working maxim.', function () { var M = D.maxims || ['Aviate, navigate, communicate.']; return C.acc('“') + esc(M[Math.floor(Math.random() * M.length)]) + C.acc('”'); });
    def('say', 'fun', 'say <text>', 'A paper plane says something.', function (a, cx) {
      var t = (a.join(' ') || cx.stdin || 'Cleared for takeoff.').slice(0, 60), w = t.length + 2;
      return esc(' ' + '_'.repeat(w) + '\n< ' + t + ' >\n ' + '‾'.repeat(w) + '\n    \\\n     \\   __\n      \\ \\  `-._\n         >==---=>\n        /_.-´´').replace(/&gt;==---=&gt;/, '<span class="c-acc">&gt;==---=&gt;</span>');
    }, { noglob: true });
    var FONT = { A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111', F: '111100110100100', G: '011100101101011', H: '101101111101101', I: '111010010010111', J: '001001001101010', K: '101101110101101', L: '100100100100111', M: '101111111101101', N: '110101101101101', O: '010101101101010', P: '110101110100100', Q: '010101101110011', R: '110101110101101', S: '011100010001110', T: '111010010010010', U: '101101101101111', V: '101101101101010', W: '101101111111101', X: '101101010101101', Y: '101101010010010', Z: '111001010100111',
      '0': '111101101101111', '1': '010110010010111', '2': '110001010100111', '3': '110001010001110', '4': '101101111001001', '5': '111100110001110', '6': '011100110101010', '7': '111001010010010', '8': '010101010101010', '9': '010101011001110', ' ': '000000000000000', '-': '000000111000000', '.': '000000000000010', '!': '010010010000010', '?': '110001010000010' };
    def('banner', 'fun', 'banner <text>', 'Big block letters.', function (a) {
      need(a, 1, 'banner <text>'); var t = a.join(' ').toUpperCase().slice(0, 14), rows = ['', '', '', '', ''];
      t.split('').forEach(function (ch) { var g = FONT[ch] || FONT['?']; for (var r = 0; r < 5; r++) rows[r] += g.substr(r * 3, 3) + '0'; });
      return '<span class="t-banner">' + rows.map(function (r) { return '<span>' + r.split('').map(function (b) { return '<i class="' + (b === '1' ? 'on' : '') + '"></i>'; }).join('') + '</span>'; }).join('') + '</span>';
    }, { noglob: true, x: ['banner KSAN', 'banner 2026'] });
    def('fly', 'fun', 'fly', 'Watch a plane take off.', function (a, cx) {
      var el = cx.live; if (!el) fail('fly: needs a terminal'); el.dataset.live = '1';
      var plane = ['  __|__', '--o--o--', ''], w = 60, x = 0, y = 4;
      return longRun(function (done) {
        var t = setInterval(function () {
          var rows = ['', '', '', '', '', ''];
          var yy = Math.max(0, y - Math.max(0, Math.floor((x - 22) / 7)));
          rows[yy] = ' '.repeat(x) + '<span class="c-acc">' + esc('__/\\__') + '</span>';
          rows[Math.min(5, yy + 1)] += ' '.repeat(x) + esc('  ‾‾  ');
          el.innerHTML = rows.join('\n') + '\n' + C.dim('═'.repeat(30) + ' runway ' + '═'.repeat(22));
          x += 2; if (x > w) { clearInterval(t); el.innerHTML += '\n' + C.ok('positive rate, gear up.'); done(); }
        }, 70);
        return function () { clearInterval(t); };
      }).then(function () { return null; });
    });
    def('matrix', 'fun', 'matrix', 'Digital rain over the terminal (any key to stop).', function () {
      var cv = document.createElement('canvas'); cv.className = 'term-matrix'; term.appendChild(cv);
      var r = term.getBoundingClientRect(); cv.width = r.width; cv.height = r.height;
      var cx2 = cv.getContext('2d'), cols = Math.floor(r.width / 14), drops = new Array(cols).fill(0).map(function () { return Math.random() * -40; }), chars = '01ABCDEF▲▼◆KSAN';
      return longRun(function (done) {
        var t = setInterval(function () {
          cx2.fillStyle = 'rgba(15,17,20,.18)'; cx2.fillRect(0, 0, cv.width, cv.height); cx2.fillStyle = '#ff6a26'; cx2.font = '13px Geist Mono, monospace';
          drops.forEach(function (y, i) { cx2.fillText(chars[Math.floor(Math.random() * chars.length)], i * 14, y * 16); drops[i] = y * 16 > cv.height && Math.random() > .97 ? 0 : y + 1; });
        }, 50);
        function stop() { clearInterval(t); cv.remove(); document.removeEventListener('keydown', k); }
        function k() { stop(); busy = null; done(); }
        setTimeout(function () { document.addEventListener('keydown', k); }, 200);
        return stop;
      }).then(function () { input.focus(); return null; });
    });
    def('coin', 'fun', 'coin', 'Flip a coin.', function () { return Math.random() < .5 ? C.acc('heads') : C.acc('tails'); });
    def('dice', 'fun', 'dice [NdS]', 'Roll dice, e.g. dice 2d6.', function (a) {
      var m = (a[0] || '1d6').match(/^(\d{1,2})d(\d{1,3})$/i); if (!m) fail('usage: dice 2d6');
      var rolls = []; for (var k = 0; k < +m[1]; k++) rolls.push(1 + Math.floor(Math.random() * +m[2]));
      return esc(rolls.join(' + ')) + ' = ' + C.acc(rolls.reduce(function (x, y) { return x + y; }, 0));
    });
    def('joke', 'fun', 'joke', 'A hangar joke.', function () {
      var J = ['The alternator called in sick. Turns out it was just run down.', 'Why did the servo break up with the pot? It needed more feedback.', 'A resistor walks into a bar. The bartender says, "We don\'t serve your kind." The resistor says, "That\'s OK, I wasn\'t going to conduct myself well anyway."',
        'Squawk 7600? Sorry, I didn\'t catch that.', 'My multimeter and I have a very close relationship. It\'s continuous.', 'The 328i doesn\'t leak oil. It marks its territory.'];
      return esc(J[Math.floor(Math.random() * J.length)]);
    });
    def('ascii', 'fun', 'ascii', 'Printable ASCII table.', function () { var s = ''; for (var k = 32; k < 127; k++) { s += C.dim(lpad(k, 3)) + ' ' + esc(String.fromCharCode(k)) + ((k - 31) % 8 ? '   ' : '\n'); } return s; });

    /* ============================================================ eBANK (terminal-only) */
    function money(v) { return (v < 0 ? '-' : '') + 'CA$' + Math.abs(v).toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
    function ebankIncomeIn(days) {
      var B = store('ksan.ebank'); if (!B || !B.income) return [];
      return window.KSANEbankSchedule ? window.KSANEbankSchedule(B.income, days) : [];
    }
    def('ebank', 'productivity', 'ebank [summary|next|accounts]', 'Open the eBank (terminal-only), or print a summary.', function (a) {
      var B = store('ksan.ebank');
      if (!a[0]) { api.openApp('ebank'); return C.ok('eBank opened') + C.dim(' · data stays in this browser only'); }
      if (!B) return C.dim('eBank is empty. Run `ebank` to set it up.');
      var acc = B.accounts || [];
      if (a[0] === 'accounts') return acc.length ? table(acc.map(function (x) { return [x.name, x.type, x.last4 ? '•••• ' + x.last4 : '', money(+x.balance || 0) + (x.type === 'credit' && x.limit ? ' / ' + money(+x.limit) : '')]; }), ['ACCOUNT', 'TYPE', 'CARD', 'BALANCE']) : C.dim('no accounts');
      if (a[0] === 'next') { var n = ebankIncomeIn(60); return n.length ? n.slice(0, 8).map(function (x) { return C.dim(x.date) + '  ' + pad(x.label, 18) + C.ok(money(x.amount)); }).join('\n') : C.dim('no expected income in the next 60 days'); }
      var cash = acc.filter(function (x) { return x.type !== 'credit'; }).reduce(function (s, x) { return s + (+x.balance || 0); }, 0);
      var debt = acc.filter(function (x) { return x.type === 'credit'; }).reduce(function (s, x) { return s + (+x.balance || 0); }, 0);
      var nx = ebankIncomeIn(60)[0];
      return table([['cash & savings', money(cash)], ['credit owing', money(debt)], ['net', money(cash - debt)], ['next money in', nx ? nx.date + ' · ' + nx.label + ' · ' + money(nx.amount) : '—']]);
    });

    /* ============================================================ MORE TEXT TOOLS */
    def('cut', 'text', 'cut -d<delim> -f<n[,n]> | cut -c<a>-<b>', 'Pick fields or character ranges from each line.', function (a, cx) {
      var d = '\t', f = null, ch = null, rest = [];
      a.forEach(function (x) { if (/^-d/.test(x)) d = x.slice(2) || ' '; else if (/^-f/.test(x)) f = x.slice(2).split(',').map(function (n) { return +n - 1; }); else if (/^-c/.test(x)) ch = x.slice(2).split('-').map(Number); else rest.push(x); });
      if (!f && !ch) fail('usage: cut -d, -f2  or  cut -c1-5');
      return esc(srcText(rest, cx, 'cut').replace(/\n$/, '').split('\n').map(function (l) { return ch ? l.slice(ch[0] - 1, ch[1] || l.length) : l.split(d).filter(function (x, i) { return f.indexOf(i) > -1; }).join(d); }).join('\n'));
    }, { noglob: true, x: ['cat ~/garage/camry.txt | cut -d: -f1', 'echo hello world | cut -c1-5'] });
    def('sed', 'text', "sed 's/find/replace/[g][i]' [file]", 'Find and replace in each line (regex).', function (a, cx) {
      need(a, 1, "sed 's/a/b/g'"); var m = a[0].match(/^s(.)(.*?)\1(.*?)\1([gi]*)$/); if (!m) fail("sed: use s/find/replace/flags");
      var re; try { re = new RegExp(m[2], m[4]); } catch (e) { fail('sed: bad pattern'); }
      return esc(srcText(a.slice(1), cx, 'sed').replace(/\n$/, '').split('\n').map(function (l) { return l.replace(re, m[3]); }).join('\n'));
    }, { noglob: true, x: ["echo gear up | sed 's/up/down/'", "cat ~/todo.txt | sed 's/\\[ \\]/TODO/g'"] });
    def('tr', 'text', 'tr <from> <to> | tr -d <chars>', 'Translate or delete characters.', function (a, cx) {
      need(a, 2, 'tr abc xyz  or  tr -d aeiou'); var t = cx.stdin || '';
      if (a[0] === '-d') return esc(t.split('').filter(function (c) { return a[1].indexOf(c) < 0; }).join(''));
      return esc(t.split('').map(function (c) { var i = a[0].indexOf(c); return i < 0 ? c : (a[1][i] != null ? a[1][i] : a[1][a[1].length - 1]); }).join(''));
    }, { noglob: true });
    def('seq', 'text', 'seq [start] <end> [step]', 'Print a sequence of numbers.', function (a) {
      need(a, 1, 'seq 1 10 [step]'); var s = a.length > 1 ? num(a[0]) : 1, e = num(a.length > 1 ? a[1] : a[0]), st = a[2] ? num(a[2]) : (e >= s ? 1 : -1);
      if (!st || Math.abs((e - s) / st) > 5000) fail('seq: too many numbers (max 5000)');
      var o = []; for (var v = s; st > 0 ? v <= e : v >= e; v += st) o.push(+v.toFixed(10)); return o.join('\n');
    });
    def('diff', 'text', 'diff <file1> <file2>', 'Line-by-line differences between two files.', function (a) {
      need(a, 2, 'diff <file1> <file2>');
      var A = read(node(a[0]) || fail('diff: ' + a[0] + ': no such file')).replace(/\n$/, '').split('\n'), Bv = read(node(a[1]) || fail('diff: ' + a[1] + ': no such file')).replace(/\n$/, '').split('\n');
      if (A.length * Bv.length > 250000) fail('diff: files too large');
      var L = []; for (var i = A.length; i >= 0; i--) { L[i] = []; for (var j = Bv.length; j >= 0; j--) L[i][j] = i === A.length || j === Bv.length ? 0 : A[i] === Bv[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]); }
      var o = [], x = 0, y = 0;
      while (x < A.length || y < Bv.length) {
        if (x < A.length && y < Bv.length && A[x] === Bv[y]) { o.push(C.dim('  ' + A[x])); x++; y++; }
        else if (y < Bv.length && (x === A.length || L[x][y + 1] >= L[x + 1][y])) { o.push(C.ok('+ ' + Bv[y])); y++; }
        else { o.push(C.err('- ' + A[x])); x++; }
      }
      return o.join('\n');
    });
    def('json', 'text', 'json [file]', 'Validate and pretty-print JSON (file or piped).', function (a, cx) {
      var t = srcText(a, cx, 'json'), v; try { v = JSON.parse(t); } catch (e) { fail('json: invalid — ' + e.message); }
      return esc(JSON.stringify(v, null, 2)).replace(/(&quot;[^&]*?&quot;)(\s*:)/g, '<span class="c-blue">$1</span>$2').replace(/: (-?\d[\d.e+-]*|true|false|null)/g, ': <span class="c-acc">$1</span>');
    });
    def('jq', 'text', 'jq <.path.to[0].value>', 'Read a value out of piped JSON.', function (a, cx) {
      need(a, 1, 'jq .key'); var v; try { v = JSON.parse(cx.stdin || ''); } catch (e) { fail('jq: input is not JSON'); }
      (a[0].match(/[^.[\]]+/g) || []).forEach(function (k) { v = v == null ? undefined : v[/^\d+$/.test(k) ? +k : k]; });
      return v === undefined ? C.dim('null') : esc(typeof v === 'object' ? JSON.stringify(v, null, 2) : String(v));
    }, { noglob: true, x: ["echo '{\"car\":{\"model\":\"Camry\"}}' | jq .car.model"] });
    def('base64', 'text', 'base64 [-d] <text>', 'Encode or decode Base64 (UTF-8 safe).', function (a, cx) {
      var fa = flags(a), t = fa.a.length ? fa.a.join(' ') : (cx.stdin || '').replace(/\n$/, '');
      try { return esc(fa.f.d ? new TextDecoder().decode(Uint8Array.from(atob(t.trim()), function (c) { return c.charCodeAt(0); })) : btoa(String.fromCharCode.apply(null, Array.from(new TextEncoder().encode(t))))); }
      catch (e) { fail('base64: invalid input'); }
    }, { noglob: true });
    def('urlencode', 'text', 'urlencode <text>', 'Percent-encode text for URLs.', function (a, cx) { return esc(encodeURIComponent(a.join(' ') || cx.stdin || '')); }, { noglob: true });
    def('urldecode', 'text', 'urldecode <text>', 'Decode percent-encoded text.', function (a, cx) { try { return esc(decodeURIComponent(a.join(' ') || cx.stdin || '')); } catch (e) { fail('urldecode: malformed input'); } }, { noglob: true });
    def('xxd', 'text', 'xxd <text>', 'Hex dump of text (or piped input).', function (a, cx) {
      var b = Array.from(new TextEncoder().encode(a.join(' ') || cx.stdin || '')).slice(0, 2048), o = [];
      for (var i = 0; i < b.length; i += 16) { var row = b.slice(i, i + 16); o.push(C.dim(i.toString(16).padStart(8, '0') + ':') + ' ' + pad(row.map(function (x) { return x.toString(16).padStart(2, '0'); }).join(' '), 48) + '  ' + C.acc(row.map(function (x) { return x >= 32 && x < 127 ? String.fromCharCode(x) : '.'; }).join(''))); }
      return o.join('\n').replace(/<span class="c-acc">(.*?)<\/span>/g, function (m, s) { return '<span class="c-acc">' + esc(s) + '</span>'; });
    }, { noglob: true });
    var MORSE = { A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.', H: '....', I: '..', J: '.---', K: '-.-', L: '.-..', M: '--', N: '-.', O: '---', P: '.--.', Q: '--.-', R: '.-.', S: '...', T: '-', U: '..-', V: '...-', W: '.--', X: '-..-', Y: '-.--', Z: '--..', '0': '-----', '1': '.----', '2': '..---', '3': '...--', '4': '....-', '5': '.....', '6': '-....', '7': '--...', '8': '---..', '9': '----.', '.': '.-.-.-', ',': '--..--', '?': '..--..', '/': '-..-.' };
    def('morse', 'text', 'morse <text> | morse -d "... --- ..."', 'Morse code, both directions (also the ident on nav aids).', function (a, cx) {
      if (a[0] === '-d') { var rev = {}; Object.keys(MORSE).forEach(function (k) { rev[MORSE[k]] = k; }); return esc(a.slice(1).join(' ').split(/\s*\/\s*|\s{3,}/).map(function (w) { return w.trim().split(/\s+/).map(function (c) { return rev[c] || '?'; }).join(''); }).join(' ')); }
      var t = (a.join(' ') || cx.stdin || '').toUpperCase(); need([t].filter(Boolean), 1, 'morse <text>');
      return C.acc(t.split(' ').map(function (w) { return w.split('').map(function (c) { return MORSE[c] || ''; }).filter(Boolean).join(' '); }).join(' / '));
    }, { noglob: true, x: ['morse SOS', 'morse -d "-.-- -.-- -.-."'] });
    def('freq', 'text', 'freq [file]', 'Word frequency (top 15).', function (a, cx) {
      var w = (srcText(a, cx, 'freq').toLowerCase().match(/[a-z0-9'-]{2,}/g) || []), c = {};
      w.forEach(function (x) { c[x] = (c[x] || 0) + 1; });
      var top = Object.keys(c).sort(function (x, y) { return c[y] - c[x]; }).slice(0, 15), mx = top.length ? c[top[0]] : 1;
      return top.map(function (k) { return pad(k, 16) + C.acc('▇'.repeat(Math.max(1, Math.round(c[k] / mx * 24)))) + ' ' + c[k]; }).join('\n') || C.dim('no words');
    });

    /* ============================================================ MORE SHELL */
    def('repeat', 'shell', 'repeat <n> <command>', 'Run a command n times; $i holds the count.', function (a) {
      need(a, 2, 'repeat 3 echo lap $i'); var n = clampI(parseInt(a[0], 10), 1, 50), cmd = a.slice(1).join(' '), k = 0;
      return (function next() { if (k >= n) { delete env.i; return Promise.resolve(null); } env.i = String(++k); return exec(cmd.replace(/\$i\b/g, env.i)).then(next); })();
    }, { noglob: true });
    def('watch', 'shell', 'watch <seconds> <command>', 'Re-run a command on a timer until Ctrl+C.', function (a, cx) {
      need(a, 2, 'watch 2 date'); var s = Math.max(1, Math.min(600, num(a[0], 'seconds'))), cmd = a.slice(1).join(' '), el = cx.live; if (el) el.dataset.live = '1';
      return longRun(function () {
        function tick() { var start = out.children.length; exec(cmd, true).then(function () { var got2 = Array.prototype.slice.call(out.children, start); if (el) { el.innerHTML = C.dim('every ' + s + 's: ' + cmd + ' · ' + new Date().toLocaleTimeString('en-GB') + ' · Ctrl+C') + '\n' + got2.map(function (d) { return d.innerHTML; }).join('\n'); out.appendChild(el); } got2.forEach(function (d) { d.remove(); }); scroll(); }); }
        tick(); var t = setInterval(tick, s * 1000); return function () { clearInterval(t); };
      });
    }, { noglob: true, x: ['watch 1 date', 'watch 5 cat /proc/uptime'] });
    def('time', 'shell', 'time <command>', 'Measure how long a command takes.', function (a) {
      need(a, 1, 'time <command>'); var t0 = performance.now();
      return exec(a.join(' ')).then(function () { return C.dim('real ' + ((performance.now() - t0) / 1000).toFixed(3) + 's'); });
    }, { noglob: true });
    var jobs = [];
    def('every', 'shell', 'every <minutes> <command> | every list | every stop <n>', 'Background jobs while KSAN stays open.', function (a) {
      if (!a.length || a[0] === 'list') return jobs.length ? jobs.map(function (j, i) { return C.dim('[' + (i + 1) + ']') + ' every ' + j.m + 'm  ' + esc(j.cmd) + C.dim('  ran ' + j.runs + '×'); }).join('\n') : C.dim('no background jobs');
      if (a[0] === 'stop') { var j = jobs[parseInt(a[1], 10) - 1]; if (!j) fail('every: no job ' + a[1]); clearInterval(j.t); jobs.splice(jobs.indexOf(j), 1); return C.ok('stopped job ' + a[1]); }
      var m = num(a[0], 'minutes'); if (m < 0.1 || m > 1440) fail('every: 0.1–1440 minutes'); if (jobs.length >= 5) fail('every: up to 5 jobs');
      var job = { m: m, cmd: a.slice(1).join(' '), runs: 0 };
      job.t = setInterval(function () { if (!body.isConnected) { clearInterval(job.t); return; } job.runs++; line(C.dim('[job] ' + job.cmd)); exec(job.cmd); }, m * 6e4);
      jobs.push(job); return C.ok('[' + jobs.length + '] every ' + m + 'm: ' + job.cmd);
    }, { noglob: true });
    CMD.jobs = { fn: function () { return CMD.every.fn(['list']); }, c: 'shell', u: 'jobs', d: 'List background jobs.' };
    var marks = store('ksan.marks') || {};
    def('bookmark', 'files', 'bookmark [name] | bookmark go <name> | bookmark rm <name>', 'Save folders and jump back to them.', function (a) {
      if (!a.length) return Object.keys(marks).length ? table(Object.keys(marks).map(function (k) { return [k, pretty(marks[k])]; })) : C.dim('no bookmarks. try: bookmark gear');
      if (a[0] === 'go') { if (!marks[a[1]]) fail('bookmark: ' + a[1] + ' not found'); return CMD.cd.fn([marks[a[1]]]); }
      if (a[0] === 'rm') { delete marks[a[1]]; store('ksan.marks', marks); return C.ok('removed ' + a[1]); }
      marks[a[0]] = cwd; store('ksan.marks', marks); return C.ok(a[0] + ' → ' + pretty(cwd));
    });
    def('du', 'files', 'du [path]', 'Disk usage of a folder.', function (a) {
      var n = node(a[0] || '.'); if (!n) fail('du: no such path');
      function size(x) { return x.type === 'dir' ? Object.keys(x.children).reduce(function (s, k) { return s + size(x.children[k]); }, 0) : read(x).length; }
      if (n.type !== 'dir') return size(n) + ' B';
      return table(Object.keys(n.children).sort().map(function (k) { return [(size(n.children[k]) / 1024).toFixed(2) + ' KB', k + (n.children[k].type === 'dir' ? '/' : '')]; }).concat([[(size(n) / 1024).toFixed(2) + ' KB', 'total']]));
    });
    def('tab', 'shell', 'tab new | tab close | tab next', 'Terminal tabs (also Alt+T, Alt+W, Alt+1…9).', function (a) {
      if (!opts.tabs) fail('tab: tabs are not available here');
      if (a[0] === 'new') { opts.tabs.add(); return null; } if (a[0] === 'close') { opts.tabs.close(); return null; } if (a[0] === 'next') { opts.tabs.next(); return null; }
      fail('usage: tab new | tab close | tab next');
    });

    /* ============================================================ MORE ELECTRONICS */
    def('series', 'engineering', 'series <R1> <R2> …', 'Total of resistors in series.', function (a) { need(a, 2, 'series 1k 2.2k'); return 'R = ' + C.acc(si(a.reduce(function (s, x) { return s + evalExpr(x); }, 0), 'Ω')); });
    def('parallel', 'engineering', 'parallel <R1> <R2> …', 'Total of resistors in parallel.', function (a) { need(a, 2, 'parallel 1k 1k'); return 'R = ' + C.acc(si(1 / a.reduce(function (s, x) { var r = evalExpr(x); if (!(r > 0)) fail('parallel: values must be > 0'); return s + 1 / r; }, 0), 'Ω')); });
    def('rc', 'engineering', 'rc <R> <C>', 'RC time constant and −3 dB cutoff.', function (a) {
      need(a, 2, 'rc 10k 100n'); var R = evalExpr(a[0]), Cc = evalExpr(a[1]), tau = R * Cc;
      return table([['τ = RC', si(tau, 's')], ['5τ (≈ full charge)', si(5 * tau, 's')], ['f(−3 dB)', si(1 / (2 * Math.PI * tau), 'Hz')]]);
    }, { x: ['rc 10k 100n', 'rc 1M 1u'] });
    def('xc', 'engineering', 'xc <C> <f>', 'Capacitive reactance.', function (a) { need(a, 2, 'xc 100n 1k'); return 'Xc = ' + C.acc(si(1 / (2 * Math.PI * evalExpr(a[1]) * evalExpr(a[0])), 'Ω')); });
    def('xl', 'engineering', 'xl <L> <f>', 'Inductive reactance.', function (a) { need(a, 2, 'xl 10m 400'); return 'XL = ' + C.acc(si(2 * Math.PI * evalExpr(a[1]) * evalExpr(a[0]), 'Ω')); });
    def('resonance', 'engineering', 'resonance <L> <C>', 'LC resonant frequency.', function (a) { need(a, 2, 'resonance 10m 100n'); return 'f₀ = ' + C.acc(si(1 / (2 * Math.PI * Math.sqrt(evalExpr(a[0]) * evalExpr(a[1]))), 'Hz')); });
    def('awg', 'engineering', 'awg [gauge]', 'Wire gauge: diameter, area, copper resistance.', function (a) {
      function row(n) { var d = 0.127 * Math.pow(92, (36 - n) / 39), area = Math.PI / 4 * d * d; return ['AWG ' + n, d.toFixed(3) + ' mm', area.toFixed(3) + ' mm²', (0.017241 / area * 1000).toFixed(2) + ' Ω/km']; }
      if (a[0]) { var n = parseInt(a[0], 10); if (!(n >= 0 && n <= 40)) fail('awg: 0–40'); return table([row(n)], ['GAUGE', 'DIAMETER', 'AREA', 'COPPER']); }
      return table([10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30].map(row), ['GAUGE', 'DIAMETER', 'AREA', 'COPPER']);
    });
    def('db', 'engineering', 'db <ratio> [power|voltage] | db dbm <mW> | db mw <dBm>', 'Decibel conversions.', function (a) {
      need(a, 1, 'db 2 power');
      if (a[0] === 'dbm') return C.acc((10 * Math.log10(num(a[1]))).toFixed(2) + ' dBm');
      if (a[0] === 'mw') return C.acc(nice(Math.pow(10, num(a[1]) / 10)) + ' mW');
      var r = num(a[0]); if (!(r > 0)) fail('db: ratio must be > 0');
      return C.acc(((a[1] === 'voltage' ? 20 : 10) * Math.log10(r)).toFixed(2) + ' dB') + C.dim(' (' + (a[1] === 'voltage' ? 'voltage/current' : 'power') + ' ratio ' + r + ')');
    });
    def('adc', 'engineering', 'adc <raw> [bits] [vref]', 'ADC reading to volts (defaults: 12-bit, 3.3 V).', function (a) {
      need(a, 1, 'adc 2048 [12] [3.3]'); var raw = num(a[0]), bits = a[1] ? num(a[1]) : 12, vr = a[2] ? num(a[2]) : 3.3, max = Math.pow(2, bits) - 1;
      if (raw < 0 || raw > max) fail('adc: raw must be 0–' + max);
      return C.acc((raw / max * vr).toFixed(4) + ' V') + C.dim('  (' + (raw / max * 100).toFixed(1) + '% of ' + vr + ' V · ESP32 ADCs are non-linear near the rails)');
    });
    def('servo', 'engineering', 'servo <angle> [minµs] [maxµs]', 'Pulse width and 50 Hz duty for a hobby servo angle.', function (a) {
      need(a, 1, 'servo 90'); var ang = num(a[0]), lo = a[1] ? num(a[1]) : 1000, hi3 = a[2] ? num(a[2]) : 2000;
      if (ang < 0 || ang > 180) fail('servo: 0–180°'); var us = lo + ang / 180 * (hi3 - lo);
      return table([['pulse', us.toFixed(0) + ' µs'], ['duty @ 50 Hz', (us / 20000 * 100).toFixed(2) + ' %'], ['16-bit LEDC count', String(Math.round(us / 20000 * 65535))]]);
    }, { x: ['servo 0', 'servo 90', 'servo 180 500 2500'] });
    def('pwm', 'engineering', 'pwm <duty %> <freq Hz> [bits]', 'PWM timing and counts.', function (a) {
      need(a, 2, 'pwm 25 5000 [8]'); var dty = num(a[0]) / 100, f = evalExpr(a[1]), b = a[2] ? num(a[2]) : 8;
      if (dty < 0 || dty > 1 || !(f > 0)) fail('pwm: duty 0–100, freq > 0');
      return table([['period', si(1 / f, 's')], ['high time', si(dty / f, 's')], ['count (' + b + '-bit)', Math.round(dty * (Math.pow(2, b) - 1)) + ' / ' + (Math.pow(2, b) - 1)]]);
    });

    /* ============================================================ MORE AVIATION (E6B) */
    def('wca', 'aviation', 'wca <TAS kt> <course°> <wind from°> <wind kt>', 'Wind triangle: heading, correction angle, groundspeed.', function (a) {
      need(a, 4, 'wca 110 270 320 20'); var tas = num(a[0]), crs = num(a[1]), wd = num(a[2]), ws = num(a[3]);
      var rel = (wd - crs) * Math.PI / 180, x = ws * Math.sin(rel) / tas; if (Math.abs(x) > 1) fail('wca: wind too strong for that airspeed');
      var w = Math.asin(x), hdg = (crs + w * 180 / Math.PI + 360) % 360, gs = tas * Math.cos(w) - ws * Math.cos(rel);
      return table([['wind correction', (w * 180 / Math.PI).toFixed(1) + '° ' + (w >= 0 ? 'right' : 'left')], ['heading', Math.round(hdg).toString().padStart(3, '0') + '°'], ['groundspeed', gs.toFixed(0) + ' kt']]);
    }, { x: ['wca 110 270 320 20'] });
    def('eta', 'aviation', 'eta <distance nm> <groundspeed kt>', 'Time en route and arrival time.', function (a) {
      need(a, 2, 'eta 145 118'); var h = num(a[0]) / num(a[1]); if (!(h > 0)) fail('eta: values must be > 0');
      var arr = new Date(Date.now() + h * 36e5);
      return table([['time en route', Math.floor(h) + 'h ' + String(Math.round(h % 1 * 60)).padStart(2, '0') + 'm'], ['ETA (local)', arr.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })], ['ETA (UTC)', String(arr.getUTCHours()).padStart(2, '0') + String(arr.getUTCMinutes()).padStart(2, '0') + 'Z']]);
    });
    def('fuel', 'aviation', 'fuel <burn per hour> <hours> [reserve minutes]', 'Trip fuel plus reserve.', function (a) {
      need(a, 2, 'fuel 8.5 2.2 45'); var b = num(a[0]), h = num(a[1]), r = a[2] ? num(a[2]) : 30;
      return table([['trip', (b * h).toFixed(1)], ['reserve (' + r + ' min)', (b * r / 60).toFixed(1)], ['total', (b * (h + r / 60)).toFixed(1)]]) + '\n' + C.dim('same units as the burn rate · planning aid only');
    });
    def('tas', 'aviation', 'tas <IAS kt> <pressure alt ft> <OAT °C>', 'Approximate true airspeed (IAS ≈ CAS).', function (a) {
      need(a, 3, 'tas 120 8000 -5'); var ias = num(a[0]), pa = num(a[1]), oat = num(a[2]);
      var P = Math.pow(1 - 6.8756e-6 * pa, 5.2559), sigma = P * 288.15 / (oat + 273.15), tas = ias / Math.sqrt(sigma);
      return 'TAS ≈ ' + C.acc(tas.toFixed(0) + ' kt') + C.dim('  (density ratio ' + sigma.toFixed(3) + ')');
    });
    def('mach', 'aviation', 'mach <TAS kt> <OAT °C>', 'Mach number from true airspeed and temperature.', function (a) {
      need(a, 2, 'mach 450 -56'); var a0 = 38.967854 * Math.sqrt(num(a[1]) + 273.15);
      return 'M ' + C.acc((num(a[0]) / a0).toFixed(3)) + C.dim('  (speed of sound ' + a0.toFixed(0) + ' kt)');
    });
    def('runway', 'aviation', 'runway <magnetic heading°>', 'Runway number and its reciprocal.', function (a) {
      need(a, 1, 'runway 287'); var h = (num(a[0]) % 360 + 360) % 360, n = Math.round(h / 10) || 36, r = (n + 18 - 1) % 36 + 1;
      return C.acc('RWY ' + String(n).padStart(2, '0') + '/' + String(r).padStart(2, '0'));
    });

    /* ============================================================ SECURITY */
    def('passgen', 'security', 'passgen [length] [-s]', 'Strong random password (-s: letters and digits only).', function (a) {
      var fa = flags(a), n = clampI(parseInt(fa.a[0], 10) || 20, 8, 128), set = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789' + (fa.f.s ? '' : '!@#$%^&*-_=+?');
      var r = new Uint32Array(n); crypto.getRandomValues(r);
      return C.acc(esc(Array.from(r).map(function (x) { return set[x % set.length]; }).join(''))) + C.dim('  ~' + Math.round(n * Math.log2(set.length)) + ' bits');
    });
    def('entropy', 'security', 'entropy <password>', 'Rough password strength (never stored).', function (a) {
      need(a, 1, 'entropy <password>'); var p = a.join(' '), pool = 0;
      if (/[a-z]/.test(p)) pool += 26; if (/[A-Z]/.test(p)) pool += 26; if (/\d/.test(p)) pool += 10; if (/[^a-zA-Z0-9]/.test(p)) pool += 33;
      var bits = Math.round(p.length * Math.log2(pool || 1)), lvl = bits < 40 ? C.err('weak') : bits < 70 ? C.warn('fair') : bits < 100 ? C.ok('strong') : C.ok('very strong');
      hist.pop(); store('ksan.history', hist);   /* keep passwords out of history */
      return '~' + bits + ' bits · ' + lvl + C.dim(' · length matters most. not saved to history.');
    }, { noglob: true });
    def('ipcalc', 'security', 'ipcalc <ip>/<prefix>', 'Subnet calculator.', function (a) {
      need(a, 1, 'ipcalc 192.168.1.42/24'); var m = a[0].match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\/(\d{1,2})$/);
      if (!m || m.slice(1, 5).some(function (o) { return +o > 255; }) || +m[5] > 32) fail('ipcalc: give an address like 10.0.0.5/24');
      var ip = ((+m[1] << 24) | (+m[2] << 16) | (+m[3] << 8) | +m[4]) >>> 0, pre = +m[5], mask = pre ? (0xffffffff << (32 - pre)) >>> 0 : 0, net = (ip & mask) >>> 0, bc = (net | ~mask) >>> 0;
      var q = function (v) { return [v >>> 24, (v >>> 16) & 255, (v >>> 8) & 255, v & 255].join('.'); };
      return table([['address', q(ip)], ['netmask', q(mask) + ' (/' + pre + ')'], ['network', q(net)], ['broadcast', q(bc)], ['hosts', pre >= 31 ? String(pre === 32 ? 1 : 2) : (bc - net - 1).toLocaleString('en-CA') + ' (' + q(net + 1) + ' – ' + q(bc - 1) + ')'], ['private', /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(q(ip)) ? 'yes' : 'no']]);
    });
    def('port', 'security', 'port [number]', 'Well-known TCP/UDP ports.', function (a) {
      var P = { 20: 'FTP data', 21: 'FTP', 22: 'SSH', 23: 'Telnet', 25: 'SMTP', 53: 'DNS', 67: 'DHCP', 80: 'HTTP', 110: 'POP3', 123: 'NTP', 143: 'IMAP', 161: 'SNMP', 389: 'LDAP', 443: 'HTTPS', 445: 'SMB', 502: 'Modbus', 993: 'IMAPS', 1883: 'MQTT', 3306: 'MySQL', 3389: 'RDP', 5432: 'PostgreSQL', 8080: 'HTTP alt', 8883: 'MQTT over TLS' };
      if (a[0]) return P[a[0]] ? C.acc(a[0]) + '  ' + esc(P[a[0]]) : C.dim('port ' + a[0] + ' has no common assignment here');
      return table(Object.keys(P).map(function (k) { return [k, P[k]]; }), ['PORT', 'SERVICE']);
    });
    def('caesar', 'security', 'caesar <shift> <text>', 'Caesar cipher (negative shift decodes).', function (a, cx) {
      need(a, 1, 'caesar 3 hello'); var s = ((parseInt(a[0], 10) % 26) + 26) % 26, t = a.slice(1).join(' ') || cx.stdin || '';
      return esc(t.replace(/[a-z]/gi, function (c) { var b = c <= 'Z' ? 65 : 97; return String.fromCharCode((c.charCodeAt(0) - b + s) % 26 + b); }));
    }, { noglob: true });
    def('rot13', 'security', 'rot13 <text>', 'ROT13 (its own inverse).', function (a, cx) { return CMD.caesar.fn(['13'].concat(a), cx); }, { noglob: true });

    /* ============================================================ MORE FUN */
    def('color', 'fun', 'color <#hex | r g b>', 'Preview a colour and convert hex ↔ RGB ↔ HSL.', function (a) {
      need(a, 1, 'color #ff4f00'); var r, g, b;
      if (a.length >= 3) { r = clampI(+a[0], 0, 255); g = clampI(+a[1], 0, 255); b = clampI(+a[2], 0, 255); }
      else { var h = a[0].replace('#', ''); if (h.length === 3) h = h.split('').map(function (x) { return x + x; }).join(''); if (!/^[0-9a-f]{6}$/i.test(h)) fail('color: use #rrggbb or r g b'); r = parseInt(h.slice(0, 2), 16); g = parseInt(h.slice(2, 4), 16); b = parseInt(h.slice(4), 16); }
      var hex = '#' + [r, g, b].map(function (x) { return x.toString(16).padStart(2, '0'); }).join(''), R = r / 255, G = g / 255, Bb = b / 255, mx = Math.max(R, G, Bb), mn = Math.min(R, G, Bb), l = (mx + mn) / 2, d = mx - mn, s = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
      var hh = !d ? 0 : mx === R ? 60 * (((G - Bb) / d) % 6) : mx === G ? 60 * ((Bb - R) / d + 2) : 60 * ((R - G) / d + 4);
      return '<span style="background:' + hex + ';border-radius:3px">' + '&nbsp;'.repeat(10) + '</span>  ' + C.acc(hex) + C.dim('  rgb(' + r + ', ' + g + ', ' + b + ')  hsl(' + Math.round((hh + 360) % 360) + ', ' + Math.round(s * 100) + '%, ' + Math.round(l * 100) + '%)');
    });
    def('clock', 'fun', 'clock', 'A big live clock (Ctrl+C to stop).', function (a, cx) {
      var el = cx.live; if (!el) fail('clock: needs a terminal'); el.dataset.live = '1';
      return longRun(function () { function draw() { var d = new Date(); el.innerHTML = CMD.banner.fn([String(d.getHours()).padStart(2, '0') + '-' + String(d.getMinutes()).padStart(2, '0') + '-' + String(d.getSeconds()).padStart(2, '0')]).replace(/\n$/, '') + '\n' + C.dim(d.toDateString() + ' · Ctrl+C to stop'); scroll(); } draw(); var t = setInterval(draw, 1000); return function () { clearInterval(t); }; });
    });
    def('life', 'fun', 'life [generations]', "Conway's Game of Life (Ctrl+C to stop).", function (a, cx) {
      var el = cx.live; if (!el) fail('life: needs a terminal'); el.dataset.live = '1';
      var W3 = 56, H3 = 18, max = clampI(parseInt(a[0], 10) || 300, 10, 2000), gen = 0, g = [];
      for (var y = 0; y < H3; y++) { g.push([]); for (var x = 0; x < W3; x++) g[y].push(Math.random() < .28 ? 1 : 0); }
      return longRun(function (done) {
        var t = setInterval(function () {
          var n = g.map(function (row, y) { return row.map(function (c, x) { var k = 0; for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) if (dy || dx) k += g[(y + dy + H3) % H3][(x + dx + W3) % W3]; return k === 3 || (c && k === 2) ? 1 : 0; }); });
          g = n; gen++;
          el.innerHTML = '<span class="c-acc">' + g.map(function (r) { return r.map(function (c) { return c ? '●' : ' '; }).join(''); }).join('\n') + '</span>\n' + C.dim('generation ' + gen + ' · Ctrl+C to stop');
          if (gen >= max) { clearInterval(t); done(); }
        }, 90);
        return function () { clearInterval(t); };
      }).then(function () { return null; });
    });

    /* ============================================================ start-up */
    function motd() {   /* minimal, unbranded welcome (run `motd` to see it) */
      var CF = api.cfg() || {}, P = CF.priority, open = api.tasks().filter(function (t) { return !t.done; }).length;
      line(C.dim(new Date().toLocaleString('en-CA', { weekday: 'long', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' }) + ' · ' + Object.keys(CMD).length + ' commands') +
        (P ? '\n' + C.acc('▲ ') + esc(P.title) : '') + '\n' + C.dim(open + ' open tasks · ') + C.link('help', 'help') + C.dim(' · ') + C.link('tour', 'tour') + C.dim(' · F1 command list'));
    }
    drawPrompt();
    if (opts.motd) motd();
    if (!opts.noFocus) setTimeout(function () { if (body.isConnected) input.focus(); }, 60);
    return { run: submit, count: Object.keys(CMD).length, focus: function () { input.focus(); } };
  };
})();
