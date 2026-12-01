# Last Train NYC — Design

Date: 2026-11-30 · Updated: 2026-12-01 · Status: describes the game as built on `main`

This spec began as the Phase 1 design (logic plus a 3D greybox) and was approved with changes. The game has moved a long way since: outdoor art, turning at intersections, a 26-station network, crashes that end the run, a speed ramp, per-run clocks, and then ducking, clock power-ups and a score with a best of the day. This version describes the game as it is now. §14 lists what changed from the approved draft.

## 1. Intent

An arcade web game for a DeepLearning.AI hackathon demo in New York (AI Dev NYC Game Night, Machine Cinema NYC track). A visitor walks up to a screen, understands the goal in five seconds, presses Start and plays with the arrow keys and Space.

It is a three-lane street runner: dodge, jump and duck obstacles, grab clocks for extra time, and at every station turn at the intersection toward Grand Central. Mid-run the player has to **read the subway map** to choose the route. A win earns a score, and the best of the day stays on the screen to beat.

## 2. Goals

- **Objective.** Start at a **random station** and reach **Grand Central** (node `"3"`) before the clock runs out.
- **One graph drives everything.** The map JSON (`maps/last-train-nyc.json`) decides the exits, the signs, the minimap, the closure and the clock. The 3D signs, the HUD exit bar and the minimap all read the same run state, so they cannot disagree.
- **Minimap.** A heading-up minimap is always visible. It shows the current position, the travelled path, the goal, the next crossing's exits, and an X on the closed street.
- **Service change.** Every run has one: an exit on the shortest route closes before the first fork, and the player must take another.
- **Score and best.** A win scores 100 per second left plus 25 per obstacle dodged. The best score of the day is kept on the device, so at a kiosk each player sees the score to beat.
- **Offline.** The game works from a single `index.html`, opened by double-click (`file://`) or from static hosting. All visible text is in English.
- **Desktop first.** The demo runs at 1440×900. The mobile layout works but is not a target.

## 3. Non-goals

- No shop, accounts, inventory, audio or step-by-step tutorial. The run-in teaches with three obstacles and a clock.
- No online leaderboard: the best score stays on the device that played it.
- No arrival scene yet (§13).

## 4. Anti-goals (failure even if it "works")

- The minimap, the 3D signs and the HUD exit bar disagree (different exits, sides or closed state).
- The player ends up with no route to Grand Central.
- The clock is budgeted on a route the player cannot drive.
- Exits appear too late to read (under 3 s).
- An obstacle still needs dodging once left/right have switched to choosing the turn.
- A crash the player could not avoid, such as an obstacle right after a turn with no time to react.
- The player loses time while the tab is hidden.

## 5. Constraints

- **One file.** A self-contained `index.html` at the project root, with the CSS, JS, map JSON and 3D library all inlined by `build.mjs`. No network at runtime, no backend, no keys, no remote fonts.
- **Three.js r149 UMD** (`vendor/three.min.js`, global `THREE`). It is the last release with a classic global build, so nothing needs module loading under `file://`. No addons are used.
- **Graph data.** Node IDs are strings. Edges are undirected and axis-aligned; `buildGraph` throws on a diagonal edge.
- **Controls.** The behaviours of the 2D prototype (`Last-Train-NYC.html`) are kept:
  - `preventDefault` on game keys while running;
  - key repeat ignored;
  - pointer-capture swipes with a 20 px threshold;
  - `dt` clamped to 0.05 s.

## 6. Approaches considered

| Approach | Trade-off | Decision |
|---|---|---|
| **A. Three.js inlined** | Real perspective camera, fog and lights; easy to swap greybox cubes for models. Costs about 600 KB inline. | **Chosen by the user.** |
| B. Hand-rolled 3D projection on Canvas 2D | No dependency and about 100 lines for cubes, but lighting and models later mean building an engine. | Rejected. |
| C. DOM/CSS 3D | Fragile depth sorting with many moving objects. | Rejected. |

## 7. Game rules

All rules live in `src/logic.js`, which is pure: no DOM, no Three. Numbers are collected in §12.

### 7.1 Map

- **The network.** `maps/last-train-nyc.json` has 26 stations and 38 streets on five coloured lines. It is a schematic extended from Machine Cinema's Subway Switchboard map, not an MTA map.
- **Coordinates.** Positions are SVG-style `x`/`y`, with y pointing down.
- **Street lengths** run from 92 to 226 map px. 25 of the 38 are under 120 px ("short blocks").
- **The classic map.** The original 9-station `01-NYC-SVG-and-JSON/02-subway-switchboard.json` is still inlined, but only the self-test uses it.
- **Goal.** `GOAL = "3"` (Grand Central). The JSON's own start and goal fields are ignored.

