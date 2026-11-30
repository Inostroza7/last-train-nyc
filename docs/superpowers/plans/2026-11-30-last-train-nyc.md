# Last Train NYC (Phase 1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A playable, offline, single-file `index.html` lane runner with jump. You start at a random station and reach Grand Central by reading a heading-up minimap driven by the map JSON. The 3D greybox uses cubes only.

**Architecture:** The source is split into focused files under `src/`, and `build.mjs` inlines them into one `index.html`. All rules live in `src/logic.js`: pure functions, no DOM, no Three. It is tested in Node by `tests/selftest.js` (the same checks run in the browser at `index.html#selftest`). `src/minimap.js` (SVG) and `src/scene3d.js` (Three.js) only read run state. `src/ui.js` wires input, loop, HUD and overlays.

**Tech Stack:** Vanilla JS (ES2020, classic scripts), Three.js 0.149.0 UMD (`build/three.min.js`, inlined), Node 26 for build/tests, Playwright MCP for browser checks.

**Spec:** `docs/superpowers/specs/2026-11-30-last-train-nyc-design.md`

## Global Constraints

- Output: one self-contained `index.html` at the project root. It works via `file://` double-click and static hosting, with zero network requests at runtime.
- Three.js pinned to `three@0.149.0`, file `build/three.min.js`, global `THREE`.
- Map data: `01-NYC-SVG-and-JSON/02-subway-switchboard.json` and `.svg` (viewBox `0 0 1000 500`). Node IDs stay strings; edges are undirected.
- `GOAL = "3"` (Grand Central). The JSON's `start` and `exampleGoal` are ignored.
- All visible text is in English. Copy is fixed:
  - "Last Train NYC"
  - "Catch the last train at Grand Central."
  - "Start run"
  - "Move left or right to dodge, jump over bags, and choose your route."
  - "Service change"
  - "Closed"
  - "You caught the last train."
  - "Play again"
  - "Last train departed."
  - "Try again"
  - "Resume"
  - "−2s"
  - Credit: "Subway Switchboard map by Machine Cinema · AI Dev NYC Game Night — game schematic inspired by the New York subway, not an MTA route map."
- Controls:
  - ←/→ and A/D move one lane (key repeat ignored).
  - ↑, W and Space jump.
  - Horizontal swipe ≥20 px moves a lane; upward swipe ≥20 px jumps.
  - Three touch buttons: ←, Jump, →.
  - `dt` clamped to 0.05 s.
- Penalty: −2 s per obstacle, at most once per obstacle.
- Reaction window: at least 3 s from the closure to the gate, with no obstacles in it.
- Verify the layout at 1440×900 and 390×844.
- The project is not a git repo, and the user has not asked for commits, so there are **no commit steps**. Checkpoints are the test commands.

## Review Focus

1. **Lane input while already blocked at a gate.** Moving into the open lane must release the runner at once; moving into another closed or non-exit lane must keep them blocked. Test: `blocked then recover` (Task 3).
2. **Rapid double tap or a tap mid-jump.** Two presses move exactly two lanes, clamped to [−1, 1]; a jump input mid-air is ignored. Test: `lane clamp and double tap`, `no double jump` (Task 3).
3. **Tab hidden mid-run.** No time passes while hidden, and play resumes only on Resume. Verified in the browser (Task 7, step 5) because it is DOM-driven.
4. **Reset after a win or loss.** The new run has a full clock, empty `closed`, a 1-entry path, lane 0, no obstacles hit, and arrows work without clicking. Test: `reset is clean` (Task 3) plus a browser check (Task 8).
5. **Window resize or rotation mid-run.** The canvas and minimap refit with no stretch. Browser check (Task 8) at both sizes, switching between them mid-run.

---

## File Structure

