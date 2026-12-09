# executed from build.py: academics.html and tv.html
acad_body = '''
    <header class="pg-head">
      <span class="pg-k">sait · avionics technology</span>
      <h1>Academics</h1>
      <p>Grades by year, term and course, your GPA on the SAIT scale, deadlines, and every study tool in one place. Saved in this browser and shared with KSAN OS.</p>
    </header>
    <div class="pg-ac" data-academics-page></div>
'''
open('academics.html', 'w').write(page('academics — ksan', 'Academics', 'ws/06', acad_body, css=('academics.css',), scripts=('academics.js', 'academics-page.js'), main_class='pg'))
tv_body = '''
    <div class="pg-tv" data-tv-page></div>
'''
open('tv.html', 'w').write(page('ksan tv', '', 'ws/07', tv_body, css=('tv.css',), scripts=('tv.js',), main_class='pg pg-full'))