### 7.2 Random start

- Eligible starts are the stations at least 2 hops from the goal: 21 of 26 on this map, all but Grand Central and its four neighbours. The set is computed, not hardcoded.
- The start is picked with `Math.random`. `?start=<id>` forces an eligible start, for testing and for the demo operator.

### 7.3 Heading and directions

- **Heading** is the map direction (N/E/S/W) of the street being run.
- **Relative direction.** An exit's direction comes from the cross and dot product of the heading and the exit vector, with y down: left `-1`, straight `0`, right `+1`, backwards `null`.
- **Start heading.** It is the one that keeps the most useful exits in front, with ties going N, E, S, W. A 4-way start must leave one street behind it; 34 St, for example, faces north with 14 St behind.

### 7.4 Useful exits

An exit from `current` (arrived from `prev`) to `n` is offered when both hold:

1. `n` is not `prev` and not straight behind the heading;
2. the goal is reachable from `n` without passing through `current`, using open streets.

A closed exit that was useful stays listed, marked closed, so the signs can say "Closed". No separate list of exits exists anywhere.

### 7.5 Run, crossings and turns

- **World.** The run is a straight street along −Z. Each street of the map is one block, and its length in world units is map px × `U_PER_PX`.
- **Speed.** The run starts at `PX_PER_S × U_PER_PX` = 10 units/s. It gains 2.5 % of that every second, up to 1.52× (15.2 units/s), which it reaches at 20.8 s.
- **Run-in.** The run opens with 10 s on the start station's street, which is not a map edge. Everything on it is in the centre lane, one verb at a time: a bag at 2 s, a clock at 2.75 s, scaffolding at 3.5 s and a car at 5 s.
- **Lanes are for dodging.** ←/→ move one lane, clamped to three lanes.
- **Turn window.** In the last 1.15 s before a crossing with an open turn, ←/→ stop moving lanes and choose the turn instead, and only toward an open exit. The choice can change until the crossing.
- **At the crossing** (the gate), the runner takes the chosen turn or, with no choice, the open exit straight on. A turn plays a 0.55 s camera turn and recentres the runner in the middle lane.
- **Blocked.** With no choice and no open way straight on, the runner stops at the crossing while the clock keeps running, and the route panel says "At X · Turn to continue". Pressing toward an open exit releases them at once.
- **Minimap marker.** It moves along the current street by `distance / length`.

### 7.6 Service change

- **Which exit closes.** At the first crossing with two or more useful exits, the exit on the current shortest route closes. On this map that is always the start crossing, during the run-in.
- **Shortest route.** Fewest hops (BFS, ties broken by station number), never through the street behind the runner. At the start that is the street behind the start heading, so the closure always lands on an exit the player can see.
- **Timing.** The closure lands at the moment that crossing's signs go up (§7.9), so no sign ever shows the closed exit as open. On this map every closure is at the start crossing, whose signs are timed on the speed ramp, so the player always gets 3.5 s to react.
- **One state change.** `closed.add(edge)` drives everything:
  - a red X and a dimmed street on the minimap;
  - a red "Closed" sign and a road-closed barricade on that exit;
  - the "Service change" banner;
  - every obstacle between the runner and the crossing removed.
- **One closure per run.** Later forks are ordinary choices.

### 7.7 Obstacles, jump, duck and crash

| Type | Art | Avoid by | Hitbox (height band over half depth) |
|---|---|---|---|
| `bag` | suitcase or trash pile | jump or lane change | 0–0.8 over ±0.6 |
| `car` | taxi or sedan | well-timed jump or lane change | 0–0.9 over ±1.1 (bonnet and boot) plus 0–1.55 over ±0.55 (cabin and taxi sign) |
| `foodTruck`, `iceCreamTruck` | tall vans | lane change only | everything over ±1.25 |
| `scaffold` | plywood hoarding on posts, hazard beam, "WATCH YOUR HEAD" | duck or lane change | 1.1 and up over ±0.3 |

