# Last Train NYC

Catch the last train at Grand Central.

Last Train NYC is a three-lane street runner set in New York as night falls. You start at a random station and race the clock to Grand Central. On the way you dodge and jump bags, taxis and food trucks, duck under scaffolding, and grab clocks for +2 s. At every intersection you read the subway map to pick your turn. Each run closes one street with a service change, so the obvious route is never the whole story. A win scores points, and the best score of the day stays on screen for the next player to beat.

Built for AI Dev NYC Game Night (DeepLearning.AI hackathon, Machine Cinema NYC track).

## Play

`index.html` is the whole game in one offline file: open it in a browser (double-click works). Or serve the folder:

```bash
python3 -m http.server
```

Then open <http://localhost:8000/index.html>.

| Key | Action |
|---|---|
| ← → or A D | Change lane; just before a crossing, choose the turn |
| ↑, W or Space | Jump |
| ↓ or S | Duck (slide under scaffolding) |
| Enter or Space | Start, resume, play again |
| Escape | Pause |

On touch screens, swipe sideways to move, up to jump and down to duck, or use the buttons.

Add `?start=<id>` to force a start station; the IDs are in `maps/last-train-nyc.json`. For example, `?start=22` starts at Wall St, the longest run. Add `#selftest` to run the logic checks in the page.

## Develop

You need Node 18 or later; there are no dependencies to install.

Build `index.html` from `src/`, `maps/` and `vendor/`:

```bash
node build.mjs
```

Run the logic checks (expect `PASS 53/53`):

```bash
node tests/run.mjs
```

`index.html` is generated and committed, so run `node build.mjs` after editing `src/`, `tests/` or `maps/`. CI runs the checks and fails if `index.html` is out of date.

| Path | What |
|---|---|
| `src/logic.js` | Game rules: map, routing, turns, obstacles, clock. Pure, so it is tested in Node. |
| `src/scene3d.js`, `src/art.js` | The Three.js street scene and the procedural art kit. |
| `src/minimap.js` | The heading-up route map. |
| `src/ui.js`, `src/style.css` | HUD, overlays, input and layout. |
| `tests/selftest.js` | Checks shared by Node and `#selftest`. |
| `maps/last-train-nyc.json` | The 26-station network. |

More documentation:

- [Design spec](docs/superpowers/specs/2026-11-30-last-train-nyc-design.md): the rules and numbers.
- [Implementation plan](docs/superpowers/plans/2026-11-30-last-train-nyc.md): the code reference.
- [Art notes](docs/art/ART-NOTES.md): the art kit.

## Credits

- **Map:** the network is extended from the Subway Switchboard map by Machine Cinema · AI Dev NYC Game Night. It is a game schematic inspired by the New York subway, not an MTA route map.
- **3D:** [Three.js](https://threejs.org) r149 (MIT), bundled in `vendor/`.
- **Code:** MIT; see [LICENSE](LICENSE).
