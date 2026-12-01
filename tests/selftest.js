// Shared logic checks. Node: tests/run.mjs. Browser: index.html#selftest.
// Each test: { name, fn(LT, json) } — throws on failure.
(function (root) {
  const LT_TESTS = [];
  const T = (name, fn) => LT_TESTS.push({ name, fn });
  const eq = (a, b, msg) => {
    const A = JSON.stringify(a), B = JSON.stringify(b);
    if (A !== B) throw new Error((msg ? msg + ': ' : '') + 'expected ' + B + ' got ' + A);
  };
  const ok = (c, msg) => { if (!c) throw new Error(msg || 'assertion failed'); };
  const near = (a, b, tol, msg) => { if (!(Math.abs(a - b) <= tol)) throw new Error((msg || 'near') + ': ' + a + ' vs ' + b); };

  // Walk from start auto-following single exits until the first closure fork; return its closure edge.
  function firstClosure(LT, g, s) {
    let cur = s, prev = null, h = LT.initialHeading(g, s, '3');
    for (let i = 0; i < 10; i++) {
      const k = LT.closureEdge(g, cur, prev, '3', h);
      if (k) return k;
      const ex = LT.usefulExits(g, cur, prev, new Set(), '3', h);
      if (ex.length !== 1) return null;
      prev = cur; cur = ex[0].to; h = ex[0].dir;
    }
    return null;
  }

  T('eligible starts', (LT, json) => {
    const g = LT.buildGraph(json);
    eq(LT.eligibleStarts(g, '3'), ['1', '5', '6', '8', '9']);
  });
  T('edge px and keys', (LT, json) => {
    const g = LT.buildGraph(json);
    eq(LT.edgeKey('7', '3'), '3-7');
    eq(LT.routePx(g, ['1', '2', '5', '6', '7', '3']), 769);
  });
  T('relLane', (LT) => {
    eq(LT.relLane('E', 'N'), -1); eq(LT.relLane('E', 'S'), 1); eq(LT.relLane('E', 'E'), 0);
    eq(LT.relLane('E', 'W'), null); eq(LT.relLane('W', 'N'), 1); eq(LT.relLane('N', 'E'), 1);
  });
  T('initial heading', (LT, json) => {
    const g = LT.buildGraph(json);
    eq(['1', '5', '6', '8', '9'].map(s => LT.initialHeading(g, s, '3')), ['N', 'E', 'N', 'N', 'E']);
  });
  T('useful exits hide 125 St and backtracking', (LT, json) => {
    const g = LT.buildGraph(json);
    eq(LT.usefulExits(g, '2', '5', new Set(), '3', 'N').map(e => e.to), ['3']);
  });
  T('union sq westbound: GC right lane, 14 St straight', (LT, json) => {
    const g = LT.buildGraph(json);
    eq(LT.usefulExits(g, '7', '8', new Set(), '3', 'W').map(e => [e.to, e.lane]), [['3', 1], ['6', 0]]);
  });
  T('union sq eastbound: GC left, Atlantic straight', (LT, json) => {
    const g = LT.buildGraph(json);
    eq(LT.usefulExits(g, '7', '6', new Set(), '3', 'E').map(e => [e.to, e.lane]), [['3', -1], ['8', 0]]);
  });
  T('closure edge per start', (LT, json) => {
    const g = LT.buildGraph(json);
    eq(['1', '5', '6', '8', '9'].map(s => firstClosure(LT, g, s)), ['2-3', '2-5', '6-7', '7-8', '4-9']);
  });
  T('closed exit is listed as closed', (LT, json) => {
    const g = LT.buildGraph(json);
    const ex = LT.usefulExits(g, '5', null, new Set(['2-5']), '3', 'E');
    eq(ex.map(e => [e.to, e.lane, e.open]), [['2', -1, false], ['6', 1, true]]);
  });
  T('clockFor', (LT, json) => {
    const g = LT.buildGraph(json);
    eq(LT.clockFor(g, '1', '3'), 43); eq(LT.clockFor(g, '6', '3'), 31);
  });
  T('buildGraph rejects diagonal edge', (LT, json) => {
    const bad = JSON.parse(JSON.stringify(json)); bad.nodes[0].y += 10;
    let threw = false; try { LT.buildGraph(bad); } catch (e) { threw = true; }
    ok(threw, 'diagonal edge must throw');
  });


  // ---------- Task 3: run state machine ----------
  const DT = 1 / 60;
  // Steer toward the open exit with the shortest remaining route once signs are visible.
  function autopilot(LT, run) {
    const J = run.junction; if (!J || !LT.canTurn(run)) return [];
    const open = J.exits.filter(e => e.open);
    if (!open.length) return [];
    const len = e => (e.to === run.goal ? 0 : LT.shortestPath(run.g, e.to, run.goal, run.closed, J.node).length);
    const best = open.slice().sort((a, b) => len(a) - len(b))[0];
    if (best.lane === J.turnLane) return [];
    if (best.lane < 0) return ['left'];
    if (best.lane > 0) return ['right'];
    return [];
  }
  function simulate(LT, json, start, policy, opts, maxS) {
    const g = LT.buildGraph(json);
    const run = LT.createRun(g, Object.assign({ start }, opts || {}));
    const events = [];
    for (let t = 0; t < (maxS || 120) && run.status === 'running'; t += DT) {
      for (const e of LT.step(run, DT, policy(LT, run, t))) events.push(Object.assign({ t, dist: run.dist }, e));
    }
    return { run, events };
  }
  const idle = () => [];
  const traversed = (LT, run) => run.path.slice(1).map((n, i) => LT.edgeKey(run.path[i], n));

  T('full run per start (no obstacles)', (LT, json) => {
    const want = { '1': ['1','2','5','6','7','3'], '5': ['5','6','7','3'], '6': ['6','5','2','3'],
                   '8': ['8','9','4','3'], '9': ['9','8','7','3'] };
    for (const s in want) {
      const { run } = simulate(LT, json, s, autopilot, { obstacles: false });
      eq(run.status, 'won', 'start ' + s); eq(run.path, want[s], 'path ' + s);
      ok(run.timeLeft > 0, 'time left ' + s);
      eq(run.closed.size, 1, 'one closure ' + s);
      ok(!traversed(LT, run).includes([...run.closed][0]), 'closed edge traversed ' + s);
    }
  });
  T('closure gives >= 3 s reaction', (LT, json) => {
    for (const s of ['1', '5', '6', '8', '9']) {
      const g = LT.buildGraph(json);
      const run = LT.createRun(g, { start: s, obstacles: false });
      let lead = null;
      for (let t = 0; t < 60 && lead === null; t += DT) {
        for (const e of LT.step(run, DT, autopilot(LT, run))) if (e.type === 'closure') lead = run.elapsed;
      }
      // Real seconds from the closure until the runner reaches the gate (speed keeps ramping meanwhile).
      const gate = run.junction.gateDist, t0 = lead;
      for (let t = 0; t < 10 && run.dist < gate - 1e-6 && lead !== null; t += DT) LT.step(run, DT, autopilot(LT, run));
      lead = lead === null ? null : run.elapsed - t0;
      ok(lead !== null && lead >= 3.0, 'start ' + s + ' lead ' + lead);
    }
  });
  T('the Service change happens when its signs go up', (LT, json, net) => {
    for (const map of [json, net]) {
      const g = LT.buildGraph(map);
      for (const s of LT.eligibleStarts(g, '3')) {
        const run = LT.createRun(g, { start: s, obstacles: false });
        let J = run.junction, signs = null, closure = null;
        for (let t = 0; t < 60 && (closure === null || signs === null); t += DT) {
          const ev = LT.step(run, DT, autopilot(LT, run));
          if (run.junction !== J) { J = run.junction; signs = null; }
          if (signs === null && LT.signsUp(run)) signs = run.elapsed;
          if (ev.some(e => e.type === 'closure')) closure = run.elapsed;
        }
        ok(closure !== null && closure === signs, 'start ' + s + ': closure at ' + closure + ' s, signs at ' + signs + ' s');
      }
    }
  });
  T('blocked then recover', (LT, json) => {
    const g = LT.buildGraph(json);
    const run = LT.createRun(g, { start: '5', obstacles: false });
    let blocked = false;
    for (let t = 0; t < 20 && !blocked; t += DT) blocked = LT.step(run, DT, []).some(e => e.type === 'blocked');
    ok(blocked && run.blocked, 'blocked at fork in centre lane');
    const d0 = run.dist, t0 = run.timeLeft;
    for (let t = 0; t < 1.0 - 1e-9; t += DT) eq(LT.step(run, DT, []).filter(e => e.type === 'blocked').length, 0, 'blocked emitted once');
    eq(run.dist, d0, 'no movement while blocked'); near(t0 - run.timeLeft, 1.0, 0.02, 'clock runs while blocked');
    const passed = LT.step(run, DT, ['right']).find(e => e.type === 'pass');
    ok(passed && passed.to === '6', 'passes to 14 St'); eq(run.segment.to, '6'); eq(run.blocked, false);
  });
  T('closed lane blocks', (LT, json) => {
    const { run, events } = simulate(LT, json, '5', (LT, r) => LT.canTurn(r) ? ['left'] : [], { obstacles: false }, 15);
    ok(run.blocked, 'still blocked'); ok(!events.some(e => e.type === 'pass' && e.to === '2'), 'never passes closed edge');
  });
  T('being in the correct lane never selects a side street', (LT, json) => {
    const { run } = simulate(LT, json, '1', (LT, r, t) => t === 0 ? ['right'] : [], { obstacles: false }, 9);
    eq(run.junction.exits.map(e => e.lane), [1], 'single right turn');
    ok(run.blocked); eq(run.lane, 1); eq(run.segment, null); eq(run.turn, null);
    eq(LT.step(run, DT, ['left']).filter(e => e.type === 'pass').length, 0, 'unavailable turn rejected');
    eq(LT.step(run, DT, ['right']).filter(e => e.type === 'pass').length, 1);
    eq(run.turn.direction, 1); eq(run.lane, 0);
    for (let t = 0; t <= LT.CFG.TURN_S; t += DT) LT.step(run, DT, []);
    eq(run.turn, null);
  });
  T('a fresh input in the turn window queues the corner', (LT, json) => {
    const run = LT.createRun(LT.buildGraph(json), { start: '5', obstacles: false });
    while (!LT.canTurn(run)) LT.step(run, DT, []);
    const J = run.junction;
    LT.step(run, DT, ['right']);
    eq(J.turnLane, 1); eq(run.lane, 0); eq(run.turn, null);
    while (run.junction === J) LT.step(run, DT, []);
    eq(run.segment.to, '6'); eq(run.turn.direction, 1);
  });
  T('lane clamp and double tap', (LT, json) => {
    const run = LT.createRun(LT.buildGraph(json), { start: '5', obstacles: false });
    LT.step(run, DT, ['left', 'left']); eq(run.lane, -1);
    LT.step(run, DT, ['left']); eq(run.lane, -1);
    LT.step(run, DT, ['right', 'right', 'right']); eq(run.lane, 1);
  });
  T('no double jump', (LT, json) => {
    const run = LT.createRun(LT.buildGraph(json), { start: '5', obstacles: false });
    let jumps = 0, maxY = 0;
    for (let t = 0; t < 1.0; t += DT) {
      const ev = LT.step(run, DT, (Math.abs(t) < 1e-9 || Math.abs(t - 0.2) < DT / 2) ? ['jump'] : []);
      jumps += ev.filter(e => e.type === 'jump').length; maxY = Math.max(maxY, run.y);
    }
    eq(jumps, 1); ok(maxY > 1.2, 'jump height ' + maxY); eq(run.y, 0);
  });
  T('lose by time', (LT, json) => {
    const { run, events } = simulate(LT, json, '1', idle, { obstacles: false });
    eq(run.status, 'lost'); ok(events.some(e => e.type === 'lose')); eq(run.timeLeft, 0); eq(run.lossReason, 'time');
  });
  T('reset is clean', (LT, json) => {
    const g = LT.buildGraph(json);
    simulate(LT, json, '1', idle, { obstacles: false });
    const run = LT.createRun(g, { start: '1', obstacles: false });
    eq(run.timeLeft, LT.clockFor(g, '1', '3')); eq(run.closed.size, 0); eq(run.path, ['1']);
    eq(run.lane, 0); eq(run.hits, 0); eq(run.status, 'running'); eq(run.banner, null);
  });
  T('runProgress follows segment', (LT, json) => {
    const g = LT.buildGraph(json);
    const run = LT.createRun(g, { start: '1', obstacles: false });
    eq(LT.runProgress(run), { from: '1', to: null, t: 0, lead: 1 });
    let p = null;
    for (let t = 0; t < 30 && !p; t += DT) { LT.step(run, DT, autopilot(LT, run)); if (run.segment) p = LT.runProgress(run); }
    eq([p.from, p.to], ['1', '2']); ok(p.t >= 0 && p.t < 0.05);
  });

  // ---------- Task 4: obstacles ----------
  function runFor(LT, json, start, seconds, policy, opts) {
    const run = LT.createRun(LT.buildGraph(json), Object.assign({ start }, opts || {}));
    const events = [];
    for (let t = 0; t < seconds - 1e-9; t += DT) for (const e of LT.step(run, DT, policy(run, t))) events.push(e);
    return { run, events };
  }
  // Autopilot that dodges vehicles and jumps bags.
  function dodger(LT, run) {
    const ahead = run.obstacles.filter(o => !o.hit && !o.passed && o.z > run.dist && o.z - run.dist < 0.9 * run.speed);
    const row = ahead.length ? ahead.filter(o => o.z === Math.min(...ahead.map(a => a.z))) : [];
    const mine = row.find(o => o.lane === run.lane);
    if (mine && mine.type === 'scaffold') return mine.z - run.dist < 0.3 * run.speed && run.slideT <= 0 && run.y === 0 ? ['duck'] : [];
    if (mine && mine.type !== 'bag') {
      const free = [-1, 0, 1].filter(l => !row.some(o => o.lane === l && o.type !== 'bag'));
      const tgt = free.sort((a, b) => Math.abs(a - run.lane) - Math.abs(b - run.lane))[0];
      return [tgt < run.lane ? 'left' : 'right'];
    }
    if (mine && mine.type === 'bag' && mine.z - run.dist < 0.3 * run.speed && run.y === 0) return ['jump'];
    if (row.some(o => o.type !== 'bag')) return [];
    return autopilot(LT, run);
  }

  T('hit ends the run', (LT, json) => {
    const { run, events } = runFor(LT, json, '5', 3, () => []);
    eq(events.filter(e => e.type === 'hit').length, 1); eq(run.hits, 1);
    eq(run.status, 'lost'); eq(run.lossReason, 'hit'); ok(events.some(e => e.type === 'lose'));
    ok(run.timeLeft > 0, 'clock untouched by the crash');
  });
  T('jump clears bag', (LT, json) => {
    const { run } = runFor(LT, json, '5', 3, (r, t) => (Math.abs(t - 1.7) < DT / 2 ? ['jump'] : []));
    eq(run.hits, 0); eq(run.dodged, 1);
  });
  function runVehicle(LT, json, type, action, lead) {
    const run = LT.createRun(LT.buildGraph(json), { start: '5', obstacles: false });
    const vehicle = { z: 20, lane: 0, type, hit: false, passed: false };
    run.obstacles = [vehicle];
    let sent = false;
    for (let frame = 0; frame < 180 && run.status === 'running'; frame++) {
      const acts = [];
      if (!sent && vehicle.z - run.dist <= run.speed * lead) { acts.push(action); sent = true; }
      LT.step(run, DT, acts);
    }
    return { run, vehicle };
  }
  T('well-timed jump clears a car', (LT, json) => {
    const { run, vehicle } = runVehicle(LT, json, 'car', 'jump', LT.CFG.JUMP_S / 2);
    eq(run.hits, 0); ok(vehicle.passed); eq(run.dodged, 1);
  });
  T('landing before the car is clear still crashes', (LT, json) => {
    const { run, vehicle } = runVehicle(LT, json, 'car', 'jump', LT.CFG.JUMP_S / 2 + 0.2);
    eq(run.lossReason, 'hit'); ok(vehicle.hit);
  });
  T('the tutorial car gives >= 0.2 s to time a jump', (LT, json) => {
    const g = LT.buildGraph(json);
    let clear = 0;
    for (let f = 0; f < 300; f++) {
      const run = LT.createRun(g, { start: '5', obstacles: false });
      const car = LT.tutorialObstacles(run.speed).find(o => o.type === 'car');
      run.obstacles = [car];
      for (let i = 0; i < 400 && run.status === 'running' && !car.passed; i++) LT.step(run, DT, i === f ? ['jump'] : []);
      if (car.passed) clear++;
    }
    ok(clear * DT >= 0.2, 'jump window ' + Math.round(clear * DT * 1000) + ' ms');
  });
  T('food trucks and ice cream trucks require a lane change', (LT, json) => {
    for (const type of ['foodTruck', 'iceCreamTruck']) {
      const jumped = runVehicle(LT, json, type, 'jump', LT.CFG.JUMP_S / 2);
      eq(jumped.run.lossReason, 'hit', type); ok(jumped.vehicle.hit, type);
      const dodged = runVehicle(LT, json, type, 'left', 0.6);
      eq(dodged.run.hits, 0, type); ok(dodged.vehicle.passed, type);
    }
  });
  T('ducking slides under scaffolding', (LT, json) => {
    const { run, vehicle } = runVehicle(LT, json, 'scaffold', 'duck', 0.3);
    eq(run.hits, 0); ok(vehicle.passed); eq(run.dodged, 1);
  });
  T('scaffolding stops a standing or jumping runner', (LT, json) => {
    for (const action of ['none', 'jump']) {
      const { run, vehicle } = runVehicle(LT, json, 'scaffold', action, LT.CFG.JUMP_S / 2);
      eq(run.lossReason, 'hit', action); ok(vehicle.hit, action);
    }
    const dodged = runVehicle(LT, json, 'scaffold', 'left', 0.6);
    eq(dodged.run.hits, 0, 'lane change');
  });
  T('sliding does not get under a bag or a car', (LT, json) => {
    for (const type of ['bag', 'car']) {
      const { run } = runVehicle(LT, json, type, 'duck', 0.3);
      eq(run.lossReason, 'hit', type);
    }
  });
  T('a slide lasts SLIDE_S, a jump ends it, and ducking mid-air slides on landing', (LT, json) => {
    const g = LT.buildGraph(json);
    let run = LT.createRun(g, { start: '5', obstacles: false });
    eq(LT.step(run, DT, ['duck']).map(e => e.type), ['duck']);
    ok(run.slideT > 0 && run.y === 0, 'sliding');
    eq(LT.step(run, DT, ['duck']).filter(e => e.type === 'duck').length, 0, 'no second slide');
    for (let t = 0; t < LT.CFG.SLIDE_S; t += DT) LT.step(run, DT, []);
    eq(run.slideT, 0, 'slide over');
    LT.step(run, DT, ['duck']); LT.step(run, DT, ['jump']);
    ok(run.slideT === 0 && run.jt >= 0, 'jump ends the slide');
    run = LT.createRun(g, { start: '5', obstacles: false });
    LT.step(run, DT, ['jump']);
    for (let t = 0; t < 0.2; t += DT) LT.step(run, DT, []);
    LT.step(run, DT, ['duck']);
    ok(run.y > 0 && run.slideT === 0, 'still airborne, no slide yet');
    let slid = false;
    for (let t = 0; t < LT.CFG.JUMP_S && !slid; t += DT) slid = LT.step(run, DT, []).some(e => e.type === 'duck');
    ok(slid && run.y === 0 && run.slideT > 0, 'slides on landing');
  });
  T('the tutorial teaches a duck between the bag and the car', (LT, json) => {
    const tut = LT.tutorialObstacles(10);
    eq(tut.map(o => o.type), ['bag', 'scaffold', 'car']);
    ok(tut.every(o => o.lane === 0), 'all in the centre lane');
    const g = LT.buildGraph(json);
    let clear = 0;
    for (let f = 0; f < 400; f++) {
      const run = LT.createRun(g, { start: '5', obstacles: false });
      const sc = LT.tutorialObstacles(run.speed).find(o => o.type === 'scaffold');
      run.obstacles = [sc];
      for (let i = 0; i < 500 && run.status === 'running' && !sc.passed; i++) LT.step(run, DT, i === f ? ['duck'] : []);
      if (sc.passed) clear++;
    }
    ok(clear * DT >= 0.4, 'duck window ' + Math.round(clear * DT * 1000) + ' ms');
  });
  // A run with one clock token at z = 20 and no obstacles; `act(run)` steers.
  function runToken(LT, json, token, act) {
    const run = LT.createRun(LT.buildGraph(json), { start: '5', obstacles: false });
    run.tokens = [Object.assign({ z: 20, lane: 0, air: false, taken: false }, token)];
    const events = [];
    for (let i = 0; i < 180 && run.dist < 24; i++) for (const e of LT.step(run, DT, act ? act(run) : [])) events.push(e);
    return { run, events };
  }
  T('a clock token adds TOKEN_S, once', (LT, json) => {
    const { run, events } = runToken(LT, json, {});
    eq(events.filter(e => e.type === 'token').length, 1); eq(run.tokensTaken, 1); ok(run.tokens[0].taken);
    near(run.timeLeft, run.clock - run.elapsed + LT.CFG.TOKEN_S, 1e-9, 'clock gained TOKEN_S');
  });
  T('air tokens need a jump; tokens in another lane are missed', (LT, json) => {
    eq(runToken(LT, json, { air: true }).run.tokensTaken, 0, 'air token, no jump');
    const jump = r => (!r.jumped && 20 - r.dist <= r.speed * LT.CFG.JUMP_S / 2 ? (r.jumped = true, ['jump']) : []);
    eq(runToken(LT, json, { air: true }, jump).run.tokensTaken, 1, 'air token, jumped');
    eq(runToken(LT, json, { air: false }, jump).run.tokensTaken, 0, 'ground token, jumped over it');
    eq(runToken(LT, json, { lane: 1 }).run.tokensTaken, 0, 'other lane');
  });
  T('the run-in has a clock between the bag and the scaffolding', (LT, json) => {
    const run = LT.createRun(LT.buildGraph(json), { start: '5' });
    const tut = run.obstacles, tok = run.tokens;
    eq(tok.length, 1); eq([tok[0].lane, tok[0].air], [0, false]);
    ok(tok[0].z > tut[0].z && tok[0].z < tut[1].z, 'between the bag and the scaffolding');
  });
  T('network: clocks sit in a free lane or over a bag, on obstacle rows', (LT, json, net) => {
    const g = LT.buildGraph(net);
    let tokens = 0, runs = 0;
    for (let seed = 1; seed <= 10; seed++) for (const s of LT.eligibleStarts(g, '3')) {
      const run = LT.createRun(g, { start: s, rng: LT.mulberry32(seed) });
      for (let t = 0; t < 90 && run.status === 'running'; t += DT) LT.step(run, DT, dodger(LT, run));
      runs++; tokens += run.tokens.length - 1;
      for (const k of run.tokens.slice(1)) {
        const row = run.obstacles.filter(o => o.z === k.z), at = ' seed ' + seed + ' start ' + s;
        ok(row.length, 'token off an obstacle row' + at);
        if (k.air) ok(row.some(o => o.lane === k.lane && o.type === 'bag'), 'air token not over a bag' + at);
        else ok(!row.some(o => o.lane === k.lane), 'ground token inside an obstacle' + at);
      }
    }
    ok(tokens / runs >= 2, 'clocks per run: ' + (tokens / runs).toFixed(1));
  });
  T('score: 100 per second left plus 25 per obstacle dodged, only for a win', (LT, json) => {
    const run = LT.createRun(LT.buildGraph(json), { start: '5', obstacles: false });
    run.timeLeft = 8.26; run.dodged = 7;
    eq(LT.score(run), 0, 'not won yet');
    run.status = 'won';
    eq(LT.score(run), 826 + 175);
  });
  T('dodge left and right', (LT, json) => {
    for (const k of ['left', 'right']) {
      const { run } = runFor(LT, json, '5', 3, (r, t) => (Math.abs(t - 1.0) < DT / 2 ? [k] : []));
      eq(run.hits, 0, k); eq(run.dodged, 1, k);
    }
  });
  T('spawn rules', (LT, json) => {
    const C = LT.CFG, g = LT.buildGraph(json);
    for (let seed = 1; seed <= 40; seed++) for (const s of ['1', '5', '6', '8', '9']) {
      const run = LT.createRun(g, { start: s, rng: LT.mulberry32(seed) });
      const passes = [];
      for (let t = 0; t < 90 && run.status === 'running'; t += DT)
        for (const e of LT.step(run, DT, dodger(LT, run))) if (e.type === 'pass') passes.push(Object.assign({ sp: run.speed }, run.segment));
      const rows = new Map();
      for (const o of run.obstacles) { if (!rows.has(o.z)) rows.set(o.z, []); rows.get(o.z).push(o); }
      for (const seg of passes) for (const o of run.obstacles) {
        const end = seg.startDist + seg.len, sp = seg.sp; // windows use the speed when the segment spawned
        // Blocks too short for both clear zones use the short ones instead.
        const short = seg.len < (C.GATE_CLEAR_S + C.APPROACH_S) * sp;
        const after = short ? C.SHORT_AFTER_S : C.GATE_CLEAR_S, before = short ? C.SHORT_BEFORE_S : C.APPROACH_S;
        ok(!(o.z >= seg.startDist && o.z < seg.startDist + after * sp), 'after gate seed ' + seed);
        ok(!(o.z > end - before * sp && o.z <= end), 'approach zone seed ' + seed + ' start ' + s);
      }
      for (const [, r] of rows) ok(r.filter(o => o.type !== 'bag').length < 3, 'three vehicles');
      const zs = [...rows.keys()].sort((a, b) => a - b);
      for (let i = 1; i < zs.length; i++) ok(zs[i] - zs[i - 1] >= 1.1 * run.baseSpeed - 1e-6, 'row spacing');
    }
  });
  T('full run per start with obstacles (dodger wins)', (LT, json) => {
    const g = LT.buildGraph(json);
    for (let seed = 1; seed <= 10; seed++) for (const s of ['1', '5', '6', '8', '9']) {
      const run = LT.createRun(g, { start: s, rng: LT.mulberry32(seed) });
      for (let t = 0; t < 90 && run.status === 'running'; t += DT) LT.step(run, DT, dodger(LT, run));
      eq(run.status, 'won', 'seed ' + seed + ' start ' + s + ' hits ' + run.hits);
    }
  });

  T('network: short blocks get obstacles, clear of each turn', (LT, json, net) => {
    const g = LT.buildGraph(net);
    for (let seed = 1; seed <= 10; seed++) for (const s of LT.eligibleStarts(g, '3')) {
      const run = LT.createRun(g, { start: s, rng: LT.mulberry32(seed) }), blocks = [], at = ' seed ' + seed + ' start ' + s;
      for (let t = 0; t < 90 && run.status === 'running'; t += DT) {
        const turning = !!run.turn;
        for (const e of LT.step(run, DT, dodger(LT, run))) if (e.type === 'pass') blocks.push(run.segment);
        // Inside the turn window left/right pick the turn, so nothing may still need dodging there.
        if (LT.canTurn(run)) ok(!run.obstacles.some(o => !o.passed && o.z <= run.junction.gateDist), 'obstacle in the turn window' + at);
        if (turning && !run.turn) ok(!run.obstacles.some(o => !o.passed && o.z - run.dist < 0.6 * run.speed), 'under 0.6 s to react after a turn' + at);
      }
      eq(run.status, 'won', at);
      for (const b of blocks) ok(run.obstacles.some(o => o.z > b.startDist && o.z <= b.startDist + b.len), 'empty block ' + b.from + '-' + b.to + at);
    }
  });

  // ---------- Network map (maps/last-train-nyc.json) ----------
  T('4-way start keeps the 3 forward exits', (LT, json, net) => {
    const g = LT.buildGraph(net);
    const h = LT.initialHeading(g, '2', '3');
    eq(LT.usefulExits(g, '2', null, new Set(), '3', h).length, 3);
  });
  T('network: every start is winnable after its closure', (LT, json, net) => {
    const g = LT.buildGraph(net);
    for (const s of LT.eligibleStarts(g, '3')) {
      const p = LT.plannedRoute(g, s, '3');
      ok(p.closed, 'closure for ' + s); eq(p.path[p.path.length - 1], '3', 'route ends at goal from ' + s);
      ok(LT.routePx(g, p.path) <= 1100, 'route too long from ' + s);
      const { run } = simulate(LT, net, s, autopilot, { obstacles: false });
      eq(run.status, 'won', 'autopilot from ' + s);
    }
  });
  T('network: every street takes >= 3 s even at top speed', (LT, json, net) => {
    const C = LT.CFG, g = LT.buildGraph(net);
    for (const e of g.edges) {
      const s = e.px / (C.PX_PER_S * C.SPEED_MAX);
      ok(s >= 3, 'edge ' + e.key + ' takes ' + s.toFixed(2) + ' s');
    }
  });
  T('network: signs are up >= 3 s before every crossing', (LT, json, net) => {
    const g = LT.buildGraph(net);
    for (const s of LT.eligibleStarts(g, '3')) {
      const run = LT.createRun(g, { start: s, obstacles: false });
      let J = null, upAt = null;
      for (let t = 0; t < 90 && run.status === 'running'; t += DT) {
        for (const e of LT.step(run, DT, autopilot(LT, run))) if (e.type === 'pass') {
          const read = upAt === null ? 0 : run.elapsed - upAt;
          ok(read >= 3, 'start ' + s + ': signs at ' + e.from + ' up ' + read.toFixed(2) + ' s');
        }
        if (run.junction !== J) { J = run.junction; upAt = null; }
        if (upAt === null && LT.signsUp(run)) upAt = run.elapsed;
      }
      eq(run.status, 'won', 'start ' + s);
    }
  });
  T('network: the clock route only takes exits the game offers', (LT, json, net) => {
    const g = LT.buildGraph(net);
    for (const s of LT.eligibleStarts(g, '3')) {
      const { path, closed } = LT.plannedRoute(g, s, '3');
      let prev = null, h = LT.initialHeading(g, s, '3'), shown = false;
      for (let i = 0; i + 1 < path.length; i++) {
        const exits = LT.usefulExits(g, path[i], prev, new Set([closed]), '3', h);
        const ex = exits.find(e => e.open && e.to === path[i + 1]);
        ok(ex, 'start ' + s + ': ' + path[i] + ' -> ' + path[i + 1] + ' is not offered');
        shown = shown || exits.some(e => !e.open);
        prev = path[i]; h = ex.dir;
      }
      ok(shown, 'start ' + s + ': closure ' + closed + ' never shows as Closed');
    }
  });
  T('a start closure never targets the street behind the runner', (LT) => {
    // 4-way start 1 faces N, so 2 is behind it; 2 is also on a shortest route to 9.
    const at = { 1: [100, 100], 2: [100, 200], 3: [100, 0], 4: [200, 100], 5: [0, 100], 6: [200, 0], 7: [0, 200], 9: [200, 200] };
    const g = LT.buildGraph({
      nodes: Object.entries(at).map(([id, [x, y]]) => ({ id, label: id, x, y })),
      edges: ['1-2', '1-3', '1-4', '1-5', '2-9', '4-9', '3-6', '4-6', '5-7', '2-7'].map(k => ({ source: k.split('-')[0], target: k.split('-')[1] })),
    });
    const h = LT.initialHeading(g, '1', '9'), k = LT.closureEdge(g, '1', null, '9', h);
    ok(LT.usefulExits(g, '1', null, new Set(), '9', h).some(e => LT.edgeKey('1', e.to) === k), 'closure ' + k + ' is behind heading ' + h);
  });

  T('network: the turn hint orders a turn only when there is no way straight on', (LT, json, net) => {
    const g = LT.buildGraph(net);
    let choice = 0, forced = 0;
    for (const s of LT.eligibleStarts(g, '3')) {
      const run = LT.createRun(g, { start: s, obstacles: false });
      for (let t = 0; t < 90 && run.status === 'running'; t += DT) {
        const J = run.junction, hint = LT.turnHint(run);
        if (hint && J.turnLane === null) {
          const at = ' at ' + g.nodes.get(J.node).label + ': "' + hint + '"';
          if (J.exits.some(e => e.open && e.lane === 0)) { choice++; ok(/straight/.test(hint) && !/^Turn/.test(hint), 'offers straight on' + at); }
          else { forced++; ok(/^Turn (left|right|left or right) (now|when prompted)$/.test(hint), 'orders the turn' + at); }
        }
        LT.step(run, DT, autopilot(LT, run));
      }
    }
    ok(choice && forced, 'saw both kinds of crossing: ' + choice + ' / ' + forced);
  });
  T('speed ramps up and caps', (LT, json) => {
    const run = LT.createRun(LT.buildGraph(json), { start: '1', obstacles: false });
    const v0 = run.speed; let v1 = null, vMax = 0;
    for (let t = 0; t < 40 && run.status === 'running'; t += DT) {
      LT.step(run, DT, autopilot(LT, run));
      if (v1 === null && run.elapsed >= 1) v1 = run.speed;
      vMax = Math.max(vMax, run.speed);
    }
    ok(v1 > v0, 'faster after 1 s'); ok(vMax > v0 * 1.5, 'much faster later: ' + (vMax / v0).toFixed(2));
    ok(vMax <= v0 * LT.CFG.SPEED_MAX + 1e-9, 'capped');
  });
  T('travelTime matches simulated ramp', (LT) => {
    const v0 = LT.CFG.PX_PER_S * LT.CFG.U_PER_PX;
    let d = 0, t = 0; while (d < 400) { d += v0 * Math.min(LT.CFG.SPEED_MAX, 1 + LT.CFG.SPEED_RAMP * t) * 0.001; t += 0.001; }
    near(LT.travelTime(400), t, 0.01);
    for (const u of [50, 300, 900]) near(LT.rampDist(LT.travelTime(u)), u, 1e-6, 'rampDist inverts travelTime at ' + u);
  });
  T('the run-in signs and Service change go up 3.5 s before the start crossing', (LT, json, net) => {
    const g = LT.buildGraph(net);
    for (const s of LT.eligibleStarts(g, '3')) {
      const run = LT.createRun(g, { start: s, obstacles: false });
      let up = null, closure = null;
      while (!run.segment && run.status === 'running') {
        const ev = LT.step(run, DT, autopilot(LT, run));
        if (up === null && LT.signsUp(run)) up = run.elapsed;
        if (ev.some(e => e.type === 'closure')) closure = run.elapsed;
      }
      near(run.elapsed - up, LT.CFG.APPROACH_S, 2 * DT, 'start ' + s + ' signs');
      eq(closure, up, 'start ' + s + ' closure with the signs');
    }
  });

  T('run-in approaches the start station on the map', (LT, json) => {
    const run = LT.createRun(LT.buildGraph(json), { start: '5', obstacles: false });
    near(LT.runProgress(run).lead, 1, 1e-9, 'starts one lead-in away');
    for (let t = 0; t < LT.CFG.RUNIN_S / 2; t += DT) LT.step(run, DT, []);
    const mid = LT.runProgress(run).lead;
    ok(mid > 0.2 && mid < 0.8, 'halfway in: ' + mid);
    for (let t = 0; t < LT.CFG.RUNIN_S; t += DT) LT.step(run, DT, []);
    eq(LT.runProgress(run).lead, 0, 'arrived at the start station');
  });
  T('no tunnelling through a bag at a slow frame rate', (LT, json) => {
    const run = LT.createRun(LT.buildGraph(json), { start: '5' });
    run.elapsed = 60; // already at top speed
    for (let t = 0; t < 3; t += 0.05) LT.step(run, 0.05, []);
    eq(run.lossReason, 'hit', 'centre-lane tutorial bag must be hit even at 20 fps');
  });

  root.__LT_T = { T, eq, ok, near, firstClosure, autopilot, simulate, dodger };
  if (typeof module !== 'undefined' && module.exports) module.exports = LT_TESTS; else root.LT_TESTS = LT_TESTS;
})(typeof window !== 'undefined' ? window : globalThis);
