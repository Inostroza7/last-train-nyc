// Last Train NYC — game logic. Pure: no DOM, no THREE. Browser global `LT`, Node `module.exports`.
(function (root) {
  'use strict';
  const LT = {};
  LT.GOAL = '3';
  LT.CFG = {
    PX_PER_S: 20, RUNIN_S: 10, SLACK_S: 8, APPROACH_S: 3.5, GATE_CLEAR_S: 1.5,
    U_PER_PX: 0.85, LANE_TWEEN: 18, JUMP_S: 0.6, JUMP_H: 2.15, BAG_H: 0.8,
    RUNNER_H: 1.6, SLIDE_S: 0.7, SLIDE_H: 0.8, // a slide halves the runner's height for 0.7 s
    TOKEN_S: 2, // a clock token adds this much time
    TURN_WINDOW_S: 1.15, TURN_S: 0.55,
    KNOCK_S: 0.4, KNOCK_SPEED: 0.35,
    // Run gets faster: +2.5 % per second, capped at 1.52x, where the shortest street (92 px)
    // still keeps its signs up for 3 s.
    SPEED_RAMP: 0.025, SPEED_MAX: 1.52,
    // Short blocks: obstacles start after the turn (0.55 s) plus 0.7 s to react, and are passed
    // before the 1.15 s turn window opens. 2.65 s in all, so the shortest edge (92 px) fits at top speed.
    SHORT_AFTER_S: 1.25, SHORT_BEFORE_S: 1.4,
  };

  // Each obstacle is one or more boxes along the run (longest first): half its depth, and the
  // height band it fills, from `floor` (default 0) up to `clearance`.
  const OBSTACLES = {
    bag: [{ halfDepth: 0.6, clearance: LT.CFG.BAG_H }],
    // Cars follow their art: bonnet and boot ~0.9 high end to end, cabin and taxi sign 1.55 in the middle.
    car: [{ halfDepth: 1.1, clearance: 0.9 }, { halfDepth: 0.55, clearance: 1.55 }],
    foodTruck: [{ halfDepth: 1.25, clearance: Infinity }],
    iceCreamTruck: [{ halfDepth: 1.25, clearance: Infinity }],
    // Scaffolding: a hoarding across the lane with a gap under it; only a slide gets through.
    scaffold: [{ halfDepth: 0.3, floor: 1.1, clearance: Infinity }],
  };

  const VEC = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] };
  const byNum = (a, b) => Number(a) - Number(b);
  LT.edgeKey = (a, b) => [a, b].sort(byNum).join('-');

  LT.buildGraph = function (json) {
    const nodes = new Map(), adj = new Map(), edges = [];
    for (const n of json.nodes) {
      const id = String(n.id);
      nodes.set(id, { id, label: n.label, x: n.x, y: n.y, group: n.group || 0 });
      adj.set(id, []);
    }
    for (const e of json.edges) {
      const a = String(e.source), b = String(e.target), A = nodes.get(a), B = nodes.get(b);
      if (!A || !B) throw new Error('edge to unknown node ' + a + '-' + b);
      if (A.x !== B.x && A.y !== B.y) throw new Error('edge not axis-aligned: ' + a + '-' + b);
      adj.get(a).push(b); adj.get(b).push(a);
      edges.push({ a, b, key: LT.edgeKey(a, b), px: Math.abs(A.x - B.x) + Math.abs(A.y - B.y), group: e.group || 0 });
    }
    for (const l of adj.values()) l.sort(byNum);
    const lines = new Map((json.lines || []).map(l => [l.group, l.color]));
    return { nodes, adj, edges, lines };
  };

  LT.dirOf = function (g, a, b) {
    const A = g.nodes.get(a), B = g.nodes.get(b);
    if (A.x === B.x) return B.y < A.y ? 'N' : 'S';
    return B.x > A.x ? 'E' : 'W';
  };

  // Lane for an exit relative to heading (y-down map space): -1 left, 0 straight, 1 right, null backwards.
  LT.relLane = function (heading, dir) {
    const h = VEC[heading], d = VEC[dir];
    const dot = h[0] * d[0] + h[1] * d[1];
    if (dot === 1) return 0;
    if (dot === -1) return null;
    return h[0] * d[1] - h[1] * d[0];
  };

  // BFS by hops; neighbour order (numeric) breaks ties; never enters `avoid`.
  LT.shortestPath = function (g, from, to, closed, avoid) {
    closed = closed || new Set();
    const prev = new Map([[from, null]]), q = [from];
    while (q.length) {
      const c = q.shift();
      if (c === to) break;
      for (const n of g.adj.get(c)) {
        if (prev.has(n) || n === avoid || closed.has(LT.edgeKey(c, n))) continue;
        prev.set(n, c); q.push(n);
      }
    }
    if (!prev.has(to)) return null;
    const path = [];
    for (let c = to; c !== null; c = prev.get(c)) path.unshift(c);
    return path;
  };

  LT.routePx = function (g, path) {
    let px = 0;
    for (let i = 1; i < path.length; i++) {
      const A = g.nodes.get(path[i - 1]), B = g.nodes.get(path[i]);
      px += Math.abs(A.x - B.x) + Math.abs(A.y - B.y);
    }
    return px;
  };

  LT.eligibleStarts = function (g, goal) {
    return [...g.nodes.keys()].filter(id => {
      const p = LT.shortestPath(g, id, goal, new Set());
      return p && p.length - 1 >= 2;
    }).sort(byNum);
  };

  // Neighbours worth offering, ignoring heading: not prev, and goal reachable from them without passing cur.
  function usefulTargets(g, cur, prev, closed, goal) {
    return g.adj.get(cur).filter(n => n !== prev &&
      (n === goal || LT.shortestPath(g, n, goal, closed, cur) !== null));
  }

  LT.usefulExits = function (g, cur, prev, closed, goal, heading) {
    closed = closed || new Set();
    return usefulTargets(g, cur, prev, closed, goal)
      .map(to => {
        const dir = LT.dirOf(g, cur, to);
        return { to, dir, lane: LT.relLane(heading, dir), open: !closed.has(LT.edgeKey(cur, to)) };
      })
      .filter(e => e.lane !== null);
  };

  LT.initialHeading = function (g, start, goal) {
    // Heading that keeps the most useful exits in front (a 4-way start must drop one); N,E,S,W breaks ties.
    const targets = usefulTargets(g, start, null, new Set(), goal);
    let best = null, bestN = -1;
    for (const h of ['N', 'E', 'S', 'W']) {
      const n = targets.filter(t => LT.relLane(h, LT.dirOf(g, start, t)) !== null).length;
      if (n > bestN) { best = h; bestN = n; }
    }
    return best;
  };

  // Node at the runner's back: where they came from or, at the start, the street behind the heading.
  const behind = (g, node, prev, heading) =>
    prev ?? g.adj.get(node).find(n => LT.relLane(heading, LT.dirOf(g, node, n)) === null);

  // Edge to close at a fork (>=2 useful exits): first edge of the shortest route. Null when not a fork.
  LT.closureEdge = function (g, node, prev, goal, heading) {
    if (LT.usefulExits(g, node, prev, new Set(), goal, heading).length < 2) return null;
    const p = LT.shortestPath(g, node, goal, new Set(), behind(g, node, prev, heading));
    return p && p.length > 1 ? LT.edgeKey(node, p[1]) : null;
  };

  // Route used for the time budget: follow single exits to the first fork, then find the shortest open route.
  LT.plannedRoute = function (g, start, goal) {
    let cur = start, prev = null, h = LT.initialHeading(g, start, goal);
    const path = [start];
    for (let i = 0; i < 20 && cur !== goal; i++) {
      const k = LT.closureEdge(g, cur, prev, goal, h);
      if (k) {
        const rest = LT.shortestPath(g, cur, goal, new Set([k]), behind(g, cur, prev, h));
        return { path: path.concat(rest.slice(1)), closed: k };
      }
      const ex = LT.usefulExits(g, cur, prev, new Set(), goal, h);
      prev = cur; cur = ex[0].to; h = ex[0].dir; path.push(cur);
    }
    return { path, closed: null };
  };

  // Seconds to cover `units` from a standstill start of the ramp: v = v0 * min(MAX, 1 + R t).
  LT.travelTime = function (units) {
    const C = LT.CFG, v0 = C.PX_PER_S * C.U_PER_PX, R = C.SPEED_RAMP, M = C.SPEED_MAX;
    const t1 = (M - 1) / R, d1 = v0 * (t1 + R * t1 * t1 / 2);
    if (units <= d1) return (-1 + Math.sqrt(1 + 2 * R * units / v0)) / R;
    return t1 + (units - d1) / (v0 * M);
  };

  // Distance covered by run time t from a standing start: the inverse of travelTime.
  LT.rampDist = function (t) {
    const C = LT.CFG, v0 = C.PX_PER_S * C.U_PER_PX, R = C.SPEED_RAMP, M = C.SPEED_MAX, t1 = (M - 1) / R;
    return t <= t1 ? v0 * (t + R * t * t / 2) : v0 * (t1 + R * t1 * t1 / 2) + v0 * M * (t - t1);
  };

  LT.clockFor = function (g, start, goal) {
    const C = LT.CFG, r = LT.plannedRoute(g, start, goal), v0 = C.PX_PER_S * C.U_PER_PX;
    return Math.round(LT.travelTime(C.RUNIN_S * v0 + LT.routePx(g, r.path) * C.U_PER_PX) + C.SLACK_S);
  };

  // ---------- Run state machine ----------
  function makeJunction(run, node, prev, heading, startDist, gateDist) {
    const C = LT.CFG, g = run.g;
    const isGoal = node === run.goal;
    const exits = isGoal ? [] : LT.usefulExits(g, node, prev, run.closed, run.goal, heading);
    const closureKey = (!isGoal && !run.closureDone) ? LT.closureEdge(g, node, prev, run.goal, heading) : null;
    return {
      node, prev, exits, isGoal, gateDist, arrived: false, turnLane: null,
      isClosureFork: !!closureKey, closureKey,
      signsFrom: Math.max(startDist, gateDist - C.APPROACH_S * run.speed),
    };
  }

  LT.createRun = function (g, opts) {
    const C = LT.CFG;
    opts = Object.assign({ goal: LT.GOAL, rng: Math.random, obstacles: true }, opts);
    const start = opts.start, goal = opts.goal;
    const clock = LT.clockFor(g, start, goal);
    const run = {
      g, goal, opts, rng: opts.rng, speed: C.PX_PER_S * C.U_PER_PX, baseSpeed: C.PX_PER_S * C.U_PER_PX,
      status: 'running', clock, timeLeft: clock, elapsed: 0,
      dist: 0, lane: 0, laneX: 0, y: 0, jt: -1, slideT: 0, slideQueued: false,
      heading: LT.initialHeading(g, start, goal), path: [start], closed: new Set(), closureDone: false,
      segment: null, junction: null, turn: null, blocked: false, knockT: 0,
      obstacles: [], dodged: 0, hits: 0, banner: null, lossReason: null,
      tokens: [], tokensTaken: 0,
    };
    run.junction = makeJunction(run, start, null, run.heading, 0, C.RUNIN_S * run.speed);
    run.junction.arrived = true; // already standing on the start platform
    // The run-in starts from a standstill and speeds up a lot, so time its signs (and the
    // Service change) on the ramp: they go up exactly APPROACH_S before the runner arrives.
    run.junction.signsFrom = LT.rampDist(Math.max(0, LT.travelTime(run.junction.gateDist) - C.APPROACH_S));
    if (opts.obstacles && LT.tutorialObstacles) {
      run.obstacles = LT.tutorialObstacles(run.speed);
      run.tokens = [{ z: 2.75 * run.speed, lane: 0, air: false, taken: false }]; // first clock, between bag and scaffolding
    }
    return run;
  };

  LT.runProgress = function (run) {
    const s = run.segment;
    // Run-in: approaching the start station; `lead` is the share of the lead-in still ahead (1 -> 0).
    if (!s) return { from: run.path[0], to: null, t: 0, lead: Math.max(0, 1 - run.dist / run.junction.gateDist) };
    return { from: s.from, to: s.to, t: Math.min(1, Math.max(0, (run.dist - s.startDist) / s.len)) };
  };

  // Exit signs are up: the 3D boards, the HUD exit bar and the minimap exits all read this.
  // They stay up through the turn animation, so a short block is readable from its first metre.
  LT.signsUp = function (run) {
    const J = run.junction;
    return run.status === 'running' && !J.isGoal && run.dist >= J.signsFrom;
  };

  LT.canTurn = function (run) {
    const J = run.junction;
    return !J.isGoal && J.gateDist - run.dist <= LT.CFG.TURN_WINDOW_S * run.speed
      && J.exits.some(e => e.open && e.lane !== 0);
  };

  // HUD line under the exit bar ('' when there is no turn to make). It orders a turn only when
  // there is no open way straight on; otherwise it offers both, the no-key option first.
  LT.turnHint = function (run) {
    const J = run.junction, turns = J.exits.filter(e => e.open && e.lane !== 0);
    if (!LT.signsUp(run) || !turns.length) return '';
    const queued = turns.find(e => e.lane === J.turnLane);
    if (queued) return `Turning ${queued.lane < 0 ? 'left' : 'right'} at the intersection`;
    const directions = turns.length === 2 ? 'left or right' : turns[0].lane === -1 ? 'left' : 'right';
    const turn = `${directions} ${LT.canTurn(run) ? 'now' : 'when prompted'}`;
    return J.exits.some(e => e.open && e.lane === 0) ? `Keep straight, or turn ${turn}` : `Turn ${turn}`;
  };

  function takeExit(run, J, exit, events) {
    const C = LT.CFG, g = run.g;
    const A = g.nodes.get(J.node), B = g.nodes.get(exit.to);
    const len = (Math.abs(A.x - B.x) + Math.abs(A.y - B.y)) * C.U_PER_PX;
    run.blocked = false; run.banner = null; run.heading = exit.dir;
    run.segment = { from: J.node, to: exit.to, startDist: J.gateDist, len, entrySide: exit.lane };
    if (exit.lane !== 0) {
      run.turn = {
        direction: exit.lane, startedAt: run.elapsed, laneX: run.laneX,
        overshoot: run.dist - J.gateDist,
      };
      run.lane = run.laneX = 0;
    }
    run.junction = makeJunction(run, exit.to, J.node, exit.dir, J.gateDist, J.gateDist + len);
    events.push({ type: 'pass', from: J.node, to: exit.to });
    if (run.opts.obstacles && LT.spawnObstacles) LT.spawnObstacles(run, J.gateDist, J.gateDist + len);
  }

  LT.step = function (run, dt, actions) {
    const C = LT.CFG, events = [];
    if (run.status !== 'running') return events;
    for (const a of actions || []) {
      if (a === 'left' || a === 'right') {
        const direction = a === 'left' ? -1 : 1;
        if (LT.canTurn(run)) {
          const J = run.junction;
          if (J.exits.some(e => e.open && e.lane === direction)) J.turnLane = direction;
          continue;
        }
        const n = Math.max(-1, Math.min(1, run.lane + direction));
        if (n !== run.lane) { run.lane = n; events.push({ type: 'move' }); }
      } else if (a === 'jump' && run.jt < 0) {
        run.jt = 0; run.slideT = 0; run.slideQueued = false; events.push({ type: 'jump' });
      } else if (a === 'duck') {
        if (run.jt >= 0) run.slideQueued = true; // in the air: slide as soon as the runner lands
        else if (run.slideT <= 0) { run.slideT = C.SLIDE_S; events.push({ type: 'duck' }); }
      }
    }
    run.elapsed += dt; run.timeLeft -= dt;
    if (run.turn && run.elapsed - run.turn.startedAt >= C.TURN_S) run.turn = null;
    run.laneX += (run.lane - run.laneX) * (1 - Math.exp(-C.LANE_TWEEN * dt));
    run.slideT = Math.max(0, run.slideT - dt);
    if (run.jt >= 0) {
      run.jt += dt;
      const p = run.jt / C.JUMP_S;
      if (p < 1) run.y = C.JUMP_H * 4 * p * (1 - p);
      else {
        run.jt = -1; run.y = 0;
        if (run.slideQueued) { run.slideQueued = false; run.slideT = C.SLIDE_S; events.push({ type: 'duck' }); }
      }
    }
    run.knockT = Math.max(0, run.knockT - dt);

    run.speed = run.baseSpeed * Math.min(C.SPEED_MAX, 1 + C.SPEED_RAMP * run.elapsed);
    const v = run.blocked ? 0 : run.speed * (run.knockT > 0 ? C.KNOCK_SPEED : 1);
    run.dist += v * dt;

    const J = run.junction;
    // The Service change lands as the fork's signs go up, so they never show the closed exit as open.
    if (J.isClosureFork && !run.closureDone && run.dist >= J.signsFrom) {
      run.closed.add(J.closureKey); run.closureDone = true; run.banner = 'Service change';
      J.exits = LT.usefulExits(run.g, J.node, J.prev, run.closed, run.goal, run.heading);
      run.obstacles = run.obstacles.filter(o => !(o.z > run.dist && o.z <= J.gateDist));
      events.push({ type: 'closure', key: J.closureKey });
    }
    if (LT.collide) LT.collide(run, events);
    if (run.status !== 'running') return events;
    LT.collect(run, events);

    if (run.dist >= J.gateDist) {
      if (!J.arrived) {
        J.arrived = true; run.path.push(J.node); events.push({ type: 'arrive', node: J.node });
        if (J.isGoal) { run.status = 'won'; run.dist = J.gateDist; events.push({ type: 'win' }); return events; }
      }
      const exit = J.exits.find(e => e.open && e.lane === J.turnLane)
        || J.exits.find(e => e.open && e.lane === 0);
      if (exit) takeExit(run, J, exit, events);
      else {
        run.dist = J.gateDist;
        if (!run.blocked) { run.blocked = true; events.push({ type: 'blocked', node: J.node }); }
      }
    }
    if (run.timeLeft <= 0) { run.timeLeft = 0; run.status = 'lost'; run.lossReason = 'time'; events.push({ type: 'lose' }); }
    return events;
  };

  // ---------- Obstacles ----------
  LT.mulberry32 = function (a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  LT.tutorialObstacles = function (speed) {
    return [
      { z: 2 * speed, lane: 0, type: 'bag', hit: false, passed: false },
      { z: 3.5 * speed, lane: 0, type: 'scaffold', hit: false, passed: false },
      { z: 5 * speed, lane: 0, type: 'car', hit: false, passed: false },
    ];
  };

  // Rows between gate-clear and approach zone; spacing 1.1–1.8 s; never 3 cars in one row.
  // ponytail: no free-lane adjacency rule — 1.1 s spacing allows two lane changes, so any free lane is reachable.
  // Blocks too short for both clear zones keep only the turns clear (signs stay up while dodging).
  LT.spawnObstacles = function (run, fromDist, toDist) {
    const C = LT.CFG, sp = run.speed, rnd = run.rng;
    let a = fromDist + C.GATE_CLEAR_S * sp, b = toDist - C.APPROACH_S * sp;
    if (a > b) { a = fromDist + C.SHORT_AFTER_S * sp; b = toDist - C.SHORT_BEFORE_S * sp; }
    const pick = arr => arr[Math.floor(rnd() * arr.length)];
    for (let z = a; z <= b; z += (1.1 + 0.7 * rnd()) * sp) {
      const lanes = [-1, 0, 1].sort(() => rnd() - 0.5);
      const pattern = pick(['bag', 'car', 'bag+car', 'car+car', 'foodTruck', 'bag+iceCreamTruck', 'scaffold', 'bag+scaffold']);
      const types = pattern.split('+');
      types.forEach((type, i) => run.obstacles.push({ z, lane: lanes[i], type, hit: false, passed: false }));
      // Clocks: often one in the row's free lane; sometimes one over a bag, for a jump instead of a dodge.
      if (rnd() < 0.4) run.tokens.push({ z, lane: lanes[types.length], air: false, taken: false });
      else if (types.includes('bag') && rnd() < 0.35) run.tokens.push({ z, lane: lanes[types.indexOf('bag')], air: true, taken: false });
    }
  };

  // A clock is taken when the runner reaches it in its lane: on the ground for a ground clock,
  // in the air for one floating over a bag.
  LT.collect = function (run, events) {
    for (const t of run.tokens) {
      if (t.taken || Math.abs(run.dist - t.z) >= 0.6 || Math.abs(run.laneX - t.lane) >= 0.5) continue;
      if (t.air ? run.y < 0.6 : run.y >= 0.5) continue;
      t.taken = true; run.tokensTaken++; run.timeLeft += LT.CFG.TOKEN_S;
      events.push({ type: 'token', seconds: LT.CFG.TOKEN_S });
    }
  };

  // Score for a win: 100 per second left (clocks included) plus 25 per obstacle dodged.
  LT.score = run => (run.status === 'won' ? Math.round(run.timeLeft * 100) + run.dodged * 25 : 0);

  LT.collide = function (run, events) {
    const C = LT.CFG;
    for (const o of run.obstacles) {
      if (o.hit || o.passed) continue;
      const boxes = OBSTACLES[o.type], offset = run.dist - o.z;
      if (offset >= boxes[0].halfDepth) { o.passed = true; run.dodged++; continue; }
      const top = run.y + (run.slideT > 0 ? C.SLIDE_H : C.RUNNER_H);
      const inBox = b => Math.abs(offset) < b.halfDepth && run.y < b.clearance && top > (b.floor || 0);
      if (Math.abs(run.laneX - o.lane) >= 0.5 || !boxes.some(inBox)) continue;
      // Crash = game over (user rule). Clock is left as is for the summary.
      o.hit = true; run.hits++; run.knockT = C.KNOCK_S;
      run.status = 'lost'; run.lossReason = 'hit';
      events.push({ type: 'hit', obstacle: o }, { type: 'lose' });
      return;
    }
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = LT; else root.LT = LT;
})(typeof window !== 'undefined' ? window : globalThis);
