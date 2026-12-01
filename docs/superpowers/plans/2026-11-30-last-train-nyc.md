# Last Train NYC — Implementation Plan

Status: **built.** Phase 1 (Tasks 1–8 below) is done, and the game has changed a lot since. This file now records how the code fits together, how to build and check it, and how it got here. The design rules live in the spec: `docs/superpowers/specs/2026-11-30-last-train-nyc-design.md`.

**Goal.** A playable, offline, single-file `index.html` street runner. You start at a random station and reach Grand Central by reading a heading-up minimap driven by the map JSON. You dodge and jump obstacles, and turn at intersections.

**Architecture.**
- The source is split into focused files under `src/`, and `build.mjs` inlines them into one `index.html`.
- All rules live in `src/logic.js`: pure functions, with no DOM and no Three.
- `tests/selftest.js` tests the logic in Node, and the same checks run in the browser at `index.html#selftest`.
- `src/minimap.js` (SVG) and `src/scene3d.js` (Three.js, drawing with the `src/art.js` kit) only read run state.
- `src/ui.js` wires input, the loop, the HUD and the overlays.

**Tech stack.** Vanilla JS (ES2020, classic scripts), Three.js r149 UMD inlined, Node 18 or later for build and tests (used with 22), and a browser for everything else.

## Commands

Build `index.html` (about 765 KB, everything inlined):

```bash
node build.mjs
```

Run the logic checks (expect `PASS 53/53`):

```bash
node tests/run.mjs
```

- **Play.** Open `index.html` by double-click, or serve the folder (for example `python3 -m http.server`) and open `/index.html`.
  - `?start=<id>` forces an eligible start station.
  - `#selftest` runs the 53 checks in the page and prints `SELFTEST PASS 53/53`.
- **After editing** `src/`, `tests/` or `maps/`, run `node build.mjs`. `index.html` is generated and committed, and nothing else regenerates it.
- **CI** (`.github/workflows/ci.yml`, on pushes to `main` and on pull requests) runs `node tests/run.mjs`, rebuilds, and fails if `index.html` differs from the committed one.
- **Deploy** as static files; `.vercelignore` keeps tool folders out of a Vercel upload.

## Global constraints

- **Output.** One self-contained `index.html` at the project root. It works by `file://` double-click and from static hosting, with zero network requests at runtime.
- **Three.js** is pinned to `three@0.149.0`, `build/three.min.js`, global `THREE`. No addons.
- **Map data.** The game plays `maps/last-train-nyc.json`: 26 stations, 38 axis-aligned streets, five coloured lines.
  - The original `01-NYC-SVG-and-JSON/02-subway-switchboard.json` (9 stations) is inlined only for the self-test.
  - Node IDs stay strings and edges are undirected.
  - `GOAL = "3"` (Grand Central); the JSON's own start and goal fields are ignored.
- **Text.** All visible text is in English. The copy is listed in spec §10.
- **Controls:**
  - ←/→ and A/D move one lane, or choose the turn inside the turn window;
  - ↑, W and Space jump;
  - ↓ and S duck (a 0.7 s slide);
  - Escape pauses;
  - Enter or Space starts, resumes and restarts;
  - key repeat is ignored;
  - a horizontal swipe of 20 px or more moves a lane, an upward swipe jumps and a downward swipe ducks;
  - four touch buttons (←, Duck, Jump, →) appear in the mobile layout;
  - `dt` is clamped to 0.05 s.
- **Fairness invariants** (each has a test):
  - at least 3 s of signs before every crossing, and exactly 3.5 s before the start crossing;
  - at least 3 s to react to the Service change, which lands as its signs go up;
  - nothing left to dodge inside the turn window;
  - at least 0.6 s to react after a turn;
  - at least 0.2 s to time the tutorial car jump, and 0.4 s to time the tutorial duck;
  - every start winnable on a drivable route.
- **Layout** is checked at 1440×900 (the demo target) and 390×844.

## File structure