- **Runner height.** 1.6 standing, 0.8 in a slide. A hit needs the runner's span, from `y` to `y` + height, to overlap a box's band while in its lane.
- **Jump.** A 0.6 s parabola 2.15 high, with no double jump; lane changes are allowed mid-air. That gives about 380 ms to time a bag, about 230 ms for the tutorial car and about 245 ms for a car at top speed.
- **Duck.** ↓/S, a swipe down or the Duck button starts a 0.7 s slide on the ground. A jump ends a slide at once. Ducking in the air slides as soon as the runner lands. A slide gets under scaffolding (about 630 ms to time the tutorial one) but not under a bag, a car or a truck.
- **Crash = game over.** A hit ends the run: "You crashed." Obstacles passed without a crash count as dodged.
- **Spawning** happens per block, with a seeded RNG in tests.
  - Rows come every 1.1–1.8 s of run time.
  - Row patterns are bag, car, bag + car, car + car, food truck, bag + ice cream truck, scaffolding, and bag + scaffolding. A row never has three vehicles.
  - Normal blocks keep the first 1.5 s after the crossing and the last 3.5 s before the next one clear.
  - Blocks too short for both, which is most of this map, keep only the turns clear: 1.25 s after the crossing (0.55 s of turn plus 0.7 s to react) and 1.4 s before the next one, so every obstacle is passed before the turn window opens. Every block gets obstacles: about 8.5 per run after the tutorial.

### 7.8 Clock, pause and end

- **Clock per run.** `round(travelTime(run-in + planned route) + 8 s)`, where `travelTime` models the speed ramp. The planned route follows single exits to the first fork, then the shortest drivable route after the closure. On this map clocks run from 28 to 44 s and leave 7.6–8.3 s spare on the best route, before any clock power-ups (§7.10).
- **Ticking.** The clock follows simulation time only, and it keeps running while blocked. At 0 the run is lost: "Last train departed."
- **Pause.** Escape, the pause button, or the tab becoming hidden. Nothing advances while paused; Resume (the button, Enter or Space) continues.
- **Win.** Reaching Grand Central shows "You caught the last train.", the route (station names joined by →), the time left, the obstacles dodged, the clocks taken, the score with the best of the day, and "Play again".
- **Loss.** "Last train departed." or "You crashed." (naming the obstacle hit), the route so far, the last station reached, the best of the day if there is one, and "Try again".
- **Restart.** Play again / Try again, or Enter/Space on the end screen. Key repeat is ignored there, so a jump key held through a crash does not skip it.
- **New run.** It resets the clock, closure, path, heading, obstacles, lane and timers, picks a new start (or the `?start` override) and returns focus to the game.

### 7.9 Signs and the turn hint

- **When signs are up** (`LT.signsUp`): from 3.5 s before the crossing, or from the start of the block if the block is shorter than that, until the crossing. That includes the turn animation. For later crossings the 3.5 s is measured at the speed the block started with. The run-in starts from a standstill and speeds up a lot, so its crossing is timed on the speed ramp (`LT.rampDist`) and gets exactly 3.5 s. The 3D boards, the HUD exit bar and the minimap's exit highlight all read this one function.
- **3 s to read.** Top speed is capped so the shortest street (92 px) still takes 3 s, so every crossing gets at least 3 s of signs.
- **What the signs show:**
  - a board above each exit lane, with an arrow and the station name, red "Closed" for the closed one;
  - a painted floor arrow in each open exit lane;
  - the HUD exit bar: ← / ↑ / → plus the station, and "Closed".
- **Turn hint** (`LT.turnHint`), the line under the exit bar. It is highlighted while the turn window is open.
  - No open way straight on: "Turn left now", "Turn right when prompted", "Turn left or right now".
  - Straight on open: "Keep straight, or turn left now", or "… when prompted" before the window opens.
  - Turn already chosen: "Turning right at the intersection".

### 7.10 Clocks and score

- **Clocks** are power-ups worth `TOKEN_S` (+2 s).
  - In 40 % of obstacle rows a clock sits low in the row's free lane, rewarding the lane choice.
  - Otherwise, in 35 % of rows with a bag, a clock floats over the bag, rewarding a jump instead of a dodge.
  - The run-in has one, between the bag and the scaffolding.
  - On this map that is about 2.8 clocks per run after the run-in.
- **Taking a clock.** The runner must reach it in its lane: on the ground for a low clock (feet under 0.5), or in the air for a floating one (`y` at least 0.6). It adds 2 s to the clock, and "+2s" pops next to the timer.
- **Score** (`LT.score`), for a win only: `round(timeLeft × 100) + 25 × dodged`. Clocks count through the time they add. A bot that dodges everything but ignores clocks scores 1,160–2,567 (median 1,527).
- **Best of the day.** It is stored in `localStorage` (`last-train-nyc.best`, `{day, score}`) and starts over when the local date changes. Without storage, as in some private windows, there is no record and the game plays on.
  - Start screen: "Best today: 1,882".
  - Win: "Score 1,882 · New best today!" in yellow, or "Score 1,210 · Best today 1,882".
  - Loss: "Best today: 1,882".

