"""KSAN page generator. Writes the static HTML pages into /home/claude/ksan.
Shared chrome (head, top bar, taskbar) lives here so every page stays identical."""
import os, html
OUT = '/home/claude/ksan-gh'
os.chdir(OUT)

THEME_BTN = '''<button class="icon-btn" type="button" data-theme-toggle aria-label="Toggle light or dark theme" title="Theme">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor"/></svg>
      </button>'''
SIGNOUT = '''<button class="icon-btn" type="button" data-signout aria-label="Sign out" title="Sign out">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M10 16l-4-4 4-4M6 12h10"/></svg>
      </button>'''
CTRL = '<span class="win-ctrl"><button data-min aria-label="Minimize"></button><button data-max aria-label="Maximize"></button><button data-close aria-label="Close"></button></span>'

LINKS = [('desktop.html', 'Desktop'), ('journal.html', 'Journal'), ('projects.html', 'Projects'),
         ('garage.html', 'Garage'), ('academics.html', 'Academics'), ('os.html', 'OS'), ('klinux.html', 'KLinux'), ('apps/casino/index.html', 'High Limit Room')]

DESC = 'KSAN: a personal operating system for notes, builds and machines.'

def page(title, current, ws, body, gated=True, status=None, css=(), scripts=(), tray_extra='', desc=DESC, main_class='desktop no-icons'):
    guard = "if(sessionStorage.getItem('archive-auth')!=='1')location.replace('index.html');" if gated else ""
    nav = ''.join(f'\n      <a href="{h}"' + (' aria-current="page"' if n == current else '') + f'>{n}</a>' for h, n in LINKS)
    navblock = f'\n    <nav class="nav" aria-label="Main">{nav}\n    </nav>' if gated else ''
    if status is None:
        status = '<span class="tray-status"><span class="dot"></span>nominal</span>'
    extra_css = ''.join(f'\n  <link rel="stylesheet" href="{c}">' for c in css)
    extra_js = ''.join(f'\n  <script src="{s}" defer></script>' for s in scripts)
    main_open = f'<main id="main" class="{main_class}">' if main_class else ''
    return f'''<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex, nofollow">
  <meta name="description" content="{desc}">
  <meta name="theme-color" content="#e8e7e2" media="(prefers-color-scheme: light)">
  <meta name="theme-color" content="#0f1012" media="(prefers-color-scheme: dark)">
  <meta property="og:title" content="{title}">
  <meta property="og:description" content="{desc}">
  <meta property="og:type" content="website">
  <title>{title}</title>
  <link rel="icon" type="image/svg+xml" href="favicon.svg">
  <link rel="manifest" href="manifest.webmanifest">
  <link rel="apple-touch-icon" href="apple-touch-icon.png">
  <meta name="apple-mobile-web-app-title" content="KSAN">
  <script>try{{{guard}var d=document.documentElement,t=localStorage.getItem('archive-theme'),s=JSON.parse(localStorage.getItem('ksan.settings')||'{{}}');if(t)d.dataset.theme=t;if(s.accent&&s.accent!=='orange')d.dataset.accent=s.accent;if(s.motion==='reduce')d.dataset.motion='reduce'}}catch(e){{}}</script>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600&family=Geist+Mono:wght@400;500&display=swap">
  <link rel="stylesheet" href="style.css">{extra_css}
</head>
<body>
  <a class="skip-link" href="#main">Skip to content</a>

  <!-- ================= TOP BAR ================= -->
  <header class="topbar">
    <a class="brand" href="{'desktop.html' if gated else 'index.html'}" aria-label="KSAN home"><span class="brand-mark" aria-hidden="true"></span><span class="brand-text">ksan</span></a>{navblock}
    <div class="tray">
      {status}{tray_extra}
      <span data-clock></span>
      {THEME_BTN}{(chr(10) + '      ' + SIGNOUT) if gated else ''}
    </div>
  </header>

  {main_open}{body}{'</main>' if main_class else ''}

  <!-- ================= TASKBAR ================= -->
  <footer class="taskbar">
    <span class="taskbar-label">{ws}</span>
    <div class="tasks" data-tasks></div>
    <span class="taskbar-right" data-uptime>session 00:00:00</span>
  </footer>

  <script src="script.js"></script>{extra_js}
</body>
</html>
'''

