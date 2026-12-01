/* Last Train NYC — procedural art kit (classic script, needs global THREE r149).
 * Defines global LTArt. Every factory returns a THREE.Group whose origin sits at
 * floor centre. Characters/props face -Z (the camera sees their +Z side).
 * No modules, no addons, no external assets: primitives, Shapes and CanvasTextures only.
 */
(function (global) {
  'use strict';
  var T = global.THREE;
  if (!T) { throw new Error('LTArt needs THREE (three.min.js r149) loaded first'); }

  // ------------------------------------------------------------------ palette
  var palette = {
    petrol: 0x0B2025,   // background / ink
    steel: 0x225B58,    // steel green
    ivory: 0xF4EBD5,
    yellow: 0xFFD34F,   // signal yellow
    orange: 0xE97949,   // luggage orange
    red: 0xD8433A,      // closures / penalties ONLY
    // derived working tones (darker/lighter steps of the five poster inks)
    ink: 0x07161A,
    mustard: 0xE2A32E,
    steelDark: 0x17423F,
    steelLight: 0x3E8A7E,
    ivoryDark: 0xCFC3A4,
    orangeDark: 0xB4532F,
    denim: 0x203B48,
    skin: 0xC98B63,
    stone: 0xE6DABD,
    stoneDark: 0xB8AC8E,
    brick: 0x7E3C2C,
    glass: 0x123033,
    warm: 0xFFC968
  };

  // ------------------------------------------------------------ shared helpers
  var gradientMap = null;
  function getGradientMap() {
    if (gradientMap) return gradientMap;
    // Banded toon ramp. RGBA bytes work on WebGL1 and WebGL2 (RedFormat is WebGL2-only).
    var steps = [104, 142, 184, 225, 255];
    var data = new Uint8Array(steps.length * 4);
    for (var i = 0; i < steps.length; i++) {
      data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = steps[i];
      data[i * 4 + 3] = 255;
    }
    gradientMap = new T.DataTexture(data, steps.length, 1, T.RGBAFormat);
    gradientMap.minFilter = T.NearestFilter;
    gradientMap.magFilter = T.NearestFilter;
    gradientMap.generateMipmaps = false;
    gradientMap.needsUpdate = true;
    return gradientMap;
  }

  var toonCache = {};
  /** Shared (cached) toon material. Pass {unique:true} for a private copy you may mutate. */
  function toonMaterial(color, opts) {
    opts = opts || {};
    var key = color + '|' + (opts.side || 0);
    if (!opts.unique && toonCache[key]) return toonCache[key];
    var m = new T.MeshToonMaterial({ color: color, gradientMap: getGradientMap(), side: opts.side || T.FrontSide });
    if (!opts.unique) toonCache[key] = m;
    return m;
  }

  var basicCache = {};
  /** Unlit flat colour (lit windows, lamps, ink). Cached. */
  function flatMaterial(color) {
    if (!basicCache[color]) basicCache[color] = new T.MeshBasicMaterial({ color: color });
    return basicCache[color];
  }

  var inkMaterial = null;
  function getInk() {
    if (!inkMaterial) inkMaterial = new T.MeshBasicMaterial({ color: palette.ink, side: T.BackSide });
    return inkMaterial;
  }

  /** CanvasTexture from a draw callback: drawFn(ctx, w, h). */
  function canvasTexture(drawFn, w, h) {
    w = w || 256; h = h || 256;
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    var ctx = c.getContext('2d');
    drawFn(ctx, w, h);
    var tex = new T.CanvasTexture(c);
    tex.anisotropy = 4;
    return tex;
  }

  /** Deterministic RNG (mulberry32). */
  function rng(seed) {
    var a = (seed >>> 0) || 1;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hex(c) { return '#' + ('000000' + c.toString(16)).slice(-6); }
  var FONT = '"Arial Black","Helvetica Neue",Arial,sans-serif';

  // geometry caches (geometries are shared between instances of the same factory)
  var geoCache = {};
  function cachedGeo(key, make) { return geoCache[key] || (geoCache[key] = make()); }

  function mesh(geo, mat, x, y, z, parent) {
    var m = new T.Mesh(geo, mat);
    m.position.set(x || 0, y || 0, z || 0);
    if (parent) parent.add(m);
    return m;
  }
  function box(w, h, d, mat, x, y, z, parent) {
    var g = cachedGeo('box' + w + ',' + h + ',' + d, function () { return new T.BoxGeometry(w, h, d); });
    return mesh(g, mat, x, y, z, parent);
  }
  function cyl(rt, rb, h, seg, mat, x, y, z, parent) {
    var g = cachedGeo('cyl' + [rt, rb, h, seg].join(','), function () { return new T.CylinderGeometry(rt, rb, h, seg); });
    return mesh(g, mat, x, y, z, parent);
  }
  function capsule(r, len, mat, x, y, z, parent) {
    var g = cachedGeo('cap' + r + ',' + len, function () { return new T.CapsuleGeometry(r, len, 2, 7); });
    return mesh(g, mat, x, y, z, parent);
  }
  function sphere(r, ws, hs, mat, x, y, z, parent) {
    var g = cachedGeo('sph' + [r, ws, hs].join(','), function () { return new T.SphereGeometry(r, ws, hs); });
    return mesh(g, mat, x, y, z, parent);
  }
  function roundedRectShape(w, h, r) {
    var s = new T.Shape(), x = -w / 2, y = -h / 2;
    s.moveTo(x + r, y);
    s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
    s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
    s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
    return s;
  }

  function paddedBox(w, h, d, radius, mat, x, y, z, parent) {
    var g = cachedGeo('padded' + [w, h, d, radius].join(','), function () {
      var bevel = Math.min(0.016, d / 3);
      var shape = roundedRectShape(w - bevel * 2, h - bevel * 2, radius);
      var geo = new T.ExtrudeGeometry(shape, {
        depth: d - bevel * 2, bevelEnabled: true, bevelThickness: bevel,
        bevelSize: bevel, bevelSegments: 2, curveSegments: 4
      });
      return geo.translate(0, 0, bevel - d / 2);
    });
    return mesh(g, mat, x, y, z, parent);
  }

  /**
   * Silkscreen ink outline (inverted hull). Adds a BackSide dark child to every mesh,
   * scaled by an absolute thickness so thin and thick parts get the same line weight.
   */
  function addOutline(root, thickness) {
    thickness = thickness || 0.018;
    var list = [];
    root.traverse(function (o) { if (o.isMesh && !o.userData.noOutline && !o.userData.isOutline) list.push(o); });
    list.forEach(function (m) {
      var g = m.geometry;
      if (!g.boundingBox) g.computeBoundingBox();
      var bb = g.boundingBox, size = new T.Vector3(), c = new T.Vector3();
      bb.getSize(size); bb.getCenter(c);
      var o = new T.Mesh(g, getInk());
      o.userData.isOutline = true;
      var sx = 1 + 2 * thickness / Math.max(size.x, 1e-3);
      var sy = 1 + 2 * thickness / Math.max(size.y, 1e-3);
      var sz = 1 + 2 * thickness / Math.max(size.z, 1e-3);
      o.scale.set(sx, sy, sz);
      o.position.set(c.x * (1 - sx), c.y * (1 - sy), c.z * (1 - sz));
      m.add(o);
    });
    return root;
  }

  /** Triangle count of an object tree (InstancedMesh counts every instance). */
  function countTriangles(root) {
    var n = 0;
    root.traverse(function (o) {
      if (!o.isMesh) return;
      var g = o.geometry, tris = g.index ? g.index.count / 3 : g.attributes.position.count / 3;
      n += tris * (o.isInstancedMesh ? o.count : 1);
    });
    return Math.round(n);
  }

  /** Soft contact shadow quad (y=0.01). Optional — the greybox already draws its own. */
  var shadowTex = null;
  function createContactShadow(w, d) {
    if (!shadowTex) {
      shadowTex = canvasTexture(function (ctx, W, H) {
        var g = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, W / 2);
        g.addColorStop(0, 'rgba(3,12,14,0.75)'); g.addColorStop(0.6, 'rgba(3,12,14,0.35)'); g.addColorStop(1, 'rgba(3,12,14,0)');
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      }, 64, 64);
    }
    var m = new T.Mesh(new T.PlaneGeometry(w, d), new T.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.position.y = 0.01;
    m.userData.noOutline = true;
    return m;
  }

  // ================================================================== RUNNER
  /**
   * Mustard jacket, green backpack with one orange reflective stripe, navy beanie.
   * ~0.7 w x 1.6 h x 0.5 d, feet at y=0, faces -Z (we see the back).
   * userData.animate(t, {run, lean, jumpY, hit}). jumpY lifts the inner rig only,
   * so the game keeps the group at y=0 and the optional shadow stays on the floor.
   */
  function createRunner(opts) {
    opts = opts || {};
    var root = new T.Group(); root.name = 'runner';
    // private materials so the hit flash does not leak into other models
    var M = {
      jacket: toonMaterial(0xFBB339, { unique: true }),
      jacketDark: toonMaterial(0xB97F1C, { unique: true }),
      pack: toonMaterial(palette.steel, { unique: true }),
      packDark: toonMaterial(palette.steelDark, { unique: true }),
      stripe: toonMaterial(palette.orange, { unique: true }),
      pants: toonMaterial(palette.denim, { unique: true }),
      skin: toonMaterial(palette.skin, { unique: true }),
      hat: toonMaterial(0x16303A, { unique: true }),
      shoe: toonMaterial(palette.ivory, { unique: true }),
      sole: toonMaterial(0x263438, { unique: true }),
      seam: toonMaterial(0xE79631, { unique: true }),
      gloves: toonMaterial(0x263C43, { unique: true }),
      reflector: toonMaterial(0xFFE1A0, { unique: true })
    };
    var mats = Object.keys(M).map(function (k) { return M[k]; });

    var HIP = 0.86;
    var rig = new T.Group(); root.add(rig);               // jump offset
    var body = new T.Group(); body.position.y = HIP; rig.add(body); // bounce / lean
    box(0.32, 0.16, 0.22, M.pants, 0, 0, 0, body);       // pelvis

    var torso = new T.Group(); torso.position.y = 0.04; body.add(torso);
    var jacket = capsule(0.165, 0.22, M.jacket, 0, 0.27, 0, torso);
    jacket.scale.set(1.3, 1, 0.82);
    box(0.36, 0.07, 0.24, M.jacketDark, 0, 0.0, 0, torso).userData.noOutline = true; // jacket hem band
    var collar = cyl(0.085, 0.11, 0.07, 8, M.jacketDark, 0, 0.56, 0, torso);
    collar.userData.noOutline = true;
    // Quilted shell, rolled hood and commuter pack. The pack faces the camera.
    for (var row = 0; row < 2; row++) {
      paddedBox(0.39, 0.1, 0.275, 0.035, M.seam, 0, 0.14 + row * 0.14, 0, torso).userData.noOutline = true;
    }
    var hood = sphere(0.155, 12, 8, M.jacketDark, 0, 0.49, 0.095, torso);
    hood.scale.set(1.05, 0.72, 0.75);
    paddedBox(0.34, 0.42, 0.175, 0.072, M.packDark, 0, 0.3, 0.19, torso);
    paddedBox(0.31, 0.36, 0.10, 0.052, M.pack, 0, 0.31, 0.285, torso).userData.noOutline = true;
    paddedBox(0.239, 0.145, 0.061, 0.031, M.packDark, 0, 0.215, 0.344, torso).userData.noOutline = true;
    box(0.195, 0.012, 0.015, M.reflector, 0, 0.258, 0.373, torso).userData.noOutline = true;
    box(0.019, 0.028, 0.017, M.stripe, 0.068, 0.246, 0.38, torso).userData.noOutline = true;
    box(0.095, 0.05, 0.007, M.stripe, 0, 0.367, 0.338, torso).userData.noOutline = true;
    box(0.057, 0.011, 0.009, M.reflector, 0, 0.367, 0.343, torso).userData.noOutline = true;
    [-1, 1].forEach(function (side) {
      var strap = box(0.058, 0.38, 0.046, M.packDark, side * 0.143, 0.31, -0.115, torso);
      strap.rotation.z = side * 0.12; strap.userData.noOutline = true;
    });

    var head = new T.Group(); head.position.y = 0.58; torso.add(head);
    cyl(0.05, 0.055, 0.08, 8, M.skin, 0, 0.02, 0, head).userData.noOutline = true;
    var face = sphere(0.123, 12, 9, M.skin, 0, 0.129, 0, head);
    face.scale.set(0.87, 1.06, 0.94);
    mesh(cachedGeo('beanie', function () { return new T.SphereGeometry(0.128, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2); }),
      M.hat, 0, 0.154, 0.005, head);
    cyl(0.131, 0.129, 0.043, 14, M.hat, 0, 0.158, 0.005, head).userData.noOutline = true;
    box(0.048, 0.03, 0.012, M.reflector, 0.042, 0.157, 0.126, head).userData.noOutline = true;
    var nose = sphere(0.035, 8, 6, M.skin, 0, 0.12, -0.112, head);
    nose.scale.set(0.65, 0.65, 1.1); nose.userData.noOutline = true;
    [-1, 1].forEach(function (side) {
      sphere(0.031, 8, 6, M.skin, side * 0.101, 0.111, 0, head).userData.noOutline = true;
      sphere(0.011, 7, 5, M.hat, side * 0.043, 0.138, -0.109, head).userData.noOutline = true;
    });

    // arms: shoulder pivot -> upper arm -> elbow pivot -> forearm + hand
    function makeArm(side) {
      var sh = new T.Group(); sh.position.set(side * 0.235, 0.49, 0); torso.add(sh);
      capsule(0.068, 0.15, M.jacket, 0, -0.12, 0, sh);
      var el = new T.Group(); el.position.y = -0.25; sh.add(el);
      capsule(0.058, 0.13, M.jacket, 0, -0.1, 0, el);
      box(0.12, 0.04, 0.12, M.jacketDark, 0, -0.18, 0, el).userData.noOutline = true; // cuff
      sphere(0.053, 9, 6, M.gloves, 0, -0.23, 0, el).userData.noOutline = true;
      return { sh: sh, el: el };
    }
    // legs: hip pivot -> thigh -> knee pivot -> shin -> shoe
    function makeLeg(side) {
      var hp = new T.Group(); hp.position.set(side * 0.095, -0.04, 0); body.add(hp);
      capsule(0.082, 0.22, M.pants, 0, -0.18, 0, hp);
      var kn = new T.Group(); kn.position.y = -0.38; hp.add(kn);
      capsule(0.07, 0.24, M.pants, 0, -0.17, 0, kn);
      var ft = new T.Group(); ft.position.y = -0.38; kn.add(ft);
      paddedBox(0.136, 0.087, 0.24, 0.025, M.shoe, 0, -0.01, -0.04, ft);
      box(0.082, 0.036, 0.022, M.stripe, 0, -0.012, 0.082, ft).userData.noOutline = true;
      box(0.14, 0.025, 0.26, M.sole, 0, -0.055, -0.04, ft).userData.noOutline = true;
      return { hp: hp, kn: kn, ft: ft };
    }
    var armL = makeArm(-1), armR = makeArm(1), legL = makeLeg(-1), legR = makeLeg(1);

    addOutline(root, 0.009);
    var shadow = null;
    if (opts.shadow) { shadow = createContactShadow(0.9, 0.6); root.add(shadow); }

    var flash = new T.Color(palette.red), black = new T.Color(0);
    function animate(t, s) {
      s = s || {};
      var run = s.run == null ? 1 : s.run, lean = s.lean || 0, jy = s.jumpY || 0, hit = !!s.hit;
      var sl = Math.max(0, Math.min(1, s.slide || 0));
      var ph = t * 11.5;
      var sL = Math.sin(ph), sR = Math.sin(ph + Math.PI);
      // legs (positive x-rotation swings the foot forward, i.e. towards -Z)
      legL.hp.rotation.x = sL * 0.8 * run;
      legR.hp.rotation.x = sR * 0.8 * run;
      legL.kn.rotation.x = -(0.15 + 1.05 * Math.max(0, -Math.cos(ph))) * run;
      legR.kn.rotation.x = -(0.15 + 1.05 * Math.max(0, Math.cos(ph))) * run;
      legL.ft.rotation.x = 0.25 * run * Math.max(0, sL);
      legR.ft.rotation.x = 0.25 * run * Math.max(0, sR);
      // arms swing opposite to legs, elbows bent
      armL.sh.rotation.x = -sL * 0.75 * run; armR.sh.rotation.x = -sR * 0.75 * run;
      armL.sh.rotation.z = -0.12; armR.sh.rotation.z = 0.12;
      armL.el.rotation.x = armR.el.rotation.x = 0.25 + 1.0 * run;
      // body: bounce, forward lean, counter-twist, bank on lane change
      body.position.y = HIP + Math.abs(Math.cos(ph)) * 0.05 * run;
      body.rotation.x = -0.16 * run;
      torso.rotation.y = sL * 0.14 * run;
      body.rotation.z = -lean * 0.3;
      body.position.x = -lean * 0.04;
      head.rotation.z = lean * 0.15;
      // jump: lift rig, tuck legs, arms up and out
      rig.position.y = jy;
      var k = Math.min(1, jy / 0.35);
      if (k > 0) {
        legL.hp.rotation.x = legL.hp.rotation.x * (1 - k) + 0.9 * k;
        legR.hp.rotation.x = legR.hp.rotation.x * (1 - k) + 0.35 * k;
        legL.kn.rotation.x = legL.kn.rotation.x * (1 - k) - 1.4 * k;
        legR.kn.rotation.x = legR.kn.rotation.x * (1 - k) - 0.9 * k;
        armL.sh.rotation.x = armL.sh.rotation.x * (1 - k) + 2.3 * k;
        armR.sh.rotation.x = armR.sh.rotation.x * (1 - k) + 2.0 * k;
        armL.sh.rotation.z = -0.12 - 0.5 * k; armR.sh.rotation.z = 0.12 + 0.5 * k;
        body.position.y = HIP;
      }
      // slide: hips drop and the body tips back, so the legs shoot forward and the head stays low
      if (sl > 0) {
        body.position.y = HIP + (0.4 - HIP) * sl;
        body.rotation.x = 1.15 * sl;
        torso.rotation.y = 0;
        legL.hp.rotation.x = legR.hp.rotation.x = 0.2 * sl;
        legL.kn.rotation.x = legR.kn.rotation.x = -0.15 * sl;
        legL.ft.rotation.x = legR.ft.rotation.x = 0;
        // arms stay along the tipped-back body (pointing at the feet), spread a little for balance
        armL.sh.rotation.x = armR.sh.rotation.x = 0.2 * sl;
        armL.sh.rotation.z = -0.12 - 0.45 * sl; armR.sh.rotation.z = 0.12 + 0.45 * sl;
      }
      if (shadow) { var sc = 1 - Math.min(0.5, jy * 0.5); shadow.scale.set(sc, sc, 1); }
      // hit: knocked back, arms flail, red flash
      if (hit) {
        var f = 0.5 + 0.5 * Math.sin(t * 40);
        body.rotation.x = 0.35;
        armL.sh.rotation.x = 2.6 + Math.sin(t * 30) * 0.3; armR.sh.rotation.x = 2.4 - Math.sin(t * 30) * 0.3;
        armL.sh.rotation.z = -0.7; armR.sh.rotation.z = 0.7;
        head.rotation.x = 0.3;
        for (var i = 0; i < mats.length; i++) mats[i].emissive.copy(flash).multiplyScalar(0.65 * f);
      } else {
        head.rotation.x = -0.9 * sl; // keep looking ahead while tipped back in a slide
        for (var j = 0; j < mats.length; j++) mats[j].emissive.copy(black);
      }
    }
    root.userData.animate = animate;
    root.userData.size = { w: 0.7, h: 1.6, d: 0.5 };
    animate(0, { run: 0 });
    return root;
  }

  // ===================================================================== BAG
  var tagTex = null;
  function getTagTexture() {
    if (tagTex) return tagTex;
    tagTex = canvasTexture(function (ctx, w, h) {
      ctx.fillStyle = hex(palette.ivory); ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = hex(palette.yellow); ctx.fillRect(0, 0, 34, h);
      ctx.fillStyle = hex(palette.petrol);
      ctx.beginPath(); ctx.arc(17, h / 2, 9, 0, Math.PI * 2); ctx.fill();
      ctx.font = 'bold 50px ' + FONT; ctx.textBaseline = 'middle';
      ctx.fillText('GCT', 48, h / 2 + 2);
      ctx.fillRect(48, h - 18, w - 64, 5);
    }, 192, 112);
    return tagTex;
  }
  /** Low jumpable obstacle, ~0.9 w x 0.8 h x 0.7 d. createBag() = hardshell suitcase, createBag('trash') = trash-bag pile. */
  function createBag(variant) {
    if (variant === 'trash') return createTrashBags();
    var root = new T.Group(); root.name = 'bag';
    var shell = toonMaterial(palette.orange), rib = toonMaterial(palette.orangeDark);
    var dark = toonMaterial(palette.petrol), steel = toonMaterial(palette.steel);
    var ivory = toonMaterial(palette.ivory), metal = toonMaterial(0x8FA39C);
    var bodyGeo = cachedGeo('bagShell', function () {
      var g = new T.ExtrudeGeometry(roundedRectShape(0.82, 0.54, 0.09),
        { depth: 0.46, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.035, bevelSegments: 1, curveSegments: 3 });
      g.translate(0, 0, -0.23);
      return g;
    });
    mesh(bodyGeo, shell, 0, 0.405, 0, root);
    // ribs on both broad faces
    [-0.24, 0, 0.24].forEach(function (x) {
      box(0.06, 0.5, 0.56, rib, x, 0.405, 0, root).userData.noOutline = true;
    });
    // strap
    box(0.92, 0.07, 0.6, steel, 0, 0.42, 0, root);
    box(0.1, 0.11, 0.62, metal, 0.18, 0.42, 0, root).userData.noOutline = true; // buckle
    // corner guards
    [[-0.4, 0.12], [0.4, 0.12]].forEach(function (p) {
      box(0.12, 0.07, 0.56, dark, p[0], p[1], 0, root).userData.noOutline = true;
    });
    // wheels
    [-0.34, 0.34].forEach(function (x) {
      [-0.2, 0.2].forEach(function (z) {
        var w = cyl(0.05, 0.05, 0.05, 8, dark, x, 0.05, z, root); w.rotation.z = Math.PI / 2;
      });
    });
    // telescopic handle (back side) + carry handle on top
    box(0.035, 0.12, 0.035, metal, -0.16, 0.74, -0.17, root);
    box(0.035, 0.12, 0.035, metal, 0.16, 0.74, -0.17, root);
    box(0.4, 0.05, 0.06, dark, 0, 0.8, -0.17, root);
    box(0.22, 0.035, 0.07, dark, 0, 0.715, 0.08, root);
    box(0.03, 0.04, 0.05, dark, -0.1, 0.7, 0.08, root);
    box(0.03, 0.04, 0.05, dark, 0.1, 0.7, 0.08, root);
    // luggage tag hanging off the carry handle towards the camera
    var tagPivot = new T.Group(); tagPivot.position.set(0.09, 0.715, 0.1); root.add(tagPivot);
    box(0.012, 0.012, 0.2, dark, 0, 0.0, 0.1, tagPivot).userData.noOutline = true;   // strap over the lid
    box(0.012, 0.1, 0.012, dark, 0, -0.05, 0.2, tagPivot).userData.noOutline = true;
    var tagMat = new T.MeshToonMaterial({ map: getTagTexture(), gradientMap: getGradientMap() });
    var tag = box(0.19, 0.11, 0.012, tagMat, 0.02, -0.15, 0.215, tagPivot);
    tag.rotation.z = -0.2;
    addOutline(root, 0.014);
    root.add(createContactShadow(1.15, 0.9));
    root.userData.size = { w: 0.9, h: 0.8, d: 0.7 };
    root.userData.animate = function (t) { tag.rotation.z = -0.2 + Math.sin(t * 3) * 0.08; };
    return root;
  }

  // ==================================================================== CART
  /** Tall luggage trolley piled with bags, ~1.2 w x 2.2 h x 1.0 d. Dodge only. */
  function createCart() {
    var root = new T.Group(); root.name = 'cart';
    var steel = toonMaterial(palette.steel), steelD = toonMaterial(palette.steelDark);
    var yel = toonMaterial(palette.yellow), dark = toonMaterial(palette.petrol);
    var orange = toonMaterial(palette.orange), orangeD = toonMaterial(palette.orangeDark);
    var ivory = toonMaterial(palette.ivory), card = toonMaterial(0xD8BF8A);
    // base deck and casters
    box(1.16, 0.08, 0.98, steelD, 0, 0.2, 0, root);
    box(1.2, 0.05, 0.05, yel, 0, 0.2, 0.5, root).userData.noOutline = true;
    [[-0.48, -0.38], [0.48, -0.38], [-0.48, 0.38], [0.48, 0.38]].forEach(function (p) {
      box(0.05, 0.08, 0.05, steelD, p[0], 0.13, p[1], root).userData.noOutline = true;
      var w = cyl(0.075, 0.075, 0.06, 8, dark, p[0], 0.075, p[1], root); w.rotation.z = Math.PI / 2;
    });
    // tall uprights with hazard bands, top handle bar (sets the 2.2 silhouette)
    [-0.56, 0.56].forEach(function (x) {
      cyl(0.04, 0.04, 2.0, 6, steel, x, 1.2, -0.44, root);
      [0.7, 1.3, 1.9].forEach(function (y) { cyl(0.052, 0.052, 0.16, 6, yel, x, y, -0.44, root).userData.noOutline = true; });
    });
    var bar = cyl(0.05, 0.05, 1.24, 6, yel, 0, 2.17, -0.44, root); bar.rotation.z = Math.PI / 2;
    [0.75, 1.45].forEach(function (y) {
      var b = cyl(0.025, 0.025, 1.12, 5, steel, 0, y, -0.44, root); b.rotation.z = Math.PI / 2; b.userData.noOutline = true;
    });
    // the pile
    var s1 = new T.Group(); s1.position.set(0, 0.45, 0.02); root.add(s1);          // flat hardshell
    box(1.02, 0.42, 0.78, orange, 0, 0, 0, s1);
    [-0.3, 0, 0.3].forEach(function (x) { box(0.07, 0.43, 0.8, orangeD, x, 0, 0, s1).userData.noOutline = true; });
    box(0.3, 0.05, 0.08, dark, 0, 0.0, 0.41, s1);
    var duffel = new T.Group(); duffel.position.set(-0.02, 0.88, 0.05); root.add(duffel);
    var dGeo = cachedGeo('duffel', function () { return new T.CylinderGeometry(0.22, 0.22, 0.96, 10); });
    var d = mesh(dGeo, [steel, ivory, ivory], 0, 0, 0, duffel); d.rotation.z = Math.PI / 2;
    box(0.5, 0.04, 0.46, ivory, 0, 0.0, 0, duffel).userData.noOutline = true;   // stripe
    var crate = new T.Group(); crate.position.set(0.06, 1.33, 0.0); crate.rotation.y = 0.08; root.add(crate);
    box(0.84, 0.46, 0.62, card, 0, 0, 0, crate);
    box(0.85, 0.07, 0.63, orange, 0, 0.0, 0, crate).userData.noOutline = true;   // tape
    box(0.07, 0.47, 0.63, orange, 0, 0.0, 0, crate).userData.noOutline = true;
    var top = new T.Group(); top.position.set(-0.1, 1.83, 0.05); top.rotation.y = -0.15; top.rotation.z = 0.05; root.add(top);
    box(0.56, 0.52, 0.34, yel, 0, 0, 0, top);
    box(0.57, 0.06, 0.35, dark, 0, -0.1, 0, top).userData.noOutline = true;
    box(0.16, 0.05, 0.05, dark, 0, 0.29, 0, top);
    var hat = cyl(0.17, 0.17, 0.16, 10, orange, 0.32, 1.68, 0.12, root);
    hat.rotation.z = -0.1;
    // tag on the pile
    var tagMat = new T.MeshToonMaterial({ map: getTagTexture(), gradientMap: getGradientMap() });
    var tg = box(0.19, 0.11, 0.012, tagMat, 0.35, 1.12, 0.33, root); tg.rotation.z = 0.3;
    addOutline(root, 0.016);
    root.userData.size = { w: 1.2, h: 2.2, d: 1.0 };
    return root;
  }

  // ============================================================= SUBWAY CAR
  var winTex = {};
  function getWindowTexture(lit, variant) {
    var key = (lit ? 'L' : 'D') + variant;
    if (winTex[key]) return winTex[key];
    var r = rng(17 + variant * 31);
    winTex[key] = canvasTexture(function (ctx, w, h) {
      if (lit) {
        var g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#FFF1C8'); g.addColorStop(1, '#F2B357');
        ctx.fillStyle = g;
      } else { ctx.fillStyle = '#10272A'; }
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = lit ? 'rgba(255,255,255,0.9)' : '#1C3B3C';
      ctx.fillRect(0, 6, w, 7);                                          // ceiling light strip
      ctx.fillStyle = lit ? 'rgba(11,32,37,0.55)' : 'rgba(0,0,0,0.3)';
      ctx.fillRect(w * 0.5 - 3, 0, 6, h);                                // grab pole
      // passengers as poster silhouettes
      var n = 1 + Math.floor(r() * 3);
      for (var i = 0; i < n; i++) {
        var x = 20 + r() * (w - 40), s = 0.8 + r() * 0.4;
        ctx.fillStyle = lit ? 'rgba(11,32,37,' + (0.55 + r() * 0.3) + ')' : 'rgba(0,0,0,0.35)';
        ctx.beginPath(); ctx.arc(x, h * 0.55, 13 * s, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(x, h * 1.0, 30 * s, 34 * s, 0, 0, Math.PI * 2); ctx.fill();
      }
      ctx.strokeStyle = 'rgba(11,32,37,0.8)'; ctx.lineWidth = 8; ctx.strokeRect(0, 0, w, h);
    }, 256, 128);
    return winTex[key];
  }
  var signTex = {};
  function destinationTexture(text) {
    if (signTex[text]) return signTex[text];
    signTex[text] = canvasTexture(function (ctx, w, h) {
      ctx.fillStyle = '#081619'; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = hex(palette.yellow);
      ctx.font = 'bold 44px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(text, w / 2, h / 2 + 2, w - 24);
    }, 512, 80);
    return signTex[text];
  }

  /**
   * Original subway car. Long axis along Z (length 15), width 2.6, roof ~3.75.
   * opts: {lit:true, destination:'GRAND CENTRAL'}. userData.setDoors(0..1).
   */
  function createSubwayCar(opts) {
    opts = opts || {};
    var lit = opts.lit !== false;
    var L = 15, W = 2.6, Y0 = 0.6, Y1 = 3.45;
    var root = new T.Group(); root.name = 'subwayCar';
    var skin = toonMaterial(palette.stone), skinD = toonMaterial(palette.ivoryDark);
    var steel = toonMaterial(palette.steel), roofM = toonMaterial(palette.steelDark);
    var yel = toonMaterial(palette.yellow), dark = toonMaterial(palette.ink), under = toonMaterial(0x13292C);
    var interior = lit ? flatMaterial(0xFFD98F) : flatMaterial(0x0F2528);
    var lamp = lit ? flatMaterial(0xFFF3C4) : flatMaterial(0x4A5552);

    box(W, Y1 - Y0, L, skin, 0, (Y0 + Y1) / 2, 0, root);                     // shell
    box(W + 0.02, 0.42, L + 0.02, steel, 0, Y0 + 0.21, 0, root);           // skirt
    box(W + 0.03, 0.09, L + 0.03, yel, 0, 1.6, 0, root);                    // belt stripe
    box(W + 0.03, 0.06, L + 0.03, steel, 0, 3.05, 0, root);                 // upper rail
    var roofGeo = cachedGeo('carRoof', function () {
      var g = new T.CylinderGeometry(W / 2, W / 2, L, 12, 1, false, -Math.PI / 2, Math.PI);
      g.rotateX(-Math.PI / 2); return g;
    });
    // half cylinder (theta -90..90 lies on +Z) rotated -90 deg about X -> dome facing +Y, axis along Z
    var roof = mesh(roofGeo, roofM, 0, Y1, 0, root); roof.scale.y = 0.24;
    [-4, 0, 4].forEach(function (z) { box(1.3, 0.22, 1.6, roofM, 0, Y1 + 0.3, z, root); });
    // under-frame & trucks
    box(W - 0.5, 0.25, L - 1, under, 0, Y0 - 0.12, 0, root);
    [-5.3, 5.3].forEach(function (z) {
      box(2.0, 0.32, 2.4, under, 0, 0.38, z, root);
      [-0.75, 0.75].forEach(function (dz) {
        [-0.78, 0.78].forEach(function (x) {
          var w = cyl(0.33, 0.33, 0.12, 10, dark, x, 0.33, z + dz, root); w.rotation.z = Math.PI / 2;
        });
      });
    });

    // sides: 3 door pairs per side, windows between
    var doorZ = [-4.6, 0, 4.6], DW = 1.36, DH = 2.15, DY = Y0 + 0.08;
    var leaves = [];
    var winGeo = cachedGeo('carWin', function () { return new T.PlaneGeometry(1.2, 0.82); });
    var dWinGeo = cachedGeo('carDoorWin', function () { return new T.PlaneGeometry(0.38, 0.7); });
    var openGeo = cachedGeo('carOpen', function () { return new T.PlaneGeometry(DW, DH); });
    var wi = 0;
    [-1, 1].forEach(function (side) {
      var x = side * (W / 2 + 0.005);
      // windows: 2 per long panel, 1 per end panel
      var panelCentres = [-6.55, -3.0, -1.6, 1.6, 3.0, 6.55];
      panelCentres.forEach(function (z) {
        var m = new T.Mesh(winGeo, new T.MeshBasicMaterial({ map: getWindowTexture(lit, wi++ % 4) }));
        m.position.set(x + side * 0.003, 2.3, z); m.rotation.y = side * Math.PI / 2; root.add(m);
      });
      doorZ.forEach(function (z) {
        var op = new T.Mesh(openGeo, interior); op.position.set(side * (W / 2 + 0.045), DY + DH / 2, z);
        op.rotation.y = side * Math.PI / 2; root.add(op);
        box(0.06, DH + 0.12, DW + 0.14, dark, side * (W / 2 + 0.01), DY + DH / 2, z, root); // frame shadow
        [-1, 1].forEach(function (dir) {
          var leaf = new T.Group();
          leaf.position.set(side * (W / 2 + 0.08), DY + DH / 2, z + dir * DW / 4); root.add(leaf);
          box(0.05, DH, DW / 2 - 0.02, skinD, 0, 0, 0, leaf);
          var dw = new T.Mesh(dWinGeo, new T.MeshBasicMaterial({ map: getWindowTexture(lit, (wi++) % 4) }));
          dw.position.set(side * 0.03, 0.35, 0); dw.rotation.y = side * Math.PI / 2; leaf.add(dw);
          box(0.06, 0.05, DW / 2 - 0.02, yel, 0, -DH / 2 + 0.5, 0, leaf);
          leaves.push({ g: leaf, z0: z + dir * DW / 4, dir: dir });
        });
      });
    });
    // ends: cab window, destination sign, headlights
    var dest = destinationTexture(opts.destination || 'GRAND CENTRAL');
    [-1, 1].forEach(function (end) {
      var z = end * (L / 2 + 0.01);
      var face = new T.Group(); face.position.z = z; face.rotation.y = end > 0 ? 0 : Math.PI; root.add(face);
      var cab = new T.Mesh(cachedGeo('cab', function () { return new T.PlaneGeometry(0.9, 0.9); }),
        new T.MeshBasicMaterial({ map: getWindowTexture(lit, 3) }));
      cab.position.set(-0.6, 2.3, 0.01); face.add(cab);
      var cab2 = cab.clone(); cab2.position.x = 0.6; face.add(cab2);
      var door = new T.Mesh(cachedGeo('endDoor', function () { return new T.PlaneGeometry(0.5, 1.9); }), dark);
      door.position.set(0, 1.75, 0.008); face.add(door);
      var sign = new T.Mesh(cachedGeo('destSign', function () { return new T.PlaneGeometry(1.9, 0.3); }),
        new T.MeshBasicMaterial({ map: dest }));
      sign.position.set(0, 3.12, 0.02); face.add(sign);
      [-0.95, 0.95].forEach(function (x) {
        var hl = new T.Mesh(cachedGeo('headlight', function () { return new T.CircleGeometry(0.11, 10); }), lamp);
        hl.position.set(x, 1.1, 0.02); face.add(hl);
      });
    });

    root.traverse(function (o) { if (o.isMesh && o.material && o.material.isMeshBasicMaterial) o.userData.noOutline = true; });
    addOutline(root, 0.03);
    var doors = 0;
    root.userData.setDoors = function (open) {
      doors = Math.max(0, Math.min(1, open));
      for (var i = 0; i < leaves.length; i++) leaves[i].g.position.z = leaves[i].z0 + leaves[i].dir * doors * (DW / 2 - 0.06);
    };
    root.userData.getDoors = function () { return doors; };
    root.userData.size = { w: W, h: 3.8, d: L };
    root.userData.doorZ = doorZ.slice();
    return root;
  }

  // ============================================================== BUILDINGS
  var STYLES = {
    brick: { wall: '#7E3C2C', trim: '#5E2A20', lit: ['#FFD34F', '#FFE6A6', '#F4B860'], dark: '#1A1416', litP: 0.38, cell: [0.95, 1.15] },
    stone: { wall: '#B8AC8E', trim: '#8E8468', lit: ['#FFD34F', '#FFF0C2'], dark: '#2A2C28', litP: 0.32, cell: [0.8, 1.0] },
    tower: { wall: '#173F3D', trim: '#0E2A29', lit: ['#FFD34F', '#BFE3D8', '#FFE6A6'], dark: '#0C2224', litP: 0.3, cell: [0.6, 0.9] },
    loft: { wall: '#4B5E57', trim: '#33433E', lit: ['#FFC968', '#FFE6A6'], dark: '#141E1E', litP: 0.45, cell: [1.1, 1.4] }
  };
  var facadeCache = {};
  /** Facade texture: cols x rows windows. fireEscape draws a zig-zag in front. */
  function facadeTexture(style, cols, rows, seed, fireEscape) {
    var key = [style, cols, rows, seed % 5, fireEscape ? 1 : 0].join('|');
    if (facadeCache[key]) return facadeCache[key];
    var S = STYLES[style], r = rng(seed * 7 + cols * 13 + rows);
    var W = 256, H = Math.min(1024, Math.max(256, Math.round(256 * rows / cols / 64) * 64));
    facadeCache[key] = canvasTexture(function (ctx, w, h) {
      ctx.fillStyle = S.wall; ctx.fillRect(0, 0, w, h);
      var cw = w / cols, rh = h / rows;
      if (style === 'brick' || style === 'loft') {
        var brickW = cw / 3, brickH = rh / 9;
        ctx.fillStyle = 'rgba(15,19,30,0.19)';
        for (var line = 0; line * brickH < h; line++) {
          ctx.fillRect(0, line * brickH, w, 1);
          for (var bx = -brickW; bx < w; bx += brickW) {
            ctx.fillRect(bx + (line % 2) * brickW / 2, line * brickH, 1, brickH);
          }
        }
      }
      for (var y = 0; y < rows; y++) {
        ctx.fillStyle = S.trim; ctx.fillRect(0, y * rh, w, Math.max(2, rh * 0.08));     // floor lines
        for (var x = 0; x < cols; x++) {
          var lit = r() < S.litP;
          ctx.fillStyle = lit ? S.lit[Math.floor(r() * S.lit.length)] : S.dark;
          var px = x * cw + cw * 0.22, py = y * rh + rh * 0.24, ww = cw * 0.56, wh = rh * 0.58;
          if (style === 'tower') { px = x * cw + cw * 0.08; ww = cw * 0.84; py = y * rh + rh * 0.18; wh = rh * 0.66; }
          var pane = ctx.fillStyle;
          ctx.fillStyle = S.trim; ctx.fillRect(px - 2, py - 2, ww + 4, wh + 5);
          ctx.fillStyle = pane; ctx.fillRect(px, py, ww, wh);
          ctx.fillStyle = 'rgba(11,19,32,0.44)';
          ctx.fillRect(px + ww * 0.49, py, Math.max(1, ww * 0.04), wh);
          ctx.fillRect(px, py + wh * 0.39, ww, Math.max(1, wh * 0.04));
          ctx.fillStyle = 'rgba(235,216,196,0.22)';
          ctx.fillRect(px - 2, py + wh, ww + 4, 2);
          if (lit && r() < 0.4) { ctx.fillStyle = 'rgba(11,32,37,0.35)'; ctx.fillRect(px, py, ww, wh * 0.35); } // blind
        }
      }
      if (fireEscape) {
        ctx.strokeStyle = '#0B1A1C'; ctx.lineWidth = Math.max(2, w / 90);
        var x0 = w * 0.3, x1 = w * 0.7;
        for (var f = 1; f < rows; f++) {
          var yy = f * rh + rh * 0.86;
          ctx.strokeRect(x0, yy - rh * 0.05, x1 - x0, rh * 0.05);
          ctx.beginPath();
          if (f % 2) { ctx.moveTo(x0, yy); ctx.lineTo(x1, yy - rh); } else { ctx.moveTo(x1, yy); ctx.lineTo(x0, yy - rh); }
          ctx.stroke();
        }
      }
    }, W, H);
    facadeCache[key].magFilter = T.NearestFilter;
    return facadeCache[key];
  }
  var facadeMatCache = {};
  /** [px,nx,py,ny,pz,nz] material array: fronts full brightness, sides dimmed, flat roof. */
  function facadeMaterials(tex, roofColor) {
    var k = tex.uuid + roofColor;
    if (facadeMatCache[k]) return facadeMatCache[k];
    var front = new T.MeshBasicMaterial({ map: tex });
    var side = new T.MeshBasicMaterial({ map: tex, color: 0x9AA8A2 });
    var roof = flatMaterial(roofColor);
    return (facadeMatCache[k] = [side, side, roof, roof, front, front]);
  }
  var waterTowerGeo = null;
  function getWaterTowerGeo() {
    if (waterTowerGeo) return waterTowerGeo;
    var p = [[0.001, 0], [0.32, 0], [0.32, 0.35], [0.5, 0.35], [0.5, 1.15], [0.58, 1.15], [0.001, 1.65]]
      .map(function (a) { return new T.Vector2(a[0], a[1]); });
    waterTowerGeo = new T.LatheGeometry(p, 8);
    return waterTowerGeo;
  }

  function block(parent, style, w, h, d, x, y, z, seed, opts) {
    opts = opts || {};
    var S = STYLES[style];
    var cols = Math.max(2, Math.round(w / S.cell[0])), rows = Math.max(2, Math.round(h / S.cell[1]));
    var tex = facadeTexture(style, cols, rows, seed, opts.fireEscape);
    var g = cachedGeo('bbox' + w + ',' + h + ',' + d, function () { return new T.BoxGeometry(w, h, d); });
    var m = new T.Mesh(g, facadeMaterials(tex, opts.roof || 0x13282B));
    m.position.set(x, y + h / 2, z); parent.add(m);
    return m;
  }

  /**
   * NYC building variant. Styles by seed: brick walk-up (fire escape, cornice, water tower),
   * stone deco setback tower, dark glass tower with antenna, cast-iron loft.
   * Origin at ground centre, front face towards +Z. userData.size = {w,h,d}.
   */
  function createBuilding(seed) {
    seed = seed == null ? 1 : seed;
    var r = rng(seed * 9973 + 11);
    var kinds = ['brick', 'stone', 'tower', 'loft'];
    var kind = kinds[Math.abs(seed) % 4];
    var root = new T.Group(); root.name = 'building-' + kind;
    var q = function (a, b, s) { return Math.round((a + r() * (b - a)) / s) * s; };
    var stone = toonMaterial(palette.stone), dark = toonMaterial(palette.petrol);
    var w, h, d;
    if (kind === 'brick') {
      w = q(4, 6.5, 0.5); h = q(7, 11, 1); d = q(4, 6, 0.5);
      block(root, 'brick', w, h, d, 0, 0, 0, seed, { fireEscape: true });
      box(w + 0.5, 0.35, d + 0.5, stone, 0, h + 0.17, 0, root);                  // cornice
      box(w + 0.2, 0.15, d + 0.2, stone, 0, h - 0.3, 0, root);
      var wt = new T.Group(); wt.position.set(w * 0.22, h + 0.35, -d * 0.15); root.add(wt);
      mesh(getWaterTowerGeo(), toonMaterial(0x6B4A33), 0, 0.5, 0, wt).scale.set(1.3, 1.3, 1.3);
      [-0.35, 0.35].forEach(function (x) { [-0.35, 0.35].forEach(function (z) { box(0.07, 0.5, 0.07, dark, x, 0.25, z, wt); }); });
      h += 2.6;
    } else if (kind === 'stone') {
      w = q(6, 8, 0.5); d = q(5, 7, 0.5);
      var h1 = q(10, 14, 1), h2 = q(5, 8, 1), h3 = q(3, 5, 1);
      block(root, 'stone', w, h1, d, 0, 0, 0, seed);
      box(w + 0.3, 0.3, d + 0.3, stone, 0, h1, 0, root);
      block(root, 'stone', w * 0.72, h2, d * 0.72, 0, h1 + 0.15, 0, seed + 1);
      box(w * 0.72 + 0.25, 0.25, d * 0.72 + 0.25, stone, 0, h1 + h2 + 0.15, 0, root);
      block(root, 'stone', w * 0.45, h3, d * 0.45, 0, h1 + h2 + 0.3, 0, seed + 2);
      var crown = cyl(0.01, w * 0.2, 2.4, 4, toonMaterial(palette.yellow), 0, h1 + h2 + h3 + 1.5, 0, root);
      crown.rotation.y = Math.PI / 4;
      h = h1 + h2 + h3 + 2.7;
    } else if (kind === 'tower') {
      w = q(5, 7, 0.5); d = q(5, 7, 0.5); h = q(22, 32, 1);
      block(root, 'tower', w, h, d, 0, 0, 0, seed);
      box(w * 0.6, 1.2, d * 0.6, toonMaterial(palette.steelDark), 0, h + 0.6, 0, root);
      cyl(0.06, 0.1, 4, 5, dark, 0, h + 3.2, 0, root);
      sphere(0.18, 6, 4, flatMaterial(palette.yellow), 0, h + 5.25, 0, root); // beacon (not red)
      h += 5.4;
    } else {
      w = q(5, 7, 0.5); h = q(6, 9, 1); d = q(5, 7, 0.5);
      block(root, 'loft', w, h, d, 0, 0, 0, seed);
      box(w + 0.4, 0.45, d + 0.4, toonMaterial(palette.steel), 0, h + 0.22, 0, root);
      box(w + 0.1, 1.0, 0.2, toonMaterial(palette.ivoryDark), 0, 0.5, d / 2 + 0.1, root); // storefront band
      h += 0.45;
    }
    root.userData.size = { w: w + 0.5, h: h, d: d + 0.5 };
    root.userData.kind = kind;
    return root;
  }

  /**
   * Skyline row of `count` buildings laid along X (centred on x=0), fronts facing +Z.
   * Three InstancedMeshes (brick, stone, glass) + instanced setback tops + water towers.
   * userData.width = total row length. Very cheap: ~6 draw calls for any count.
   */
  function createSkylineRow(count, seed) {
    count = count || 12; seed = seed == null ? 7 : seed;
    var r = rng(seed * 131 + 5);
    var root = new T.Group(); root.name = 'skylineRow';
    var unit = cachedGeo('unitBox', function () { var g = new T.BoxGeometry(1, 1, 1); g.translate(0, 0.5, 0); return g; });
    var kinds = ['brick', 'stone', 'tower'];
    var tints = { brick: [0xFFFFFF, 0xE8D2C8, 0xC9B5AA], stone: [0xFFFFFF, 0xE2E0D0, 0xCFC8B4], tower: [0xFFFFFF, 0xC8DCD6, 0xA9C4BD] };
    var texs = {
      brick: facadeTexture('brick', 6, 12, seed, true),
      stone: facadeTexture('stone', 8, 20, seed + 1, false),
      tower: facadeTexture('tower', 8, 32, seed + 2, false)
    };
    var items = { brick: [], stone: [], tower: [] }, tops = [], tanks = [];
    var x = 0, placed = [];
    for (var i = 0; i < count; i++) {
      var k = kinds[Math.floor(r() * 3)];
      var w = k === 'tower' ? 4 + r() * 3 : 3 + r() * 3.5;
      var h = k === 'brick' ? 6 + r() * 6 : k === 'stone' ? 12 + r() * 10 : 20 + r() * 16;
      var d = 4 + r() * 3, z = (r() - 0.5) * 3;
      placed.push({ k: k, x: x + w / 2, w: w, h: h, d: d, z: z });
      x += w + 0.2 + r() * 0.8;
    }
    var total = x, off = -total / 2;
    var mtx = new T.Matrix4(), col = new T.Color(), quat = new T.Quaternion(), pos = new T.Vector3(), scl = new T.Vector3();
    placed.forEach(function (p, i) {
      items[p.k].push(p);
      if (p.k === 'stone') tops.push({ x: p.x, z: p.z, w: p.w * 0.6, d: p.d * 0.6, y: p.h, h: 3 + r() * 4 });
      if (p.k === 'brick' && r() < 0.7) tanks.push({ x: p.x + (r() - 0.5) * p.w * 0.5, z: p.z - p.d * 0.2, y: p.h });
    });
    kinds.forEach(function (k) {
      var list = items[k]; if (!list.length) return;
      var mats = facadeMaterials(texs[k], 0x102427);
      var im = new T.InstancedMesh(unit, mats, list.length);
      list.forEach(function (p, i) {
        pos.set(p.x + off, 0, p.z); scl.set(p.w, p.h, p.d);
        im.setMatrixAt(i, mtx.compose(pos, quat, scl));
        im.setColorAt(i, col.setHex(tints[k][i % 3]));
      });
      im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.name = 'skyline-' + k;
      root.add(im);
    });
    if (tops.length) {
      var tm = new T.InstancedMesh(unit, facadeMaterials(texs.stone, 0x102427), tops.length);
      tops.forEach(function (p, i) { pos.set(p.x + off, p.y, p.z); scl.set(p.w, p.h, p.d); tm.setMatrixAt(i, mtx.compose(pos, quat, scl)); tm.setColorAt(i, col.setHex(0xFFFFFF)); });
      tm.instanceMatrix.needsUpdate = true; tm.instanceColor.needsUpdate = true; root.add(tm);
    }
    if (tanks.length) {
      var wm = new T.InstancedMesh(getWaterTowerGeo(), toonMaterial(0x6B4A33), tanks.length);
      tanks.forEach(function (p, i) { pos.set(p.x + off, p.y, p.z); scl.set(1.4, 1.4, 1.4); wm.setMatrixAt(i, mtx.compose(pos, quat, scl)); });
      wm.instanceMatrix.needsUpdate = true; root.add(wm);
    }
    root.userData.width = total;
    root.userData.size = { w: total, h: 36, d: 8 };
    return root;
  }

  // ========================================================== GRAND CENTRAL
  function archPath(ctx, x, y, w, h) { // arch window: rect with semicircular top
    var r = w / 2;
    ctx.beginPath(); ctx.moveTo(x, y + h); ctx.lineTo(x, y + r); ctx.arc(x + r, y + r, r, Math.PI, 0); ctx.lineTo(x + w, y + h); ctx.closePath();
  }
  var archTex = null;
  function getArchWindowTexture() {
    if (archTex) return archTex;
    archTex = canvasTexture(function (ctx, w, h) {
      var g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#FFF2C4'); g.addColorStop(0.6, '#FFC968'); g.addColorStop(1, '#E99A45');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#1D3A38'; ctx.lineWidth = 5;
      var cols = 6; for (var i = 1; i < cols; i++) { ctx.beginPath(); ctx.moveTo(i * w / cols, 0); ctx.lineTo(i * w / cols, h); ctx.stroke(); }
      for (var y = h * 0.3; y < h; y += h / 9) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
      ctx.lineWidth = 12; ctx.beginPath(); ctx.moveTo(0, h * 0.62); ctx.lineTo(w, h * 0.62); ctx.stroke(); // transom
      ctx.fillStyle = 'rgba(11,32,37,0.25)';
      for (var p = 0; p < 7; p++) { var px = 20 + (p * 53) % (w - 40); ctx.fillRect(px, h * 0.82, 10, h * 0.18); ctx.beginPath(); ctx.arc(px + 5, h * 0.81, 8, 0, 7); ctx.fill(); }
    }, 256, 512);
    return archTex;
  }
  function plaqueTexture(text) {
    return canvasTexture(function (ctx, w, h) {
      ctx.fillStyle = hex(palette.stone); ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#2E3B36'; ctx.font = 'bold 64px "Times New Roman",Georgia,serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      var spaced = text.split('').join(' ');
      ctx.fillText(spaced, w / 2, h / 2 + 4, w - 40);
    }, 1024, 96);
  }
  function clockTexture() {
    return canvasTexture(function (ctx, w, h) {
      var c = w / 2;
      ctx.fillStyle = '#081619'; ctx.fillRect(0, 0, w, h);
      var g = ctx.createRadialGradient(c, c, 0, c, c, c);
      g.addColorStop(0, '#FFF4CF'); g.addColorStop(0.8, '#FFD883'); g.addColorStop(1, '#E7A949');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(c, c, c - 4, 0, 7); ctx.fill();
      ctx.fillStyle = '#16302E';
      for (var i = 0; i < 12; i++) {
        var a = i / 12 * Math.PI * 2;
        ctx.save(); ctx.translate(c + Math.sin(a) * c * 0.78, c - Math.cos(a) * c * 0.78); ctx.rotate(a);
        ctx.fillRect(-4, -14, i % 3 ? 8 : 14, 28); ctx.restore();
      }
      ctx.lineWidth = 6; ctx.strokeStyle = '#16302E'; ctx.beginPath(); ctx.arc(c, c, c * 0.9, 0, 7); ctx.stroke();
    }, 256, 256);
  }

  /**
   * Stylised, original take on the Grand Central 42nd St facade: three tall arched
   * windows glowing warm, paired columns, cornice, attic with plain-text inscription,
   * a big clock (hands at 11:58) and a sculpture group suggested by simple forms.
   * Faces +Z (towards an approaching runner). ~28 w x 18 h x 10 d, origin at ground centre.
   * userData.setClock(hours, minutes).
   */
  function createGrandCentral() {
    var root = new T.Group(); root.name = 'grandCentral';
    var stone = toonMaterial(palette.stone), stoneD = toonMaterial(palette.stoneDark);
    var granite = toonMaterial(0x8E8A78), patina = toonMaterial(palette.steelLight), dark = toonMaterial(palette.petrol);
    var glow = new T.MeshBasicMaterial({ map: getArchWindowTexture() });
    var warmFlat = flatMaterial(0xFFC968);
    var FW = 20, FH = 10.1, BASE = 1.2;
    var winX = [-6.2, 0, 6.2], winW = 4.4, winY0 = 1.0, winY1 = 8.8;

    box(28, BASE, 6, granite, 0, BASE / 2, 0.5, root);                         // plinth / viaduct
    box(28.4, 0.18, 6.2, stoneD, 0, BASE, 0.5, root);
    // main facade slab with three arched openings
    var slabGeo = cachedGeo('gcSlab', function () {
      var s = new T.Shape();
      s.moveTo(-FW / 2, 0); s.lineTo(FW / 2, 0); s.lineTo(FW / 2, FH); s.lineTo(-FW / 2, FH); s.lineTo(-FW / 2, 0);
      winX.forEach(function (x) {
        var r = winW / 2, hole = new T.Path();
        hole.moveTo(x - r, winY0); hole.lineTo(x + r, winY0); hole.lineTo(x + r, winY1 - r);
        hole.absarc(x, winY1 - r, r, 0, Math.PI, false); hole.lineTo(x - r, winY0);
        s.holes.push(hole);
      });
      var g = new T.ExtrudeGeometry(s, { depth: 1.0, bevelEnabled: false, curveSegments: 10 });
      g.translate(0, 0, -0.5); return g;
    });
    mesh(slabGeo, stone, 0, BASE, 0, root);
    box(FW - 0.2, FH, 8, stoneD, 0, BASE + FH / 2, -4.5, root);                // building mass behind
    // glowing window panes (recessed)
    var paneGeo = cachedGeo('gcPane', function () { return new T.PlaneGeometry(winW, winY1 - winY0); });
    var archMask = canvasTexture(function (ctx, w, h) { ctx.fillStyle = '#fff'; archPath(ctx, 0, 0, w, h); ctx.fill(); }, 128, 227);
    glow.alphaMap = archMask; glow.alphaTest = 0.5; glow.transparent = false;
    winX.forEach(function (x) {
      var p = new T.Mesh(paneGeo, glow); p.position.set(x, BASE + (winY0 + winY1) / 2, -0.3); root.add(p);
      var frame = mesh(cachedGeo('gcWindowArch', function () {
        var g = new T.TorusGeometry(winW / 2 + 0.035, 0.11, 5, 28, Math.PI);
        return g;
      }), stoneD, x, BASE + winY1 - winW / 2, 0.54, root);
      frame.userData.noOutline = true;
      box(winW + 0.3, 0.35, 0.5, stoneD, x, BASE + winY0 - 0.1, 0.55, root);       // sill
      var ks = box(0.5, 0.8, 0.3, stoneD, x, BASE + winY1 + 0.05, 0.55, root);      // keystone
    });
    // paired columns on four piers
    [-9.2, -3.1, 3.1, 9.2].forEach(function (px) {
      [-0.48, 0.48].forEach(function (dx) {
        cyl(0.3, 0.33, 7.9, 10, stone, px + dx, BASE + 0.5 + 3.95, 0.85, root);
        box(0.8, 0.5, 0.8, stoneD, px + dx, BASE + 0.25, 0.85, root);
        box(0.85, 0.4, 0.85, stoneD, px + dx, BASE + 8.6, 0.85, root);
      });
    });
    // entablature, inscription frieze, cornice, attic
    var EY = BASE + 8.8;
    box(21, 1.1, 1.9, stone, 0, EY + 0.55, 0.45, root);
    var plaque = new T.Mesh(cachedGeo('gcPlaque', function () { return new T.PlaneGeometry(14, 0.75); }),
      new T.MeshToonMaterial({ map: plaqueTexture('GRAND CENTRAL TERMINAL'), gradientMap: getGradientMap() }));
    plaque.position.set(0, EY + 0.55, 1.41); root.add(plaque);
    box(22, 0.45, 2.5, stoneD, 0, EY + 1.32, 0.4, root);
    box(20.4, 0.7, 1.4, stone, 0, EY + 1.9, 0.2, root);                       // parapet
    box(9, 2.6, 1.6, stone, 0, EY + 2.85, 0.1, root);                         // attic block
    box(9.6, 0.3, 1.9, stoneD, 0, EY + 4.25, 0.1, root);
    // side wings
    [-1, 1].forEach(function (sd) {
      var wx = sd * 12;
      box(4, 8.6, 8, stoneD, wx, BASE + 4.3, -3.5, root);
      box(4.3, 0.35, 8.3, stone, wx, BASE + 8.7, -3.5, root);
      for (var row = 0; row < 3; row++) {
        [-0.9, 0.9].forEach(function (dx) {
          var wm = box(0.9, 1.4, 0.05, row === 1 && dx > 0 ? dark : warmFlat, wx + dx, BASE + 1.6 + row * 2.4, 0.53, root);
          wm.userData.noOutline = true;
        });
      }
    });
    // clock
    var clock = new T.Group(); clock.position.set(0, EY + 3.0, 1.15); root.add(clock);
    var rim = cyl(1.35, 1.35, 0.35, 20, toonMaterial(palette.yellow), 0, 0, 0, clock); rim.rotation.x = Math.PI / 2;
    var face = new T.Mesh(cachedGeo('gcClockFace', function () { return new T.CircleGeometry(1.15, 24); }),
      new T.MeshBasicMaterial({ map: clockTexture() }));
    face.position.z = 0.18; clock.add(face);
    var hourHand = new T.Group(), minHand = new T.Group(); hourHand.position.z = minHand.position.z = 0.2;
    clock.add(hourHand); clock.add(minHand);
    box(0.12, 0.6, 0.03, dark, 0, 0.27, 0, hourHand).userData.noOutline = true;
    box(0.08, 0.95, 0.03, dark, 0, 0.45, 0.01, minHand).userData.noOutline = true;
    function setClock(hh, mm) {
      minHand.rotation.z = -(mm / 60) * Math.PI * 2;
      hourHand.rotation.z = -(((hh % 12) + mm / 60) / 12) * Math.PI * 2;
    }
    setClock(11, 58);
    // sculpture group: central winged messenger + two seated figures (simple forms, patina)
    var sg = new T.Group(); sg.position.set(0, EY + 4.4, 0.1); root.add(sg);
    box(3.2, 0.6, 1.4, stoneD, 0, 0.3, 0, sg);                                  // pedestal
    capsule(0.42, 1.5, patina, 0, 2.05, 0, sg);                                // central standing figure
    sphere(0.34, 8, 6, patina, 0, 3.3, 0, sg);
    [-1, 1].forEach(function (sd) {
      var wing = box(0.16, 2.0, 0.6, patina, sd * 0.85, 3.1, -0.35, sg); wing.rotation.z = -sd * 0.7;
      var arm = capsule(0.12, 0.8, patina, sd * 0.62, 2.75, 0.1, sg); arm.rotation.z = -sd * 0.75;
      // reclining figure: body leaning back towards the centre, legs stretched outwards
      var fig = new T.Group(); fig.position.set(sd * 2.9, 0.6, 0.1); sg.add(fig);
      var b = capsule(0.36, 0.9, patina, -sd * 0.15, 0.7, 0, fig); b.rotation.z = sd * 0.55;
      sphere(0.28, 8, 6, patina, -sd * 0.55, 1.45, 0, fig);
      var leg = capsule(0.24, 1.2, patina, sd * 0.55, 0.3, 0.1, fig); leg.rotation.z = sd * 1.45;
    });
    // Wide steps and a shallow layered cornice make the terminal read from street level.
    for (var step = 0; step < 5; step++) {
      box(17 - step * 0.15, 0.23 * (step + 1), 0.37, step % 2 ? stone : stoneD,
        0, 0.115 * (step + 1), 5.12 - step * 0.37, root).userData.noOutline = true;
    }
    for (var band = 0; band < 3; band++) {
      box(21.4 + band * 0.19, 0.10, 2.08 + band * 0.14, band === 1 ? stoneD : stone,
        0, EY + 1.04 + band * 0.12, 0.46, root).userData.noOutline = true;
    }
    // lamp standards in front
    [-11, 11].forEach(function (x) {
      cyl(0.12, 0.18, 4.2, 8, dark, x, BASE + 2.1, 2.6, root);
      box(0.5, 0.3, 0.5, dark, x, BASE + 0.15, 2.6, root);
      sphere(0.42, 10, 8, flatMaterial(0xFFE39A), x, BASE + 4.55, 2.6, root).userData.noOutline = true;
    });
    // warm light spill on the plaza
    var spill = new T.Mesh(new T.PlaneGeometry(22, 5), new T.MeshBasicMaterial({
      map: canvasTexture(function (ctx, w, h) {
        var g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(255,201,104,0.45)'); g.addColorStop(1, 'rgba(255,201,104,0)');
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      }, 32, 64), transparent: true, depthWrite: false
    }));
    spill.rotation.x = -Math.PI / 2; spill.position.set(0, BASE + 0.1, 0.9 + 2.5); spill.userData.noOutline = true; root.add(spill);

    root.traverse(function (o) { if (o.isMesh && o.material && o.material.isMeshBasicMaterial) o.userData.noOutline = true; });
    addOutline(root, 0.05);
    root.userData.setClock = setClock;
    root.userData.size = { w: 28, h: EY + 4.4 + 3.6, d: 10 };
    return root;
  }

  // ================================================================ STREET ERA
  // World layout (outdoor run): lanes x = -1.6, 0, 1.6; roadway |x| < 3.2; sidewalks 3.2..5;
  // building fronts at |x| = 5.5. Everything recycles along -Z.

  /** Low jumpable trash-bag pile (0.9 x 0.8 x 0.7). Used by createBag('trash'). */
  function createTrashBags() {
    var root = new T.Group(); root.name = 'trashBags';
    var bagGeo = cachedGeo('trashBag', function () {
      var p = [[0.001, 0], [0.22, 0.02], [0.3, 0.12], [0.31, 0.28], [0.24, 0.42], [0.08, 0.5], [0.05, 0.56], [0.09, 0.64], [0.001, 0.62]]
        .map(function (a) { return new T.Vector2(a[0], a[1]); });
      return new T.LatheGeometry(p, 8);
    });
    var black = toonMaterial(0x16262A), green = toonMaterial(palette.steelDark);
    var a = mesh(bagGeo, black, -0.2, 0, 0.05, root); a.scale.set(1.05, 1.2, 1.0); a.rotation.y = 0.4;
    var b = mesh(bagGeo, green, 0.24, 0, -0.08, root); b.scale.set(0.95, 1.05, 0.95); b.rotation.z = -0.12;
    var c = mesh(bagGeo, black, 0.12, 0, 0.22, root); c.scale.set(0.75, 0.7, 0.75); c.rotation.z = 0.25;
    [a, b, c].forEach(function (bag) {
      var knot = box(0.13, 0.033, 0.055, toonMaterial(0xA09378), 0, 0.574, 0, bag);
      knot.rotation.y = 0.4; knot.userData.noOutline = true;
    });
    addOutline(root, 0.012);
    root.add(createContactShadow(1.15, 0.9));
    root.userData.size = { w: 0.9, h: 0.8, d: 0.7 };
    return root;
  }

  // ------------------------------------------------------------------- CARS
  function profileGeo(key, pts, width) {
    return cachedGeo(key, function () {
      var s = new T.Shape();
      s.moveTo(pts[0][0], pts[0][1]);
      for (var i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]);
      s.lineTo(pts[0][0], pts[0][1]);
      var g = new T.ExtrudeGeometry(s, { depth: width, bevelEnabled: false });
      g.translate(0, 0, -width / 2);
      g.rotateY(-Math.PI / 2);          // shape x -> world +Z (front), extrusion -> X
      return g;
    });
  }
  var plateTex = {};
  function textTexture(text, bg, fg, w, h, font) {
    var k = [text, bg, fg, w, h].join('|');
    if (plateTex[k]) return plateTex[k];
    return (plateTex[k] = canvasTexture(function (ctx, W, H) {
      ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = fg; ctx.font = (font || 'bold ' + Math.round(H * 0.62) + 'px ' + FONT);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(text, W / 2, H / 2 + 2, W - 12);
    }, w, h));
  }

  /**
   * Street vehicle. Taxis and sedans are low; food and ice-cream trucks use the tall van profile.
   * ~1.2 w x 1.45-2.2 h x 2.4 d. Nose (headlights) faces +Z, i.e. oncoming towards the runner;
   * rotate PI for a car driving away / parked facing -Z.
   */
  function createCar(variant) {
    var names = ['taxi', 'sedan', 'van'];
    if (typeof variant === 'number') variant = names[((variant % 3) + 3) % 3];
    variant = variant || 'taxi';
    var root = new T.Group(); root.name = 'car-' + variant;
    var iceCream = variant === 'iceCreamTruck', food = variant === 'foodTruck';
    var isVan = variant === 'van' || iceCream || food;
    var W = 1.16;
    var bodyColor = variant === 'taxi' ? palette.yellow : isVan ? palette.ivory : palette.steel;
    var bodyM = toonMaterial(bodyColor), dark = toonMaterial(palette.petrol), trim = toonMaterial(0x2B3B3C);
    var glass = toonMaterial(0x2E5F63), hub = toonMaterial(0xA9B7B1);
    var headM = flatMaterial(0xFFF1BF), tailM = flatMaterial(palette.orange);
    var body, glassGeo, H;
    if (isVan) {
      body = profileGeo('vanBody', [[-1.2, 0.3], [0.62, 0.3], [1.2, 0.3], [1.2, 0.95], [1.1, 1.15], [0.78, 1.7], [0.62, 2.12], [-1.2, 2.12]], W);
      glassGeo = profileGeo('vanGlass', [[0.6, 1.18], [1.13, 1.18], [0.82, 1.72], [0.6, 1.72]], W + 0.03);
      H = 2.15;
    } else {
      body = profileGeo('sedanBody', [[-1.2, 0.3], [1.2, 0.3], [1.2, 0.68], [1.1, 0.8], [0.72, 0.86], [0.38, 1.34], [-0.52, 1.34], [-0.88, 0.88], [-1.18, 0.84]], W);
      glassGeo = profileGeo('sedanGlass', [[-0.86, 0.9], [0.74, 0.9], [0.4, 1.3], [-0.52, 1.3]], W + 0.03);
      H = 1.36;
    }
    mesh(body, bodyM, 0, 0, 0, root);
    mesh(glassGeo, glass, 0, 0, 0, root).userData.noOutline = true;
    // pillar between front and rear side windows
    if (!isVan) box(W + 0.04, 0.42, 0.1, bodyM, 0, 1.1, -0.08, root).userData.noOutline = true;
    // bumpers, skirt, lights
    box(W + 0.06, 0.16, 0.12, trim, 0, 0.42, 1.2, root);
    box(W + 0.06, 0.16, 0.12, trim, 0, 0.42, -1.2, root);
    box(W + 0.02, 0.1, 2.3, trim, 0, 0.33, 0, root).userData.noOutline = true;
    [-0.42, 0.42].forEach(function (x) {
      box(0.26, 0.1, 0.03, headM, x, 0.62, 1.205, root).userData.noOutline = true;
      box(0.22, 0.1, 0.03, tailM, x, isVan ? 0.9 : 0.66, -1.205, root).userData.noOutline = true;
    });
    // Grille, plate and mirrors give the silhouettes a readable front at running distance.
    box(0.42, 0.115, 0.035, dark, 0, 0.57, 1.213, root).userData.noOutline = true;
    for (var slat = 0; slat < 3; slat++) {
      box(0.33, 0.008, 0.008, hub, 0, 0.542 + slat * 0.027, 1.235, root).userData.noOutline = true;
    }
    box(0.22, 0.068, 0.016, flatMaterial(0xF4D294), 0, 0.445, 1.272, root).userData.noOutline = true;
    [-1, 1].forEach(function (side) {
      paddedBox(0.14, 0.086, 0.09, 0.019, trim, side * 0.598, isVan ? 1.34 : 1.01, 0.64, root);
    });
    root.add(createContactShadow(1.8, 3.15));
    // wheels
    [-1, 1].forEach(function (sx) {
      [-0.78, 0.78].forEach(function (z) {
        var w = cyl(0.3, 0.3, 0.2, 10, dark, sx * (W / 2 - 0.05), 0.3, z, root); w.rotation.z = Math.PI / 2;
        var h = cyl(0.13, 0.13, 0.21, 8, hub, sx * (W / 2 - 0.04), 0.3, z, root); h.rotation.z = Math.PI / 2; h.userData.noOutline = true;
      });
    });
    if (variant === 'taxi') {
      // roof sign (plain generic text) + side band
      var sign = new T.Mesh(cachedGeo('taxiSign', function () { return new T.BoxGeometry(0.5, 0.18, 0.2); }), [
        flatMaterial(0xFFF1BF), flatMaterial(0xFFF1BF), dark, dark,
        new T.MeshBasicMaterial({ map: textTexture('TAXI', '#FFF1BF', '#0B2025', 128, 48) }),
        new T.MeshBasicMaterial({ map: textTexture('TAXI', '#FFF1BF', '#0B2025', 128, 48) })]);
      sign.rotation.y = Math.PI / 2; sign.position.set(0, 1.43, -0.05); root.add(sign);
      box(W + 0.02, 0.07, 1.9, dark, 0, 0.72, -0.05, root).userData.noOutline = true;
      H = 1.52;
    } else if (isVan) {
      var accent = iceCream ? 0xDB769A : food ? 0xDD7850 : palette.orange;
      var title = iceCream ? 'ICE CREAM' : food ? 'FOOD TRUCK' : 'NIGHT FREIGHT';
      box(W + 0.02, 0.16, 1.8, toonMaterial(accent), 0, 1.25, -0.3, root).userData.noOutline = true;
      if (iceCream || food) {
        var marquee = new T.Mesh(cachedGeo('truckMarquee', function () { return new T.PlaneGeometry(1.01, 0.26); }),
          new T.MeshBasicMaterial({ map: textTexture(title, hex(accent), '#101923', 220, 58) }));
        marquee.position.set(0, 1.92, 0.623); root.add(marquee); marquee.userData.noOutline = true;
        box(0.43, 0.045, 1.05, toonMaterial(accent), 0.56, 1.44, -0.39, root);
        box(0.025, 0.33, 1.02, dark, W / 2 + 0.004, 1.25, -0.39, root).userData.noOutline = true;
      }
      [-1, 1].forEach(function (sx) {
        var lbl = new T.Mesh(cachedGeo('vanLbl', function () { return new T.PlaneGeometry(1.4, 0.32); }),
          new T.MeshBasicMaterial({ map: textTexture(title, hex(palette.ivory), hex(palette.steel), 256, 56) }));
        lbl.position.set(sx * (W / 2 + 0.012), 1.65, -0.35); lbl.rotation.y = sx * Math.PI / 2; root.add(lbl);
      });
      box(W - 0.1, 0.06, 0.04, dark, 0, 1.2, -1.205, root).userData.noOutline = true;   // rear door seam
    } else {
      box(W + 0.02, 0.05, 2.2, toonMaterial(palette.ivory), 0, 0.8, 0, root).userData.noOutline = true;
    }
    root.traverse(function (o) { if (o.isMesh && o.material && o.material.isMeshBasicMaterial) o.userData.noOutline = true; });
    addOutline(root, 0.018);
    root.userData.size = { w: 1.2, h: H, d: 2.44 };
    root.userData.variant = variant;
    return root;
  }

  // ---------------------------------------------------------- STREET FLOOR
  var asphaltTex = null;
  function getAsphaltTexture() {
    if (asphaltTex) return asphaltTex;
    asphaltTex = canvasTexture(function (ctx, w, h) {
      ctx.fillStyle = '#29343E'; ctx.fillRect(0, 0, w, h);
      var r = rng(5);
      for (var i = 0; i < 260; i++) { ctx.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.12)'; ctx.fillRect(r() * w, r() * h, 2 + r() * 6, 2 + r() * 6); }
      ctx.strokeStyle = 'rgba(0,0,0,0.12)'; ctx.lineWidth = 2;               // patch seams
      ctx.strokeRect(w * 0.15, h * 0.3, w * 0.3, h * 0.22);
    }, 128, 128);
    asphaltTex.wrapS = asphaltTex.wrapT = T.RepeatWrapping;
    return asphaltTex;
  }
  /**
   * Street slab from z=0 to z=-length: asphalt roadway (|x|<3.2) with dashed lane dividers at
   * x=+-0.8, yellow-free kerbs, sidewalks to |x|=5 and a strip to the building line at 5.5.
   * opts.crosswalk:true paints zebra stripes at z=0 (use at intersections).
   */
  function createStreet(length, opts) {
    length = length || 60; opts = opts || {};
    var root = new T.Group(); root.name = 'street';
    var tex = getAsphaltTexture().clone(); tex.needsUpdate = true; tex.repeat.set(3, length / 2.2);
    var road = new T.Mesh(new T.PlaneGeometry(6.4, length), new T.MeshLambertMaterial({ map: tex }));
    road.rotation.x = -Math.PI / 2; road.position.set(0, 0, -length / 2); root.add(road);
    var walk = toonMaterial(0x615B63), curb = toonMaterial(0xAC9D96), joint = flatMaterial(0x3A5451);
    var dash = flatMaterial(palette.ivory);
    // dashed lane dividers (instanced)
    var dashGeo = cachedGeo('dash', function () { var g = new T.PlaneGeometry(0.1, 1.4); g.rotateX(-Math.PI / 2); return g; });
    var n = Math.floor(length / 3.5), dm = new T.InstancedMesh(dashGeo, dash, n * 2), m4 = new T.Matrix4();
    for (var i = 0; i < n; i++) {
      dm.setMatrixAt(i * 2, m4.makeTranslation(-0.8, 0.01, -1.75 - i * 3.5));
      dm.setMatrixAt(i * 2 + 1, m4.makeTranslation(0.8, 0.01, -1.75 - i * 3.5));
    }
    dm.instanceMatrix.needsUpdate = true; root.add(dm);
    [-1, 1].forEach(function (sd) {
      var sw = new T.Mesh(cachedGeo('walk' + length, function () { return new T.BoxGeometry(2.3, 0.18, length); }), walk);
      sw.position.set(sd * (3.2 + 1.15), 0.09, -length / 2); root.add(sw);
      var c = new T.Mesh(cachedGeo('curb' + length, function () { return new T.BoxGeometry(0.16, 0.2, length); }), curb);
      c.position.set(sd * 3.25, 0.1, -length / 2); root.add(c);
      var jn = Math.floor(length / 2), jm = new T.InstancedMesh(cachedGeo('joint', function () { var g = new T.PlaneGeometry(2.2, 0.05); g.rotateX(-Math.PI / 2); return g; }), joint, jn);
      for (var j = 0; j < jn; j++) jm.setMatrixAt(j, m4.makeTranslation(sd * 4.4, 0.185, -1 - j * 2));
      jm.instanceMatrix.needsUpdate = true; root.add(jm);
      box(0.045, 0.007, length, flatMaterial(0x947644), sd * 2.99, 0.006, -length / 2, root);
      box(0.26, 0.009, 0.5, flatMaterial(0x111D26), sd * 2.8, 0.009, -length * 0.72, root);
    });
    if (opts.crosswalk) {
      var zg = cachedGeo('zebra', function () { var g = new T.PlaneGeometry(0.45, 2.2); g.rotateX(-Math.PI / 2); return g; });
      var zm = new T.InstancedMesh(zg, dash, 11);
      for (var k = 0; k < 11; k++) zm.setMatrixAt(k, m4.makeTranslation(-2.9 + k * 0.58, 0.012, -1.3));
      zm.instanceMatrix.needsUpdate = true; root.add(zm);
    }
    root.userData.size = { w: 11, h: 0.2, d: length };
    return root;
  }

  // -------------------------------------------------------- STREET FACADES
  var storeTex = {};
  function getStorefrontTexture(v) {
    if (storeTex[v]) return storeTex[v];
    var r = rng(91 + v * 7);
    var signs = [palette.steel, palette.orange, palette.yellow, palette.petrol];
    storeTex[v] = canvasTexture(function (ctx, w, h) {
      ctx.fillStyle = '#2A2E2A'; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = hex(signs[v % 4]); ctx.fillRect(0, 0, w, h * 0.22);                 // sign band
      ctx.fillStyle = v % 4 === 2 ? '#0B2025' : '#F4EBD5';
      ctx.font = 'bold ' + Math.round(h * 0.15) + 'px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(['DELI', 'PIZZA', 'BODEGA', 'LAUNDRY', 'BOOKS', 'DINER'][v % 6], w / 2, h * 0.115);
      var g = ctx.createLinearGradient(0, h * 0.3, 0, h);
      g.addColorStop(0, '#FFE6A6'); g.addColorStop(1, '#F2A94F');
      ctx.fillStyle = g; ctx.fillRect(w * 0.06, h * 0.3, w * 0.55, h * 0.64);               // shop window
      ctx.fillStyle = 'rgba(11,32,37,0.45)';
      for (var i = 0; i < 4; i++) ctx.fillRect(w * 0.08 + r() * w * 0.45, h * (0.62 + r() * 0.1), w * 0.05, h * 0.3);  // shelves/people
      ctx.fillStyle = '#10272A'; ctx.fillRect(w * 0.68, h * 0.3, w * 0.24, h * 0.7);       // door
      ctx.fillStyle = '#FFE6A6'; ctx.fillRect(w * 0.71, h * 0.34, w * 0.18, h * 0.3);
      ctx.strokeStyle = '#0B2025'; ctx.lineWidth = 6; ctx.strokeRect(w * 0.06, h * 0.3, w * 0.55, h * 0.64);
      ctx.fillStyle = '#352E32';
      ctx.fillRect(w * 0.33, h * 0.3, 4, h * 0.64);
      ctx.fillRect(w * 0.06, h * 0.45, w * 0.55, 3);
      ctx.fillStyle = '#F5CA70';
      ctx.fillRect(w * 0.72, h * 0.73, w * 0.04, 3);
    }, 256, 128);
    return storeTex[v];
  }

  /**
   * One side of a street block: continuous NYC street wall from z=0 to z=-length.
   * side = -1 (left, fronts face +X) or +1 (right, fronts face -X). Fronts sit at |x| = 5.5.
   * All repeated parts are InstancedMesh: facades (exact window grids, no stretching),
   * ground-floor storefronts, awnings, cornices, water tanks. ~15 draw calls per side.
   * Recycle by tiling two copies along -Z and wrapping by `length`.
   */
  function createStreetSide(side, length, seed, opts) {
    opts = opts || {};
    side = side < 0 ? -1 : 1; length = length || 60; seed = seed == null ? 3 : seed;
    var r = rng(seed * 7919 + (side > 0 ? 3 : 1));
    var root = new T.Group(); root.name = 'streetSide' + (side < 0 ? 'L' : 'R');
    var unit = cachedGeo('unitBox', function () { var g = new T.BoxGeometry(1, 1, 1); g.translate(0, 0.5, 0); return g; });
    // kind -> [cols, rows] variants; size = cols*cell.x by rows*cell.y, so windows never stretch
    var V = {
      brick: [[5, 6], [7, 5], [4, 7]],
      loft: [[5, 5], [6, 6]],
      stone: [[8, 12], [6, 15]],
      tower: [[8, 26], [6, 22]]
    };
    var weights = [['brick', 0.38], ['loft', 0.24], ['stone', 0.24], ['tower', 0.14]];
    function pickKind() { var x = r(), acc = 0; for (var i = 0; i < weights.length; i++) { acc += weights[i][1]; if (x < acc) return weights[i][0]; } return 'brick'; }
    var groups = {}, fronts = [], awnings = [], cornices = [], tanks = [];
    var z = 0, rot = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), side < 0 ? Math.PI / 2 : -Math.PI / 2);
    while (z < length - 2) {
      var kind = pickKind(), vi = Math.floor(r() * V[kind].length), cr = V[kind][vi], S = STYLES[kind];
      var w = cr[0] * S.cell[0], h = cr[1] * S.cell[1];
      if (z + w > length) { kind = 'brick'; vi = 0; cr = V.brick[0]; w = Math.max(2, length - z); h = cr[1] * STYLES.brick.cell[1]; }
      if (opts.fill && length - z - w <= 2) w = length - z;
      var d = 6 + r() * 4, zc = -(z + w / 2);
      var key = kind + vi;
      (groups[key] = groups[key] || { kind: kind, cr: cr, list: [] }).list.push({ w: w, h: h, d: d, z: zc });
      fronts.push({ w: w, z: zc, v: Math.floor(r() * 6) });
      if (r() < 0.6) awnings.push({ w: w * (0.45 + r() * 0.35), z: zc + (r() - 0.5) * w * 0.3, c: [palette.steel, palette.orange, palette.yellow, palette.ivory, palette.steelDark][Math.floor(r() * 5)] });
      if (kind !== 'tower') cornices.push({ w: w + 0.1, z: zc, y: h, c: kind === 'brick' ? palette.stone : kind === 'stone' ? palette.stoneDark : palette.steel });
      if (kind === 'brick' && r() < 0.5) tanks.push({ z: zc + (r() - 0.5) * w * 0.4, y: h + 0.3, x: 1.5 + r() * 2 });
      z += w;
    }
    var mtx = new T.Matrix4(), pos = new T.Vector3(), scl = new T.Vector3(), col = new T.Color();
    var tints = [0xFFFFFF, 0xEDE3D9, 0xD9D0C4, 0xF2F2E8];
    function put(im, i, x, y, zz, sx, sy, sz, c) {
      pos.set(x, y, zz); scl.set(sx, sy, sz);
      im.setMatrixAt(i, mtx.compose(pos, rot, scl)); im.setColorAt(i, col.setHex(c));
    }
    function done(im) { im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; root.add(im); }
    Object.keys(groups).forEach(function (k, gi) {
      var G = groups[k];
      var tex = facadeTexture(G.kind, G.cr[0], G.cr[1], seed + gi, G.kind === 'brick');
      var im = new T.InstancedMesh(unit, facadeMaterials(tex, 0x102427), G.list.length);
      G.list.forEach(function (b, i) { put(im, i, side * (5.5 + b.d / 2), 0, b.z, b.w, b.h, b.d, tints[i % 4]); });
      im.name = 'facade-' + k; done(im);
    });
    // storefronts: 6 textures -> 6 instanced meshes (front face textured, rest dark)
    var byV = {};
    fronts.forEach(function (f) { (byV[f.v] = byV[f.v] || []).push(f); });
    Object.keys(byV).forEach(function (v) {
      var dk = flatMaterial(0x1A2224), fm = new T.MeshBasicMaterial({ map: getStorefrontTexture(Number(v)) });
      var im = new T.InstancedMesh(unit, [dk, dk, dk, dk, fm, fm], byV[v].length);
      byV[v].forEach(function (f, i) { put(im, i, side * (5.5 - 0.12), 0, f.z, Math.max(1, f.w - 0.35), 1.75, 0.3, 0xFFFFFF); });
      done(im);
    });
    if (awnings.length) {
      var am = new T.InstancedMesh(unit, toonMaterial(0xFFFFFF, { unique: true }), awnings.length);
      awnings.forEach(function (a, i) { put(am, i, side * (5.5 - 0.6), 1.95, a.z, a.w, 0.14, 1.1, a.c); });
      done(am);
    }
    if (cornices.length) {
      var cm = new T.InstancedMesh(unit, toonMaterial(0xFFFFFF, { unique: true }), cornices.length);
      cornices.forEach(function (c, i) {
        var g = groups; put(cm, i, side * (5.5 + 3.5), c.y, c.z, c.w, 0.35, 7.4, c.c);
      });
      done(cm);
    }
    if (tanks.length) {
      var wm = new T.InstancedMesh(getWaterTowerGeo(), toonMaterial(0x6B4A33, { unique: true }), tanks.length);
      tanks.forEach(function (t, i) { pos.set(side * (5.5 + t.x), t.y, t.z); scl.set(1.3, 1.3, 1.3); wm.setMatrixAt(i, mtx.compose(pos, rot, scl)); wm.setColorAt(i, col.setHex(0xFFFFFF)); });
      done(wm);
    }
    root.userData.length = length;
    root.userData.size = { w: 12, h: 25, d: length };
    return root;
  }

  // ------------------------------------------------------- STREET FURNITURE
  var poolTex = null;
  /**
   * Street light, ~5.2 tall. Base at origin, arm reaches towards +X (place on the left
   * sidewalk at x=-3.6; for the right side rotate PI about Y). opts.pool adds a light pool decal.
   */
  function createStreetLight(opts) {
    opts = opts || {};
    var root = new T.Group(); root.name = 'streetLight';
    var pole = toonMaterial(palette.steelDark), dark = toonMaterial(palette.petrol);
    cyl(0.16, 0.2, 0.5, 8, dark, 0, 0.25, 0, root);
    cyl(0.07, 0.1, 4.9, 8, pole, 0, 2.7, 0, root);
    var arm = box(1.4, 0.08, 0.08, pole, 0.7, 5.05, 0, root);
    var brace = box(0.8, 0.05, 0.05, pole, 0.35, 4.75, 0, root); brace.rotation.z = 0.45;
    var head = box(0.55, 0.14, 0.3, dark, 1.35, 4.98, 0, root);
    box(0.45, 0.04, 0.22, flatMaterial(0xFFE9A8), 1.35, 4.9, 0, root).userData.noOutline = true;
    addOutline(root, 0.02);
    if (opts.pool !== false) {
      if (!poolTex) poolTex = canvasTexture(function (ctx, w, h) {
        var g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
        g.addColorStop(0, 'rgba(255,211,79,0.30)'); g.addColorStop(1, 'rgba(255,211,79,0)');
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      }, 64, 64);
      var p = new T.Mesh(cachedGeo('pool', function () { var g = new T.PlaneGeometry(4.5, 4.5); g.rotateX(-Math.PI / 2); return g; }),
        new T.MeshBasicMaterial({ map: poolTex, transparent: true, depthWrite: false }));
      p.position.set(1.35, 0.03, 0); p.renderOrder = 1; root.add(p);
    }
    root.userData.size = { w: 1.7, h: 5.2, d: 0.4 };
    return root;
  }

  /**
   * Street-name sign: green blade(s) on a pole, ~3.4 tall. createStreetSign('42 St', 'Park Av')
   * gives two crossed blades. The first blade reads along Z (seen by the runner from +Z it is
   * edge-on), so by default blade 1 is rotated to face +Z.
   */
  function createStreetSign(text, crossText) {
    var root = new T.Group(); root.name = 'streetSign';
    var pole = toonMaterial(palette.steelDark);
    cyl(0.045, 0.05, 2.7, 6, pole, 0, 1.35, 0, root);
    box(0.1, 0.5, 0.1, pole, 0, 2.85, 0, root);
    function blade(t, y, rotY) {
      var tex = textTexture(t, hex(0x1F6B4F), hex(palette.ivory), 512, 96, 'bold 58px ' + FONT);
      var fm = new T.MeshBasicMaterial({ map: tex });
      var g = new T.Group(); g.position.y = y; g.rotation.y = rotY; root.add(g);
      var b = new T.Mesh(cachedGeo('blade', function () { return new T.BoxGeometry(1.5, 0.28, 0.035); }),
        [flatMaterial(0x1F6B4F), flatMaterial(0x1F6B4F), flatMaterial(0x1F6B4F), flatMaterial(0x1F6B4F), fm, fm]);
      g.add(b);
      box(1.54, 0.025, 0.04, flatMaterial(palette.ivory), 0, 0.15, 0, g).userData.noOutline = true;
      box(1.54, 0.025, 0.04, flatMaterial(palette.ivory), 0, -0.15, 0, g).userData.noOutline = true;
    }
    blade(text || '42 St', 3.2, 0);
    if (crossText) blade(crossText, 2.86, Math.PI / 2);
    root.traverse(function (o) { if (o.isMesh) o.userData.noOutline = o.userData.noOutline || Array.isArray(o.material); });
    addOutline(root, 0.015);
    root.userData.size = { w: 1.5, h: 3.4, d: 1.5 };
    return root;
  }

  /**
   * Subway entrance at a corner: stair opening with steel-green railings, two globe lamps on
   * posts and a plain-text "SUBWAY" bar. ~1.8 w x 2.6 h x 3.2 d, the stair descends towards -Z.
   * Optional station name: createSubwayEntrance('Grand Central').
   */
  function createSubwayEntrance(name) {
    var root = new T.Group(); root.name = 'subwayEntrance';
    var rail = toonMaterial(palette.steel), dark = toonMaterial(palette.petrol), stone = toonMaterial(0x6E8580);
    var W = 1.6, D = 3.0;
    // stairwell: dark pit + descending steps (visual only)
    var pit = new T.Mesh(cachedGeo('pit', function () { var g = new T.PlaneGeometry(W - 0.1, D - 0.1); g.rotateX(-Math.PI / 2); return g; }), flatMaterial(0x061214));
    pit.position.set(0, 0.02, -D / 2); root.add(pit);
    for (var i = 0; i < 6; i++) box(W - 0.2, 0.04, 0.32, stone, 0, 0.025, -0.3 - i * 0.42, root).userData.noOutline = true;
    // kerb frame around the opening
    box(0.12, 0.22, D, stone, -W / 2, 0.11, -D / 2, root);
    box(0.12, 0.22, D, stone, W / 2, 0.11, -D / 2, root);
    box(W + 0.12, 0.22, 0.12, stone, 0, 0.11, -D, root);
    // railings on three sides (open at +Z, where you enter)
    [-W / 2, W / 2].forEach(function (x) {
      box(0.05, 0.05, D, rail, x, 1.0, -D / 2, root);
      for (var k = 0; k <= 5; k++) box(0.04, 1.0, 0.04, rail, x, 0.5, -k * D / 5, root).userData.noOutline = k % 5 !== 0;
    });
    box(W, 0.05, 0.05, rail, 0, 1.0, -D, root);
    // lamp posts with glowing globes
    var globe = flatMaterial(0xFFE39A), ring = toonMaterial(palette.steelLight);
    [-W / 2, W / 2].forEach(function (x) {
      cyl(0.05, 0.07, 2.1, 8, rail, x, 1.05, 0, root);
      cyl(0.12, 0.08, 0.12, 8, ring, x, 2.12, 0, root);
      sphere(0.2, 10, 8, globe, x, 2.36, 0, root).userData.noOutline = true;
    });
    // "SUBWAY" bar (plain text) between the posts
    var bar = new T.Mesh(cachedGeo('subBar', function () { return new T.BoxGeometry(W - 0.1, 0.3, 0.05); }),
      [dark, dark, dark, dark, new T.MeshBasicMaterial({ map: textTexture(name ? name.toUpperCase() : 'SUBWAY', '#0B2025', '#F4EBD5', 384, 72) }),
        new T.MeshBasicMaterial({ map: textTexture('SUBWAY', '#0B2025', '#F4EBD5', 384, 72) })]);
    bar.position.set(0, 1.62, 0); bar.userData.noOutline = true; root.add(bar);
    addOutline(root, 0.015);
    root.userData.size = { w: W + 0.4, h: 2.6, d: D };
    return root;
  }

  var stripeTex = null;
  /**
   * Road-closed sawhorse barricade (closures only: red/white is allowed here).
   * ~1.5 w x 1.25 h x 0.6 d. userData.animate(t) blinks the yellow warning lamps.
   */
  function createBarricade() {
    var root = new T.Group(); root.name = 'barricade';
    if (!stripeTex) stripeTex = canvasTexture(function (ctx, w, h) {
      ctx.fillStyle = hex(palette.ivory); ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = hex(palette.red);
      for (var x = -h; x < w + h; x += 64) { ctx.beginPath(); ctx.moveTo(x, h); ctx.lineTo(x + 32, h); ctx.lineTo(x + 32 + h, 0); ctx.lineTo(x + h, 0); ctx.closePath(); ctx.fill(); }
    }, 256, 32);
    var board = new T.MeshToonMaterial({ map: stripeTex, gradientMap: getGradientMap() });
    var leg = toonMaterial(0x3B4645), lampOff = flatMaterial(0x6B5A2A);
    box(1.5, 0.22, 0.05, board, 0, 1.0, 0.0, root);
    box(1.5, 0.22, 0.05, board, 0, 0.62, 0.0, root);
    [-0.62, 0.62].forEach(function (x) {
      var a = box(0.07, 1.15, 0.07, leg, x, 0.55, 0.16, root); a.rotation.x = 0.28;
      var b = box(0.07, 1.15, 0.07, leg, x, 0.55, -0.16, root); b.rotation.x = -0.28;
    });
    var lamps = [];
    [-0.6, 0.6].forEach(function (x) {
      box(0.06, 0.1, 0.06, leg, x, 1.16, 0, root);
      var l = sphere(0.085, 8, 6, new T.MeshBasicMaterial({ color: palette.yellow }), x, 1.28, 0, root);
      l.userData.noOutline = true; lamps.push(l);
    });
    addOutline(root, 0.015);
    root.userData.animate = function (t) {
      var on = Math.floor(t * 2.5) % 2 === 0;
      lamps[0].material.color.setHex(on ? palette.yellow : 0x6B5A2A);
      lamps[1].material.color.setHex(on ? 0x6B5A2A : palette.yellow);
    };
    root.userData.size = { w: 1.5, h: 1.37, d: 0.6 };
    return root;
  }

  var hazardTex = null;
  /**
   * Scaffolding across one lane: a plywood hoarding on steel posts with a gap under it.
   * The hazard beam's bottom edge (y = 1.1) is the gap, so only a slide gets through.
   * ~1.6 w x 3.0 h x 0.6 d, front towards +Z.
   */
  function createScaffold() {
    var root = new T.Group(); root.name = 'scaffold';
    if (!hazardTex) hazardTex = canvasTexture(function (ctx, w, h) {
      ctx.fillStyle = hex(palette.yellow); ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = hex(palette.ink);
      for (var x = -h; x < w + h; x += 48) { ctx.beginPath(); ctx.moveTo(x, h); ctx.lineTo(x + 24, h); ctx.lineTo(x + 24 + h, 0); ctx.lineTo(x + h, 0); ctx.closePath(); ctx.fill(); }
    }, 256, 32);
    var steel = toonMaterial(palette.steelDark), ply = toonMaterial(0x3E6B4A), deck = toonMaterial(0x2C5238);
    var beam = new T.MeshToonMaterial({ map: hazardTex, gradientMap: getGradientMap() });
    [-0.72, 0.72].forEach(function (x) {
      box(0.09, 3.0, 0.09, steel, x, 1.5, 0.22, root);
      box(0.09, 3.0, 0.09, steel, x, 1.5, -0.22, root);
      box(0.24, 0.05, 0.62, steel, x, 0.025, 0, root).userData.noOutline = true; // foot plate
    });
    box(1.56, 0.28, 0.12, beam, 0, 1.24, 0.26, root);   // hazard beam, bottom edge at 1.1
    box(1.5, 1.5, 0.08, ply, 0, 2.13, 0.2, root);       // hoarding above it
    box(1.66, 0.12, 0.66, deck, 0, 2.94, 0, root);      // roof deck
    var sign = new T.Mesh(cachedGeo('scaffoldSign', function () { return new T.PlaneGeometry(1.05, 0.3); }),
      new T.MeshBasicMaterial({ map: textTexture('WATCH YOUR HEAD', hex(palette.ivory), hex(palette.ink), 384, 96) }));
    sign.position.set(0, 1.92, 0.25); sign.userData.noOutline = true; root.add(sign);
    addOutline(root, 0.015);
    root.userData.size = { w: 1.66, h: 3.0, d: 0.66 };
    return root;
  }

  var tokenFaceTex = {}, tokenGlowTex = null;
  /**
   * Clock token: a gold disc with a clock face and "+N" on both sides, plus a soft glow.
   * Origin at its centre. userData.animate(t) spins and bobs it.
   */
  function createTimeToken(seconds) {
    var label = '+' + (seconds || 2);
    var root = new T.Group(); root.name = 'timeToken';
    if (!tokenFaceTex[label]) tokenFaceTex[label] = canvasTexture(function (ctx, w, h) {
      var c = w / 2;
      ctx.fillStyle = '#FFF4CF'; ctx.beginPath(); ctx.arc(c, c, c - 2, 0, 7); ctx.fill();
      ctx.strokeStyle = '#16302E'; ctx.lineWidth = 7; ctx.beginPath(); ctx.arc(c, c, c * 0.84, 0, 7); ctx.stroke();
      ctx.lineCap = 'round'; ctx.lineWidth = 9;
      ctx.beginPath(); ctx.moveTo(c, c * 0.95); ctx.lineTo(c, c * 0.4); ctx.stroke();
      ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(c, c * 0.95); ctx.lineTo(c * 1.35, c * 0.95); ctx.stroke();
      ctx.fillStyle = hex(palette.orange); ctx.font = 'bold ' + Math.round(w * 0.26) + 'px ' + FONT;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(label, c, c * 1.42);
    }, 128, 128);
    if (!tokenGlowTex) tokenGlowTex = canvasTexture(function (ctx, w, h) {
      var g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      g.addColorStop(0, 'rgba(255,211,79,0.55)'); g.addColorStop(1, 'rgba(255,211,79,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    }, 64, 64);
    var glow = new T.Mesh(cachedGeo('tokenGlow', function () { return new T.PlaneGeometry(1.3, 1.3); }),
      new T.MeshBasicMaterial({ map: tokenGlowTex, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
    glow.userData.noOutline = true; root.add(glow);
    var spin = new T.Group(); root.add(spin);
    var rim = cyl(0.34, 0.34, 0.1, 20, toonMaterial(palette.yellow), 0, 0, 0, spin); rim.rotation.x = Math.PI / 2;
    var faceMat = new T.MeshBasicMaterial({ map: tokenFaceTex[label] });
    [1, -1].forEach(function (side) {
      var f = new T.Mesh(cachedGeo('tokenFace', function () { return new T.CircleGeometry(0.29, 24); }), faceMat);
      f.position.z = side * 0.052; if (side < 0) f.rotation.y = Math.PI; f.userData.noOutline = true; spin.add(f);
    });
    addOutline(spin, 0.012);
    root.userData.animate = function (t) { spin.rotation.y = Math.sin(t * 2.2) * 0.9; spin.position.y = Math.sin(t * 4) * 0.06; };
    return root;
  }

  global.LTArt = {
    version: '1.0.0',
    palette: palette,
    toonMaterial: toonMaterial,
    flatMaterial: flatMaterial,
    canvasTexture: canvasTexture,
    addOutline: addOutline,
    countTriangles: countTriangles,
    createContactShadow: createContactShadow,
    rng: rng,
    createRunner: createRunner,
    createBag: createBag,
    createCart: createCart,
    createSubwayCar: createSubwayCar,
    createCar: createCar,
    createTrashBags: createTrashBags,
    createStreet: createStreet,
    createStreetSide: createStreetSide,
    createStreetLight: createStreetLight,
    createStreetSign: createStreetSign,
    createSubwayEntrance: createSubwayEntrance,
    createBarricade: createBarricade,
    createScaffold: createScaffold,
    createTimeToken: createTimeToken,
    createBuilding: createBuilding,
    createSkylineRow: createSkylineRow,
    createGrandCentral: createGrandCentral
  };
})(typeof window !== 'undefined' ? window : this);