## 8. Rendering

Rendering reads run state only (`src/scene3d.js`, `src/minimap.js`); the rules stay in the logic.

### 8.1 Street scene

- **Art.** The scene is built from the procedural art kit `src/art.js` (`LTArt`): toon materials with ink outlines and no external assets. See `docs/art/ART-NOTES.md`.
- **Streets.** NYC blocks recycle along the run: asphalt, kerbs, sidewalks, building walls with shops and awnings, and street lights.
- **Crossings.** Each station is a street intersection with a subway entrance and a green street sign carrying the station name. A street that does not exist gets a building frontage; a closed street gets a red and white road-closed barricade.
- **Signs.** Boards with `CanvasTexture` text sit above the exit lanes, with painted floor arrows.
- **Runner and obstacles.** The runner is an animated rig (run, lean, jump, slide and hit flash). Obstacles are pooled models of the types in §7.7.
- **Clocks.** Each is a gold disc with a clock face and "+2", turning gently over a soft glow. Low ones float just above the road; floating ones sit at the top of a jump over a bag.
- **Goal.** Grand Central's facade closes the last street, and the fog opens up as it approaches.
- **Camera.** It stays fixed behind and above the runner, except during the 0.55 s turn at a crossing, when runner and camera swing to the new street.
- **Day to night.** Sky, fog and light move from daylight through dusk to night as the clock runs out (`1 − timeLeft / clock`). This is render only and changes no rules.

### 8.2 Minimap (heading-up)

- **Drawing.** The minimap is drawn from the map JSON in a 600×600 SVG: lines in their JSON colours, ringed station dots, and a square ring with a "GOAL" tag on Grand Central.
- **Rotation.** The map turns so the heading points up and eases to each new heading. The marker (an arrow plus a pulsing ring) always points up, and a compass needle shows true north.
- **Zoom.** The view fits the marker, the next crossing, its exits and the goal, and eases between fits. It never zooms out past the whole network. Its maximum zoom (1.5 view units per map px) leaves room for a label above and below the shortest street.
- **Overlay.**
  - the travelled path in yellow;
  - the next crossing's exits as dashed yellow lines, red for the closed one;
  - an X and a dimmed street for the closure.
- **Labels** stay upright. They are placed greedily, using measured text sizes, and avoid station dots, the marker, the compass and the GOAL tag.
  - The current station, the goal and the exits always get a label; other stations get one only where it fits.
  - In compact mode (window under 700 px wide) only those three kinds get labels.

## 9. Code structure

| File | Role |
|---|---|
| `src/logic.js` | Graph, routing, run state machine, obstacles, collisions, clock, and sign and hint state. Pure. Browser global `LT`, Node `module.exports`. |
| `src/art.js` | `LTArt`, the procedural art kit: street, buildings, runner, obstacles, signs, Grand Central. |
| `src/scene3d.js` | `createScene(canvas, graph)` returns `{render(run), resize(w, h)}`. |
| `src/minimap.js` | `createMinimap(container, graph, goal)` returns `{update(run, dt), setCompact(bool), reset()}`. |
| `src/ui.js` | Layout, HUD, overlays, input, loop, pause, restart, `#selftest` and `window.LT_DEBUG`. |
| `src/style.css` | Desktop side panel, mobile stack, HUD, overlays and minimap styles. |
| `tests/selftest.js` | Assert-based checks shared by Node (`tests/run.mjs`) and the browser (`index.html#selftest`). |
| `build.mjs`, `src/index.template.html` | Inline everything into `index.html`. |

The plan (`docs/superpowers/plans/2026-11-30-last-train-nyc.md`) lists the `LT` API, the commands and the checks.

## 10. Layout and copy

### 10.1 Layout

- **Desktop:**
  - the 3D view fills the left;
  - a side panel (`clamp(280px, 27vw, 388px)`) on the right holds the "Route map", "Current route", "Destination: Grand Central" and the credit;
  - the clock sits top-centre.
- **Mobile portrait (or under 800 px wide):**
  - the 3D view sits on top;
  - below it, the minimap and route details side by side;
  - at the bottom, four touch buttons: ←, Duck, Jump and →.