def win(title, body, cls='span-12', meta='', wid=''):
    m = f'\n          <span class="win-meta">{meta}</span>' if meta else ''
    i = f' id="{wid}"' if wid else ''
    return f'''
      <section class="win {cls}"{i}>
        <div class="win-bar">
          <span class="win-title">{title}</span>{m}
          {CTRL}
        </div>{body}
      </section>'''

# ============================================================ sign-in (entrance)
signin = '''
  <div class="splash" data-splash role="dialog" aria-modal="true" aria-label="KSAN">
    <div class="sp-sweep" aria-hidden="true"></div>
    <div class="sp-rings" aria-hidden="true"><i></i><i></i><i></i></div>
    <div class="sp-cross" data-cross aria-hidden="true"><i class="h"></i><i class="v"></i><span data-cross-read>X 0000 · Y 0000</span></div>
    <div class="sp-c tl" aria-hidden="true"><b>KSAN</b><span>sys / entrance</span></div>
    <div class="sp-c tr" aria-hidden="true"><b data-sp-utc>--:--:--Z</b><span data-sp-date></span></div>
    <div class="sp-c bl" aria-hidden="true"><ol class="sp-log" data-sp-log></ol></div>
    <div class="sp-c br" aria-hidden="true"><b>build 2026.12</b><span>ws/00</span></div>
    <aside class="sp-side l" aria-hidden="true"><b class="sp-h">Modules</b><ul class="sp-mods" data-sp-mods></ul></aside>
    <aside class="sp-side r" aria-hidden="true"><b class="sp-h">Telemetry</b>
      <svg class="sp-hsi" viewBox="0 0 120 120" data-sp-hsi><circle cx="60" cy="60" r="54"/><g data-sp-rose></g><path class="sp-ac" d="M60 40v34M48 56h24M54 72h12"/></svg>
      <dl class="sp-tel" data-sp-tel></dl></aside>
    <div class="sp-ticker" aria-hidden="true"><div data-sp-tick></div></div>
    <div class="sp-core">
      <svg class="sp-mark" viewBox="0 0 64 64" aria-hidden="true"><rect class="sp-sq" x="6" y="6" width="52" height="52" rx="15"/><circle class="sp-dot" cx="44.5" cy="44.5" r="7.5"/></svg>
      <h1 class="sp-word" data-word aria-label="KSAN"><span>K</span><span>S</span><span>A</span><span>N</span></h1>
      <p class="sp-tag" data-sp-tag>KSAN OS · personal operating system</p>
      <p class="sp-ver"><span>v3.4</span><span>build 2026.12</span><span>42 apps</span><span>offline-ready</span></p>
      <div class="sp-bar" aria-hidden="true"><i data-sp-bar></i></div>
      <button class="sp-enter" type="button" data-enter>Press <kbd>Enter</kbd> or click to continue</button>
    </div>
  </div>

  <main id="main" class="dialog-wrap signin-wrap">
    <section class="win signin" aria-label="Sign in">
      <div class="win-body">
        <div class="signin-head"><span class="brand-mark" aria-hidden="true"></span></div>
        <form data-signin autocomplete="off" novalidate>
          <input class="input" name="username" type="text" placeholder="username" aria-label="Username" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="64" required>
          <input class="input" name="password" type="password" placeholder="password" aria-label="Password" autocomplete="off" maxlength="128" required>
          <div class="signin-row">
            <a class="btn demo-btn" href="demo.html" aria-label="View the KSAN OS demo">Demo <span aria-hidden="true">↗</span></a>
            <button class="btn primary" type="submit" aria-label="Sign in">→</button>
          </div>
          <p class="signin-msg" data-msg aria-live="polite"></p>
        </form>
      </div>
    </section>
  </main>
'''
open('index.html', 'w').write(page('ksan', '', 'ws/00', signin, gated=False, status='', main_class='', css=('splash.css',)))