| File | Responsibility |
|---|---|
| `src/logic.js` | Graph, routing, lane mapping, run state machine, obstacles, collisions, clock. Exposes `LT` (global in browser, `module.exports` in Node). |
| `src/minimap.js` | `createMinimap(container, graph, goal)`: heading-up rotating SVG built from the original SVG's edges/nodes plus the game overlay. |
| `src/scene3d.js` | `createScene(canvas)`: Three.js greybox that renders a run. |
| `src/ui.js` | Boot, layout state, HUD, overlays, input, rAF loop, visibility pause, reset, `#selftest` runner. |
| `src/style.css` | Layout (desktop side panel / mobile stack), HUD, overlays, buttons. |
| `src/index.template.html` | Skeleton with `<!--INLINE:...-->` markers. |
| `tests/selftest.js` | `LT_TESTS`: an array of `{name, fn}`, where `fn(LT, assert)` throws on failure. Shared by Node and the browser. |
| `tests/run.mjs` | Node runner: loads `src/logic.js`, the JSON and `tests/selftest.js`, and prints `PASS n/n` or the failures; exit code 1 on failure. |
| `build.mjs` | Inlines the CSS, JSON, SVG, vendor Three.js, `src/*.js` and `tests/selftest.js` into `index.html`. |
| `vendor/three.min.js` | Three.js 0.149.0 UMD, fetched once. |

---

### Task 1: Scaffold, vendor Three.js, build pipeline

**Files:**
- Create: `build.mjs`, `src/index.template.html`, `src/style.css` (minimal), `src/ui.js` (stub), `src/logic.js` (stub exporting `LT = {}`), `src/minimap.js` (stub), `src/scene3d.js` (stub), `tests/selftest.js` (empty array), `tests/run.mjs`, `vendor/three.min.js`

**Interfaces:**
- Produces:
  - `node build.mjs` writes `index.html`.
  - Template marker syntax: `<!--INLINE:path-->` is replaced by the file's text. `.css` → `<style>`, `.js` → `<script>`, `.json` → `<script type="application/json" id="map-data">`, `.svg` → raw markup inside `<template id="map-svg">`.
  - `node tests/run.mjs` prints `PASS <n>/<n>`.

- [ ] **Step 1: Vendor Three.js**

Run: `mkdir -p vendor /private/tmp/claude-501/-Users-inostroza-Codebase-DL-Hackaton/36acff33-11bd-498b-9199-d49e198a381c/scratchpad/three && cd /private/tmp/claude-501/-Users-inostroza-Codebase-DL-Hackaton/36acff33-11bd-498b-9199-d49e198a381c/scratchpad/three && npm pack three@0.149.0 && tar xzf three-0.149.0.tgz && cp package/build/three.min.js /Users/inostroza/Codebase/DL-Hackaton/vendor/`
Expected: `vendor/three.min.js` exists (~600 KB), and its first line contains `three.js` with a license header for r149.

- [ ] **Step 2: Write the template, stubs and `build.mjs`.** The template loads, in order: style, map JSON, map SVG template, three, logic, minimap, scene3d, selftest, ui. Each script is a classic `<script>`, with no modules (required for `file://`). `build.mjs` fails loudly when a marker's file is missing.

- [ ] **Step 3: Build and verify there are no external URLs**

Run: `node build.mjs && grep -Eo '(src|href)="https?://[^"]+"' index.html | wc -l && node tests/run.mjs`
Expected: `0`, then `PASS 0/0`.

- [ ] **Step 4: Open in the browser.** Playwright navigates to `file:///Users/inostroza/Codebase/DL-Hackaton/index.html`, and `typeof THREE.WebGLRenderer` evaluates to `"function"`. The console has no errors and there are no network requests besides the file itself.

---

### Task 2: Graph, routing and lane mapping

**Files:**
- Modify: `src/logic.js`
- Test: `tests/selftest.js`