| File | Responsibility |
|---|---|
| `src/logic.js` | Graph, routing, lane and turn rules, run state machine, obstacles, collisions, clock, signs and hint. Exposes `LT` (browser global, `module.exports` in Node). |
| `src/art.js` | `LTArt`: the procedural art kit (street tiles, facades, lights, runner rig, bags, cars, trucks, barricade, subway entrance, street sign, Grand Central). See `docs/art/ART-NOTES.md`. |
| `src/scene3d.js` | `createScene(canvas, g)`: the outdoor street scene, crossings, signs, obstacles, camera turns and day-to-night sky. |
| `src/minimap.js` | `createMinimap(container, g, goal)`: heading-up SVG minimap with zoom-to-fit and measured labels. |
| `src/ui.js` | Boot, layout, HUD, overlays, input, rAF loop, pause, restart, `#selftest` and `window.LT_DEBUG`. |
| `src/style.css` | Desktop side panel, mobile stack, HUD, overlays and minimap styles. |
| `src/index.template.html` | Skeleton with `<!--INLINE:path-->` markers. |
| `build.mjs` | Inlines the markers into `index.html`. |
| `tests/selftest.js` | `LT_TESTS`, an array of `{name, fn(LT, classicJson, networkJson)}` that throw on failure. Shared by Node and the browser. |
| `tests/run.mjs` | Node runner. Prints the failures and `PASS n/n`, and exits 1 on failure. |
| `maps/last-train-nyc.json` | The network the game plays. |
| `01-NYC-SVG-and-JSON/` | The supplied maps (SVG and JSON). Only `02-subway-switchboard.json` is used, by the tests. |
| `vendor/three.min.js` | Three.js r149, fetched once with `npm pack three@0.149.0`. |
| `art-preview.html` | Standalone viewer for the art kit; loads `vendor/` and `src/art.js` directly. |
| `Last-Train-NYC.html` | The original 2D prototype (control behaviours came from it). |

### Build markers

`build.mjs` replaces each `<!--INLINE:path-->` with the file's text, and fails loudly on a missing file.

| File type | Inlined as |
|---|---|
| `.css` | `<style>` |
| `.js` | `<script>`, with `</script` escaped |
| `.json` | `<script type="application/json">` with id `map-data`, or `map-classic` for the switchboard file |
| `.svg` | `<template id="map-svg">` (supported but no longer used) |

The template loads, in order: style, network map, classic map, Three.js, art, logic, minimap, scene3d, selftest, ui. They are all classic scripts, as `file://` requires.

## Interfaces

### `LT` (src/logic.js)

| Function | Returns / does |
|---|---|
| `GOAL`, `CFG` | `"3"`; the tuning numbers (spec §12). |
| `buildGraph(json)` | `{nodes: Map<id,{id,label,x,y,group}>, adj: Map<id,id[]>, edges: [{a,b,key,px,group}], lines: Map<group,color>}`. Neighbours are sorted by number. Throws on an unknown node or a diagonal edge. |
| `edgeKey(a, b)` | Sorted pair key, e.g. `"3-7"`. |
| `dirOf(g, a, b)` | `'N'`, `'E'`, `'S'` or `'W'` in map space (y down). |
| `relLane(heading, dir)` | `-1` left, `0` straight, `1` right, `null` backwards. |
| `shortestPath(g, from, to, closed?, avoid?)` | Fewest-hops path (BFS, neighbour order breaks ties) that never enters `avoid`, or `null`. |
| `routePx(g, path)` | Path length in map px. |
| `eligibleStarts(g, goal)` | Stations at least 2 hops from the goal. |
| `usefulExits(g, cur, prev, closed, goal, heading)` | `[{to, dir, lane, open}]` (spec §7.4). |
| `initialHeading(g, start, goal)` | The heading with the most useful exits in front; ties go N, E, S, W. |
| `closureEdge(g, node, prev, goal, heading)` | The edge to close at a fork, the first edge of the shortest route that avoids the street behind; `null` when the crossing is not a fork. |
| `plannedRoute(g, start, goal)` | `{path, closed}`: the drivable route the clock is budgeted on. |
| `travelTime(units)` | Seconds to cover `units` from the start of the speed ramp. |
| `rampDist(t)` | Distance covered by run time `t` from a standstill: the inverse of `travelTime`. Times the run-in's signs. |
| `clockFor(g, start, goal)` | The run's clock in whole seconds. |
| `createRun(g, {start, goal = '3', rng = Math.random, obstacles = true})` | A new run. With obstacles, it also gets the run-in's tutorial obstacles and clock. |
| `step(run, dt, actions)` | Advances the run by `dt` with `'left'`, `'right'`, `'jump'` and `'duck'` actions; returns events. |
| `runProgress(run)` | `{from, to, t}` for the minimap marker; `to` is `null` during the run-in. |
| `signsUp(run)` | Whether exit signs are up (3D boards, HUD exit bar, minimap exits). |
| `canTurn(run)` | Whether the turn window is open (←/→ choose the turn). |
| `turnHint(run)` | The HUD hint line, `''` when there is no turn to make. |
| `tutorialObstacles(speed)` | The run-in bag (2 s), scaffolding (3.5 s) and car (5 s), all in the centre lane. |
| `spawnObstacles(run, fromDist, toDist)` | Fills a block with obstacle rows and their clocks (spec §7.7, §7.10). |
| `collide(run, events)` | Marks obstacles dodged or hit, using the runner's height (standing or sliding); a hit ends the run. |
| `collect(run, events)` | Takes the clocks the runner reaches and adds `TOKEN_S` for each. |
| `score(run)` | `round(timeLeft × 100) + 25 × dodged` for a win, else 0. |
| `mulberry32(seed)` | Seeded RNG for tests. |