# ============================================================ projects data (pages)
PROJECTS = [
  dict(slug='majin-cb', id='PRJ-003', name='M.A.J.I.N CB', pill='active', pilltxt='Active',
       blurb='ESP32 landing gear position, actuation and warning system, housed in a 3D-printed F-22 model.',
       tags=['ESP32', 'C++', 'servos', '3D print'],
       phases=[('Proposal & logic', 'done'), ('Breadboard', 'done'), ('Firmware v1', 'done'), ('Airframe print', 'now'), ('v2 upgrade', '')]),
  dict(slug='esp32-radar', id='PRJ-004', name='ESP32 sweeping radar', pill='active', pilltxt='Active',
       blurb='A servo sweeps a distance sensor across an arc while the ESP32 streams each reading to a live radar dashboard.',
       tags=['ESP32', 'servo', 'sensor', 'dashboard'],
       phases=[('Concept', 'done'), ('Hardware', 'now'), ('Firmware', ''), ('Dashboard', ''), ('Polish', '')]),
  dict(slug='civic-audio', id='PRJ-001', name='Civic audio & wiring', pill='done', pilltxt='Complete',
       blurb='Audio and wiring work on the 2007 Civic: hardwired FM transmitter and toggle-switch ignition. Complete.',
       tags=['automotive', 'wiring', 'audio'],
       phases=[('FM hardwire', 'done'), ('Ignition switches', 'done'), ('Speaker work', 'done'), ('Cleanup', 'done')]),
]
def pct(p):
    done = sum(1 for _, s in p['phases'] if s == 'done')
    return round(100 * done / len(p['phases']))

# ============================================================ desktop
ICON = {
 'journal': '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 3v18M12.5 8H16M12.5 12H16"/>',
 'projects': '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M12 12l8-4.5M12 12v9M12 12 4 7.5"/>',
 'garage': '<path d="M3 16v-3.5L5.5 8h11l3.5 4.5V16z"/><circle cx="7.5" cy="16.5" r="1.8"/><circle cx="16.5" cy="16.5" r="1.8"/>',
 'os': '<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8M12 17v4"/>',
 'readme': '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m7 10 3 2-3 2M12 15h5"/>',
 'trash': '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
}
def dicon(href, key, label, accent=False):
    return f'''
      <a class="d-icon" href="{href}">
        <span class="d-tile{' accent' if accent else ''}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true">{ICON[key]}</svg></span>{label}
      </a>'''

recent = ''.join(f'''
            <li><a href="{h}"><time>{d}</time><span class="tag {t}">{tl}</span><span class="t">{tt}</span><span class="arrow" aria-hidden="true">→</span></a></li>''' for h, d, t, tl, tt in [
    ('project-esp32-radar.html', '2026-12', 'project', 'Project', 'ESP32 sweeping radar: project opened'),
    ('garage.html#down', '2026-12', 'project', 'Garage', 'Civic down (alternator) · Camry in service'),
    ('project-civic-audio.html', '2026-12', 'project', 'Project', 'Civic audio & wiring: complete'),
    ('project-majin-cb.html', '2026-12', 'project', 'Project', 'M.A.J.I.N CB: v2 upgrade planned'),
    ('journal.html', '2026-11', 'journal', 'Journal', 'Journal opened'),
])
mini = ''.join(f'''
            <li><a href="project-{p['slug']}.html"><div class="row"><b>{p['name']}</b><span class="pill {p['pill']}">{p['pilltxt']}</span></div><p>{p['blurb']}</p></a></li>''' for p in PROJECTS)

PRIORITY_WIN = '''
        <div class="win-body prio" data-priority>
          <div class="prio-main">
            <span class="prio-label"><span class="prio-lvl" data-p-level></span>Top priority right now</span>
            <h2 class="prio-title" data-p-title>Loading…</h2>
            <p class="prio-detail" data-p-detail></p>
            <div class="prio-meta"><span class="chip-s" data-p-cat></span><span class="chip-s" data-p-due hidden></span><span class="chip-s muted" data-p-updated></span></div>
          </div>
          <div class="prio-next"><span class="label">After that</span><ol data-p-next></ol><a class="btn small" data-p-link href="projects.html" hidden>Open →</a></div>
        </div>'''

LAUNCH = [('journal.html', 'journal', 'Journal'), ('projects.html', 'projects', 'Projects'), ('garage.html', 'garage', 'Garage'), ('academics.html', 'academics', 'Academics'), ('os.html', 'os', 'KSAN OS'), ('klinux.html', 'readme', 'KLinux'), ('chess.html', 'chess', 'Chess'), ('tv.html', 'tv', 'KSAN TV'), ('apps/casino/index.html', 'casino', 'High Limit')]
ICON.update({'academics': '<path d="M2.5 9 12 4.5 21.5 9 12 13.5z"/><path d="M6.5 11v4.5c1.6 1.6 3.4 2.4 5.5 2.4s3.9-.8 5.5-2.4V11"/>', 'chess': '<path d="M9 20h6M8 17h8l-1-5h-6zM10 12V9.5L8.5 7.5 10 5h4l1.5 2.5L14 9.5V12"/>', 'tv': '<rect x="3" y="6.5" width="18" height="12.5" rx="2.5"/><path d="m8.5 3 3.5 3.5L15.5 3"/>', 'casino': '<path d="M12 2.8 20.5 12 12 21.2 3.5 12z"/><path d="M12 7.6 16 12l-4 4.4L8 12z"/>'})
launch = ''.join(f'''<a class="dl-i" href="{h}"><span class="d-tile{' accent' if k == 'os' else ''}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true">{ICON[k]}</svg></span><span>{t}</span></a>''' for h, k, t in LAUNCH)

