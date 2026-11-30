// Outdoor NYC street scene built from the LTArt kit (src/art.js). Reads run state; owns no rules.
// Stations are intersections; the goal is Grand Central's facade. Day -> night follows the clock.
(function (root) {
  'use strict';
  const LANE_W = 1.6, FAR = 95, TILE = 10;
  const C = { yellow: 0xFFD34F };

  root.createScene = function (canvas, g) {
    const T = root.THREE, A = root.LTArt;
    const renderer = new T.WebGLRenderer({ canvas, antialias: true });
    renderer.setPixelRatio(Math.min(root.devicePixelRatio || 1, 2));
    const scene = new T.Scene();
    scene.fog = new T.Fog(0x996876, 30, FAR);
    const camera = new T.PerspectiveCamera(55, 16 / 9, 0.1, 280);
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
    function setTime(p) {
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
      sun.position.set(Math.cos(ang) * 10, Math.max(1.5, Math.sin(ang) * 12), 7);
    }

    const add = o => (scene.add(o), o);
    const mod = (a, n) => ((a % n) + n) % n;
    const nTiles = Math.ceil((FAR + 20) / TILE) + 1;

    // Recycled street tiles, building walls and street lights, keyed by absolute world tile index.
    const streets = [], sidesL = [], sidesR = [], lights = [];
    for (let i = 0; i < nTiles; i++) {
      streets.push(add(A.createStreet(TILE)));
      sidesL.push(add(A.createStreetSide(-1, TILE, 11 + i)));
      sidesR.push(add(A.createStreetSide(1, TILE, 31 + i)));
      const l = add(A.createStreetLight());
      if (i % 2) l.rotation.y = Math.PI;
      lights.push(l);
    }

    // Intersection: cross-street slab with crosswalks covering the gate's tile, plus a corner
    // subway entrance and street sign carrying the station name (built once per station).
    const cross = add(new T.Group());
    const slab = new T.Mesh(new T.BoxGeometry(90, 0.1, TILE + 0.2), new T.MeshLambertMaterial({ color: 0x29343e }));
    slab.position.set(0, -0.04, -TILE / 2); cross.add(slab);
    const zebra = new T.MeshBasicMaterial({ color: 0xe8e2cc });
    for (const z of [-0.9, -TILE + 0.9]) for (let x = -2.8; x <= 2.81; x += 0.8) {
      const st = new T.Mesh(new T.BoxGeometry(0.45, 0.02, 1.4), zebra); st.position.set(x, 0.02, z); cross.add(st);
    }
    const corner = new T.Mesh(
      new T.BoxGeometry(3.8, 0.18, 2.2), new T.MeshLambertMaterial({ color: 0x746B6D })
    );
    for (const x of [-5.1, 5.1]) for (const z of [-1.1, -TILE + 1.1]) {
      const paving = corner.clone(); paving.position.set(x, 0.09, z); cross.add(paving);
    }
    const intersections = [cross, add(cross.clone())];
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
      car: [() => A.createCar('taxi'), () => A.createCar('sedan'), () => A.createCar('van')],
    };
    function take(type, z) {
      const v = Math.floor(Math.abs(z * 7.31)) % VARIANT[type].length, key = type + v;
      pools[key] = pools[key] || []; used[key] = used[key] || 0;
      const m = pools[key][used[key]] || (pools[key][used[key]] = add(VARIANT[type][v]()));
      used[key]++; return m;
    }

    // Runner (toon rig) with its own contact shadow.
    const runner = add(A.createRunner({ shadow: true }));

    // Exit signs above lanes (green blade; red "Closed"), barricade for closed exits,
    // grey jersey barrier for lanes with no exit, painted arrow for open exits.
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
      const barricade = A.createBarricade(); grp.add(barricade);
      const jersey = new T.Mesh(new T.BoxGeometry(1.4, 0.9, 0.5), new T.MeshLambertMaterial({ color: 0x9aa09c }));
      jersey.position.y = 0.45; grp.add(jersey);
      const arrow = new T.Mesh(arrowGeometry, arrowMaterial);
      arrow.rotation.x = -Math.PI / 2; arrow.position.set(0, 0.03, 4); grp.add(arrow);
      return { grp, sign, barricade, jersey, arrow };
    });

    // Goal.
    const gct = add(A.createGrandCentral());
    if (gct.userData.setClock) gct.userData.setClock(11, 58);

    function render(run) {
      const d = run ? run.dist : 0, t = run ? run.elapsed : 0;
      setTime(run && run.clock ? Math.min(1, Math.max(0, 1 - run.timeLeft / run.clock)) : 0);
      const J = run && run.junction, seg = run && run.segment;
      const upcoming = J && !J.isGoal;
      const gates = [];
      if (upcoming) gates.push(J.gateDist);
      if (seg) gates.push(seg.startDist);
      const gateTiles = new Set(gates.map(gz => Math.floor(gz / TILE)));

      // Tiles: world tile k spans [k*TILE, (k+1)*TILE) in run distance.
      const first = Math.floor((d - 12) / TILE);
      for (let k = first; k < first + nTiles; k++) {
        const s = mod(k, nTiles), vz = -(k * TILE - d), isCross = gateTiles.has(k);
        streets[s].position.z = vz; streets[s].visible = !isCross;
        sidesL[s].position.z = vz; sidesL[s].visible = !isCross;
        sidesR[s].position.z = vz; sidesR[s].visible = !isCross;
        lights[s].position.set(k % 2 ? 3.6 : -3.6, 0.18, vz - TILE / 2); lights[s].visible = !isCross;
      }

      const crossings = Array.from(gateTiles);
      intersections.forEach((intersection, i) => {
        const k = crossings[i];
        intersection.visible = k !== undefined;
        if (intersection.visible) intersection.position.z = -(k * TILE - d);
      });
      for (const p of stationProps.values()) p.visible = false;
      const stations = new Map();
      if (seg) stations.set(Math.floor(seg.startDist / TILE), seg.from);
      if (upcoming) stations.set(Math.floor(J.gateDist / TILE), J.node);
      for (const [k, id] of stations) {
        const p = propsFor(id); p.visible = true; p.position.z = -(k * TILE - d) - 1.1;
      }

      if (!run) return renderer.render(scene, camera);

      runner.position.set(run.laneX * LANE_W, 0, 0);
      runner.userData.animate(t, {
        run: run.status === 'running' && !run.blocked ? 1 : 0,
        lean: Math.max(-1, Math.min(1, (run.lane - run.laneX) * 2)),
        jumpY: run.y, hit: run.knockT > 0,
      });

      for (const k in used) used[k] = 0;
      for (const o of run.obstacles) {
        const vz = -(o.z - d);
        if (vz < -FAR || vz > 6 || (o.hit && vz > 1)) continue;
        const m = take(o.type, o.z);
        m.visible = true; m.position.set(o.lane * LANE_W, 0, vz);
        if (m.userData.animate) m.userData.animate(t);
      }
      for (const k in pools) for (let i = used[k]; i < pools[k].length; i++) pools[k][i].visible = false;

      const showGate = upcoming && d >= J.signsFrom && run.status === 'running';
      const open = J ? J.exits.filter(e => e.open) : [];
      const auto = J && !J.isClosureFork && open.length === 1;
      lanes.forEach((L, i) => {
        const lane = i - 1;
        L.grp.visible = !!showGate;
        if (!showGate) return;
        L.grp.position.set(lane * LANE_W, 0, -(J.gateDist - d));
        const ex = J.exits.find(e => e.lane === lane);
        const isSignLane = auto ? lane === 0 : !!ex;
        L.sign.visible = isSignLane;
        if (isSignLane) {
          const e = auto ? open[0] : ex;
          setMap(L.sign.material[4], signTex(g.nodes.get(e.to).label, ARROW[e.lane], !e.open));
        }
        L.barricade.visible = !auto && !!ex && !ex.open;
        if (L.barricade.visible && L.barricade.userData.animate) L.barricade.userData.animate(t);
        L.jersey.visible = !auto && !ex;
        L.arrow.visible = auto ? lane === 0 : !!(ex && ex.open);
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
