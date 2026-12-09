# executed from build.py: writes garage.html
garage_body = '''
    <section class="gx" aria-labelledby="g-h">
      <header class="gx-top">
        <div class="gx-brand"><span class="gx-logo" aria-hidden="true"><i></i></span><h1 id="g-h">Garage</h1><span class="gx-meta" data-g-meta></span></div>
        <div class="g-tabs" role="tablist" aria-label="Collection" data-g-tabs>
          <button role="tab" type="button" data-cat="operational"><span class="sdot is-operational"></span>Garage <b data-n="operational"></b></button>
          <button role="tab" type="button" data-cat="down"><span class="sdot is-down"></span>In the shop <b data-n="down"></b></button>
          <button role="tab" type="button" data-cat="target">Next up <b data-n="target"></b></button>
          <button role="tab" type="button" data-cat="dream">Dream <b data-n="dream"></b></button>
        </div>
      </header>
      <div class="garage" data-garage role="tabpanel">
        <div class="stage" data-g-stage>
          <div class="gx-lights" aria-hidden="true"><i></i><i></i><i></i></div>
          <span class="stage-num" data-g-num aria-hidden="true">01</span>
          <span class="stage-count" data-g-count></span>
          <span class="stage-badge" data-g-badge></span>
          <button class="stage-nav prev" type="button" data-g-prev aria-label="Previous vehicle"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 6-6 6 6 6"/></svg></button>
          <div class="gx-turn" aria-hidden="true"></div>
          <div class="car" data-g-car></div>
          <button class="stage-nav next" type="button" data-g-next aria-label="Next vehicle"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></button>
          <div class="gx-paint" data-g-paint></div>
        </div>
        <div class="spec" data-g-spec aria-live="polite"></div>
      </div>
      <div class="g-rail" data-g-rail aria-label="Vehicles in this collection"></div>
      <footer class="gx-keys" aria-hidden="true"><span><kbd>←</kbd><kbd>→</kbd> switch car</span><span><kbd>↵</kbd> details</span><span><kbd>P</kbd> paint</span><span><kbd>1</kbd>–<kbd>4</kbd> collection</span></footer>
    </section>

    <div class="g-modal" data-g-modal hidden>
      <div class="g-scrim" data-g-close></div>
      <section class="win g-detail" role="dialog" aria-modal="true" aria-labelledby="g-detail-title">
        <div class="win-bar">
          <span class="win-title" data-g-detail-path>vehicle.info</span>
          <span class="win-ctrl"><button data-g-close aria-label="Close details"></button></span>
        </div>
        <div class="win-body" data-g-detail></div>
      </section>
    </div>

  <!-- Vehicles are listed in garage-data.js -->
'''
open('garage.html', 'w').write(page('garage — ksan', 'Garage', 'ws/04', garage_body, css=('garage.css',), scripts=('garage-data.js', 'car-sketch.js', 'garage.js'), main_class='gx-page'))