desktop = f'''
    <nav class="dlaunch" aria-label="Quick launch">{launch}</nav>
    <div class="windows bento">
''' + win('whoami', '''
        <div class="win-body hero">
          <p class="prompt"><b>operator@ksan</b>:~$ whoami<span class="caret"></span></p>
          <h1 class="display">A personal archive of notes, logs &amp; builds.</h1>
          <p class="lede">Avionics technology student, former flight attendant, and habitual tinkerer. This is where the journal lives and where every build gets wired, repaired and written down.</p>
          <div class="actions">
            <a class="btn primary" href="os.html">Launch KSAN OS <span class="kbd">→</span></a>
            <a class="btn" href="journal.html">Open journal</a>
            <a class="btn" href="projects.html">Browse projects</a>
          </div>
        </div>''', 'span-8', '~/home', 'whoami') + win('priority.now', PRIORITY_WIN, 'span-4 prio-win', 'top priority', 'priority') + win('recent.log', f'''
        <div class="win-body">
          <ul class="log">{recent}
          </ul>
        </div>''', 'span-7', 'tail -n 5') + win('projects/', f'''
        <div class="win-body">
          <ul class="mini">{mini}
          </ul>
        </div>
        <div class="win-foot"><span>{len(PROJECTS)} items</span><a href="projects.html">open folder →</a></div>''', 'span-5') + win('system.info', '''
        <div class="win-body">
          <dl class="kv">
            <dt>Status</dt>   <dd><span class="dot"></span>All systems nominal</dd>
            <dt>Focus</dt>    <dd>Avionics coursework</dd>
            <dt>Building</dt> <dd>Gear system v2 · ESP32 radar</dd>
            <dt>Updated</dt>  <dd class="mono">2026-12-06</dd>
          </dl>
        </div>''', 'span-4') + win('school.gpa', '''
        <div class="win-body snap" data-dschool><p class="muted">Loading…</p></div>
        <div class="win-foot"><span>SAIT · Avionics</span><a href="academics.html">open academics →</a></div>''', 'span-4', 'academics') + win('garage.bay', '''
        <div class="win-body snap" data-dgarage><p class="muted">Loading…</p></div>
        <div class="win-foot"><span data-dgsum></span><a href="garage.html">open garage →</a></div>''', 'span-4', 'garage') + '''
    </div>
  '''
open('desktop.html', 'w').write(page('desktop — ksan', 'Desktop', 'ws/01', desktop, main_class='desktop no-icons', scripts=('ksan-config.js', 'garage-data.js', 'car-sketch.js', 'academics.js', 'desktop.js')))

