# Last Train NYC — Design (Phase 1: logic + 3D greybox)

Date: 2026-11-30 · Status: draft for approval · Builder-check done; minimap orientation decided by user (heading-up)

## 0. Changes after approval (user, 2026-11-30)

- **Setting is outdoors**: the run happens on New York streets at night, not inside the subway. Each station is a street intersection (cross street, crosswalks, subway-entrance marker with the station name); exit signs are green street-name blades; closed exits get a red road-closed barricade; the goal is Grand Central's street facade. Map, routes, closures and all rules are unchanged. Reason: reuse three.js outdoor/city assets.
- **Tall obstacle is a car** (taxi), replacing the luggage cart; internal type `'car'`. Bags stay the low, jumpable obstacle.
- **Desktop only** for the demo (1440×900). The mobile layout stays as built but is not a target.
- Three.js addons are allowed if inlined offline (classic-script adaptation inside the single file).
- **Day to night**: the run starts in daylight and the sky turns to dusk and night as the clock runs out (`1 − timeLeft/clock`); street lamps and windows switch on at dusk. Render-only, no rule changes.
- **Art integrated**: `src/art.js` (LTArt kit) replaces the cubes — street tiles, building walls, lights, runner rig, suitcase/trash, taxi/sedan/van, barricades, subway entrances, Grand Central facade. Greybox backup kept outside the repo.
- HUD exit bar mirrors the platform signs from the same `run.junction` state (3D signs alone were too small at reading distance).

## 1. Intent

Arcade web game for a DeepLearning.AI hackathon demo in New York (AI Dev NYC Game Night, Machine Cinema NYC track). A visitor walks up to a screen, understands the goal in five seconds, presses Start and plays with two arrows. Mid-run they must **read the subway map** to choose their route. Gameplay feel: Subway Surfers-style three-lane runner (dodge bags), plus map-driven route choices. **No Temple Run turning**: the camera never rotates.

This phase builds the **complete game logic** with a **3D greybox** (cubes only). Art direction (poster-style NYC station, character, palette) comes in a later phase and must be able to replace cubes without touching logic.

## 2. Goals