**Interfaces:**
- Produces (all on `LT`):
  - `GOAL = "3"`
  - `buildGraph(json) → {nodes: Map<string,{id,label,x,y}>, adj: Map<string,string[]>, edges: [{a,b,key,px}]}`. Neighbours are sorted by numeric id. `px = |dx|+|dy|`. Throws if an edge is not axis-aligned.
  - `edgeKey(a,b) → string`, sorted numerically and joined with `-` (`"3-7"`).
  - `dirOf(g, a, b) → 'N'|'E'|'S'|'W'`, map space with y down.
  - `relLane(heading, dir) → -1|0|1|null`, where null means backwards.
  - `shortestPath(g, from, to, closed:Set<string>, avoid?:string) → string[]|null`. BFS, fewest hops, neighbour order breaks ties; never passes through `avoid`.
  - `routePx(g, path) → number`
  - `eligibleStarts(g, goal) → string[]`, the ids with hop distance ≥2.
  - `usefulExits(g, cur, prev, closed, goal, heading) → [{to, dir, lane, open}]`. Spec 7.4: an exit is listed when `to !== prev`, it isn't backwards, and the goal is reachable from `to` while avoiding `cur`, using open edges **plus** the edge itself. `open = !closed.has(key)`. A closed exit is listed only when it was useful before closing, so the sign can say "Closed".
  - `initialHeading(g, start, goal) → dir`. The first of N, E, S, W for which no useful exit is backwards.
  - `closureEdge(g, node, prev, goal, heading) → key|null`. Returns the key of the first edge on `shortestPath(node→goal, avoid prev)` when `usefulExits` gives ≥2; otherwise null.
  - `clockFor(g, start, goal) → integer seconds`. Simulates the closure at the first fork, then `Math.round(CFG.RUNIN_S + routePx(post-closure shortest route)/CFG.PX_PER_S + CFG.SLACK_S)`.
  - `CFG = {PX_PER_S: 26.5, RUNIN_S: 8, SLACK_S: 8, APPROACH_S: 3.5, CLOSE_LEAD_S: 3.5, GATE_CLEAR_S: 1.5, U_PER_PX: 0.5, LANE_TWEEN: 18, JUMP_S: 0.6, JUMP_H: 1.6, BAG_H: 0.8, HIT_PENALTY: 2, KNOCK_S: 0.4, KNOCK_SPEED: 0.35}`. These are tuning knobs; Task 8 may change only the first three and the jump values.

`relLane` rule (y down): `v(N)=(0,-1), v(E)=(1,0), v(S)=(0,1), v(W)=(-1,0)`; `dot = h·d`, `cross = h.x*d.y − h.y*d.x`; lane = `dot===1 ? 0 : dot===-1 ? null : cross`.

- [ ] **Step 1: Write failing tests** in `tests/selftest.js`. Assertions use the parsed JSON, `g = LT.buildGraph(json)`:

```js
// 'eligible starts'
eq(LT.eligibleStarts(g,'3'), ['1','5','6','8','9']);
// 'relLane'
eq(LT.relLane('E','N'), -1); eq(LT.relLane('E','S'), 1); eq(LT.relLane('E','E'), 0);
eq(LT.relLane('E','W'), null); eq(LT.relLane('W','N'), 1); eq(LT.relLane('N','E'), 1);
// 'initial heading'
eq(['1','5','6','8','9'].map(s=>LT.initialHeading(g,s,'3')), ['N','E','N','N','E']);
// 'useful exits hide 125 St and backtracking'
eq(LT.usefulExits(g,'2','5',new Set(),'3','N').map(e=>e.to), ['3']);
// 'union sq westbound: GC is right lane, 14 St straight'
eq(LT.usefulExits(g,'7','8',new Set(),'3','W').map(e=>[e.to,e.lane]), [['3',1],['6',0]]);
// 'union sq eastbound: GC left, Atlantic straight'
eq(LT.usefulExits(g,'7','6',new Set(),'3','E').map(e=>[e.to,e.lane]), [['3',-1],['8',0]]);
// 'closure edge per start'
eq(['1','5','6','8','9'].map(firstClosure), ['2-3','2-5','6-7','7-8','4-9']);
// 'closed exit is listed as closed'
const ex = LT.usefulExits(g,'5',null,new Set(['2-5']),'3','E');
eq(ex.map(e=>[e.to,e.lane,e.open]), [['2',-1,false],['6',1,true]]);
// 'clockFor'
eq(LT.clockFor(g,'1','3'), 45); eq(LT.clockFor(g,'6','3'), 31);
```

`firstClosure(s)` is a test helper. It walks from `s` with `initialHeading`, auto-following single exits, until `closureEdge` returns non-null. `eq` is a deep-equal helper defined at the top of `selftest.js`.

- [ ] **Step 2: Run and confirm the tests fail.** Run `node tests/run.mjs`. Expected: FAIL naming `eligible starts` and the others.
- [ ] **Step 3: Implement the interfaces above in `src/logic.js`.**
- [ ] **Step 4: Run.** `node tests/run.mjs` → `PASS 9/9`.

---

### Task 3: Run state machine (movement, jump, gates, closure, win/lose, reset)

**Files:**
- Modify: `src/logic.js`
- Test: `tests/selftest.js`

