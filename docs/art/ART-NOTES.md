# Art notes — `src/art.js` (global `LTArt`)

Load it after three.js r149 UMD as a classic script: `<script src="vendor/three.min.js"></script><script src="src/art.js"></script>`. For `index.html`, `build.mjs` can inline it next to three.js. Each factory returns a `THREE.Group` with its **origin at floor centre**. Characters and props **face −Z**, so the greybox camera sees their back (+Z) side. Triangle counts **include the ink outlines** and were measured in the browser with `LTArt.countTriangles`.

> **Outdoor update.** The run now happens on a New York street. Street-era factories come first in the table below. The subway-era pieces (cart, subway car) remain available as optional extras.
>
> Street layout assumed:
> - lanes at x = −1.6, 0, 1.6;
> - roadway for |x| < 3.2;
> - kerb at 3.25;
> - sidewalks from 3.2 to 5, top at y = 0.18;
> - building fronts at |x| = 5.5.

| Factory | Size (w×h×d, units) | Tris | Game use |
|---|---|---|---|
| `createStreet(length, {crosswalk})` | 11 × 0.2 × length (z 0 → −length) | ~150 | Floor tile: asphalt CanvasTexture, instanced dashed dividers at x = ±0.8, kerbs, sidewalks with joints. `crosswalk:true` adds zebra stripes near z = 0, for intersections or stations. Tile 2–3 copies along −Z and wrap them by `length`. |
| `createStreetSide(side, length, seed)` | street wall from z 0 → −length | ~600 | `side` −1 is the left side (fronts face +X) and +1 the right. Each side is a continuous wall of brick, loft, stone and glass facades whose window grids never stretch (exact cell sizes). It also has lit storefronts (DELI, PIZZA, …), coloured awnings, cornices and water tanks. Everything is InstancedMesh, about 15 draw calls per side. Recycle like the street, using a different `seed` per tile for variety. |
| `createCar(variant)` | 1.2 × 1.36 (sedan) / 1.52 (taxi) / 2.15 (van) × 2.44 | 650–680 | Tall dodge-only obstacle, replacing the cart. `'taxi'`, `'sedan'`, `'van'` or 0/1/2. Headlights are on +Z, so the car is oncoming toward the runner. Use `rotation.y = π` for a car facing away. Taillights are orange, not red. |
| `createBag('trash')` | 0.9 × 0.8 × 0.7 | 768 | Alternative low jumpable obstacle: a pile of three trash bags. `createBag()` with no argument is still the suitcase. |
| `createStreetLight({pool})` | 1.7 × 5.2 × 0.4 | ~200 | Base at the origin, arm reaching toward +X. Put it on the left sidewalk at (−3.6, 0.18, z). For the right side, use `rotation.y = π` at x = 3.6. Includes a soft yellow light-pool decal on the floor; pass `pool:false` to drop it. |
| `createStreetSign(text, crossText)` | 1.5 × 3.4 | ~150 | Green street-name blade with plain text. The first blade faces ±Z, so the runner can read it. The optional second blade is crossed at 90°. Place one at each intersection, using the station or street name. |
| `createSubwayEntrance(name)` | 2.0 × 2.6 × 3.0 | ~700 | Marks the station at each intersection: stairwell, steel-green rails, two glowing globe lamps, and a name bar (plain text, "SUBWAY" on the back). Entry is on +Z. Place it on the sidewalk at around x = ±4.1, y = 0.18. |
| `createBarricade()` | 1.5 × 1.37 × 0.6 | 352 | Road-closed sawhorse with red and ivory stripes, for closed exits only. `userData.animate(t)` blinks the two yellow lamps. |
| `createRunner({shadow?})` | 0.7×1.6×0.5 | 2950 | Replaces the runner box. Put the group at `(laneX, 0, z)`, **not** at y=0.8. Every frame, call `g.userData.animate(t, {run, lean, jumpY, hit})`. `jumpY` lifts an inner rig, so keep the group on the floor. `lean` is −1..1 (bank toward the lane being entered). `hit:true` gives the knock-back pose and a red flash. `run:0` is idle. `shadow:true` adds a soft contact shadow; leave it off if the greybox already draws one. |
| `createBag()` | 0.92×0.82×0.6 | 792 | Replaces the bag box (0.9×0.8×0.7). Low obstacle. Optional `userData.animate(t)` swings the luggage tag. |
| `createCart()` *(subway era, optional)* | 1.2×2.2×1.0 | 1056 | Station-era tall obstacle. Tall uprights with yellow hazard bands and a crossbar at 2.17, plus a 5-item pile, so it reads as "too tall to jump". |
| `createSubwayCar({lit, destination})` *(optional)* | 2.6×3.8×15 (long axis Z) | 1816 | Arrival scene and background tracks. `userData.setDoors(0..1)` slides 12 door leaves (3 pairs per side). `userData.doorZ` gives the door centres. `lit:false` gives dark windows. |
| `createBuilding(seed)` | ~4–8 wide, 9–37 tall | 80–300 | `seed % 4` picks the style: 0 brick walk-up (fire escape, cornice, water tank), 1 stone Art Deco setbacks with a yellow crown, 2 dark glass tower with antenna and yellow beacon, 3 cast-iron loft. `userData.size`/`kind`. The front faces +Z. |
| `createSkylineRow(count, seed)` | `userData.width` along X, ≤ 36 tall | 552 (16 bldgs) | Backdrop above station portals or in the intro. Uses 3 InstancedMeshes (brick, stone, glass) plus instanced setback tops and water tanks, about 5 draw calls for any count. |
| `createGrandCentral()` | 28×~17×10 | 5176 | Goal backdrop at the end of the street (42nd St–style exterior). The facade faces +Z, toward the runner. Its plinth is 28 wide, wider than the 11-unit street, so it closes the vista. Put it at the far end of the last segment, around z −60…−110; with fog far at 70, raise fog for the finale (the preview uses 45/170) or bring it closer. `userData.setClock(h, m)` sets the hands (default 11:58). |