**Run state read by renderers:**
- `status` (`'running'`, `'won'` or `'lost'`) and `lossReason` (`'time'` or `'hit'`);
- `clock`, `timeLeft` and `elapsed`;
- `dist`, `speed` and `baseSpeed`;
- `lane`, `laneX` and `y` (jump height);
- `slideT` (slide time left, 0 when standing) and `slideQueued` (a duck pressed in the air);
- `heading`, `path` and `closed` (a Set of edge keys);
- `junction`: `{node, prev, exits, isGoal, gateDist, signsFrom, turnLane, isClosureFork, closureKey, arrived}`;
- `segment`: `{from, to, startDist, len, entrySide}` or `null`;
- `turn`: `{direction, startedAt, laneX, overshoot}` or `null`;
- `blocked`, `knockT`, `banner` (`'Service change'` or `null`);
- `obstacles` (`[{z, lane, type, hit, passed}]`), `dodged` and `hits`;
- `tokens` (`[{z, lane, air, taken}]`, the clocks) and `tokensTaken`.

**Events from `step`:**
- `move`, `jump`, `duck`;
- `token {seconds}`;
- `closure {key}`, `blocked {node}`;
- `pass {from, to}`, `arrive {node}`;
- `hit {obstacle}`, `win`, `lose`.

### Browser globals

- **`createScene(canvas, g)`** returns `{render(run), resize(w, h)}`.
- **`createMinimap(container, g, goal)`** returns `{update(run, dt), setCompact(bool), reset()}`.
- **`window.LT_DEBUG`**, for Playwright and manual checks:
  - `run()` and `mode()`;
  - `start(id)`, which starts a run at a station;
  - `step(seconds, actions)`, which steps the run without input after the first frame and refreshes the HUD.
- **`window.LT_TESTS`** holds the shared checks.

## Task log

### Phase 1 (2026-11-30)

The original tasks, with what changed after each was done:

