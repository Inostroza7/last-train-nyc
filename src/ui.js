// UI shell: layout, HUD, overlays, input, loop, pause, reset, #selftest.
(function () {
  'use strict';
  const json = JSON.parse(document.getElementById('map-data').textContent);
  const g = LT.buildGraph(json);
  const GOAL = LT.GOAL;
  const name = id => g.nodes.get(id).label;
  const ARROW = { '-1': '←', '0': '↑', '1': '→' };
  const CREDIT = 'Network extended from the Subway Switchboard map by Machine Cinema · AI Dev NYC Game Night — game schematic inspired by the New York subway, not an MTA route map.';

  document.getElementById('app').innerHTML = `
  <div id="game" class="game" data-mode="ready" tabindex="-1">
    <div class="stage" id="stage">
      <canvas id="scene" aria-label="New York street runner"></canvas>
      <div class="hud">
        <div class="timer"><span>TRAIN DEPARTS IN</span><div class="clock" id="clock">00.0</div><div class="bonus" id="bonus" aria-live="polite"></div></div>
      </div>
      <button id="btn-pause" class="pause" aria-label="Pause run"><span aria-hidden="true">Ⅱ</span></button>
      <button id="btn-mute" class="pause mute" aria-label="Mute sound (M)" aria-pressed="false">🔊</button>
      <div class="banner" id="banner" hidden>Service change</div>
      <div class="junction-guide" id="junction-guide" hidden>
        <div class="exits" id="exits"><span data-l="-1"></span><span data-l="0"></span><span data-l="1"></span></div>
        <p class="turn-hint" id="turn-hint" role="status"></p>
      </div>
      <div class="overlay" id="ov-start">
        <div class="card">
          <h1>LAST<br>TRAIN <span>NYC</span></h1>
          <p class="goal">Catch the last train at Grand Central.</p>
          <p class="where" id="where"></p>
          <p class="help">Jump bags and cars, duck under scaffolding, dodge trucks, and grab clocks for extra time. Turn at intersections.</p>
          <p class="best" id="best-start" hidden></p>
          <button id="btn-start" class="primary">Start run <span aria-hidden="true">→</span></button>
          <p class="keys"><span><kbd>←</kbd> <kbd>→</kbd> Move</span><span><kbd>Space</kbd> Jump</span><span><kbd>↓</kbd> Duck</span></p>
          <p class="touch-help">Swipe sideways to move, up to jump, down to duck.</p>
        </div>
      </div>
      <div class="overlay" id="ov-resume" hidden><div class="card"><h2>Paused</h2><button id="btn-resume" class="primary">Resume</button></div></div>
      <div class="overlay" id="ov-end" hidden>
        <div class="card">
          <h2 id="end-title"></h2>
          <p id="end-route" class="route"></p>
          <p id="end-stats" class="stats"></p>
          <p id="end-score" class="score" hidden></p>
          <button id="btn-again" class="primary"></button>
        </div>
      </div>
    </div>
    <aside class="route-panel" aria-label="Route information">
      <div class="panel-header"><span class="route-icon" aria-hidden="true">↗</span><h2>Route map</h2></div>
      <div class="map" id="map"></div>
      <div class="route-details">
        <div><span class="label">Current route</span><div class="seg" id="seg"></div></div>
        <div><span class="label">Destination</span><strong>Grand Central</strong></div>
      </div>
      <p class="credit">${CREDIT}</p>
    </aside>
    <div class="controls" id="controls">
      <button data-act="left" aria-label="Move left">←</button>
      <button data-act="duck" aria-label="Duck">Duck</button>
      <button data-act="jump" aria-label="Jump">Jump</button>
      <button data-act="right" aria-label="Move right">→</button>
    </div>
  </div>
  <div id="selftest-result" hidden></div>`;

  const $ = id => document.getElementById(id);
  const gameEl = $('game'), stage = $('stage'), canvas = $('scene');
  const minimap = createMinimap($('map'), g, GOAL);
  const scene3d = createScene(canvas, g);

  const params = new URLSearchParams(location.search);
  const starts = LT.eligibleStarts(g, GOAL);
  const pickStart = () => (starts.includes(params.get('start')) ? params.get('start') : starts[Math.floor(Math.random() * starts.length)]);

  let run, mode = 'ready', queue = [], last = null;

  // Best score of the day on this device, so a kiosk keeps it between players.
  // Storage can be off (private window, file:// in some browsers): the game just skips the record.
  const BEST_KEY = 'last-train-nyc.best';
  const today = () => new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD, local time
  const fmt = n => n.toLocaleString('en-US');
  function readBest() {
    try { const b = JSON.parse(localStorage.getItem(BEST_KEY)); return b && b.day === today() ? b.score : null; } catch (e) { return null; }
  }
  function saveBest(score) {
    try { localStorage.setItem(BEST_KEY, JSON.stringify({ day: today(), score })); } catch (e) { /* no storage: no record */ }
  }

  function newRun() {
    run = LT.createRun(g, { start: pickStart(), goal: GOAL });
    queue = []; minimap.reset();
    $('banner').hidden = true;
    $('where').textContent = `You're at ${name(run.path[0])}.`;
    const best = readBest();
    $('best-start').hidden = best === null;
    $('best-start').textContent = best === null ? '' : `Best today: ${fmt(best)}`;
    updateHud();
  }
  function focusGame() { if (document.activeElement) document.activeElement.blur(); gameEl.focus({ preventScroll: true }); }
  function begin() {
    const resuming = mode === 'paused';
    ['ov-start', 'ov-end', 'ov-resume'].forEach(id => ($(id).hidden = true));
    mode = 'running'; gameEl.dataset.mode = mode; last = null; focusGame();
    LTSound.init();
    if (resuming) LTSound.resume();
    else { LTSound.play('start', 0.7); LTSound.startMusic(); lastTick = null; }
  }
  function pause() {
    if (mode !== 'running') return;
    mode = 'paused'; gameEl.dataset.mode = mode; queue = [];
    LTSound.suspend();
    $('ov-resume').hidden = false;
    $('btn-resume').focus({ preventScroll: true });
  }
  function updateHud() {
    $('clock').textContent = run.timeLeft.toFixed(1).padStart(4, '0');
    $('clock').classList.toggle('low', run.timeLeft < 10);
    const s = run.segment, J = run.junction;
    $('seg').textContent = run.blocked ? `At ${name(J.node)} · Turn to continue`
      : s ? `${name(s.from)} → ${name(s.to)}` : `Heading to ${name(run.path[0])}`;
    $('banner').hidden = !run.banner;
    const show = LT.signsUp(run);
    const ready = LT.canTurn(run);
    const queued = J.exits.find(e => e.open && e.lane !== 0 && e.lane === J.turnLane);
    const hint = LT.turnHint(run);
    const hintEl = $('turn-hint');
    if (hintEl.textContent !== hint) hintEl.textContent = hint;
    hintEl.hidden = !hint;
    hintEl.classList.toggle('active', ready);
    $('junction-guide').hidden = !show;
    if (show) for (const cell of $('exits').children) {
      const l = Number(cell.dataset.l), e = J.exits.find(x => x.lane === l);
      cell.textContent = e ? `${ARROW[e.lane]} ${name(e.to)}` : '';
      if (e && !e.open) { const sm = document.createElement('small'); sm.textContent = 'Closed'; cell.appendChild(sm); }
      cell.className = !e ? 'empty' : e.open ? (queued === e ? 'open here' : 'open') : 'closed';
    }
  }
  function end(won) {
    mode = 'ended'; gameEl.dataset.mode = mode;
    LTSound.stopMusic(); LTSound.play(won ? 'win' : 'lose');
    const route = run.path.map(name).join(' → ');
    const obstacle = run.obstacles.find(o => o.hit);
    const obstacleName = { car: 'a car', bag: 'a bag', foodTruck: 'a food truck', iceCreamTruck: 'an ice cream truck', scaffold: 'scaffolding' }[obstacle?.type];
    $('end-title').textContent = won ? 'You caught the last train.' : run.lossReason === 'hit' ? 'You crashed.' : 'Last train departed.';
    $('end-route').textContent = route;
    $('end-stats').textContent = won
      ? `Time left ${run.timeLeft.toFixed(1)}s · Dodged ${run.dodged} · Clocks ${run.tokensTaken}`
      : `${run.lossReason === 'hit' ? 'Hit ' + obstacleName + ' · ' : ''}Reached: ${name(run.path[run.path.length - 1])}`;
    const best = readBest(), score = LT.score(run), isBest = won && (best === null || score > best);
    if (isBest) saveBest(score);
    $('end-score').textContent = won ? `Score ${fmt(score)} · ${isBest ? 'New best today!' : 'Best today ' + fmt(best)}`
      : best === null ? '' : `Best today: ${fmt(best)}`;
    $('end-score').hidden = !$('end-score').textContent;
    $('end-score').classList.toggle('new-best', isBest);
    $('btn-again').textContent = won ? 'Play again' : 'Try again';
    $('ov-end').hidden = false; $('ov-end').classList.toggle('won', won);
    $('btn-again').focus({ preventScroll: true });
  }
  const SFX = { hit: 'crash', token: 'pickup', closure: 'chime', blocked: 'blocked', jump: 'jump', duck: 'duck', move: 'lane' };
  const HONKERS = new Set(['car', 'foodTruck', 'iceCreamTruck']);
  let lastTick = null;
  // Sounds that come from state rather than events: low-time ticks and a horn for a vehicle bearing down.
  function ambientSounds() {
    if (run.timeLeft < 10) {
      const s = Math.ceil(run.timeLeft);
      if (s !== lastTick) { lastTick = s; LTSound.play('tick', 0.8); }
    }
    for (const o of run.obstacles) {
      if (o.honked || o.hit || !HONKERS.has(o.type) || o.lane !== run.lane) continue;
      const ahead = o.z - run.dist;
      if (ahead > 0 && ahead < 1.3 * run.speed) { o.honked = true; LTSound.play('horn', 0.55); }
    }
  }
  function handle(events) {
    for (const e of events) {
      if (SFX[e.type]) LTSound.play(SFX[e.type]);
      if (e.type === 'pass' && run.turn && run.turn.startedAt === run.elapsed) LTSound.play('turn');
      if (e.type === 'hit') {
        stage.classList.remove('nudge'); void stage.offsetWidth; stage.classList.add('nudge');
      } else if (e.type === 'token') {
        const b = $('bonus'); b.textContent = `+${e.seconds}s`;
        b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop');
      } else if (e.type === 'win') end(true);
      else if (e.type === 'lose') end(false);
    }
  }

  // ---- Input ----
  const KEYS = { ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right', ArrowUp: 'jump', w: 'jump', W: 'jump', ' ': 'jump', ArrowDown: 'duck', s: 'duck', S: 'duck' };
  window.addEventListener('keydown', e => {
    // Kiosk: Enter/Space starts from the title screen, resumes from pause and restarts from the end screen.
    // Key repeat is ignored, so a jump key still held through a crash does not skip the end screen.
    if ((e.key === 'Enter' || e.key === ' ') && mode !== 'running') { e.preventDefault(); if (!e.repeat) { if (mode === 'ended') newRun(); begin(); } return; }
    if (e.key === 'Escape' && mode === 'running') { e.preventDefault(); pause(); return; }
    const act = KEYS[e.key];
    if (!act) return;
    if (mode === 'running' || e.key.startsWith('Arrow')) e.preventDefault();
    if (e.repeat || mode !== 'running') return;
    queue.push(act);
  });
  let touch = null;
  stage.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; touch = { x: e.clientX, y: e.clientY }; stage.setPointerCapture(e.pointerId); });
  stage.addEventListener('pointerup', e => {
    if (!touch || mode !== 'running') { touch = null; return; }
    const dx = e.clientX - touch.x, dy = e.clientY - touch.y; touch = null;
    if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 20) queue.push(dx < 0 ? 'left' : 'right');
    else if (dy < -20) queue.push('jump');
    else if (dy > 20) queue.push('duck');
  });
  stage.addEventListener('pointercancel', () => (touch = null));
  for (const b of document.querySelectorAll('#controls button')) {
    const activate = () => { if (mode === 'running') { queue.push(b.dataset.act); focusGame(); } };
    b.addEventListener('pointerdown', e => { if (e.button === 0) { e.preventDefault(); activate(); } });
    b.addEventListener('click', e => { if (e.detail === 0) activate(); });
  }
  $('btn-start').addEventListener('click', begin);
  $('btn-pause').addEventListener('click', pause);
  const syncMute = () => { $('btn-mute').textContent = LTSound.isMuted() ? '🔇' : '🔊'; $('btn-mute').setAttribute('aria-pressed', LTSound.isMuted()); };
  $('btn-mute').addEventListener('click', () => { LTSound.toggleMute(); syncMute(); if (mode === 'running') focusGame(); });
  window.addEventListener('keydown', e => { if ((e.key === 'm' || e.key === 'M') && !e.repeat) { LTSound.toggleMute(); syncMute(); } });
  syncMute();
  $('btn-resume').addEventListener('click', begin);
  $('btn-again').addEventListener('click', () => { newRun(); begin(); });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause();
  });

  // ---- Layout ----
  function resize() {
    const r = canvas.getBoundingClientRect();
    scene3d.resize(Math.max(1, r.width), Math.max(1, r.height));
    minimap.setCompact(innerWidth < 700);
  }
  new ResizeObserver(resize).observe(canvas);

  // ---- Loop ----
  function frame(now) {
    const dt = last === null ? 0 : Math.min((now - last) / 1000, 0.05);
    last = now;
    if (mode === 'running') {
      const acts = queue; queue = [];
      handle(LT.step(run, dt, acts));
      if (run.status === 'running') ambientSounds();
      updateHud();
    }
    minimap.update(run, dt);
    scene3d.render(run, dt);
    requestAnimationFrame(frame);
  }

  // ---- Debug hooks (Playwright) and self-test ----
  window.LT_DEBUG = {
    run: () => run,
    mode: () => mode,
    start(id) { params.set('start', id); newRun(); begin(); return run.path[0]; },
    step(seconds, actions) { for (let t = 0; t < seconds; t += 1 / 60) { handle(LT.step(run, 1 / 60, t === 0 ? actions || [] : [])); } updateHud(); return run.status; },
  };
  if (location.hash === '#selftest') {
    let pass = 0; const fails = [];
    const classic = JSON.parse(document.getElementById('map-classic').textContent);
    for (const t of LT_TESTS) { try { t.fn(LT, classic, json); pass++; } catch (e) { fails.push(t.name + ': ' + e.message); } }
    const out = $('selftest-result');
    out.hidden = false;
    out.textContent = (fails.length ? 'SELFTEST FAIL ' : 'SELFTEST PASS ') + pass + '/' + LT_TESTS.length + (fails.length ? ' — ' + fails.join(' | ') : '');
    console.log(out.textContent);
  }

  newRun();
  resize();
  requestAnimationFrame(frame);
})();
