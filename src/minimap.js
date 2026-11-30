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

    // Fixed scale: the graph's larger extent must fit either orientation.
    const xs = [...g.nodes.values()].map(n => n.x), ys = [...g.nodes.values()].map(n => n.y);
    const ext = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
    const S = (VIEW - 2 * PAD) / ext;

    let angle = null, compact = false;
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
      const mx = A.x + (B.x - A.x) * pr.t, my = A.y + (B.y - A.y) * pr.t;

      // Fit: rotate all nodes about the marker, centre their bounding box.
      const rad = angle * Math.PI / 180, cos = Math.cos(rad), sin = Math.sin(rad);
      const rot = (x, y) => [((x - mx) * cos - (y - my) * sin) * S, ((x - mx) * sin + (y - my) * cos) * S];
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const n of g.nodes.values()) {
        const [x, y] = rot(n.x, n.y);
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      }
      const cx = VIEW / 2 - (x0 + x1) / 2, cy = VIEW / 2 - (y0 + y1) / 2;
      world.setAttribute('transform', `translate(${cx} ${cy}) rotate(${angle}) scale(${S}) translate(${-mx} ${-my})`);
      marker.setAttribute('transform', `translate(${cx} ${cy})`);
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
      const J = run.junction;
      exitLayer.replaceChildren();
      const exitIds = new Set();
      if (J && run.status === 'running' && run.dist >= J.signsFrom) {
        const N = P(J.node);
        for (const e of J.exits) {
          const T = P(e.to);
          exitIds.add(e.to);
          el('path', { d: `M${N.x} ${N.y} L${T.x} ${T.y}`, class: e.open ? 'mm-exit' : 'mm-exit-closed' }, exitLayer);
        }
      }

      // Upright labels in screen space, greedy collision-free placement; priority labels first.
      const cur = pr.to && pr.t > 0.5 ? pr.to : pr.from;
      const [gx, gy] = rot(G.x, G.y);
      goalTag.setAttribute('x', (cx + gx).toFixed(1)); goalTag.setAttribute('y', (cy + gy - 30).toFixed(1));
      const boxes = [[cx + gx - 26, cy + gy - 46, cx + gx + 26, cy + gy - 26]]; // GOAL tag
      for (const n of g.nodes.values()) { const [x, y] = rot(n.x, n.y); boxes.push([cx + x - 14, cy + y - 14, cx + x + 14, cy + y + 14]); }
      const hitsAny = b => boxes.some(o => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]);
      const prio = id => (id === cur ? 0 : id === goal ? 1 : exitIds.has(id) ? 2 : id === run.path[0] ? 3 : 4);
      const order = [...labels.keys()].sort((a, b) => prio(a) - prio(b));
      for (const id of order) {
        const t = labels.get(id), n = P(id), [x0, y0] = rot(n.x, n.y), x = cx + x0, y = cy + y0;
        const big = id === cur;
        const w = n.label.length * (big ? 14.5 : 13) + 6, h = big ? 26 : 23;
        // candidates: below, above, right, left (anchor x, baseline y)
        const cands = [[x, y + 20 + h * 0.8, 'middle'], [x, y - 18, 'middle'], [x + 20, y + 8, 'start'], [x - 20, y + 8, 'end'],
                       [x, y + 44 + h * 0.8, 'middle'], [x, y - 42, 'middle']];
        const boxOf = ([ax, ay, an]) => {
          const l = an === 'middle' ? ax - w / 2 : an === 'start' ? ax : ax - w;
          return [l, ay - h * 0.8, l + w, ay + h * 0.2];
        };
        const fits = b => b[0] >= 2 && b[2] <= VIEW - 2 && b[1] >= 2 && b[3] <= VIEW - 2;
        let pick = cands.find(c => { const b = boxOf(c); return fits(b) && !hitsAny(b); });
        const must = prio(id) < 4;
        const show = (!compact || must) && (pick || must);
        if (!pick) pick = cands[0];
        t.style.display = show ? '' : 'none';
        if (show) {
          t.setAttribute('x', pick[0].toFixed(1)); t.setAttribute('y', pick[1].toFixed(1));
          t.setAttribute('text-anchor', pick[2]); boxes.push(boxOf(pick));
        }
        t.classList.toggle('mm-current', id === cur);
        t.classList.toggle('mm-exit-label', exitIds.has(id));
      }
    }

    return {
      update,
      setCompact(v) { compact = !!v; },
      reset() { angle = null; },
    };
  };
})(typeof window !== 'undefined' ? window : globalThis);