**Interfaces:**
- Consumes: everything from Task 2.
- Produces:
  - `createRun(g, {start, goal='3', rng=Math.random, obstacles=true}) → run`
  - `step(run, dt, actions: Array<'left'|'right'|'jump'>) → events[]`
  - `runProgress(run) → {from, to, t}`, the minimap interpolation (`to` is null during the run-in).
  - `run` fields read by renderers:
    - `status` ('running'|'won'|'lost'), `timeLeft`, `clock`, `dist`, `lane` (int target), `laneX` (float), `y` (jump height);
    - `heading`, `path` (string[]), `closed` (Set);
    - `junction: {node, exits, isClosureFork, gateDist, signsFrom}|null`;
    - `segment: {from, to, startDist, len}|null`;
    - `blocked` (bool), `knockT`, `obstacles` (see Task 4), `dodged`, `hits`, `banner` ('Service change'|null).
  - Event shapes:
    - `{type:'move'}`, `{type:'jump'}`, `{type:'hit', obstacle}`, `{type:'closure', key}`;
    - `{type:'blocked', node}` (once per block episode), `{type:'pass', from, to}`, `{type:'arrive', node}`;
    - `{type:'win'}`, `{type:'lose'}`.

Rules (spec 7.5–7.8):
- **Speed:** `speed = CFG.PX_PER_S * CFG.U_PER_PX` in units/s. During `knockT > 0` it is multiplied by `KNOCK_SPEED`; when blocked it is 0.
- **Clock:** `timeLeft −= dt` every running step, blocked or not. Reaching ≤0 → `lose`.
- **Lane:**
  - `laneX += (lane − laneX)*(1 − exp(−LANE_TWEEN*dt))`.
  - `'left'`/`'right'` change `lane` by ±1, clamped to [−1, 1].
  - `'jump'` only when `y === 0`; `y = JUMP_H*4*p*(1−p)` with `p = jt/JUMP_S`.
- **Run-in:**
  - `segment = null`; `junction` is the start node, with exits from `initialHeading` and `gateDist = RUNIN_S*speed`.
  - On creation, mark the junction `isClosureFork` when `closureEdge ≠ null`.
- **New segment toward `n`:** compute `junction` for `n` immediately (exits use the post-turn heading). `isClosureFork` is true only if no closure has happened yet and `closureEdge` returns non-null.
- **Closure:**
  - When `gateDist − dist ≤ CLOSE_LEAD_S*speed` on the closure fork: `closed.add(key)`, recompute exits, set `banner = 'Service change'`, and remove obstacles with `dist < z ≤ gateDist`.
  - Emit `closure` once per run.
- **Gate:** when `dist ≥ gateDist`:
  - Settled lane = `lane` if `|laneX − lane| < 0.15`, else none.
  - Auto: a junction with exactly one open exit that is not the closure fork takes it, regardless of lane.
  - Otherwise the runner takes the open exit whose `lane` equals the settled lane.
  - If neither applies: `blocked = true`, `dist = gateDist`, and emit `blocked` once.
  - When an exit is taken: `pass`, start the new segment, clear `banner`.
- **Arrival:** reaching the segment end ⇒ push `to` onto `path` and emit `arrive`. If `to === goal`, set `status = 'won'` and emit `win`.

- [ ] **Step 1: Write failing tests.** `autopilot(run)` is a test helper. Once signs are visible, it emits `left`/`right` toward the lane of the open exit with the shortest remaining route. `simulate(start, policy, maxS=120)` steps at `dt = 1/60`.

```js
// 'full run per start (no obstacles)'
const want = {'1':['1','2','5','6','7','3'],'5':['5','6','7','3'],'6':['6','5','2','3'],
              '8':['8','9','4','3'],'9':['9','8','7','3']};
for (const s in want){ const r = simulate(s, autopilot, {obstacles:false});
  eq(r.status,'won'); eq(r.path, want[s]); ok(r.timeLeft > 0);
  ok(!traversed(r).includes(closedKeyOf(r))); }
// 'closure gives >= 3 s reaction': time between 'closure' event and the gate is >= 3.0 s
// 'blocked then recover': start '5', no input until blocked event (lane 0 is not an exit);
//   hold 1.0 s -> dist unchanged, timeLeft dropped by 1.0±0.02; press 'right' ->
//   within 0.3 s a 'pass' event to '6'; path[1]==='6'
// 'closed lane blocks': start '5', press 'left' early (closed exit to '2') -> blocked at gate, never passes to '2'
// 'lane clamp and double tap': two 'left' -> lane -1; third 'left' -> still -1
// 'no double jump': 'jump' then 'jump' at 0.2 s -> one 'jump' event; y returns to 0 after 0.6 s
// 'lose by time': start '1', policy = stay in lane 0 -> blocked at first fork -> 'lose' event, status 'lost'
// 'reset is clean': createRun after a lost run -> timeLeft===clockFor, closed.size===0, path.length===1, lane===0, hits===0
// 'pause = no step': timeLeft unchanged when step is not called (documents the UI contract)
```

