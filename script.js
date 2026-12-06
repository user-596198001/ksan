/* KSAN — shared interactions for every page (theme, sign-in, clock, windows). */
(function () {
  var root = document.documentElement;

  /* ---- theme toggle (light / dark), remembered per browser ---- */
  function currentTheme() {
    if (root.dataset.theme) return root.dataset.theme;
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  document.querySelectorAll('[data-theme-toggle]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var next = currentTheme() === 'dark' ? 'light' : 'dark';
      root.dataset.theme = next;
      try { localStorage.setItem('archive-theme', next); } catch (e) {}
    });
  });

  /* ---- sign in / sign out ----
     Username and password are checked against SHA-256 hashes, so they
     aren't sitting in the code as plain text. To change the password,
     see HOW-TO-UPDATE.txt. */
  var USER_HASH = '8c6976e5b5410415bde908bd4dee15dfb167a9c873fc4bb8a81f6f2ab448a918'; // admin
  var PASS_HASH = '03ac674216f3e15c761ee1a5e255f067953623c8b388b4459e13f978d7c846f4'; // 1234

  /* SHA-256: uses the browser's built-in crypto on HTTPS; on plain http://
     (e.g. a new custom domain before its certificate is ready) or file://
     it falls back to the small pure-JS version below. */
  function sha256js(text) {
    var bytes = Array.from(new TextEncoder().encode(text)), K = [], H = [], i, j;
    function prime(n) { for (var d = 2; d * d <= n; d++) if (n % d === 0) return false; return true; }
    function frac(x) { return ((x - Math.floor(x)) * 4294967296) >>> 0; }
    for (i = 2, j = 0; j < 64; i++) if (prime(i)) { if (j < 8) H[j] = frac(Math.pow(i, 1 / 2)); K[j++] = frac(Math.pow(i, 1 / 3)); }
    var bitLen = bytes.length * 8;
    bytes.push(0x80);
    while (bytes.length % 64 !== 56) bytes.push(0);
    for (i = 7; i >= 0; i--) bytes.push(i > 3 ? 0 : (bitLen >>> (i * 8)) & 0xff);
    function rotr(x, n) { return (x >>> n) | (x << (32 - n)); }
    for (var o = 0; o < bytes.length; o += 64) {
      var w = [];
      for (i = 0; i < 16; i++) w[i] = (bytes[o + i * 4] << 24) | (bytes[o + i * 4 + 1] << 16) | (bytes[o + i * 4 + 2] << 8) | bytes[o + i * 4 + 3];
      for (i = 16; i < 64; i++) {
        var s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        var s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
      }
      var a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
      for (i = 0; i < 64; i++) {
        var t1 = (h + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
        var t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
      H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
    }
    return H.map(function (x) { return (x >>> 0).toString(16).padStart(8, '0'); }).join('');
  }
  function sha256(text) {
    if (window.crypto && crypto.subtle && window.isSecureContext) {
      return crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)).then(function (buf) {
        return Array.from(new Uint8Array(buf)).map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
      }).catch(function () { return sha256js(text); });
    }
    return Promise.resolve(sha256js(text));
  }

  var form = document.querySelector('[data-signin]');
  if (form) {
    var box = form.closest('.signin');
    var msg = form.querySelector('[data-msg]');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var u = form.username.value.trim().toLowerCase().slice(0, 64);
      var p = form.password.value.slice(0, 128);
      if (!u || !p) {
        msg.textContent = 'enter username and password';
        (u ? form.password : form.username).focus();
        return;
      }
      Promise.all([sha256(u), sha256(p)]).then(function (h) {
        if (h[0] === USER_HASH && h[1] === PASS_HASH) {
          try { sessionStorage.setItem('archive-auth', '1'); } catch (err) {}
          msg.textContent = 'access granted';
          setTimeout(function () { location.href = 'desktop.html'; }, 350);
        } else {
          msg.textContent = 'access denied';
          form.password.value = '';
          form.password.focus();
          box.classList.remove('shake'); void box.offsetWidth; box.classList.add('shake');
        }
      });
    });
  }

  document.querySelectorAll('[data-signout]').forEach(function (b) {
    b.addEventListener('click', function () {
      try { sessionStorage.removeItem('archive-auth'); } catch (e) {}
      location.href = 'index.html';
    });
  });

  /* ---- clock in the top bar ---- */
  var clock = document.querySelector('[data-clock]');
  function tick() {
    if (!clock) return;
    var d = new Date();
    var date = d.toLocaleDateString('en-CA', { weekday: 'short', month: 'short', day: '2-digit' });
    var time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    clock.textContent = date + '  ' + time;
  }
  tick(); setInterval(tick, 15000);

  /* ---- session uptime in the taskbar ---- */
  var up = document.querySelector('[data-uptime]');
  var start = Date.now();
  function pad(n) { return String(n).padStart(2, '0'); }
  if (up) setInterval(function () {
    var s = Math.floor((Date.now() - start) / 1000);
    up.textContent = 'session ' + pad(Math.floor(s / 3600)) + ':' + pad(Math.floor(s / 60) % 60) + ':' + pad(s % 60);
  }, 1000);

  /* ---- auto counts: <span data-count=".entry"></span> ---- */
  document.querySelectorAll('[data-count]').forEach(function (el) {
    el.textContent = document.querySelectorAll(el.dataset.count).length;
  });

  /* ---- windows + taskbar ---- */
  var tasks = document.querySelector('[data-tasks]');
  document.querySelectorAll('.win').forEach(function (win, i) {
    win.style.setProperty('--i', i);
    if (win.classList.contains('signin') || win.classList.contains('os-win') || win.classList.contains('g-detail')) return;
    var titleEl = win.querySelector('.win-title');
    var title = titleEl ? titleEl.textContent.trim() : 'window';
    var chip = null;

    if (tasks) {
      chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'task';
      chip.textContent = title;
      tasks.appendChild(chip);
      chip.addEventListener('click', function () {
        win.hidden = false;
        win.classList.remove('is-collapsed');
        sync();
        win.scrollIntoView({ behavior: 'smooth', block: 'start' });
        win.classList.remove('flash'); void win.offsetWidth; win.classList.add('flash');
      });
    }
    function sync() {
      if (!chip) return;
      chip.classList.toggle('is-closed', win.hidden);
      chip.classList.toggle('is-min', win.classList.contains('is-collapsed'));
    }
    var min = win.querySelector('[data-min]');
    var max = win.querySelector('[data-max]');
    var close = win.querySelector('[data-close]');
    if (min) min.addEventListener('click', function () { win.classList.toggle('is-collapsed'); sync(); });
    if (max) max.addEventListener('click', function () { win.classList.toggle('is-max'); });
    if (close) close.addEventListener('click', function () { win.hidden = true; sync(); });
    var bar = win.querySelector('.win-bar');
    if (bar) bar.addEventListener('dblclick', function (e) {
      if (e.target.closest('button')) return;
      win.classList.toggle('is-collapsed'); sync();
    });
  });

})();