- Start at a **random station**. Goal: reach **Grand Central** (node `"3"`) before the clock runs out.
- The map JSON (`01-NYC-SVG-and-JSON/02-subway-switchboard.json`) drives all navigation. Exit signs, minimap marker, closures and arrival all derive from one graph and one state.
- A minimap is always visible, built on the supplied SVG (`02-subway-switchboard.svg`, viewBox `0 0 1000 500`). It shows a pulsing ring at the current position, the travelled path lit, the goal mark on Grand Central, and an X on closed edges. The minimap is **heading-up** (it rotates like a car GPS), so its left/right always matches the runner's left/right lane (see 8.1).
- Every run has a "Service change" moment: one exit closes at the first fork and the player must switch lanes to the open one.
- Controls: ← / →, A / D, horizontal swipe, two on-screen touch buttons. One press = one lane. **Jump**: ↑ / W / Space, swipe up, and a third touch button between the arrows (added by user request, overriding the original brief's single-action rule).
- Works offline from a single `index.html`, opened by double-click (`file://`) or from static hosting.
- All visible text in English.

## 3. Non-goals (this phase)

- No art: no character model, no textures, no poster style, no audio, no particles. Cubes plus flat colors, and text where text is needed (signs, HUD).
- No slide/duck, coins, shop, accounts, inventory or step-by-step tutorial.
- No camera turns or corridor bends.

## 4. Anti-goals (failure even if it "works")

- The minimap and the platform signs disagree (different exits, sides or closed state).
- The player ends up with no reachable route to Grand Central.
- A collision charges more than once, or the player loses while the tab is hidden.
- Exits appear too late to read, or an obstacle sits in the sign-reading zone.

## 5. Constraints

- One self-contained `index.html` at the project root, with CSS, JS, map JSON, map SVG and the 3D library all inlined. No network at runtime, no backend, no keys, no remote fonts.
- 3D library: **Three.js, inlined**. Use the UMD build `three@0.149.0/build/three.min.js` (last release that ships a global-`THREE` UMD build, so no module loading is needed under `file://`). Download it once at build time and paste it into the file. Expected size: about 600 KB.
- Node IDs stay strings. Edges are undirected for this game.
- Keep the prototype's control behaviours (`Last-Train-NYC.html`): `preventDefault` on arrows, ignore key repeat, pointer-capture swipe with a 20 px threshold, `dt` clamped to 0.05 s.

## 6. Approaches considered

| Approach | Trade-off | Decision |
|---|---|---|
| **A. Three.js inlined** | Real perspective camera, fog, lights; easy to swap cubes for models later. Costs about 600 KB inline. | **Chosen by the user.** |
| B. Hand-rolled 3D projection on Canvas 2D | No dependency, about 100 lines for cubes, but lighting and models later mean building an engine. | Rejected. |
| C. DOM/CSS 3D | Fragile depth sorting with many moving objects. | Rejected. |

## 7. Game rules (the core)

### 7.1 Graph

- Parse `nodes` and `edges`. Build adjacency from `source`/`target` in both directions. Edge key = sorted pair, e.g. `"3-7"`.
- Positions come from node `x`/`y` (SVG coordinates, y points down). Every edge is axis-aligned (horizontal or vertical); the builder should assert this at load time.
- `GOAL = "3"`. The JSON's `start` and `exampleGoal` fields are ignored.

### 7.2 Random start

- Eligible starts: nodes whose shortest-path distance to the goal is at least 2 hops. With this map: `125 St (1)`, `34 St (5)`, `14 St (6)`, `Atlantic Av (8)`, `Court Sq (9)`. Compute this set; don't hardcode it.
- Pick with `Math.random`. A URL override `?start=<id>` forces a start for testing and for the demo operator.

### 7.3 Heading and lane mapping (map direction = lane)

- Heading = unit direction (N/E/S/W) of the edge being travelled, in map space.
- At a node, an exit's relative direction comes from the 2D cross/dot product of heading and exit vector: **left → left lane (−1)**, **straight → centre lane (0)**, **right → right lane (+1)**. Use screen convention with y down. Because the minimap is heading-up (8.1), a left turn for the runner is also left on the minimap, so signs, lanes and minimap always agree. Shortest-route ties (e.g. Atlantic Av: 8–7–3 vs 8–9–4–3, both 413 px) break by hop count, then BFS order.
- **Start node** (no incoming edge): choose the initial heading among N/E/S/W so that no useful exit points backwards. Check candidates in order N, E, S, W and take the first valid one. Example: at 34 St, exits go N and S, so the heading becomes E (N = left lane, S = right lane).

### 7.4 Useful exits

An exit from `current` (arrived from `prev`) to neighbour `n` is offered when all of these hold:

1. `n !== prev`;
2. edge `current–n` is open;
3. the goal is reachable from `n` without passing through `current`, using only open edges (BFS).

This rule alone hides the 125 St dead end and any back-tracking. No separate list of exits exists anywhere.

### 7.5 Run structure

- The world is a straight corridor along −Z. The player's Z advances at a constant run speed. The current **segment** is one graph edge, and its length in world units = map pixel length × `WORLD_SCALE`.
- The run starts with a **run-in** stretch on the start station's platform (about 6 s). It is not a map edge: the marker sits on the start node with the pulsing ring. The run-in contains the tutorial bag (centre lane; both sides free; dodge or jump), then breathing room, then one tutorial cart (dodge only) before any fork.
- The minimap marker interpolates along the current edge by `progress = travelled / segmentLength`.
- **Junction** = arrival at the end node of a segment (or the end of the run-in at the start node). Near the end of each segment there is an **approach zone**:
  - Signs (overhead boards with the station name and an arrow) appear in the exit lanes early enough to read: at least 3 s of run time before the gate. Floor arrows are painted in those lanes.
  - **No obstacles** spawn in the approach zone.
  - Lanes without an exit get a barrier cube.
- **Gate** = the Z of the junction. The player's lane is read **once**, at the moment they cross the gate:
  - In an open exit lane → take that exit with no stop. Push the new node onto `path`, update heading, start the new segment.
  - In a closed or non-exit lane, or between lanes (lane interpolation not settled) → **blocked**: the player stops at the barrier and the clock keeps running. The gate stays armed and re-checks each frame. As soon as the player settles into an open exit lane, they pass.
- **Single open exit (not the Service-change fork)** → sign shows its name and the player follows automatically: every lane funnels into it, and no barrier is shown.

### 7.6 Service change (the closure)

- Trigger: the **first junction of the run with 2 or more useful exits**. Close the exit edge that lies on the current shortest route to the goal.
- With this map: start 1 → at Times Sq close `2–3`; start 5 → close `5–2`; start 6 → close `6–7`; start 8 → close `8–7`; start 9 → close `9–4`. Every case leaves a valid detour (validated by 7.4).
- Timing: when the player is 3.5 s of run time from that gate (minimum 3 s of real reaction time), set `closed.add(edgeKey)`. That single state change drives everything:
  - minimap: red X on the edge, and the edge dims;
  - platform sign for that exit turns to "Closed" (red) with a barrier in its lane;
  - a "Service change" banner on the HUD;
  - all obstacles cleared from the window.
- This fork **does not auto-follow** even though only one exit remains open. The player must be in the open lane, otherwise they are blocked (7.5).
- Only one closure per run. Later forks (for example Union Sq when arriving from 14 St offers Grand Central and Atlantic Av) are ordinary choices.

### 7.7 Obstacles and jump

Two obstacle types (user decision):
- **Bag** (low): avoid by switching lane **or** jumping over it.
- **Luggage cart** (tall): avoid **only** by switching lane; jumping does not clear it.

Jump: about 0.6 s parabolic arc, no double jump, lane change allowed mid-air. A bag is cleared if the runner's height exceeds the bag's height while overlapping it in Z. Closed-exit / non-exit barriers are tall and cannot be jumped (the Service change still forces a lane choice).


- Spawned per segment from controlled patterns, in world Z. At any Z, at least one lane is free of carts, and that lane is reachable from the previous free lane by one lane switch within the available distance.
- None in approach zones, closure windows or the first 1.5 s after a gate.
- Collision: lane overlap plus Z overlap. Each obstacle (bag or cart) can hit **once** (`obstacle.hit = true`). Effect: −2 s on the clock, a "−2s" popup shown once, a 0.4 s slowdown / knockback, and a short runner flash. Obstacles passed without a hit increment `dodged`.

### 7.8 Clock, pause, end

- Clock: 45 s, starts on Start, ticks with simulation `dt` only. The builder tunes `RUN_SPEED` / `WORLD_SCALE` so that:
  - the longest detour (start 125 St: 1→2→5→6→7→3) is winnable with roughly 5–10 s spare by a player who takes the shortest open choices and hits at most one bag;
  - a typical first win takes 30–40 s.
  - If one global speed can't satisfy both the shortest and longest starts, the clock may be set per run as `base + k × (post-closure shortest route length)`. That is the builder's call; document the final numbers.
- `requestAnimationFrame` loop with real-time `dt`. On `visibilitychange` → hidden: pause the simulation and clock and show a **Resume** overlay. The game resumes only when Resume is pressed.
- **Win** on reaching the goal node: "You caught the last train." Show the actual path (station names joined by →), time left, bags dodged, and "Play again".
- **Loss** at 0: "Last train departed." Show the path so far, the last station reached, and "Try again".
- **Reset** clears the clock, closures, path, heading, bags, hit flags, lane, timers and popups, picks a new random start (or the `?start` override), and returns focus to the game so arrows work with no second click.

## 8. Rendering (Phase 1 greybox)

- Three.js scene, perspective camera fixed behind the runner and slightly elevated. Vanishing point sits above the centre; the runner sits in the lower third.
- Cubes: floor slab (three lane strips with visible lane lines), runner (one tall box), bags (small low boxes, orange-ish) and carts (tall boxes, distinct flat colour), each with a contact shadow quad that stays on the floor during jumps, side columns repeating along Z for a sense of speed, barrier boxes, sign boards above the exit lanes. Fog for tunnel depth.
- Sign text and arrows: `CanvasTexture` on the board faces. This is the one allowed non-cube element, because readability matters. Big bold sans-serif, readable from several metres on the event screen.
- Only the world scrolls; the runner stays at fixed Z. Lane change uses a short exponential tween, as in the prototype (`1 - exp(-18·dt)`).
- Rendering reads state only. All rules live in the logic layer (see 9).

### 8.1 Minimap (heading-up)

- Base: the supplied SVG's edges/nodes (title, description and game-prompt text moved out of the map; the background grid may be dropped). Overlay group in the same viewBox coordinates: traveled polyline, marker, pulsing ring, X marks, goal mark (distinct shape + "GOAL" tag on Grand Central).
- The whole map group rotates so the current heading points **up**. At each junction the rotation tweens (~0.4 s, shortest angular path) to the new heading. Rotation pivot: the marker position; the view is fitted so **all nodes stay visible** (fit the rotated graph bounding box into the panel; panel ~square so 90° turns don't shrink it).
- Station labels are **counter-rotated** about their own anchor so text always reads upright. Labels are rebuilt from the JSON (the SVG labels have no ids); the SVG's original label styling is reused.
- Marker = arrow pointing up (direction of travel) + pulsing ring. A small "N" compass needle in the panel corner shows true north.
- Start screen: map shown at the initial heading with start and goal labelled.
- Mobile: if labels collide, show only current station, goal and immediate exits; all nodes stay drawn.

## 9. Code structure (inside the single file)

1. `<script>` with inlined Three.js (UMD).
2. `<script type="application/json" id="map-data">` holding the JSON verbatim, plus the SVG inlined in the DOM as the minimap base.
3. **Logic** (pure, no DOM, no Three): `buildGraph(json)`, `usefulExits(state)`, `laneOf(heading, exitDir)`, `createRun(graph, startId)`, `step(run, dt, input) → events`. Events such as `hit`, `closure`, `junction`, `win` and `lose` feed the UI.
4. **Render** (Three.js) and **Minimap** (rotating SVG group, see 8.1). Both are pure readers of the run state.
5. **UI**: HUD (clock with tabular numerals, current segment "A → B" or station), overlays (start, resume, win, loss), input wiring.
6. **Self-check**: opening `index.html#selftest` runs assert-based checks against the logic. They cover:
   - the eligible start set;
   - the closure edge for each start;
   - the lane mapping at each fork;
   - that the detour exists after each closure;
   - a single −2 s per bag/cart hit; jumping a bag = no penalty; jumping into a cart = hit;
   - blocked-then-recover at the closed gate;
   - a simulated full run for each start (scripted inputs) reaching the goal.

   Results are printed to the console and to a small on-page result line. Playwright runs it.

## 10. Layout

- **Start screen:**
  - title "Last Train NYC";
  - objective "Catch the last train at Grand Central.";
  - a line naming the random start ("You're at 14 St.");
  - button "Start run";
  - help line "Move left or right to dodge, jump over bags, and choose your route.";
  - the scene and minimap stay visible behind it, and the first click starts the game.
- **Desktop (1440×900):** the 3D view dominates; the minimap sits in a compact side panel, large enough to read Grand Central, Queensboro Plaza and Atlantic Av; the clock is top-centre.
- **Mobile portrait (390×844):** minimap panel (near-square, heading-up) on top, 3D view in the middle, two large touch buttons at the bottom. `touch-action: none` on the game area. If labels collide on the narrow minimap, keep all nodes but label only the current station, the goal and the immediate exits.
- **Footer credit (discreet):** "Subway Switchboard map by Machine Cinema · AI Dev NYC Game Night — game schematic inspired by the New York subway, not an MTA route map."

## 11. Testing (Phase 1 acceptance)

Browser (Playwright), at 1440×900 and 390×844:

- Open the file locally and start a run; arrows work immediately after Start.
- Dodge the tutorial bag left and right, and jump over it; dodge the tutorial cart; confirm jumping into a cart still costs −2 s.
- Hit a bag: exactly −2 s, once.
- For each start via `?start=`: see the Service change X and the "Closed" sign, take the open exit, and win. Check the minimap rotates heading-up at every junction, the exit sign side equals the minimap side at every fork (including Union Sq arriving westbound from Atlantic Av), and the marker follows the exact edge taken and the end summary lists the real path.
- Stay in the closed lane: blocked, the clock runs, switch lanes and recover, and the closed edge is never traversed.
- Lose by time, press Try again: everything resets.
- Tab hidden → paused → Resume.
- `#selftest` passes.
- Screenshots at both sizes; fix clipped text, covered signs and unreadable minimap labels.

Report browser-verified results separately from code-only checks. Do not publish or submit the entry.

## 12. Left to the builder

Exact speeds, `WORLD_SCALE`, approach-zone length (respecting ≥3 s), bag patterns, cube colours and sizes, camera numbers, HUD styling, and the per-run clock formula if needed (7.8).

## 13. Phase 2 (later, not now)

Art direction from the original brief: poster-style midnight station, mustard-jacket runner with green backpack, detailed suitcase, palette `#0B2025 #225B58 #F4EBD5 #FFD34F #E97949` (red only for closures and penalties), three depth planes, arrival scene with doors closing and the map finishing the route.