Helpers:

- `LTArt.palette`
- `toonMaterial(color, {unique})`: cached MeshToonMaterial with a 3-band `DataTexture` ramp.
- `flatMaterial(color)`
- `canvasTexture(drawFn, w, h)`
- `addOutline(group, thickness)`: inverted-hull ink. Set `mesh.userData.noOutline = true` to skip a mesh.
- `countTriangles(obj)`
- `createContactShadow(w, d)`
- `rng(seed)`

**Lighting assumed** (as in `art-preview.html`): `HemisphereLight(0xBFD8CF, 0x0B2025, 0.75)`, a warm key `DirectionalLight(0xFFE9C2, 0.95)` at (4, 9, 7), and a cool rim `DirectionalLight(0x6FC3B5, 0.45)` at (−6, 4, −8). Toon materials need at least one directional light, or they look flat and dark. Windows, lamps, the clock and building facades use `MeshBasicMaterial`, so they glow regardless of light. They also respect fog.

**Cost notes:**

- The runner is about 57 meshes plus outline children, which is roughly 110 draw calls. That is fine for one hero. Do not spawn many runners.
- Bags and carts share geometries and materials through internal caches, so pooling 10–20 of them is cheap. Do not call `.dispose()` on their shared geometry.
- The runner uses private materials because of the hit flash, so each `createRunner()` allocates about 11 materials.

**Preview:**

- Open `art-preview.html`; it works by double-click. Buttons choose the model, drag orbits, and the wheel or pinch zooms.
- The runner pose buttons are Run, Jump, Lane change, Hit and Idle. There is also a doors slider and a lit toggle.
- `?clean` hides the UI. `#street` (the default) shows the full outdoor street scene from the game camera; `#lineup` shows the old station lineup.
- `window.LTPreview` provides `select`, `setPose`, `view`, `freeze`, `doors` and `triangles` for automation.
- Screenshots are in `docs/art/screens/`.
