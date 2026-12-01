// Heading-up minimap built from the supplied Subway Switchboard SVG. Reads run state only.
(function (root) {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const VIEW = 600, PAD = 70;
  const ANGLE = { N: 0, E: -90, S: 180, W: 90 };
  const el = (tag, attrs, parent) => {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  };

  root.createMinimap = function (container, g, goal) {
    const svg = el('svg', { viewBox: `0 0 ${VIEW} ${VIEW}`, class: 'minimap', role: 'img', 'aria-label': 'Route map' });
    container.appendChild(svg);

    const world = el('g', { class: 'mm-world' }, svg);
    const edgeLayer = el('g', {}, world);
    const exitLayer = el('g', {}, world);
    const trail = el('polyline', { class: 'mm-trail', fill: 'none' }, world);
    const nodeLayer = el('g', {}, world);
    const xLayer = el('g', {}, world);

    // Lines and stations drawn from the map JSON, in the style of the Subway Switchboard asset
    // (dark casing + coloured core, ringed station dots).
    const P = id => g.nodes.get(id);
    const PALETTE = ['#ff9577', '#ffe088', '#89d7f6', '#b9a6ff', '#8fdc9a'];
    const colourOf = grp => (g.lines && g.lines.get(grp)) || PALETTE[grp % PALETTE.length];
    const colourEdge = new Map(); // edge key -> coloured path
    for (const e of g.edges) {
      const A = P(e.a), B = P(e.b), d = `M${A.x} ${A.y} L${B.x} ${B.y}`;
      el('path', { d, fill: 'none', stroke: '#131a27', 'stroke-width': 8 }, edgeLayer);
      colourEdge.set(e.key, el('path', { d, fill: 'none', stroke: colourOf(e.group), 'stroke-width': 4, opacity: 0.85 }, edgeLayer));
    }
    for (const n of g.nodes.values()) {
      el('circle', { cx: n.x, cy: n.y, r: 15, fill: '#131a27' }, nodeLayer);
      el('circle', { cx: n.x, cy: n.y, r: 9, fill: colourOf(n.group) }, nodeLayer);
      el('circle', { cx: n.x, cy: n.y, r: 3, fill: '#131a27' }, nodeLayer);
    }

    // Goal mark: square ring around Grand Central (shape + colour + "GOAL" tag).
    const G = P(goal);
    el('rect', { x: G.x - 22, y: G.y - 22, width: 44, height: 44, class: 'mm-goal' }, nodeLayer);

    // Screen-space layers (upright): labels, marker, compass.
    const labelLayer = el('g', { class: 'mm-labels' }, svg);
    const labels = new Map();
    for (const n of g.nodes.values()) {
      const t = el('text', { 'text-anchor': 'middle', class: 'mm-label' }, labelLayer);
      t.textContent = n.label;
      labels.set(n.id, t);
    }
    const goalTag = el('text', { 'text-anchor': 'middle', class: 'mm-goal-tag' }, labelLayer);
    goalTag.textContent = 'GOAL';

    const LEAD_PX = 70, HEADING_VEC = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] };
    const leadIn = el('path', { class: 'mm-leadin', fill: 'none' }, world);
    world.insertBefore(leadIn, world.firstChild);
    const marker = el('g', { class: 'mm-marker' }, svg);
    el('circle', { r: 16, class: 'mm-ring' }, marker);
    el('path', { d: 'M0 -15 L11 11 L0 5 L-11 11 Z', class: 'mm-arrow' }, marker);

    const compass = el('g', { class: 'mm-compass', transform: `translate(${VIEW - 40} 40)` }, svg);
    el('circle', { r: 24, class: 'mm-compass-bg' }, compass);
    const needle = el('g', {}, compass);
    el('path', { d: 'M0 -18 L6 0 L-6 0 Z', class: 'mm-needle-n' }, needle);
    el('path', { d: 'M0 18 L6 0 L-6 0 Z', class: 'mm-needle-s' }, needle);
    const nLetter = el('text', { 'text-anchor': 'middle', 'dominant-baseline': 'central', class: 'mm-compass-n' }, compass);
    nLetter.textContent = 'N';

    // Zoom range: never wider than the whole network (either orientation); at most 1.5 view units
    // per map px, where the shortest street still leaves room for a label above and below.
    const xs = [...g.nodes.values()].map(n => n.x), ys = [...g.nodes.values()].map(n => n.y);
    const ext = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
    const S_ALL = (VIEW - 2 * PAD) / ext, S_MAX = 1.5;
    const GAP = 3; // label stroke (paint-order) reaches ~2.5 units past the text box

    // Real text boxes (width, extent around the baseline), measured once per label and weight.
    const sizes = new Map();
    function sizeOf(t, key) {
      if (!sizes.has(key)) {
        let b = null;
        try { b = t.getBBox(); } catch (e) { /* not laid out yet */ }
        if (!b || !b.width) return null;
        const y = Number(t.getAttribute('y')) || 0;
        sizes.set(key, { w: b.width, top: b.y - y, bottom: b.y + b.height - y });
      }
      return sizes.get(key);
    }

    let angle = null, scale = null, fx = 0, fy = 0, compact = false;
    const xKeys = new Set();

    function update(run, dt) {
      const target = ANGLE[run.heading];
      if (angle === null) angle = target;
      let d = ((target - angle) % 360 + 540) % 360 - 180;
      angle += d * (1 - Math.exp(-10 * (dt || 0)));
      if (Math.abs(d) < 0.05) angle = target;

      // Marker position in map space.
      const pr = LT.runProgress(run);
      const A = P(pr.from), B = pr.to ? P(pr.to) : A;
      let mx = A.x + (B.x - A.x) * pr.t, my = A.y + (B.y - A.y) * pr.t;
      // Run-in: the marker comes in along a lead-in street behind the start station.
      const hv = HEADING_VEC[run.heading];
      leadIn.style.display = pr.to ? 'none' : '';
      if (!pr.to) {
        leadIn.setAttribute('d', `M${A.x - hv[0] * LEAD_PX} ${A.y - hv[1] * LEAD_PX} L${A.x} ${A.y}`);
        mx -= hv[0] * LEAD_PX * (pr.lead || 0); my -= hv[1] * LEAD_PX * (pr.lead || 0);
      }

      // Fit the marker, the next crossing, its exits and the goal, easing between fits.
      const J = run.junction;
      const focus = [J.node, goal, ...J.exits.map(e => e.to)].map(P);
      const fxs = [mx, ...focus.map(p => p.x)], fys = [my, ...focus.map(p => p.y)];
      const x0 = Math.min(...fxs), x1 = Math.max(...fxs), y0 = Math.min(...fys), y1 = Math.max(...fys);
      const fit = Math.min(S_MAX, Math.max(S_ALL, (VIEW - 2 * PAD) / Math.max(x1 - x0, y1 - y0)));
      if (scale === null) { scale = fit; fx = (x0 + x1) / 2; fy = (y0 + y1) / 2; }
      const ease = 1 - Math.exp(-5 * (dt || 0));
      scale += (fit - scale) * ease; fx += ((x0 + x1) / 2 - fx) * ease; fy += ((y0 + y1) / 2 - fy) * ease;

      const rad = angle * Math.PI / 180, cos = Math.cos(rad), sin = Math.sin(rad);
      const rot = (x, y) => [VIEW / 2 + ((x - fx) * cos - (y - fy) * sin) * scale, VIEW / 2 + ((x - fx) * sin + (y - fy) * cos) * scale];
      world.setAttribute('transform', `translate(${VIEW / 2} ${VIEW / 2}) rotate(${angle}) scale(${scale}) translate(${-fx} ${-fy})`);
      const [sx, sy] = rot(mx, my);
      marker.setAttribute('transform', `translate(${sx} ${sy})`);
      needle.setAttribute('transform', `rotate(${angle})`);
      nLetter.setAttribute('transform', `translate(${30 * Math.sin(rad)} ${-30 * Math.cos(rad)})`);

      // Trail: visited nodes + marker.
      const pts = run.path.map(id => `${P(id).x},${P(id).y}`);
      if (pr.to) pts.push(`${mx},${my}`);
      trail.setAttribute('points', pts.join(' '));

      // Closures: X + dimmed edge (single source: run.closed).
      for (const key of run.closed) {
        if (xKeys.has(key)) continue;
        xKeys.add(key);
        const [a, b] = key.split('-').map(P);
        const mxp = (a.x + b.x) / 2, myp = (a.y + b.y) / 2;
        const xg = el('g', { class: 'mm-x', transform: `translate(${mxp} ${myp})` }, xLayer);
        el('path', { d: 'M-16 -16 L16 16 M16 -16 L-16 16' }, xg);
        if (colourEdge.has(key)) colourEdge.get(key).classList.add('mm-closed');
      }
      if (!run.closed.size && xKeys.size) { // reset
        xKeys.clear(); xLayer.replaceChildren();
        for (const p of colourEdge.values()) p.classList.remove('mm-closed');
      }

      // Immediate exits highlighted while their signs are up.
      exitLayer.replaceChildren();
      const exitIds = new Set();
      if (LT.signsUp(run)) {
        const N = P(J.node);
        for (const e of J.exits) {
          const T = P(e.to);
          exitIds.add(e.to);
          el('path', { d: `M${N.x} ${N.y} L${T.x} ${T.y}`, class: e.open ? 'mm-exit' : 'mm-exit-closed' }, exitLayer);
        }
      }

      // Upright labels in screen space, greedy collision-free placement; priority labels first.
      const cur = pr.to && pr.t > 0.5 ? pr.to : pr.from;
      const r = 15 * scale + 2; // station dot radius, plus a hair
      const [gx, gy] = rot(G.x, G.y);
      const boxes = [[sx - 18, sy - 18, sx + 18, sy + 18], [VIEW - 66, 14, VIEW - 14, 66]]; // marker, compass
      const tag = sizeOf(goalTag, 'GOAL'), tagY = gy - 22 * scale - GAP - (tag ? tag.bottom : 0);
      goalTag.setAttribute('x', gx.toFixed(1)); goalTag.setAttribute('y', tagY.toFixed(1));
      if (tag) boxes.push([gx - tag.w / 2 - GAP, tagY + tag.top - GAP, gx + tag.w / 2 + GAP, tagY + tag.bottom + GAP]);
      for (const n of g.nodes.values()) { const [x, y] = rot(n.x, n.y); boxes.push([x - r, y - r, x + r, y + r]); }
      const hitsAny = b => boxes.some(o => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]);
      const fits = b => b[0] >= 2 && b[2] <= VIEW - 2 && b[1] >= 2 && b[3] <= VIEW - 2;
      const prio = id => (id === cur ? 0 : id === goal ? 1 : exitIds.has(id) ? 2 : id === run.path[0] ? 3 : 4);
      const order = [...labels.keys()].sort((a, b) => prio(a) - prio(b));
      for (const id of order) {
        const t = labels.get(id), [x, y] = rot(P(id).x, P(id).y);
        t.classList.toggle('mm-current', id === cur);
        t.classList.toggle('mm-exit-label', exitIds.has(id));
        t.style.display = '';
        const s = sizeOf(t, id + (id === cur ? '+' : ''));
        if (!s) { t.style.display = 'none'; continue; }
        // candidates: below, above, right, left, then a line further below / above (anchor x, baseline y)
        const mid = y - (s.top + s.bottom) / 2, line = s.bottom - s.top + 2 * GAP;
        const below = y + r + GAP - s.top, above = y - r - GAP - s.bottom;
        const cands = [[x, below, 'middle'], [x, above, 'middle'], [x + r + GAP, mid, 'start'], [x - r - GAP, mid, 'end'],
                       [x, below + line, 'middle'], [x, above - line, 'middle']];
        const boxOf = ([ax, ay, an]) => {
          const l = an === 'middle' ? ax - s.w / 2 : an === 'start' ? ax : ax - s.w;
          return [l - GAP, ay + s.top - GAP, l + s.w + GAP, ay + s.bottom + GAP];
        };
        let pick = cands.find(c => { const b = boxOf(c); return fits(b) && !hitsAny(b); });
        // Current station, goal and exits always get a label; the rest only where one fits.
        const must = prio(id) < 3;
        const show = (!compact || must) && (pick || must);
        if (!pick) pick = cands.find(c => fits(boxOf(c))) || cands[0];
        t.style.display = show ? '' : 'none';
        if (show) {
          t.setAttribute('x', pick[0].toFixed(1)); t.setAttribute('y', pick[1].toFixed(1));
          t.setAttribute('text-anchor', pick[2]); boxes.push(boxOf(pick));
        }
      }
    }

    return {
      update,
      setCompact(v) { compact = !!v; },
      reset() { angle = null; scale = null; },
    };
  };
})(typeof window !== 'undefined' ? window : globalThis);