# ============================================================ journal
journal = win('journal', '''

        <div class="split">
          <aside class="sidebar" aria-label="Journal index">
            <span class="label">Index</span>
            <div class="tree">
              <details open>
                <summary>2026</summary>
                <ul>
                  <li><details open><summary>12 · Dec</summary>
                    <ul><li><a href="#2026-12-04">04 · Sample entry</a></li></ul>
                  </details></li>
                  <li><details open><summary>11 · Nov</summary>
                    <ul>
                      <li><a href="#2026-11-18">18 · Sample entry</a></li>
                      <li><a href="#2026-11-02">02 · Archive opened</a></li>
                    </ul>
                  </details></li>
                </ul>
              </details>
            </div>
          </aside>

          <div>
            <h1 class="sr-only">Journal</h1>
            <!-- ===== NEW ENTRY TEMPLATE: copy from here ===== -->
            <article class="entry" id="2026-12-04">
              <div class="entry-head">
                <span class="date">2026-12-04</span><span>Thu</span><span>23:41</span>
                <span class="tag journal">Journal</span><span class="tag sample">sample</span>
              </div>
              <h2><a href="#2026-12-04">Write the first real entry here</a></h2>
              <p>This is sample text. Replace it with your own writing. Short paragraphs work best: what happened, what you noticed, what's next.</p>
              <p>A second paragraph if you need it. The width is capped so long entries stay comfortable to read.</p>
              <div class="entry-meta">
                <span class="tag plain">mood · —</span>
                <span class="tag plain">weather · —</span>
                <span class="tag plain">playing · —</span>
              </div>
            </article>
            <!-- ===== to here ===== -->

            <article class="entry" id="2026-11-18">
              <div class="entry-head">
                <span class="date">2026-11-18</span><span>Wed</span><span>07:12</span>
                <span class="tag journal">Journal</span><span class="tag sample">sample</span>
              </div>
              <h2><a href="#2026-11-18">Another sample entry</a></h2>
              <p>Keep entries newest-first; the index on the left jumps straight to each one.</p>
            </article>

            <article class="entry" id="2026-11-02">
              <div class="entry-head">
                <span class="date">2026-11-02</span><span>Mon</span><span>21:30</span>
                <span class="tag journal">Journal</span>
              </div>
              <h2><a href="#2026-11-02">Archive opened</a></h2>
              <p>Everything from here forward gets written down.</p>
            </article>
          </div>
        </div>''', 'span-12', '<span data-count=".entry"></span> entries')
open('journal.html', 'w').write(page('journal — ksan', 'Journal', 'ws/02', '\n    <div class="windows">' + journal + '\n    </div>\n  '))

# ============================================================ projects index
def card(p):
    t = ''.join(f'<span class="tag plain">{x}</span>' for x in p['tags'])
    now = next((n for n, s in p['phases'] if s == 'now'), 'Complete')
    return f'''
            <a class="card" href="project-{p['slug']}.html">
              <div class="thumb" aria-hidden="true"><span class="id">{p['id']}</span><span>photo pending</span></div>
              <div class="card-body">
                <div class="row"><h3>{p['name']}</h3><span class="pill {p['pill']}">{p['pilltxt']}</span></div>
                <p>{p['blurb']}</p>
                <div class="card-phase"><span>{now}</span><span>{pct(p)}%</span></div>
                <div class="progress" role="progressbar" aria-label="Phases complete" aria-valuenow="{pct(p)}" aria-valuemin="0" aria-valuemax="100"><i style="--p:{pct(p)}%"></i></div>
                <div class="stack">{t}</div>
              </div>
            </a>'''
projects = win('projects/', f'''
        <div class="win-body">
          <h1 class="sr-only">Projects</h1>
          <!-- Add a project: copy one <a class="card"> and make a matching project-*.html page.
               Progress = phases marked done on that project's page. -->
          <div class="cards">{''.join(card(p) for p in PROJECTS)}
          </div>
        </div>''', 'span-12', '<span data-count=".card"></span> items')
open('projects.html', 'w').write(page('projects — ksan', 'Projects', 'ws/03', '\n    <div class="windows">' + projects + '\n    </div>\n  '))

# ============================================================ project pages
def phases_html(p):
    return '<ol class="phases">' + ''.join(f'<li class="{s}">{n}</li>' for n, s in p['phases']) + '</ol>'

def project_page(p, body, nxt, scripts=()):
    content = f'''
    <article class="win reader">
      <div class="win-bar">
        <span class="win-title">~/projects/{p['slug']}.txt</span>
        <span class="win-meta">{pct(p)}% of phases complete</span>
        {CTRL}
      </div>
      <div class="prose">
        <header class="post-head">
          <div class="entry-head"><span class="date">{p['id']}</span><span class="pill {p['pill']}">{p['pilltxt']}</span></div>
          <h1>{p['name']}</h1>
          <p style="margin:14px 0 0;color:var(--muted)">{p['blurb']}</p>
        </header>
        {phases_html(p)}
{body}
      </div>
      <nav class="pager" aria-label="More projects">
        <a href="projects.html"><span>← back</span>All projects</a>
        <a href="project-{nxt['slug']}.html"><span>next →</span>{nxt['name']}</a>
      </nav>
    </article>
  '''
    open(f"project-{p['slug']}.html", 'w').write(page(f"{p['name']} — ksan", 'Projects', 'ws/03', content, scripts=scripts))

