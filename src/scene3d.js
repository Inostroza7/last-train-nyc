// Outdoor NYC street scene built from the LTArt kit (src/art.js). Reads run state; owns no rules.
// Stations are intersections; the goal is Grand Central's facade. Day -> night follows the clock.
(function (root) {
  'use strict';
  const LANE_W = 1.6, FAR = 95, TILE = 10;
  const C = { yellow: 0xFFD34F };

  const BASE_FOV = 55;
  root.createScene = function (canvas, g) {
    const T = root.THREE, A = root.LTArt;
    const renderer = new T.WebGLRenderer({ canvas, antialias: true });
    renderer.setPixelRatio(Math.min(root.devicePixelRatio || 1, 2));
    const scene = new T.Scene();
    scene.fog = new T.Fog(0x996876, 30, FAR);
    const camera = new T.PerspectiveCamera(BASE_FOV, 16 / 9, 0.1, 280);
    camera.position.set(0, 3.45, 6.6);
    camera.lookAt(0, 1.45, -12);

    const sky = new T.Mesh(new T.SphereGeometry(180, 24, 12), new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, fog: false,
      uniforms: { horizon: { value: new T.Color() }, zenith: { value: new T.Color() }, dusk: { value: 0 } },
      vertexShader: `
        varying vec3 ray;
        void main() {
          ray = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform vec3 horizon;
        uniform vec3 zenith;
        uniform float dusk;
        varying vec3 ray;
        void main() {
          vec3 dir = normalize(ray);
          float rise = smoothstep(-0.04, 0.68, dir.y);
          vec3 color = mix(horizon, zenith, rise);
          float halo = pow(max(0.0, dot(dir, normalize(vec3(-0.28, 0.10, -1.0)))), 15.0);
          color += vec3(0.42, 0.23, 0.12) * halo * (1.0 - dusk);
          vec2 grid = vec2(atan(dir.x, -dir.z), dir.y) * vec2(240.0, 130.0);
          float star = fract(sin(dot(floor(grid), vec2(127.1, 311.7))) * 43758.5453);
          float point = 1.0 - smoothstep(0.035, 0.13, length(fract(grid) - 0.5));
          color += vec3(0.51, 0.65, 0.95) * point * step(0.984, star)
            * smoothstep(0.2, 0.5, dir.y) * dusk;
          gl_FragColor = vec4(color, 1.0);
        }`
    }));
    sky.position.copy(camera.position);
    sky.renderOrder = -10;
    scene.add(sky);

    const hemi = new T.HemisphereLight(0xBCC8EF, 0x504050, 1.0); scene.add(hemi);
    const sun = new T.DirectionalLight(0xFFE3AB, 1.15); scene.add(sun);
    const rim = new T.DirectionalLight(0x84CAF1, 0.65); rim.position.set(-6, 5, -8); scene.add(rim);
    const SKY = [
      [0, 0xBD7D78, 0x334F78, 0xFFE1B5, 0.95, 1.18],
      [0.5, 0xC07470, 0x363963, 0xFFD5A4, 0.92, 1.02],
      [0.78, 0x695979, 0x262F55, 0xF1BCD0, 0.9, 0.90],
      [1, 0x30415C, 0x151E3A, 0xAEC5FF, 0.85, 0.78],
    ];
    const cA = new T.Color(), cB = new T.Color();
    const verticalAxis = new T.Vector3(0, 1, 0);
    const worldYaw = { N: 0, E: Math.PI / 2, S: Math.PI, W: -Math.PI / 2 };
    function setTime(p, heading) {
      let i = 0; while (i < SKY.length - 2 && p > SKY[i + 1][0]) i++;
      const a = SKY[i], b = SKY[i + 1], k = Math.min(1, Math.max(0, (p - a[0]) / (b[0] - a[0])));
      const u = sky.material.uniforms;
      u.horizon.value.copy(cA.set(a[1]).lerp(cB.set(b[1]), k));
      u.zenith.value.copy(cA.set(a[2]).lerp(cB.set(b[2]), k));
      u.dusk.value = T.MathUtils.smoothstep(p, 0.5, 1);
      scene.fog.color.copy(u.horizon.value);
      sun.color.copy(cA.set(a[3]).lerp(cB.set(b[3]), k));
      hemi.intensity = a[4] + (b[4] - a[4]) * k;
      sun.intensity = a[5] + (b[5] - a[5]) * k;
      const ang = Math.PI * (0.25 + 0.7 * p); // sun sinks toward the horizon
      const yaw = worldYaw[heading];
      sun.position.set(Math.cos(ang) * 10, Math.max(1.5, Math.sin(ang) * 12), 7).applyAxisAngle(verticalAxis, yaw);
      rim.position.set(-6, 5, -8).applyAxisAngle(verticalAxis, yaw);
      sky.rotation.y = yaw;
    }

    const add = o => (scene.add(o), o);
    const mod = (a, n) => ((a % n) + n) % n;
    const nTiles = Math.ceil((FAR + 20) / TILE) + 1;

    function streetTile(seed) {
      const group = new T.Group();
      group.add(A.createStreet(TILE), A.createStreetSide(-1, TILE, seed + 11), A.createStreetSide(1, TILE, seed + 31));
      const light = A.createStreetLight();
      light.position.set(seed % 2 ? 3.6 : -3.6, 0.18, -TILE / 2);
      if (seed % 2) light.rotation.y = Math.PI;
      group.add(light);
      return group;
    }
    const tiles = Array.from({ length: nTiles }, (_, i) => add(streetTile(i)));

    // Each arm is either a real street mouth or a sidewalk with a continuous facade.
    const HALF_CROSS = TILE / 2;
    const [FRONT, RIGHT, BACK, LEFT] = [0, 1, 2, 3];
    const cross = new T.Group();
    const slab = new T.Mesh(new T.BoxGeometry(TILE, 0.1, TILE), new T.MeshLambertMaterial({ color: 0x29343e }));
    slab.position.y = -0.04; cross.add(slab);
    const paving = new T.MeshLambertMaterial({ color: 0x746B6D });
    const curb = new T.MeshLambertMaterial({ color: 0xAC9D96 });
    const zebra = new T.MeshBasicMaterial({ color: 0xe8e2cc });
    const stripe = new T.BoxGeometry(0.45, 0.012, 1.1);
    const corner = new T.Mesh(new T.BoxGeometry(1.8, 0.18, 1.8), paving);
    for (const x of [-4.1, 4.1]) for (const z of [-4.1, 4.1]) {
      const pad = corner.clone(); pad.position.set(x, 0.09, z); cross.add(pad);
    }
    // The facade spans the width of the intersection and faces toward its centre.
    const frontage = new T.Group();
    const facade = A.createStreetSide(-1, TILE, 61, { fill: true });
    facade.position.x = -HALF_CROSS;
    facade.rotation.y = -Math.PI / 2;
    frontage.add(facade);
    const sidewalk = new T.Mesh(new T.BoxGeometry(6.4, 0.18, 2.3), paving);
    sidewalk.position.set(0, 0.09, -4.35); frontage.add(sidewalk);
    const edge = new T.Mesh(new T.BoxGeometry(6.4, 0.2, 0.12), curb);
    edge.position.set(0, 0.10, -3.23); frontage.add(edge);

    function intersection(name) {
      const group = add(cross.clone()); group.name = name;
      const arms = [FRONT, RIGHT, BACK, LEFT].map(arm => {
        const axis = new T.Group();
        axis.name = ['front', 'right', 'back', 'left'][arm];
        axis.rotation.y = -arm * Math.PI / 2;
        group.add(axis);

        const opening = new T.Group(); opening.name = 'street-mouth'; axis.add(opening);
        for (let x = -2.8; x <= 2.81; x += 0.8) {
          const st = new T.Mesh(stripe, zebra);
          st.position.set(x, 0.018, -HALF_CROSS + 1); opening.add(st);
        }
        // The main recycler draws the front/back arms, when present.
        if (arm === LEFT || arm === RIGHT) {
          for (let i = 0; i < 4; i++) {
            const tile = tiles[i + 2].clone();
            tile.position.z = -HALF_CROSS - i * TILE;
            opening.add(tile);
          }
        }
        const wall = frontage.clone(); wall.name = 'street-frontage'; axis.add(wall);
        const closure = A.createBarricade();
        closure.position.z = -HALF_CROSS + 2;
        opening.add(closure);
        return { opening, wall, closure };
      });
      return { group, arms };
    }
    const upcomingCross = intersection('upcoming-crossing'), previousCross = intersection('previous-crossing');

    const junctionLayouts = new Map();
    function layoutFor(node, heading, approachArm) {
      const key = [node, heading, approachArm].join('|');
      if (!junctionLayouts.has(key)) {
        const streets = [];
        for (const next of g.adj.get(node)) {
          const lane = root.LT.relLane(heading, root.LT.dirOf(g, node, next));
          const arm = lane === null ? BACK : lane < 0 ? LEFT : lane;
          streets[arm] = root.LT.edgeKey(node, next);
        }
        // The tutorial approach is present even if the start node has no street behind it.
        streets[approachArm] ??= '';
        junctionLayouts.set(key, streets);
      }
      return junctionLayouts.get(key);
    }

    function placeIntersection(crossing, z, layout, closed, t) {
      crossing.group.visible = !!layout;
      if (!layout) return;
      crossing.group.position.z = z;
      crossing.arms.forEach(({ opening, wall, closure }, arm) => {
        const edgeKey = layout[arm];
        opening.visible = edgeKey !== undefined;
        wall.visible = !opening.visible;
        closure.visible = closed.has(edgeKey);
        if (closure.visible) closure.userData.animate(t);
      });
    }

    const stationProps = new Map();
    function propsFor(id) {
      if (!stationProps.has(id)) {
        const name = g.nodes.get(id).label;
        const grp = add(new T.Group());
        const ent = A.createSubwayEntrance(name); ent.position.set(4.1, 0.18, 0); grp.add(ent);
        const sign = A.createStreetSign(name); sign.position.set(-3.7, 0.18, 0); grp.add(sign);
        stationProps.set(id, grp);
      }
      return stationProps.get(id);
    }

    // Obstacles: suitcases / trash piles (low) and taxis / sedans / vans (tall).
    const pools = {}, used = {};
    const VARIANT = {
      bag: [() => A.createBag(), () => A.createBag('trash')],
      car: [() => A.createCar('taxi'), () => A.createCar('sedan')],
      foodTruck: [() => A.createCar('foodTruck')],
      iceCreamTruck: [() => A.createCar('iceCreamTruck')],
      scaffold: [() => A.createScaffold()],
    };
    const tokenPool = []; // clock tokens (+seconds)
    function take(type, z) {
      const v = Math.floor(Math.abs(z * 7.31)) % VARIANT[type].length, key = type + v;
      pools[key] = pools[key] || []; used[key] = used[key] || 0;
      const m = pools[key][used[key]] || (pools[key][used[key]] = add(VARIANT[type][v]()));
      used[key]++; return m;
    }

    // Runner (toon rig) with its own contact shadow.
    const runner = add(A.createRunner({ shadow: true }));

    // Directional signs and painted arrows show the routes the runner can take.
    const texCache = new Map();
    function signTex(text, arrow, closed) {
      const k = [text, arrow, closed].join('|');
      if (texCache.has(k)) return texCache.get(k);
      const c = document.createElement('canvas'); c.width = 512; c.height = 248;
      const x = c.getContext('2d');
      x.fillStyle = closed ? '#8f1d16' : '#1d6b3f'; x.fillRect(0, 0, 512, 248);
      x.strokeStyle = '#ffffff'; x.lineWidth = 8; x.strokeRect(10, 10, 492, 228);
      x.fillStyle = '#ffffff'; x.textAlign = 'center'; x.textBaseline = 'middle';
      const label = closed ? 'Closed' : text;
      const line = (arrow ? arrow + ' ' : '') + label;
      let size = 70; x.font = `800 ${size}px system-ui, Arial, sans-serif`;
      while (x.measureText(line).width > 470 && size > 30) { size -= 4; x.font = `800 ${size}px system-ui, Arial, sans-serif`; }
      x.fillText(line, 256, closed ? 100 : 128);
      if (closed) { x.font = '700 36px system-ui, Arial, sans-serif'; x.fillText(text, 256, 186); }
      const t = new T.CanvasTexture(c); texCache.set(k, t); return t;
    }
    // Swap a texture only when it changes (needsUpdate every frame forces a program-cache rebuild).
    const setMap = (m, tex) => { if (m.map !== tex) { m.map = tex; m.needsUpdate = true; } };
    const chevron = new T.Shape();
    chevron.moveTo(-0.14, -0.64);
    chevron.lineTo(0.14, -0.64);
    chevron.lineTo(0.14, 0.09);
    chevron.lineTo(0.37, 0.09);
    chevron.lineTo(0, 0.67);
    chevron.lineTo(-0.37, 0.09);
    chevron.lineTo(-0.14, 0.09);
    chevron.closePath();
    const arrowGeometry = new T.ShapeGeometry(chevron);
    const arrowMaterial = new T.MeshBasicMaterial({ color: C.yellow, transparent: true, opacity: 0.85 });
    const ARROW = { '-1': '←', '0': '↑', '1': '→' };
    const lanes = [-1, 0, 1].map(() => {
      const grp = add(new T.Group());
      const dark = new T.MeshLambertMaterial({ color: 0x14301f });
      const sign = new T.Mesh(new T.BoxGeometry(1.56, 0.76, 0.1), [dark, dark, dark, dark, new T.MeshBasicMaterial(), dark]);
      sign.position.y = 3.6; grp.add(sign);
      const post = new T.Mesh(new T.BoxGeometry(0.06, 4.2, 0.06), new T.MeshLambertMaterial({ color: 0x333333 }));
      post.position.y = 6.1; grp.add(post);
      const arrow = new T.Mesh(arrowGeometry, arrowMaterial);
      arrow.rotation.x = -Math.PI / 2; arrow.position.set(0, 0.03, 4); grp.add(arrow);
      return { grp, sign, arrow };
    });

    // Goal.
    const gct = add(A.createGrandCentral());
    if (gct.userData.setClock) gct.userData.setClock(11, 58);

    function placeTile(tile, start, end, distance) {
      tile.visible = true;
      tile.position.z = distance - start;
      tile.scale.z = (end - start) / TILE;
    }

    function render(run) {
      const d = run ? run.dist : 0, t = run ? run.elapsed : 0;
      // Widen the lens as the run speeds up so speed reads on screen.
      const rush = run && run.baseSpeed ? Math.min(1, Math.max(0, (run.speed / run.baseSpeed - 1) / 0.7)) : 0;
      const fov = BASE_FOV + 10 * rush;
      if (Math.abs(camera.fov - fov) > 0.05) { camera.fov = fov; camera.updateProjectionMatrix(); }
      setTime(run && run.clock ? Math.min(1, Math.max(0, 1 - run.timeLeft / run.clock)) : 0, run?.heading || 'N');
      const J = run && run.junction, seg = run && run.segment;
      const upcoming = J && !J.isGoal;
      const nextLayout = upcoming ? layoutFor(J.node, run.heading, BACK) : null;
      const entryArm = seg?.entrySide === -1 ? LEFT : seg?.entrySide === 1 ? RIGHT : BACK;
      const lastLayout = seg ? layoutFor(seg.from, run.heading, entryArm) : null;
      const streetStart = lastLayout && lastLayout[BACK] === undefined ? seg.startDist + HALF_CROSS : -Infinity;
      // The street (and its building walls) ends at Grand Central's steps on the last segment.
      const streetEnd = J?.isGoal ? J.gateDist
        : nextLayout && nextLayout[FRONT] === undefined ? J.gateDist - HALF_CROSS : Infinity;
      const gates = [];
      if (seg) gates.push(seg.startDist);
      if (upcoming) gates.push(J.gateDist);

      // Keep full blocks stable and trim just the pieces that meet an intersection.
      for (const tile of tiles) tile.visible = false;
      const first = Math.floor((d - 15) / TILE);
      for (let k = first; k < first + nTiles; k++) {
        let start = Math.max(k * TILE, streetStart);
        let end = Math.min((k + 1) * TILE, streetEnd);
        if (start >= end) continue;
        for (const gate of gates) {
          const left = gate - HALF_CROSS, right = gate + HALF_CROSS;
          if (start >= right || end <= left) continue;
          if (start < left) end = left;
          else start = right;
        }
        if (start < end) placeTile(tiles[mod(k, nTiles)], start, end, d);
      }

      placeIntersection(upcomingCross, upcoming ? d - J.gateDist : 0, nextLayout, run?.closed, t);
      placeIntersection(previousCross, seg ? d - seg.startDist : 0, lastLayout, run?.closed, t);
      for (const p of stationProps.values()) p.visible = false;
      if (seg && d - seg.startDist < 32) {
        const p = propsFor(seg.from);
        const originalYaw = seg.entrySide * Math.PI / 2;
        p.visible = true; p.rotation.y = originalYaw;
        p.position.set(Math.sin(originalYaw) * 3.5, 0, d - seg.startDist + Math.cos(originalYaw) * 3.5);
      }
      if (upcoming) {
        const p = propsFor(J.node);
        p.visible = true; p.rotation.y = 0; p.position.set(0, 0, d - J.gateDist + 3.5);
      }

      if (!run) return renderer.render(scene, camera);

      const turn = run.turn;
      const progress = turn ? T.MathUtils.smoothstep(t - turn.startedAt, 0, root.LT.CFG.TURN_S) : 1;
      const remaining = 1 - progress;
      const yaw = turn ? turn.direction * Math.PI / 2 * remaining : 0;
      const bend = turn ? turn.direction * Math.sin(Math.PI * progress) : 0;
      // On the first turn frame, stay on the approach axis. The camera keeps its
      // own centre line while the runner carries the old lane offset into the turn.
      const entryX = turn ? -turn.direction * turn.overshoot * remaining - 0.85 * bend : 0;
      const followZ = turn ? (d - seg.startDist) * remaining : 0;
      const laneOffset = turn ? -turn.direction * turn.laneX * LANE_W * remaining : 0;
      runner.position.set(run.laneX * LANE_W + entryX, 0, followZ + laneOffset);
      runner.rotation.y = yaw;
      runner.userData.animate(t, {
        run: run.status === 'running' && !run.blocked ? 1 : 0,
        lean: Math.max(-1, Math.min(1, (run.lane - run.laneX) * 2 + bend * 0.85)),
        jumpY: run.y, hit: run.knockT > 0,
        // ease into and out of the slide pose
        slide: run.slideT > 0 ? Math.min(1, (root.LT.CFG.SLIDE_S - run.slideT) / 0.08, run.slideT / 0.12) : 0,
      });
      camera.position.set(Math.sin(yaw) * 6.6 + entryX, 3.45, Math.cos(yaw) * 6.6 + followZ);
      camera.lookAt(-Math.sin(yaw) * 12 + entryX, 1.45, -Math.cos(yaw) * 12 + followZ);
      sky.position.copy(camera.position);

      for (const k in used) used[k] = 0;
      for (const o of run.obstacles) {
        const vz = -(o.z - d);
        if (seg?.entrySide && o.z < seg.startDist) continue;
        if (vz < -FAR || vz > 6 || (o.hit && vz > 1)) continue;
        const m = take(o.type, o.z);
        m.visible = true; m.position.set(o.lane * LANE_W, 0, vz);
        if (m.userData.animate) m.userData.animate(t);
      }
      for (const k in pools) for (let i = used[k]; i < pools[k].length; i++) pools[k][i].visible = false;

      let tokensUsed = 0;
      for (const k of run.tokens) {
        const vz = -(k.z - d);
        if (k.taken || (seg?.entrySide && k.z < seg.startDist) || vz < -FAR || vz > 6) continue;
        const m = tokenPool[tokensUsed] || (tokenPool[tokensUsed] = add(A.createTimeToken(root.LT.CFG.TOKEN_S)));
        tokensUsed++;
        m.visible = true; m.position.set(k.lane * LANE_W, k.air ? 2.05 : 0.7, vz);
        m.userData.animate(t + k.z);
      }
      for (let i = tokensUsed; i < tokenPool.length; i++) tokenPool[i].visible = false;

      const showGate = root.LT.signsUp(run);
      lanes.forEach((L, i) => {
        const lane = i - 1;
        L.grp.visible = !!showGate;
        if (!showGate) return;
        L.grp.position.set(lane * LANE_W, 0, -(J.gateDist - d));
        const ex = J.exits.find(e => e.lane === lane);
        L.sign.visible = !!ex;
        if (ex) setMap(L.sign.material[4], signTex(g.nodes.get(ex.to).label, ARROW[lane], !ex.open));
        L.arrow.visible = !!(ex && ex.open);
        L.arrow.rotation.z = -lane * Math.PI / 3;
      });

      // Goal: Grand Central closes the street; fog opens up as it approaches.
      gct.visible = !!(J && J.isGoal);
      if (gct.visible) {
        const left = J.gateDist - d;
        gct.position.set(0, 0, -left - 6);
        const k = Math.min(1, Math.max(0, 1 - (left - 20) / 90));
        scene.fog.near = 30 + 20 * k; scene.fog.far = FAR + 85 * k;
      } else { scene.fog.near = 30; scene.fog.far = FAR; }
      renderer.render(scene, camera);
    }
    function resize(w, h) {
      renderer.setSize(w, h, false);
      camera.aspect = w / Math.max(1, h);
      // Keep all three lanes in frame when a tall screen narrows the view.
      const vertical = T.MathUtils.radToDeg(2 * Math.atan(0.42 / camera.aspect));
      camera.fov = Math.max(55, vertical);
      camera.updateProjectionMatrix();
    }
    return { render, resize };
  };
})(typeof window !== 'undefined' ? window : globalThis);
