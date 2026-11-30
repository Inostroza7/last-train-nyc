# Art research notes — Last Train NYC

Everything listed here was used to *learn technique*. No geometry, textures or designs were copied. All models are built in code from three.js core primitives, Shapes and CanvasTextures.

## three.js docs and source (r149)

| Source | What I took from it |
|---|---|
| `npm pack three@0.149.0` → `build/three.min.js`, `build/three.js` | Confirmed that the r149 UMD global build ships `CapsuleGeometry`, `LatheGeometry`, `ExtrudeGeometry`, `MeshToonMaterial`, `InstancedMesh` and `CanvasTexture` as core classes, so no addons are needed. Copied `three.min.js` to `vendor/` for the preview. |
| https://threejs.org/docs/#api/en/materials/MeshToonMaterial | `gradientMap` is a 1-D ramp sampled by N·L. It needs `NearestFilter` for both min and mag, and `generateMipmaps = false`, to get hard bands. |
| https://github.com/mrdoob/three.js/blob/r149/examples/webgl_materials_variations_toon.html | The ramp is a `Uint8Array` `DataTexture`, using `RedFormat` on WebGL2 and `LuminanceFormat` otherwise. I used **RGBAFormat** instead so one code path works on WebGL1 and WebGL2. |
| https://github.com/mrdoob/three.js/blob/r149/docs/api/en/objects/InstancedMesh.html | Covers `setMatrixAt`, `setColorAt` and the `instanceMatrix`/`instanceColor.needsUpdate` flags, and treats `count` as the maximum. One r149 gotcha: a material shared by an InstancedMesh **with** `instanceColor` and one **without** it reuses the same program, so the second renders black. Fix: always call `setColorAt` (the skyline setback tops do this). |
| https://github.com/mrdoob/three.js/blob/r149/examples/webgl_instancing_dynamic.html | The compose → `setMatrixAt` → `needsUpdate` pattern, used in `createSkylineRow`. |
| https://github.com/mrdoob/three.js/blob/r149/docs/api/en/geometries/LatheGeometry.html | Revolves Vector2 points (x > 0) around Y. Used for the rooftop water tank, with the stand, tank and cone roof in one profile. |
| https://github.com/mrdoob/three.js/blob/r149/docs/api/en/geometries/ExtrudeGeometry.html + Shape/Path docs | Covers `depth`, `bevelEnabled`, `bevelSize`/`Thickness`, `curveSegments` and `Shape.holes`. Used for the rounded suitcase shell (rounded-rect Shape with a 1-segment bevel) and the Grand Central facade slab (a rectangle with three arched `Path` holes built with `absarc`). |
| https://threejs.org/docs/#api/en/geometries/CapsuleGeometry | `(radius, length, capSegments, radialSegments)`. At `(2, 7)`, about 70 triangles per limb, the runner stays under 3k triangles including outlines. |
| https://threejs.org/docs/#api/en/textures/CanvasTexture | Used for signs and window panes drawn at runtime, so there are no image files. Used for facades, train windows with passenger silhouettes, the luggage tag, the destination sign, the clock face and the arch alpha mask. |
| https://github.com/mrdoob/three.js/blob/r149/examples/webgl_animation_skinning_morph.html (RobotExpressive) | Reference for how a character splits into locomotion and emote states. I deliberately went **skinning-free**: a rigid hierarchy of pivot `Group`s (shoulder→elbow, hip→knee→ankle) driven by sine phases. That is cheaper, needs no loader, and suits the flat poster style. |
| Inverted-hull outline technique (common toon practice, e.g. the three.js forum "outline effect" threads and the `OutlineEffect` addon concept) | Re-implemented without the addon. A `BackSide` dark clone is added per mesh and scaled by an **absolute** thickness per axis, so thin and thick parts get the same ink weight. This gives the silkscreened line. |

## Subject references (proportions and vibe only)

| Source | What I took from it |
|---|---|
| https://en.wikipedia.org/wiki/Grand_Central_Terminal (plus general knowledge of the 42nd St facade) | Beaux-Arts south facade: three very tall arched windows between paired columns, a heavy entablature and attic, a large clock at the centre, and a sculpture group on top (a winged central figure flanked by two seated figures), all in pale limestone. My version keeps only those proportions and uses its own simplified forms and colours: a patina-green capsule sculpture, warm gridded glass, and clock hands at 11:58. The building name appears only as plain text. |
| General NYC street knowledge | Brick walk-ups with zig-zag fire escapes, cornices and wooden rooftop water tanks; Art Deco setback towers; dark glass towers. All are drawn procedurally. |
| `Last-Train-NYC.html` (project 2D prototype) | Mustard jacket `#E9AD34`, teal-green backpack with a light pocket, dark denim, ivory sneakers, and an orange suitcase with darker ribs, side band and wheels. Translated to 3D with the same colour blocking. |
| Project spec §13 | Five-ink palette `#0B2025 #225B58 #F4EBD5 #FFD34F #E97949`, red only for penalties and closures, "silkscreened midnight transit poster". |

## Addons

**No addons were used**, even after they were allowed. `RoundedBoxGeometry` was unnecessary: Shape + Extrude with a 1-segment bevel gives the same look for the suitcase, and car bodies use an extruded side-profile Shape. `Sky` does not fit the flat poster night (the background is a solid `#0B2025` with fog). So there is no third-party code to credit in `src/art.js`.

## Street-era subjects (proportions only)

- NYC street walls: continuous facades, ground-floor shops with sign bands and awnings, cornices, fire escapes and rooftop water tanks.
- Green street-name blades crossed on a pole.
- Subway stair entrances with railings and globe lamps.
- Sawhorse barricades.

All of these are generic street furniture, drawn in my own simplified form. The taxi is a generic yellow sedan with a plain "TAXI" roof sign: no medallion numbers, no logos, no checker pattern.

## Deliberately avoided

- No imitation of Subway Surfers or Temple Run characters, props or UI.
- No MTA bullets, logos, colours-as-branding or typefaces. Destination signs and the inscription are plain text in system fonts.
- No addons (`examples/jsm`), no ES modules, no external models, textures or fonts.