GEAR_DIAGRAM = '''<figure class="diagram">
          <svg viewBox="0 0 640 210" role="img" aria-label="Block diagram: selector and position switches feed the ESP32, which drives two servos, four status LEDs and a buzzer">
            <g font-family="Geist Mono, monospace" font-size="11" fill="currentColor">
              <g fill="none" stroke="currentColor" stroke-width="1.4">
                <rect x="10" y="20" width="150" height="44" rx="8"/><rect x="10" y="84" width="150" height="44" rx="8"/><rect x="10" y="148" width="150" height="44" rx="8"/>
                <rect x="250" y="62" width="140" height="88" rx="10" stroke-width="2"/>
                <rect x="480" y="20" width="150" height="44" rx="8"/><rect x="480" y="84" width="150" height="44" rx="8"/><rect x="480" y="148" width="150" height="44" rx="8"/>
                <path d="M160 42h60v50h30M160 106h90M160 170h60v-50h30M390 92h40v-50h50M390 106h90M390 120h40v50h50"/>
              </g>
              <text x="24" y="47">Gear selector · SPDT</text><text x="24" y="111">Position switch A</text><text x="24" y="175">Position switch B</text>
              <text x="272" y="100" font-size="13" font-weight="600">ESP32</text><text x="272" y="120" fill-opacity=".6">WROOM-32</text>
              <text x="494" y="47">SG90 servo ×2</text><text x="494" y="111">Status LEDs ×4</text><text x="494" y="175">Active buzzer</text>
            </g>
            <circle cx="390" cy="106" r="3" fill="#ff4f00"/>
          </svg>
          <figcaption>FIG. 01: system overview. Inputs on the left, outputs on the right.</figcaption>
        </figure>'''

project_page(PROJECTS[0], f'''
        <h2>What it is</h2>
        <p><b>M.A.J.I.N CB</b> (Monitoring &amp; Actuation Joint Interface Control Board) is an ESP32-based landing gear system for a model aircraft. A single selector commands the gear, servos move it, microswitches confirm its position, and a panel of lights and a buzzer report the result, the same way a real gear indication panel does.</p>
        {GEAR_DIAGRAM}
        <h2>Indication logic</h2>
        <p>The warning is driven by one Boolean condition: the gear is unsafe when DOWN is selected but the position sensor has not confirmed it.</p>
        <p class="callout mono">GEAR_DOWN = N<br>GEAR_UNSAFE = S · <span class="ov">N</span></p>
        <table class="spec-table">
          <tr><th>Blue LED</th><td>Gear UP selected</td></tr>
          <tr><th>Yellow LED</th><td>Gear DOWN commanded</td></tr>
          <tr><th>Green LED</th><td>Position switch confirms gear fully down</td></tr>
          <tr><th>Red LED + buzzer</th><td>Unsafe: DOWN selected, not confirmed</td></tr>
        </table>
        <h2>Hardware</h2>
        <table class="spec-table">
          <tr><th>Controller</th><td>ESP32-WROOM-32</td></tr>
          <tr><th>Actuation</th><td>Two SG90 servos, mounted back-to-back and mirrored (GPIO13, GPIO19)</td></tr>
          <tr><th>Position sensing</th><td>Micro limit switches triggered by a flag on each servo horn (GPIO5, GPIO14)</td></tr>
          <tr><th>Selector</th><td>SPDT toggle (GPIO4)</td></tr>
          <tr><th>Power</th><td>Bench DC supply to the breadboard rails</td></tr>
          <tr><th>Airframe</th><td>3D-printed 14-inch F-22 model in three pieces, peg-and-hole joinery</td></tr>
        </table>
        <h2>Status</h2>
        <p>Firmware v1 is final and working: mirrored gear servos, two position switches, a read-only Wi-Fi dashboard and a power-up self-test. An upgraded second build is planned, starting from v1: a desk-mounted console and a camera watching the whole undercarriage.</p>
        <figure>
          <div class="thumb" style="border-radius:8px;border:1px solid var(--line)"><span>build photo pending</span></div>
          <figcaption>Photos go here once the airframe print is finished.</figcaption>
        </figure>''', PROJECTS[1])