- **Mobile landscape** (short screens) keeps the panel at the side.

### 10.2 Copy

- **Start screen.** It shows the title "LAST TRAIN NYC" and these lines:
  - "Catch the last train at Grand Central."
  - "You're at 14 St."
  - "Jump bags and cars, duck under scaffolding, dodge trucks, and grab clocks for extra time. Turn at intersections."
  - "Best today: 1,882", only when there is one;
  - "Start run →"
  - Key help "← → Move", "Space Jump" and "↓ Duck"; on touch screens, "Swipe sideways to move, up to jump, down to duck."

  The scene and minimap show the start behind the start screen. Enter, Space or the Start run button starts the run.
- **HUD.**
  - the "TRAIN DEPARTS IN" clock, in tabular numerals, red under 10 s, with "+2s" popping beside it when a clock is taken;
  - the pause button;
  - the "Service change" banner;
  - the exit bar and the turn hint.
- **Route panel.** "Current route" reads "A → B", "At X" or "At X · Turn to continue".
- **Credit**, kept discreet: "Network extended from the Subway Switchboard map by Machine Cinema · AI Dev NYC Game Night — game schematic inspired by the New York subway, not an MTA route map."

## 11. Testing

### 11.1 Automated checks

`node tests/run.mjs` runs 53 checks and prints `PASS 53/53`. Opening `index.html#selftest` runs the same 53 in the page. CI (`.github/workflows/ci.yml`) runs them on every push to `main` and every pull request, and fails if `index.html` differs from a fresh `node build.mjs`. They cover:

- **Graph and routing:**
  - eligible starts, edge keys and lengths, relative directions and start headings;
  - useful exits: dead ends, no backtracking, Union Sq in both directions;
  - the closure edge per start, closed exits listed as closed, diagonal edges rejected.
- **Run state:**
  - a full run per start on both maps;
  - at least 3 s to react to the closure, which lands as its signs go up;
  - blocked then released, a closed exit never taken, turns only through the turn window;
  - lane clamp, no double jump, losing by time, a clean reset, minimap progress.
- **Obstacles:**
  - a crash ends the run; a jump clears a bag;
  - car jump timing: a well-timed jump clears it, an early one crashes, and the tutorial car gives at least 0.2 s;
  - trucks need a lane change; dodging left and right;
  - spawn rules;
  - a dodging bot, which also ducks, wins every run, on the classic map and on every network start.
- **Duck and scaffolding:**
  - a slide gets under scaffolding; standing or jumping into it crashes; a lane change avoids it;
  - a slide does not get under a bag or a car;
  - a slide lasts 0.7 s, a jump ends it, and ducking in the air slides on landing;
  - the tutorial is bag, scaffolding, car, and its scaffolding gives at least 0.4 s to duck.
- **Clocks and score:**
  - a clock adds 2 s once;
  - floating clocks need a jump, and a clock in another lane is missed;
  - the run-in has its clock;
  - network clocks only sit in a free lane or over a bag, at about 2+ per run;
  - the score formula, and no score without a win.
- **Network map:**
  - every start is winnable after its closure;
  - every street takes at least 3 s at top speed, and signs are up at least 3 s before every crossing;
  - the clock route only takes exits the game offers;
  - a start closure never targets the street behind the runner;
  - the turn hint orders a turn only when there is no way straight on.
- **Speed:** the ramp and its cap, `travelTime` against a simulated ramp, and `rampDist` as its inverse.
- **Run-in timing:** its signs and the Service change go up exactly 3.5 s before the start crossing.

### 11.2 Browser checks

These are manual or Playwright, not automated:

- arrows work right after Start;
- the Service change shows the same exit on the sign, the exit bar and the minimap;
- win and loss screens, and restart by click, Enter and Space;
- the tab hidden pauses the run;
- the minimap labels are readable and do not overlap;
- the slide under scaffolding, a clock pickup with its "+2s", and the score and best lines on the start and end screens;
- the layout works at 1440×900 and 390×844;
- no network requests.

## 12. Tuning numbers

From `LT.CFG` in `src/logic.js`. Times are seconds of run time; distances scale with speed.