- [ ] **Step 2: Run and confirm the tests fail.** `node tests/run.mjs`. Expected: FAIL listing the new test names.
- [ ] **Step 3: Implement `createRun`, `step` and `runProgress` per the rules above.**
- [ ] **Step 4: Run.** `node tests/run.mjs` → all PASS.

---

### Task 4: Obstacles (bags, carts) and collisions

**Files:**
- Modify: `src/logic.js`
- Test: `tests/selftest.js`

**Interfaces:**
- Consumes: `run` from Task 3. Segment start and run creation call `spawnObstacles(run, fromDist, toDist)` when `run.opts.obstacles`.
- Produces:
  - `run.obstacles: [{z, lane, type:'bag'|'cart', hit:false, passed:false}]`
  - `spawnObstacles(run, fromDist, toDist)`
  - `tutorialObstacles(speed) → [{z: 2*speed, lane:0, type:'bag'}, {z: 4*speed, lane:0, type:'cart'}]`, used in the run-in.

Rules:
- **Spawn window:** `[fromDist + GATE_CLEAR_S*speed, gateDist − APPROACH_S*speed]`; skip if it is shorter than 1 row.
- **Row spacing:** ≥ `1.1*speed` (1.1 s).
- **Row patterns** (picked with `run.rng`): single bag; single cart; bag+cart in different lanes; two carts with a free third lane. Never three carts. After a cart row, the next row's free lane differs from the previous free lane by at most 1.
- **Collision:** the obstacle is not yet hit or passed, `|laneX − o.lane| < 0.5`, and `|dist − o.z| < 0.6`.
  - A bag is cleared when `y > BAG_H`.
  - A cart is never cleared by a jump.
  - On a hit: `hit = true`, `timeLeft −= HIT_PENALTY`, `knockT = KNOCK_S`, `hits++`, emit `hit`.
  - When `dist > o.z + 0.6` and the obstacle was not hit: `passed = true`, `dodged++`.

- [ ] **Step 1: Write failing tests.**

```js
// 'one hit = exactly -2 s once': run '5', tutorial obstacles only, no input ->
//   exactly 1 'hit' event, hits===1, and |timeLeft - (clock - elapsed - 2)| < 1e-6
// 'jump clears bag': jump at bag.z - 0.3*speed -> no hit on the bag
// 'jump into cart still hits'
// 'dodge left and right': move left (and separately right) after 1 s -> 0 hits on the tutorial bag
// 'spawn rules': for 200 seeded runs (mulberry32 rng) over every start: no obstacle z in any approach
//   window or closure window or within GATE_CLEAR after a gate; no row with 3 carts; row spacing >= 1.1*speed
```

- [ ] **Step 2: Run and confirm the tests fail.** `node tests/run.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement** `spawnObstacles`, `tutorialObstacles`, collisions inside `step`, and a seeded `LT.mulberry32(seed)` for the tests.
- [ ] **Step 4: Run.** `node tests/run.mjs` → all PASS. Re-run Task 3's `full run per start` with `obstacles:true` and the autopilot extended to dodge carts and jump bags: it still wins all 5 starts.

---

### Task 5: Heading-up minimap

**Files:**
- Create: `src/minimap.js`

**Interfaces:**
- Consumes: `LT.buildGraph`, `LT.runProgress`, `run.closed`, `run.path`, `run.heading`, `run.junction`.
- Produces: `createMinimap(container: HTMLElement, g, goal) → {update(run|null, dt), setCompact(bool)}`.
  - `update(null)` is the pre-start view: start and goal labelled, using the heading from `initialHeading`; `ui` passes a ready-run instead.

Build (spec 8.1):
- Clone the `<template id="map-svg">` SVG. Keep its edge `path` and node `circle` elements; drop the title, description, "GAME PROMPT" text, background grid and its own `<text>` labels.
- Wrap the kept elements in `<g class="map">`, plus an overlay `<g>`:
  - travelled polyline (`#FFD34F`, width 8);
  - closed-edge X: two red strokes at the edge midpoint, plus the edge dimmed to opacity .25;
  - goal mark: a square ring and a "GOAL" tag at node 3;
  - marker: an up-pointing triangle plus a pulsing ring via CSS animation.