project_page(PROJECTS[1], '''
        <h2>What it is</h2>
        <p>A small servo sweeps a distance sensor back and forth across an arc. At every step the ESP32 reads the angle and the distance and sends the pair to a dashboard, which plots it the way a radar scope does: a rotating sweep line, with echoes that fade as it moves on.</p>
        <figure class="diagram radar-fig">
          <canvas class="radar-canvas" data-radar width="640" height="360" aria-label="Simulated radar sweep"></canvas>
          <figcaption>FIG. 01: simulated preview of the dashboard. Live data replaces the simulated echoes once the firmware streams real readings.</figcaption>
        </figure>
        <h2>Signal path</h2>
        <table class="spec-table">
          <tr><th>Controller</th><td>ESP32</td></tr>
          <tr><th>Sweep</th><td>Hobby servo stepping across the arc</td></tr>
          <tr><th>Ranging</th><td>Distance sensor on the servo horn (model and wiring to be logged here)</td></tr>
          <tr><th>Output</th><td>Angle + distance per step, streamed to a web dashboard</td></tr>
        </table>
        <h2>Build log</h2>
        <p class="callout">Hardware phase in progress. Log the sensor, servo pins, sweep step and refresh rate here as they're settled.</p>''', PROJECTS[2], scripts=('radar.js',))

project_page(PROJECTS[2], '''
        <h2>The car</h2>
        <table class="spec-table">
          <tr><th>Vehicle</th><td>2007 Honda Civic, 1.8L</td></tr>
          <tr><th>Odometer</th><td>~330,000 km</td></tr>
          <tr><th>Project status</th><td>Complete</td></tr>
        </table>
        <h2>Done</h2>
        <ul>
          <li>FM transmitter hardwired through an add-a-circuit fuse tap</li>
          <li>Ignition switch replaced with toggle switches</li>
          <li>Speaker and audio wiring work finished</li>
        </ul>
        <h2>What's next for the car</h2>
        <p class="callout">The audio and wiring project is done, but the Civic is now off the road with a failed alternator. That repair is tracked in the <a href="garage.html#down">garage</a>.</p>''', PROJECTS[0])

# keep post.html as an unlinked template
template = '''
    <!-- TEMPLATE: copy this file to project-yourname.html, then link it from projects.html -->
    <article class="win reader">
      <div class="win-bar">
        <span class="win-title">~/projects/template.txt</span>
        <span class="win-meta">template</span>
        ''' + CTRL + '''
      </div>
      <div class="prose">
        <header class="post-head">
          <div class="entry-head"><span class="date">PRJ-000</span><span class="pill active">Active</span></div>
          <h1>Project title</h1>
        </header>
        <ol class="phases"><li class="done">Phase one</li><li class="now">Phase two</li><li>Phase three</li></ol>
        <h2>A section heading</h2>
        <p>Paragraphs, <a href="projects.html">links</a>, <code>inline code</code>, lists, tables and figures are all styled.</p>
        <table class="spec-table"><tr><th>Label</th><td>Value</td></tr></table>
        <pre><code>// code block</code></pre>
      </div>
      <nav class="pager"><a href="projects.html"><span>← back</span>All projects</a><a href="desktop.html"><span>home →</span>Desktop</a></nav>
    </article>
  '''
open('post.html', 'w').write(page('template — ksan', 'Projects', 'ws/03', template))

# ============================================================ 404
nf = '''
  <main id="main" class="dialog-wrap">
    <section class="win dialog" role="alertdialog" aria-labelledby="err-title" aria-describedby="err-desc">
      <div class="win-bar">
        <span class="win-title">system — error</span>
        <span class="win-ctrl"><button data-close aria-label="Close" onclick="location.href='desktop.html'"></button></span>
      </div>
      <div class="win-body">
        <svg class="warn-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 2 20h20z"/><path d="M12 10v4.5M12 17v.5"/></svg>
        <div>
          <h1 id="err-title">File not found in archive</h1>
          <p id="err-desc">The page you asked for was moved, deleted, or never existed.</p>
          <p class="code">ERR_404 · FILE_NOT_FOUND</p>
        </div>
      </div>
      <div class="actions">
        <a class="btn" href="journal.html">Open journal</a>
        <a class="btn primary" href="desktop.html">Return to desktop</a>
      </div>
    </section>
  </main>
'''
open('not_found.html', 'w').write(page('404 — ksan', '', 'ws/00', nf, gated=False, main_class='',
     status='<span class="tray-status"><span class="dot" style="background:var(--accent)"></span>fault</span>'))

# ============================================================ garage shell
exec(open('/home/claude/ksan-src/garage_page.py').read())
# ============================================================ OS shell
exec(open('/home/claude/ksan-src/os_page.py').read())
exec(open('/home/claude/ksan-src/school_pages.py').read())
print('built')