| Constant | Value | Meaning |
|---|---|---|
| `PX_PER_S` × `U_PER_PX` | 20 × 0.5 | Start speed: 20 map px/s = 10 world units/s. |
| `SPEED_RAMP`, `SPEED_MAX` | 0.025, 1.52 | +2.5 % of the start speed per second, capped at 1.52×. The cap keeps a 92 px street at 3 s. |
| `RUNIN_S` | 10 | Run-in on the start street before the first crossing. |
| `SLACK_S` | 8 | Spare time added to each run's clock. |
| `APPROACH_S` | 3.5 | Signs go up this long before a crossing (or at the block start, if later). |
| `GATE_CLEAR_S` | 1.5 | Normal blocks: no obstacles this long after a crossing. |
| `SHORT_AFTER_S`, `SHORT_BEFORE_S` | 1.25, 1.4 | Short blocks: no obstacles this long after a crossing and before the next one. |
| `TURN_WINDOW_S` | 1.15 | ←/→ choose the turn this long before a crossing. |
| `TURN_S` | 0.55 | Length of the camera turn at a crossing. |
| `LANE_TWEEN` | 18 | Lane change easing, `1 − e^(−18·dt)`. |
| `JUMP_S`, `JUMP_H` | 0.6, 2.15 | Jump length and height. |
| `BAG_H` | 0.8 | Height a jump must clear over a bag. |
| `RUNNER_H`, `SLIDE_S`, `SLIDE_H` | 1.6, 0.7, 0.8 | Runner height, slide length, and runner height in a slide. |
| `TOKEN_S` | 2 | Time a clock power-up adds. |
| `KNOCK_S`, `KNOCK_SPEED` | 0.4, 0.35 | Hit pose length. The slowdown is left over from the old −2 s rule and no longer applies, since a crash ends the run. |

## 13. Not done yet

- **Arrival scene:** train doors closing at Grand Central. `LTArt.createSubwayCar` exists but is unused.
- **Audio.**
- **Mobile polish:** minimap text is about 7 px on a phone. The HUD fits a 375 px screen, including the longest turn hint on one line.

## 14. History

- **Approved draft (2026-11-30).** It described:
  - lanes that picked the exit and a camera that never turned;
  - a −2 s penalty per hit and a 45 s clock;
  - a cube greybox and the 9-station Subway Switchboard map, with the minimap built on its SVG.
- **Changes after approval (user decisions, 2026-11-30):**
  - the run moved outdoors to New York streets, with stations as intersections;
  - a car replaced the luggage cart;
  - desktop only for the demo;
  - Three.js addons allowed (none ended up used);
  - day turning to night as the clock runs out;
  - the art kit replaced the cubes;
  - the HUD exit bar mirrors the signs.
- **First playable build (`58e5ad7`).** It already had a 19-station network map, crash = game over, the start-heading rule above, the per-run clock and Enter/Space on the title screen. Cars could only be dodged.
- **`8683b0e`, `aa3e6cd`.** Turning at intersections replaced lane-picked exits: the turn window, the camera turn and straight on as the default.
- **`0d6759a`.** The speed ramp.
- **`ed4a709`.** The network expanded to 26 stations; food and ice cream trucks were added; cars became jumpable.
- **Fixes, 2026-11-30:**
  - [#1](https://github.com/Inostroza7/last-train-nyc/pull/1): clocks budgeted on drivable routes (34 St went from 33 to 26 s), and Space restarts from the end screen.
  - [#2](https://github.com/Inostroza7/last-train-nyc/pull/2): obstacles on short blocks (empty blocks fell from 65 % to 0 %).
  - [#3](https://github.com/Inostroza7/last-train-nyc/pull/3): signs up for 3 s before every crossing (top speed 1.7× → 1.52×).
  - [#4](https://github.com/Inostroza7/last-train-nyc/pull/4): the minimap zooms to the route ahead and places labels by measured size.
  - [#5](https://github.com/Inostroza7/last-train-nyc/pull/5): the car hitbox follows its silhouette (tutorial car jump window 117 → 233 ms).
  - [#6](https://github.com/Inostroza7/last-train-nyc/pull/6): the turn hint only orders a turn when there is no way straight on.
- **2026-12-01.** The Service change lands as its crossing's signs go up. It used to fire about 0.33 s earlier, measured with the current speed rather than the block's start speed, so the banner and the minimap X showed before the signs. `CLOSE_LEAD_S` is gone.
- **2026-12-01, more gameplay.**
  - Added ducking under scaffolding, clocks that add 2 s, and a score with a best of the day.
  - The run-in grew from 8 to 10 s to teach bag, clock, scaffolding and car in turn.
  - The run-in's signs are now timed on the speed ramp, which gives the Service change exactly 3.5 s.
  - The spare time on the clock stays at 8 s, so a first-time player is not punished for missing clocks; clocks raise the score and rescue mistakes.