- Labels are rebuilt from the JSON as `<text>` elements, bold, outside the rotating group's transform, positioned by transforming each node point with the current matrix, so they stay upright.
- **Rotation:**
  - Target angle = `{N:0,E:-90,S:180,W:90}[heading]` degrees, tweened at rate 10/s along the shortest arc.
  - Group transform: `translate(cx,cy) rotate(a) translate(-mx,-my)`, where `(mx,my)` is the marker map position.
  - Scale = the fit of the graph's rotated bounding box (nodes ±60 px padding) into a square viewBox `0 0 600 600`, with `(cx,cy)` chosen so the box stays fully inside.
- **Compact mode (mobile):** label only the current node, the goal and `junction.exits` targets.
- **Compass:** a small "N" needle in the top-right corner, rotated by the same angle.

- [ ] **Step 1: Implement `createMinimap`.**
- [ ] **Step 2: Browser check.**
  - `node build.mjs`, open `index.html?start=8`, and call from the console: `LT_DEBUG.fastForward(...)` (exposed by `ui.js` in Task 7; until then, use a temporary harness page in the scratchpad that builds a run and steps it).
  - Screenshot at the Union Sq westbound arrival. Expected: Grand Central appears to the **right** of the marker, labels are upright, and Atlantic Av→Union Sq is lit.

---

### Task 6: 3D greybox scene

**Files:**
- Create: `src/scene3d.js`

**Interfaces:**
- Consumes: the `run` fields listed in Task 3, plus `g.nodes` for sign labels.
- Produces: `createScene(canvas, g) → {render(run|null, dt), resize(w,h)}`.

Spec 8:
- Fixed `PerspectiveCamera` (fov 60) at `(0, 4.2, 7.5)` looking at `(0, 1.2, −14)`, so the runner sits in the lower third. Fog `#0B2025`, near 20, far 70.
- World X per lane = `laneIndex * 1.6`. Only the world scrolls: an object's view z = `−(o.z − run.dist)`.
- **Meshes, all `BoxGeometry` + `MeshLambertMaterial`, plus one hemisphere light and one directional light:**
  - floor slab, with lane lines as thin boxes;
  - runner: 0.7×1.6×0.5 mustard, `y + 0.8`, plus a red flash on hit for 0.3 s;
  - bag: 0.9×0.8×0.7 orange `#E97949`;
  - cart: 1.2×2.2×1.0 steel `#225B58`, with a light top stripe;
  - contact shadows: dark plane quads at y 0.01;
  - side columns: every 6 units, x ±3.4, recycled modulo;
  - barrier: 1.4×2.6×0.3, red in a closed lane, grey in a non-exit lane;
  - sign boards: 1.5×0.6×0.1 at y 3.4 above the exit lanes, from `signsFrom`.