1. **Scaffold, vendor Three.js, build pipeline.** Done. The `.svg` marker still exists, but the minimap no longer uses the supplied SVG.
2. **Graph, routing and lane mapping.** Done.
   - The start heading became "most useful exits in front".
   - Routing at the start now avoids the street behind the start heading ([#1](https://github.com/Inostroza7/last-train-nyc/pull/1)).
3. **Run state machine.** Done, then reworked: turning at intersections replaced lane-picked exits (`8683b0e`, `aa3e6cd`).
   - The turn window, the camera turn and straight on as the default replaced the special no-auto-follow closure fork.
   - Blocked-then-recover stayed.
4. **Obstacles and collisions.** Done, with these rule changes:
   - a crash ends the run instead of costing 2 s;
   - food and ice cream trucks were added, and cars became jumpable (`ed4a709`);
   - short blocks get obstacles ([#2](https://github.com/Inostroza7/last-train-nyc/pull/2));
   - cars use a silhouette hitbox ([#5](https://github.com/Inostroza7/last-train-nyc/pull/5)).
5. **Heading-up minimap.** Done.
   - It is now drawn from the map JSON.
   - It zooms to the route ahead and places labels by measured size ([#4](https://github.com/Inostroza7/last-train-nyc/pull/4)).
6. **3D greybox scene.** Done, then replaced by the outdoor street scene built from `src/art.js`, with day-to-night.
7. **UI shell.** Done, plus:
   - Enter and Space restart from the end screen ([#1](https://github.com/Inostroza7/last-train-nyc/pull/1));
   - signs stay up through turns ([#3](https://github.com/Inostroza7/last-train-nyc/pull/3));
   - the turn hint only orders a turn when there is no way straight on ([#6](https://github.com/Inostroza7/last-train-nyc/pull/6)).
8. **Tuning and acceptance.** The clock is set per run (`clockFor`). The final numbers are in spec §12.
   - **Speed:** 20 px/s at the start, ramping to 1.52× (`0d6759a` added the ramp; [#3](https://github.com/Inostroza7/last-train-nyc/pull/3) set the cap).
   - **Clocks** run from 28 to 44 s and leave 7.6–8.3 s spare on the best route.

### Later (2026-12-01)

- **Service change and signs together** ([#9](https://github.com/Inostroza7/last-train-nyc/pull/9)): the closure fires as its signs go up, and `CLOSE_LEAD_S` is gone.
- **Ducking, clocks and score:**
  - a `duck` action and a 0.7 s slide;
  - scaffolding, an obstacle only a slide gets under;
  - clocks worth +2 s;
  - `LT.score` and a best of the day in `localStorage`;
  - the art kit's `createScaffold`, `createTimeToken` and the runner's slide pose.
  - The run-in grew to 10 s for the new tutorial, and its signs are timed on the ramp (`rampDist`).

### Tests that pin numbers

If you retune `CFG` or edit the map, these checks hold exact values and will need recomputing:

| Check | Pins |
|---|---|
| `clockFor` | Classic-map clocks: 43 s from 125 St, 31 s from 14 St. |
| `eligible starts`, `initial heading`, `closure edge per start` | Results on the classic map. |
| `full run per start (no obstacles)` | The routes driven on the classic map. |
| `edge px and keys` | A classic-map route length (769 px). |

The network-map checks state invariants, not values. They should keep passing after a retune that respects the fairness rules above.

## Acceptance checks

**Automated:** `node tests/run.mjs` and `index.html#selftest`, 53/53. The groups are listed in spec §11.

**In the browser** (manual or Playwright), at 1440×900 and 390×844:

1. Start a run with Enter, Space or the button; the arrows work immediately.
2. At the Service change, the red X on the minimap, the red "Closed" sign and barricade, and the "Closed" cell in the exit bar all name the same street.
3. At a crossing with straight on open, the hint says "Keep straight, or turn … now". Pressing the arrow takes the turn; no input goes straight. Where there is no way straight on, no input blocks the runner until a turn is pressed.
4. Run the tutorial: jump the bag, take the clock ("+2s" pops by the timer), duck under the scaffolding and jump or dodge the car; then dodge a truck.
5. Win from a few starts: the end screen lists the real path, the time left, the obstacles dodged and the clocks taken.
   - The first win shows "Score … · New best today!".
   - A lower win shows "Best today …".
   - A reload shows "Best today: …" on the start screen.
6. Lose by crashing and by time; Try again (click, Enter or Space) gives a clean run.
7. Hide the tab mid-run: the run pauses, and Resume continues it.
8. The minimap labels for the current station, the goal and the exits are readable and do not overlap.
9. The network log shows no requests besides the page itself.

## Known gaps

- **Not unit-tested:** the UI (including the best-of-the-day record in `localStorage`) and the minimap. They need a real browser; they were checked with scripts injected into the page, which are not in the repo.
- **Mobile:** minimap text is about 7 px. The longest turn hint still fits one line at 375 px.
- **Arrival scene and audio** are not built (spec §13).