- **Sign face:** a `CanvasTexture` (512×200) with a bold sans-serif station name and a turn arrow (← ↑ →, matching the lane's relative turn). "Closed" in red when `!open`. A floor arrow quad is painted in each open exit lane.
- Mesh pools are reused; geometries and materials are not allocated per frame.

- [ ] **Step 1: Implement `createScene`.**
- [ ] **Step 2: Browser check.** After `node build.mjs`, use the Task 7 UI, or the scratchpad harness until Task 7 exists. Screenshot during the start-5 run-in with the tutorial bag visible, and at the closure: the left sign reads "Closed" with a red barrier, and the right sign reads "↓ 14 St"/"→ 14 St" per its lane.

---

### Task 7: UI shell (layout, HUD, overlays, input, loop, pause, reset, selftest)

**Files:**
- Create/Modify: `src/ui.js`, `src/style.css`, `src/index.template.html`

**Interfaces:**
- Consumes: `LT`, `createMinimap`, `createScene`, `LT_TESTS`.
- Produces:
  - `window.LT_DEBUG = {run(), start(id), step(seconds, actions)}`, for Playwright only.
  - `?start=<id>` override, accepted only when the id is in `eligibleStarts`.
  - `#selftest` runs `LT_TESTS` and writes `SELFTEST PASS n/n` (or the failures) into `#selftest-result` and the console.

Behaviour:
- **Layout:**
  - Desktop (`min-width: 900px` and landscape): the 3D canvas fills the left; the right panel is 340 px wide and holds the minimap (square), the clock (tabular-nums, 44 px) and the segment line ("14 St → Union Sq" or "At 34 St"). The footer credit sits under the panel.
  - Mobile portrait: minimap at the top (min(42vh, 100vw) square-ish, compact mode), canvas in the middle, and a bottom bar with the ← / Jump / → buttons (each ≥64 px tall). `touch-action: none` and `overscroll-behavior: none` on the game area.
- **Start overlay:** shows the exact title, objective, a "You're at <start>." line, "Start run" and the help line. The scene and minimap render behind it with the ready-run. Clicking "Start run" starts the run, blurs the button and focuses `#game` (`tabindex=-1`), so arrows work immediately.
- **Input:**
  - Keydown handler on `window` with `preventDefault` for arrows and Space; repeats are ignored. It queues actions consumed by the next `step`.
  - Swipe uses the prototype's pointer-capture code: horizontal when |dx| > |dy| and |dx| > 20, up when dy < −20.
  - Touch buttons fire on `pointerdown`.
- **Loop:** `requestAnimationFrame`, `dt = min((now − last)/1000, 0.05)`. Events → popups:
  - `hit` → "−2s" in red near the clock, plus a 0.4 s screen nudge;
  - `closure` → "Service change" banner, red, until `pass`.
- **Visibility:** when `document.hidden` during a run, set `paused = true` and show the "Resume" overlay. The loop does not call `step` while paused. Clicking Resume resets `last` so no time jump is counted.
- **End:**
  - Win: "You caught the last train.", the path as names joined with " → ", "Time left 12.4s", "Dodged N", "Play again".
  - Loss: "Last train departed.", "Reached: <last station>", the path, "Try again".
  - Both buttons run `reset()` (a new `createRun` with a new random start or the override) and return focus to `#game`.
- **Footer:** the credit string from Global Constraints, small and muted.

- [ ] **Step 1: Implement.**
- [ ] **Step 2: Build and run the self-test in the browser.** `node build.mjs`, then open `index.html#selftest`. Expected: `#selftest-result` reads `SELFTEST PASS n/n`, the same n as `node tests/run.mjs`.
- [ ] **Step 3: Keyboard start.** Open `index.html`, click "Start run" and press ArrowLeft with no other click. Expected: `LT_DEBUG.run().lane === -1`.
- [ ] **Step 4: Touch layout.** Resize to 390×844: the three buttons are visible at the bottom and the minimap is on top. Tapping Jump makes `LT_DEBUG.run().y > 0` within 0.1 s.
- [ ] **Step 5: Pause.** During a run, dispatch `visibilitychange` with `document.hidden` stubbed true and wait 2 s real time. Expected: `timeLeft` unchanged and the Resume overlay visible. Click Resume: the run continues.

---

### Task 8: Tuning and full browser acceptance

**Files:**
- Modify: `src/logic.js` (CFG values only), `docs/superpowers/specs/2026-11-30-last-train-nyc-design.md` (record the final numbers in §12)

- [ ] **Step 1: Playtest every start in the browser** via `?start=1|5|6|8|9`, using Playwright key presses (not `LT_DEBUG.step`). Record the win time and time left. Target: a first win in 30–40 s for starts 1, 5 and 9; no start unwinnable with one hit. Adjust only `PX_PER_S`, `RUNIN_S`, `SLACK_S`, `JUMP_*`, then re-run `node tests/run.mjs` (fix `clockFor` expectations only by recomputing them from the new CFG, and note it).
- [ ] **Step 2: Acceptance matrix (browser):**
  - dodge the tutorial bag left and right, and jump over it;
  - hit once → "−2s" shown once and the clock exactly 2 s lower;
  - all 5 starts won, with the marker following each edge and the summary path matching `LT_DEBUG.run().path`;
  - stay in the closed lane, then recover;
  - lose by time → Try again → clean state with arrows working immediately;
  - resize between 1440×900 and 390×844 mid-run.
- [ ] **Step 3: Screenshots** at 1440×900 and 390×844 (start screen, closure moment, win screen). Fix clipped text, covered signs and unreadable minimap labels, then re-shoot.
- [ ] **Step 4: Offline check.** Playwright's network log while loading `index.html` shows zero requests besides the file.
- [ ] **Step 5: Final report to the user:** how to open the game (one line), the browser-verified list, the code-only list (Node self-tests), and the final CFG numbers.
