/* A Neuron Is a Distinction — figure layer.
   Every image and activation comes from data/experiment.json, written by
   experiment/kaggle/real-run/train_ap10k.py. Nothing here invents an instance. */
(() => {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const SVGNS = 'http://www.w3.org/2000/svg';
  const JOB = {
    pose: { color: '#a95733', label: 'side' },
    category: { color: '#b58940', label: 'family' },
    mixed: { color: '#65558c', label: 'mixed' },
    unclear: { color: '#b3ae9f', label: 'unclear' },
  };
  const MODEL_TITLE = { narrow: 'Narrow', medium: 'Medium', wide: 'Wide' };
  const FAMILY_COLOR = { feline: '#a95733', canine: '#1f6468', equid: '#b58940', bovid: '#65558c' };

  let data = null;
  const state = {
    neuronMode: 'category',
    timeline: 0,
    scaleJob: 'all',
    atlasJob: 'all',
    atlasSelected: null,
  };

  const fmt = (n, d = 0) => Number(n).toLocaleString(undefined, {
    minimumFractionDigits: d, maximumFractionDigits: d,
  });
  const pct = (v) => `${(v * 100).toFixed(1)}%`;
  const signed = (v) => `${v >= 0 ? '+' : ''}${Number(v).toFixed(2)}`;
  const className = (cid) => data.classes[cid]?.name || `class ${cid}`;
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

  /* ------------------------------------------------------------------ boot */
  async function boot() {
    try {
      const res = await fetch('data/experiment.json', { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      data = await res.json();
    } catch (err) {
      console.error('Could not load the experiment bundle:', err);
      document.dispatchEvent(new CustomEvent('ap10k:error', { detail: { message: err.message } }));
      $$('[data-fill]').forEach((el) => { el.textContent = '—'; });
      $$('#roadmap-grid,#dataset-gallery,#neuron-figure-body,#heat-grid,#circuit-stage,#scale-grid,#atlas-detail')
        .forEach((el) => { if (el) el.innerHTML = '<p class="small-note">The experiment bundle has not been generated yet. Run <code>experiment/kaggle/real-run/train_ap10k.py</code>.</p>'; });
      return;
    }
    window.__ap10k = { data };
    document.dispatchEvent(new CustomEvent('ap10k:ready', { detail: window.__ap10k }));
    fillNumbers();
    renderRoadmap();
    renderDataset();
    renderNeuron();
    renderHeat();
    renderTimeline();
    renderScale();
    renderAtlas();
    wireToggles();
    wireLightbox();
    wireScrollUI();
    wireFootnotes();
    mountKnot();
    observeReveals();
  }

  /* ------------------------------------------------------------------ values */
  function fillNumbers() {
    const meta = data.meta;
    const hero = data.hero_unit;
    const values = {
      params: meta.params >= 1e6 ? `${(meta.params / 1e6).toFixed(2)}M` : meta.params >= 1000 ? `${Math.round(meta.params / 1000)}k` : fmt(meta.params),
      'params-long': fmt(meta.params),
      acc: pct(meta.acc),
      inspected: fmt(meta.test),
      'hero-id': String(hero.id),
      'hero-auc': hero.pose_auc.toFixed(2),
      'hero-cat-auc': hero.cat_auc.toFixed(2),
      'hero-pose': hero.pref,
    };
    $$('[data-fill]').forEach((el) => {
      const v = values[el.dataset.fill];
      if (v !== undefined) el.textContent = v;
    });
  }

  /* ------------------------------------------------------------------ tiles */
  function makeTile(item, opts = {}) {
    const info = data.images[item.img] || {};
    const cid = item.cls ?? info.cls;
    const act = item.act ?? info.act;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `tile${opts.large ? ' lg' : ''}`;
    btn.setAttribute('aria-label', `${className(cid)}${act != null ? `, activation ${signed(act)}` : ''}. Open instance.`);
    const img = document.createElement('img');
    img.src = item.img;
    img.alt = opts.alt || className(cid);
    img.loading = 'lazy';
    img.decoding = 'async';
    btn.appendChild(img);

    const meta = document.createElement('span');
    meta.className = 'tile-meta';
    meta.innerHTML = `<span>${className(cid)}</span><span>${act != null ? signed(act) : 'input'}</span>`;
    btn.appendChild(meta);

    if (opts.pole) {
      const mark = document.createElement('span');
      mark.className = 'pole-mark';
      mark.textContent = opts.pole;
      btn.appendChild(mark);
    }
    btn.addEventListener('pointermove', (e) => {
      const r = btn.getBoundingClientRect();
      btn.style.setProperty('--ox', `${((e.clientX - r.left) / r.width) * 100}%`);
      btn.style.setProperty('--oy', `${((e.clientY - r.top) / r.height) * 100}%`);
    });
    btn.addEventListener('click', () => openLightbox(item, opts.context || {}));
    return btn;
  }

  /* ------------------------------------------------------------------ roadmap */
  function renderRoadmap() {
    const root = $('#roadmap-grid');
    if (!root) return;
    const hero = data.hero_unit;
    const lastCp = data.tracked.checkpoints[data.tracked.checkpoints.length - 1];
    const cards = [
      {
        href: 'experiment.html', n: '01', title: 'The experiment',
        deck: 'Four animal families, two facing directions, real photographs.',
        imgs: data.dataset.filter((_, i) => i % 2 === 0).slice(0, 3).flatMap((g) => g.items.slice(0, 1)),
      },
      {
        href: 'neuron.html', n: '02', title: 'One neuron, four families',
        deck: `The unit that fires for every ${data.hero_unit.pref}-facing animal, whatever its family.`,
        imgs: hero.pos.slice(0, 3),
      },
      {
        href: 'circuit.html', n: '03', title: 'What reads it',
        deck: 'The unit\u2019s measured neighbours and downstream readers, as a stream.',
        imgs: hero.readers.slice(0, 3).map((r) => r.pos[0]).filter(Boolean),
      },
      {
        href: 'development.html', n: '04', title: 'How a feature grows',
        deck: 'Five checkpoints and three widths of the same developing distinction.',
        imgs: lastCp.pos.slice(0, 3),
      },
      {
        href: 'atlas.html', n: '05', title: 'The atlas',
        deck: 'Thirty-two units, arranged by what they separate.',
        imgs: data.units.medium.filter((u) => u.job === 'pose').slice(0, 3).map((u) => u.pos[0]),
      },
      {
        href: 'methods.html', n: '06', title: 'Scope and methods',
        deck: 'What this shows, what it does not, and how to reproduce it.',
        imgs: hero.pos.slice(0, 3),
      },
    ];
    root.innerHTML = '';
    cards.forEach((c) => {
      const a = document.createElement('a');
      a.className = 'rm-card';
      a.href = c.href;
      const art = document.createElement('span');
      art.className = 'rm-art';
      art.setAttribute('aria-hidden', 'true');
      c.imgs.forEach((it) => {
        if (!it) return;
        const img = document.createElement('img');
        img.src = it.img; img.alt = ''; img.loading = 'lazy';
        art.appendChild(img);
      });
      for (let i = c.imgs.length; i < 3; i += 1) {
        const d = document.createElement('span');
        d.className = `rm-dot ${i === 1 ? 'rust' : i === 2 ? 'gold' : ''}`;
        art.appendChild(d);
      }
      const copy = document.createElement('span');
      copy.className = 'rm-copy';
      copy.innerHTML = `<span class="rm-num">${c.n}</span><span class="rm-title">${c.title}</span><span class="rm-deck">${c.deck}</span>`;
      a.append(art, copy);
      root.appendChild(a);
    });
  }

  /* ------------------------------------------------------------------ dataset */
  function renderDataset() {
    const root = $('#dataset-gallery');
    if (!root) return;
    root.innerHTML = '';
    data.dataset.forEach((group) => {
      const col = document.createElement('div');
      col.className = 'ds-col';
      const head = document.createElement('div');
      head.className = 'ds-head';
      head.innerHTML = `<b>${cap(group.category)}</b><span class="pose ${group.pose}">${group.pose}</span>`;
      const grid = document.createElement('div');
      grid.className = 'ds-grid';
      group.items.forEach((it) => grid.appendChild(makeTile(it, { alt: `${group.pose}-facing ${group.category}, a real AP-10K photograph`, context: { dataset: true } })));
      col.append(head, grid);
      root.appendChild(col);
    });
  }

  /* ------------------------------------------------------------------ neuron */
  function renderNeuron() {
    const hero = data.hero_unit;
    const body = $('#neuron-figure-body');
    if (!body) return;
    body.innerHTML = '';

    const profile = document.createElement('div');
    profile.className = 'profile';
    const badge = document.createElement('div');
    badge.className = 'unit-badge';
    badge.innerHTML = `
      <span class="unit-glyph" aria-hidden="true"></span>
      <span><span class="ub-name">Unit ${hero.id}</span><span class="ub-sub">32-unit head · AP-10K</span></span>
      <span class="ub-side">${JOB[hero.job].label}</span>`;
    const barsTitle = document.createElement('p');
    barsTitle.className = 'profile-title';
    barsTitle.textContent = 'Mean held-out activation';
    const bars = document.createElement('div');
    bars.className = 'bars';

    const maxMean = Math.max(...hero.means, 1e-6);
    data.classes.forEach((cls, i) => {
      if (i % 2 === 0) {
        const group = document.createElement('div');
        group.className = 'bar-group';
        const name = document.createElement('div');
        name.className = 'bg-name';
        name.textContent = cap(cls.category);
        group.appendChild(name);
        bars.appendChild(group);
      }
      const row = document.createElement('div');
      row.className = 'bar-row';
      const isLeft = cls.pose === 'left';
      row.innerHTML = `
        <span class="bl">${isLeft ? 'L' : 'R'}</span>
        <span class="bar-track"><span class="bar-fill" style="width:${(hero.means[i] / maxMean) * 100}%;background:${isLeft ? 'var(--rust)' : 'var(--accent)'}"></span></span>
        <span class="bv">${hero.means[i].toFixed(2)}</span>`;
      bars.appendChild(row);
    });
    const legend = document.createElement('div');
    legend.className = 'legend';
    legend.style.marginTop = '10px';
    legend.innerHTML = '<span><i class="pos-dot"></i>left-facing</span><span><i class="neg-dot"></i>right-facing</span>';
    profile.append(badge, barsTitle, bars, legend);

    const poles = document.createElement('div');
    poles.className = 'poles';
    poles.id = 'neuron-poles';
    body.append(profile, poles);
    renderPoles();
    const counts = {};
    data.meta.hero_pos.forEach((it) => { counts[it.cls] = (counts[it.cls] || 0) + 1; });
    const top = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
    const note = $('#neuron-top-note');
    if (note && top) {
      note.textContent = top[1] >= 5
        ? `Unrestricted top eight: ${top[1]} of 8 are ${className(Number(top[0]))}. The cross-family claim rests on the per-family strip, not on top-k.`
        : `Unrestricted top eight span ${Object.keys(counts).length} classes; the per-family strip is the cleaner view of what transfers.`;
    }
  }

  function renderPoles() {
    const hero = data.hero_unit;
    const root = $('#neuron-poles');
    if (!root) return;
    root.innerHTML = '';
    const left = hero.pref === 'left';
    let posItems;
    let negItems;
    if (state.neuronMode === 'category') {
      posItems = [];
      negItems = [];
      for (let c = 0; c < 4; c += 1) {
        const posCls = c * 2 + (left ? 0 : 1);
        const negCls = c * 2 + (left ? 1 : 0);
        posItems.push(...data.meta.hero_per_class[posCls].slice(0, 2));
        negItems.push(...data.meta.hero_per_class[negCls].slice(0, 2));
      }
    } else {
      posItems = data.meta.hero_pos;
      negItems = data.meta.hero_neg;
    }
    root.append(
      makePole('Positive pole', left ? 'left' : 'right', posItems, '+', 'Fires hardest for'),
      makePole('Negative pole', left ? 'right' : 'left', negItems, '−', 'Suppresses'),
    );
  }

  function makePole(title, label, items, mark, sub) {
    const pole = document.createElement('div');
    pole.className = 'pole';
    const head = document.createElement('div');
    head.className = 'pole-head';
    head.innerHTML = `<b>${title}</b><span class="pole-label ${mark === '−' ? 'neg' : ''}">${label}</span><small>${sub} · held-out</small>`;
    const tiles = document.createElement('div');
    tiles.className = 'tiles four';
    const context = { unitId: data.hero_unit.id };
    items.slice(0, 8).forEach((it) => tiles.appendChild(makeTile(it, { pole: mark, context })));
    pole.append(head, tiles);
    return pole;
  }

  /* ------------------------------------------------------------------ heat */
  function renderHeat() {
    const root = $('#heat-grid');
    if (!root) return;
    root.innerHTML = '';
    data.heat.forEach((h) => {
      const cell = document.createElement('div');
      cell.className = 'heat-cell';
      cell.tabIndex = 0;
      cell.setAttribute('role', 'button');
      cell.setAttribute('aria-label', `${className(h.cls)}, activation ${signed(h.act)}. Open larger view.`);
      const img = document.createElement('img');
      img.src = h.img; img.alt = className(h.cls); img.loading = 'lazy';
      const overlay = document.createElement('div');
      overlay.className = 'heat-overlay';
      overlay.innerHTML = camSvg(h.cam);
      const read = document.createElement('span');
      read.className = 'heat-readout';
      read.textContent = `${className(h.cls)} · ${signed(h.act)}`;
      cell.append(img, overlay, read);
      cell.addEventListener('click', () => openLightbox({ img: h.img, cls: h.cls, act: h.act, cam: h.cam }, { unitId: data.hero_unit.id }));
      cell.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); cell.click(); }
      });
      cell.addEventListener('pointermove', (e) => {
        const cam = h.cam;
        const r = cell.getBoundingClientRect();
        const x = Math.min(11, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * 12)));
        const y = Math.min(11, Math.max(0, Math.floor(((e.clientY - r.top) / r.height) * 12)));
        read.textContent = `${cap(cam[y][x] > 0.66 ? 'strong' : cam[y][x] > 0.33 ? 'medium' : 'weak')} region · ${className(h.cls)} · ${signed(h.act)}`;
      });
      root.appendChild(cell);
    });
    $('#heat-toggle')?.addEventListener('click', (e) => {
      const on = $('#heat-figure').classList.toggle('show-heat');
      e.currentTarget.setAttribute('aria-pressed', String(on));
      e.currentTarget.textContent = on ? 'Hide heatmaps' : 'Show all heatmaps';
    });
  }

  function camSvg(cam) {
    if (!cam || !cam.length) return '';
    const n = cam.length;
    const stops = [[219, 233, 228], [240, 220, 142], [219, 138, 85], [158, 63, 53]];
    const cells = [];
    for (let y = 0; y < n; y += 1) {
      for (let x = 0; x < n; x += 1) {
        const v = Math.max(0, Math.min(1, cam[y][x]));
        const pos = v * (stops.length - 1);
        const i = Math.min(stops.length - 2, Math.floor(pos));
        const f = pos - i;
        const rgb = stops[i].map((s, k) => Math.round(s * (1 - f) + stops[i + 1][k] * f));
        const alpha = (0.08 + v * 0.82).toFixed(3);
        cells.push(`<rect x="${x}" y="${y}" width="1" height="1" fill="rgb(${rgb.join(',')})" fill-opacity="${alpha}"/>`);
      }
    }
    return `<svg class="cam-svg" viewBox="0 0 ${n} ${n}" preserveAspectRatio="none" aria-hidden="true">${cells.join('')}</svg>`;
  }

  /* ------------------------------------------------------------------ circuit */
  function renderCircuit() {
    const hero = data.hero_unit;
    const units = data.units.medium;
    const byId = new Map(units.map((u) => [u.id, u]));
    const root = $('#circuit');
    if (!root) return;
    root.innerHTML = '';

    const left = document.createElement('div');
    left.className = 'circuit-col left';
    left.innerHTML = '<p class="circuit-col-title">Co-activated neighbours</p>';
    const leftList = document.createElement('div');
    leftList.className = 'reader-list';
    hero.neighbours.slice(0, 5).forEach((nb) => {
      const u = byId.get(nb.id);
      if (!u) return;
      const btn = readerRow(u.pos[0]?.img, `unit ${u.id}`, `r ${signed(nb.r)}`, nb.r);
      bindHoverCard(btn, () => ({
        title: `Unit ${u.id}`,
        sub: `r ${signed(nb.r)}`,
        imgs: u.pos.slice(0, 4).map((i) => i.img),
        footL: `side ${u.pose_auc.toFixed(2)} · family ${u.cat_auc.toFixed(2)}`,
        footR: u.job,
      }));
      leftList.appendChild(btn);
    });
    left.appendChild(leftList);

    const arrowL = document.createElement('span');
    arrowL.className = 'circuit-arrow';
    arrowL.textContent = '→';
    arrowL.setAttribute('aria-hidden', 'true');

    const center = document.createElement('div');
    center.className = 'hero-node';
    center.innerHTML = `
      <div class="hn-ring"><img src="${hero.pos[0]?.img || ''}" alt="The featured unit's strongest input"></div>
      <div class="hn-name">unit ${hero.id}</div>
      <div class="hn-id">${JOB[hero.job].label} · ${hero.pref}</div>
      <span class="hn-tag">the feature</span>`;

    const arrowR = document.createElement('span');
    arrowR.className = 'circuit-arrow';
    arrowR.textContent = '→';
    arrowR.setAttribute('aria-hidden', 'true');

    const right = document.createElement('div');
    right.className = 'circuit-col right';
    right.innerHTML = '<p class="circuit-col-title">Downstream readers</p>';
    const rightList = document.createElement('div');
    rightList.className = 'reader-list';
    hero.readers.forEach((r) => {
      const btn = readerRow(r.pos[0]?.img, `reader ${r.id}`, `w ${r.w.toFixed(2)}`, r.w);
      bindHoverCard(btn, () => ({
        title: `Reader ${r.id}`,
        sub: `w ${r.w.toFixed(2)} from unit ${hero.id}`,
        imgs: r.pos.map((i) => i.img),
        footL: 'strongest inputs',
        footR: 'reader unit',
      }));
      rightList.appendChild(btn);
    });
    right.appendChild(rightList);
    root.append(left, arrowL, center, arrowR, right);
  }

  /* ------------------------------------------------------------------ stream */
  function renderStream() {
    const svg = $('#stream-svg');
    if (!svg) return;
    const hero = data.hero_unit;
    const units = new Map(data.units.medium.map((u) => [u.id, u]));
    const prefOffset = hero.pref === 'left' ? 0 : 1;
    const inputs = [];
    for (let f = 0; f < 4; f += 1) {
      const posId = f * 2 + prefOffset;
      const negId = f * 2 + (1 - prefOffset);
      const pos = hero.per_class[posId]?.[0];
      const neg = hero.per_class[negId]?.[0];
      if (pos) inputs.push({ ...pos, cls: posId, pole: 'positive' });
      if (neg) inputs.push({ ...neg, cls: negId, pole: 'negative' });
    }
    const readers = hero.readers.slice(0, 4).filter((r) => r.pos?.[0]);
    const neighbours = hero.neighbours.slice(0, 5)
      .map((n) => ({ ...n, unit: units.get(n.id) }))
      .filter((n) => n.unit?.pos?.[0]);
    const W = 1120, H = 560;
    svg.innerHTML = '';
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-labelledby', 'stream-svg-title stream-svg-desc');

    const add = (tag, attrs = {}, parent = svg) => {
      const el = document.createElementNS(SVGNS, tag);
      Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
      parent.appendChild(el);
      return el;
    };
    const label = (x, y, value, cls = 'stream-label', parent = svg) => {
      const t = add('text', { x, y, class: cls }, parent);
      t.textContent = value;
      return t;
    };
    const svgTitle = add('title', { id: 'stream-svg-title' });
    svgTitle.textContent = 'Measured input, neighbour and reader connections around the featured unit';
    const svgDesc = add('desc', { id: 'stream-svg-desc' });
    svgDesc.textContent = 'Eight held-out photographs on the left connect to unit 14 in the centre; five correlated neighbouring units sit around it; four downstream readers sit on the right. Line width is measured strength. The full values are listed in the table below.';
    const defs = add('defs');

    add('rect', { x: 22, y: 42, width: 224, height: 494, rx: 12, class: 'stream-band' });
    add('rect', { x: 342, y: 42, width: 448, height: 494, rx: 12, class: 'stream-band stream-band-mid' });
    add('rect', { x: 824, y: 42, width: 274, height: 494, rx: 12, class: 'stream-band' });
    label(42, 28, 'HELD-OUT INPUTS');
    label(362, 28, 'THE MEASURED FEATURE');
    label(844, 28, 'DOWNSTREAM READERS');
    label(42, 56, 'one example from every family × direction', 'stream-sub');
    label(362, 56, 'unit 14 and its co-activated neighbours', 'stream-sub');
    label(844, 56, 'largest positive weights from it', 'stream-sub');

    const maxAct = Math.max(...inputs.map((i) => Math.abs(i.act)), 1);
    const inputX = 42, inputW = 56, inputTop = 78, inputStep = 56;
    const cx = 566, cy = 280, cr = 50;
    const inputYs = [];

    // Input paths: one held-out activation per edge.
    inputs.forEach((input, i) => {
      const iy = inputTop + i * inputStep;
      const y = iy + inputW / 2;
      inputYs.push(y);
      const strength = Math.min(1, Math.abs(input.act) / maxAct);
      const cls = data.classes[input.cls];
      const edge = add('path', {
        d: `M ${inputX + inputW + 132} ${y} C 330 ${y}, 430 ${cy}, ${cx - cr} ${cy}`,
        class: 'stream-edge',
        stroke: FAMILY_COLOR[cls.category] || '#596c67',
        'stroke-width': (0.9 + strength * 4).toFixed(2),
        'stroke-opacity': (0.24 + strength * 0.68).toFixed(2),
        'data-stream-edge': `input-${i}`,
      });
      if (input.pole === 'negative') edge.setAttribute('stroke-dasharray', '4 5');
      const g = add('g', { class: 'stream-node stream-node-input', tabindex: 0, role: 'button' });
      g.setAttribute('aria-label', `${className(input.cls)}, held-out activation ${signed(input.act)}, ${input.pole} pole`);
      add('rect', { x: inputX, y: iy, width: inputW, height: inputW, rx: 5, class: 'stream-thumb-frame' }, g);
      add('image', {
        href: input.img, x: inputX + 2, y: iy + 2, width: inputW - 4, height: inputW - 4,
        preserveAspectRatio: 'xMidYMid slice', class: 'stream-thumb',
      }, g);
      label(inputX + inputW + 12, iy + 19, className(input.cls), 'stream-label', g);
      label(inputX + inputW + 12, iy + 34, `${input.pole === 'positive' ? 'activates' : 'suppresses'} ${signed(input.act)}`, 'stream-label stream-label-small', g);
      bindStreamNode(g, `input-${i}`, `${className(input.cls)} · ${input.pole} pole · held-out activation ${signed(input.act)}`, input, hero.id);
    });

    // Neighbour spokes: measured held-out activation correlation.
    const neighbourPositions = [
      [424, 130], [544, 92], [700, 130], [424, 426], [700, 426],
    ];
    neighbours.forEach((n, i) => {
      const [x, y] = neighbourPositions[i];
      const edge = add('path', {
        d: `M ${cx} ${cy} Q ${(cx + x) / 2} ${(cy + y) / 2 - 24} ${x} ${y}`,
        class: 'stream-edge stream-edge-neighbour',
        stroke: '#8a9a92',
        'stroke-width': (0.8 + Math.abs(n.r) * 2.1).toFixed(2),
        'stroke-opacity': (0.25 + Math.abs(n.r) * 0.36).toFixed(2),
        'data-stream-edge': `neighbour-${n.id}`,
      });
      edge.setAttribute('stroke-dasharray', '2 5');
      const g = add('g', { class: 'stream-node stream-node-neighbour', tabindex: 0, role: 'button' });
      g.setAttribute('aria-label', `Unit ${n.id}, neighbour of the featured unit, correlation ${n.r.toFixed(2)}`);
      add('circle', { cx: x, cy: y, r: 17, class: 'stream-node-bg' }, g);
      add('circle', { cx: x, cy: y, r: 4, fill: JOB[n.unit.job].color, class: 'stream-dot' }, g);
      label(x, y + 28, `u${n.id} · r ${n.r.toFixed(2)}`, 'stream-label stream-label-small', g);
      bindStreamNode(g, `neighbour-${n.id}`, `Unit ${n.id} · ${JOB[n.unit.job].label} · held-out correlation ${n.r.toFixed(2)}`, n.unit.pos[0], hero.id);
    });

    // Reader paths: positive weights from the featured unit to reader units.
    const readerX = 864, readerW = 58, readerTop = 86, readerStep = 110;
    readers.forEach((r, i) => {
      const ry = readerTop + i * readerStep;
      const y = ry + readerW / 2;
      const maxW = Math.max(...readers.map((x) => x.w), 1e-6);
      add('path', {
        d: `M ${cx + cr} ${cy} C 720 ${cy}, 780 ${y}, ${readerX - 16} ${y}`,
        class: 'stream-edge stream-edge-reader',
        stroke: '#1f6468',
        'stroke-width': (1.2 + (r.w / maxW) * 5.5).toFixed(2),
        'stroke-opacity': (0.34 + (r.w / maxW) * 0.52).toFixed(2),
        'data-stream-edge': `reader-${r.id}`,
      });
      const g = add('g', { class: 'stream-node stream-node-reader', tabindex: 0, role: 'button' });
      const cls = data.classes[r.pos[0].cls];
      g.setAttribute('aria-label', `Reader ${r.id}, weight ${r.w.toFixed(3)}, strongest input ${className(r.pos[0].cls)}`);
      const readerClip = add('clipPath', { id: `stream-reader-clip-${i}` }, defs);
      add('circle', { cx: readerX + readerW / 2, cy: y, r: readerW / 2 }, readerClip);
      add('circle', { cx: readerX + readerW / 2, cy: y, r: readerW / 2, class: 'stream-node-bg' }, g);
      add('image', {
        href: r.pos[0].img, x: readerX, y: y - readerW / 2, width: readerW, height: readerW,
        preserveAspectRatio: 'xMidYMid slice', class: 'stream-thumb',
        'clip-path': `url(#stream-reader-clip-${i})`,
      }, g);
      add('circle', { cx: readerX + readerW / 2, cy: y, r: readerW / 2, class: 'stream-frame' }, g);
      label(readerX + readerW + 12, y - 3, `reader ${r.id} · w ${r.w.toFixed(3)}`, 'stream-label', g);
      label(readerX + readerW + 12, y + 12, `${className(r.pos[0].cls)} · ${signed(r.pos[0].act)}`, 'stream-label stream-label-small', g);
      bindStreamNode(g, `reader-${r.id}`, `Reader ${r.id} · weight ${r.w.toFixed(3)} · strongest input ${className(r.pos[0].cls)} ${signed(r.pos[0].act)}`, r.pos[0], hero.id);
    });

    // The featured unit itself, with a real strongest input.
    const unitG = add('g', { class: 'stream-node stream-node-unit', tabindex: 0, role: 'button' });
    unitG.setAttribute('aria-label', `Featured unit ${hero.id}, side AUC ${hero.pose_auc.toFixed(3)}, family AUC ${hero.cat_auc.toFixed(2)}, prefers ${hero.pref}`);
    add('circle', { cx, cy, r: cr, class: 'stream-unit-ring' }, unitG);
    const unitClip = add('clipPath', { id: 'stream-unit-clip' }, defs);
    add('circle', { cx, cy, r: cr - 4 }, unitClip);
    add('image', {
      href: hero.pos[0]?.img || '', x: cx - cr + 4, y: cy - cr + 4, width: cr * 2 - 8, height: cr * 2 - 8,
      preserveAspectRatio: 'xMidYMid slice', class: 'stream-thumb', 'clip-path': 'url(#stream-unit-clip)',
    }, unitG);
    add('circle', { cx, cy, r: cr, class: 'stream-unit-frame' }, unitG);
    label(cx, cy + cr + 22, `unit ${hero.id}`, 'stream-unit-label', unitG);
    label(cx, cy + cr + 38, `side ${hero.pose_auc.toFixed(2)} · family ${hero.cat_auc.toFixed(2)}`, 'stream-label stream-label-small', unitG);
    bindStreamNode(unitG, '', `Unit ${hero.id} · side AUC ${hero.pose_auc.toFixed(3)} · family AUC ${hero.cat_auc.toFixed(2)} · prefers ${hero.pref}`, hero.pos[0], hero.id);

    label(438, 526, '← preferred direction', 'stream-legend-label');
    label(700, 526, 'suppressed direction →', 'stream-legend-label');

    if ($('#stream-table')) {
      const row = (a, b, c, d) => `<tr><td>${a}</td><td>${b}</td><td>${c}</td><td>${d}</td></tr>`;
      $('#stream-table').innerHTML = `
        <table>
          <caption>Measured values behind the stream figure</caption>
          <thead><tr><th>Source</th><th>Target</th><th>Measure</th><th>Value</th></tr></thead>
          <tbody>
            ${inputs.map((i) => row(className(i.cls), `unit ${hero.id}`, 'held-out activation', signed(i.act))).join('')}
            ${neighbours.map((n) => row(`unit ${n.id}`, `unit ${hero.id}`, 'activation correlation', n.r.toFixed(2))).join('')}
            ${readers.map((r) => row(`unit ${hero.id}`, `reader ${r.id}`, 'positive reader weight', r.w.toFixed(3))).join('')}
          </tbody>
        </table>`;
    }
  }

  function bindStreamNode(group, key, text, item, unitId) {
    const svg = group.ownerSVGElement;
    const readout = $('#stream-readout');
    const edges = svg ? [...svg.querySelectorAll('.stream-edge')] : [];
    const focus = () => {
      if (readout) readout.textContent = text;
      if (svg) svg.classList.add('is-focusing');
      edges.forEach((edge) => edge.classList.toggle('is-active', edge.dataset.streamEdge === key));
    };
    const clear = () => {
      if (svg) svg.classList.remove('is-focusing');
      edges.forEach((edge) => edge.classList.remove('is-active'));
    };
    group.addEventListener('pointerenter', focus);
    group.addEventListener('focus', focus);
    group.addEventListener('pointerleave', clear);
    group.addEventListener('blur', clear);
    group.addEventListener('click', () => openLightbox(item, { unitId }));
    group.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openLightbox(item, { unitId }); }
    });
  }

  function readerRow(src, name, sub, weight) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'reader';
    btn.innerHTML = `<img src="${src || ''}" alt="" loading="lazy"><span class="reader-main"><span><span class="r-name">${name}</span><span class="r-sub">${sub}</span></span></span>`;
    const bar = document.createElement('span');
    bar.className = 'r-w';
    bar.textContent = weight.toFixed(2);
    btn.querySelector('.reader-main').appendChild(bar);
    return btn;
  }

  /* ------------------------------------------------------------------ timeline */
  function renderTimeline() {
    const root = $('#timeline-tabs');
    if (!root) return;
    const cps = data.tracked.checkpoints;
    root.innerHTML = '';
    cps.forEach((cp, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'tl-tab';
      b.setAttribute('aria-pressed', String(i === state.timeline));
      b.textContent = `epoch ${cp.epoch}`;
      b.addEventListener('click', () => { state.timeline = i; renderTimeline(); });
      root.appendChild(b);
    });
    const cp = cps[state.timeline];
    const tiles = $('#timeline-tiles');
    tiles.innerHTML = '';
    cp.pos.slice(0, 6).forEach((it) => tiles.appendChild(makeTile(it, { context: { unitId: cp.unit } })));
    $('#tl-epoch').textContent = cp.epoch;
    $('#tl-acc').textContent = pct(cp.acc);
    $('#tl-corr').textContent = cp.corr.toFixed(2);
    drawTimelineChart();
  }

  function drawTimelineChart() {
    const svg = $('#tl-chart');
    const cps = data.tracked.checkpoints;
    svg.innerHTML = '';
    const W = 220, H = 150, L = 26, R = 8, T = 12, B = 26;
    const x = (i) => L + (i / Math.max(1, cps.length - 1)) * (W - L - R);
    const y = (v) => T + (1 - Math.max(0, Math.min(1, v))) * (H - T - B);
    [0.25, 0.5, 0.75, 1].forEach((v) => {
      const line = document.createElementNS(SVGNS, 'line');
      line.setAttribute('x1', L); line.setAttribute('x2', W - R);
      line.setAttribute('y1', y(v)); line.setAttribute('y2', y(v));
      line.setAttribute('class', 'grid-line');
      svg.appendChild(line);
      const t = document.createElementNS(SVGNS, 'text');
      t.setAttribute('x', L - 5); t.setAttribute('y', y(v) + 3);
      t.setAttribute('text-anchor', 'end');
      t.setAttribute('class', 'axis');
      t.textContent = `${Math.round(v * 100)}`;
      svg.appendChild(t);
    });
    const makePath = (key, cls) => {
      const p = document.createElementNS(SVGNS, 'path');
      p.setAttribute('d', cps.map((cp, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(cp[key]).toFixed(1)}`).join(' '));
      p.setAttribute('class', cls);
      if (key === 'corr') p.setAttribute('stroke-dasharray', '3 3');
      svg.appendChild(p);
    };
    makePath('acc', 'acc-line');
    const corrPath = document.createElementNS(SVGNS, 'path');
    corrPath.setAttribute('d', cps.map((cp, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(cp.corr).toFixed(1)}`).join(' '));
    corrPath.setAttribute('fill', 'none');
    corrPath.setAttribute('stroke', 'var(--rust)');
    corrPath.setAttribute('stroke-width', '1.2');
    corrPath.setAttribute('stroke-dasharray', '3 3');
    svg.appendChild(corrPath);
    cps.forEach((cp, i) => {
      const c = document.createElementNS(SVGNS, 'circle');
      c.setAttribute('cx', x(i)); c.setAttribute('cy', y(cp.acc));
      c.setAttribute('r', 2.6); c.setAttribute('class', 'acc-dot');
      c.dataset.active = String(i === state.timeline);
      c.style.cursor = 'pointer';
      c.addEventListener('click', () => { state.timeline = i; renderTimeline(); });
      svg.appendChild(c);
      const t = document.createElementNS(SVGNS, 'text');
      t.setAttribute('x', x(i)); t.setAttribute('y', H - 10);
      t.setAttribute('text-anchor', 'middle');
      t.setAttribute('class', 'axis');
      t.textContent = cp.epoch;
      svg.appendChild(t);
    });
    const lab = document.createElementNS(SVGNS, 'text');
    lab.setAttribute('x', L); lab.setAttribute('y', 8);
    lab.setAttribute('class', 'axis');
    lab.textContent = 'accuracy';
    svg.appendChild(lab);
    const lab2 = document.createElementNS(SVGNS, 'text');
    lab2.setAttribute('x', L + 44); lab2.setAttribute('y', 8);
    lab2.setAttribute('class', 'axis');
    lab2.setAttribute('fill', 'var(--rust)');
    lab2.textContent = 'r to final';
    svg.appendChild(lab2);
  }

  /* ------------------------------------------------------------------ scale */
  function renderScale() {
    const root = $('#scale-grid');
    if (!root) return;
    root.innerHTML = '';
    Object.entries(data.units).forEach(([key, units]) => {
      const meta = data.scale[key];
      const panel = document.createElement('div');
      panel.className = 'model-panel';
      const counts = meta.counts;
      panel.innerHTML = `
        <div><h4>${MODEL_TITLE[key]}</h4>
        <p class="mp-sub">${fmt(meta.params)} params · ${meta.n_units} units<br>${pct(meta.acc)} held-out accuracy</p></div>
        <div class="mp-counts">
          ${['pose', 'category', 'mixed', 'unclear'].map((j) => `<span class="chip" style="border-color:${JOB[j].color}33;color:${JOB[j].color}">${counts[j]} ${JOB[j].label}</span>`).join('')}
        </div>`;
      const svg = document.createElementNS(SVGNS, 'svg');
      svg.setAttribute('class', 'mp-svg');
      svg.setAttribute('viewBox', '0 0 240 190');
      panel.appendChild(svg);
      root.appendChild(panel);

      const L = 28, R = 10, T = 12, B = 30, W = 240, H = 190;
      const x = (v) => L + Math.max(0, Math.min(1, (v - 0.5) / 0.5)) * (W - L - R);
      const y = (v) => T + (1 - Math.max(0, Math.min(1, (v - 0.5) / 0.5))) * (H - T - B);
      const line = (d, cls) => {
        const el = document.createElementNS(SVGNS, 'line');
        Object.entries(d).forEach(([k, v]) => el.setAttribute(k, v));
        el.setAttribute('class', cls || 'axis-line');
        svg.appendChild(el);
      };
      line({ x1: L, x2: W - R, y1: y(0.5), y2: y(0.5) });
      line({ x1: L, x2: L, y1: T, y2: H - B });
      line({ x1: x(0.8), x2: x(0.8), y1: T, y2: H - B, stroke: '#e4dfd2', 'stroke-dasharray': '2 3' });
      line({ x1: L, x2: W - R, y1: y(0.8), y2: y(0.8), stroke: '#e4dfd2', 'stroke-dasharray': '2 3' });
      const txt = (tx, ty, content, anchor = 'middle') => {
        const t = document.createElementNS(SVGNS, 'text');
        t.setAttribute('x', tx); t.setAttribute('y', ty);
        t.setAttribute('text-anchor', anchor);
        t.setAttribute('class', 'axis-label');
        t.textContent = content;
        svg.appendChild(t);
      };
      txt(50, 185, '0.5');
      txt(140, 185, '0.75');
      txt(218, 185, '1');
      txt(W / 2, 181, 'side AUC');
      txt(10, 20, '1', 'start');
      txt(10, 100, '.75', 'start');
      txt(10, 168, '.5', 'start');
      units.forEach((u) => {
        const c = document.createElementNS(SVGNS, 'circle');
        c.setAttribute('cx', x(u.pose_auc));
        c.setAttribute('cy', y(u.cat_auc));
        c.setAttribute('r', state.scaleJob === 'all' || state.scaleJob === u.job ? 4 : 3);
        c.setAttribute('fill', JOB[u.job].color);
        c.setAttribute('fill-opacity', state.scaleJob === 'all' || state.scaleJob === u.job ? 0.86 : 0.13);
        c.setAttribute('class', 'dot');
        c.setAttribute('tabindex', '0');
        c.setAttribute('role', 'button');
        c.setAttribute('aria-label', `Unit ${u.id}, ${JOB[u.job].label}, side AUC ${u.pose_auc}, family AUC ${u.cat_auc}`);
        bindHoverCard(c, () => ({
          title: `Unit ${u.id} · ${JOB[u.job].label}`,
          sub: `${MODEL_TITLE[key].toLowerCase()} model`,
          imgs: u.pos.slice(0, 4).map((i) => i.img),
          footL: `side ${u.pose_auc.toFixed(2)} · family ${u.cat_auc.toFixed(2)}`,
          footR: `pref ${u.pref}`,
        }));
        c.addEventListener('click', () => openLightbox(u.pos[0], { unitId: u.id }));
        c.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openLightbox(u.pos[0], { unitId: u.id }); }
        });
        svg.appendChild(c);
      });
    });
    const counts = Object.entries(data.scale).map(([k, m]) => `${MODEL_TITLE[k].toLowerCase()} ${m.counts.pose}/${m.n_units}`).join(', ');
    const note = $('#scale-note');
    if (note) note.textContent = `Side units by model: ${counts}. A unit is counted by the fixed rubric; the mixed and unclear buckets are where the families and the facing direction overlap.`;
    $$('#scale-filters .filter-chip').forEach((b) => {
      b.onclick = () => {
        state.scaleJob = b.dataset.job;
        $$('#scale-filters .filter-chip').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
        renderScale();
      };
    });
  }

  /* ------------------------------------------------------------------ atlas */
  function projectUnits(units) {
    const dims = 8;
    const mean = new Array(dims).fill(0);
    units.forEach((u) => u.means.forEach((v, i) => { mean[i] += v / units.length; }));
    const X = units.map((u) => u.means.map((v, i) => v - mean[i]));
    const cov = Array.from({ length: dims }, () => new Array(dims).fill(0));
    X.forEach((row) => {
      for (let i = 0; i < dims; i += 1) for (let j = 0; j < dims; j += 1) cov[i][j] += row[i] * row[j] / X.length;
    });
    const mul = (m, v) => m.map((row) => row.reduce((s, x, i) => s + x * v[i], 0));
    const normalize = (v) => {
      const n = Math.hypot(...v) || 1;
      return v.map((x) => x / n);
    };
    const power = (m, seed) => {
      let v = normalize(seed);
      for (let k = 0; k < 60; k += 1) v = normalize(mul(m, v));
      return v;
    };
    const v1 = power(cov, Array.from({ length: dims }, (_, i) => Math.sin(i * 2.3) + 0.4));
    const lambda1 = v1.reduce((s, x, i) => s + x * mul(cov, v1)[i], 0);
    const cov2 = cov.map((row, i) => row.map((x, j) => x - lambda1 * v1[i] * v1[j]));
    const v2raw = power(cov2, Array.from({ length: dims }, (_, i) => Math.cos(i * 1.7) + 0.3));
    const v2 = normalize(v2raw.map((x, i) => x - v1[i] * v1.reduce((s, y, j) => s + y * v2raw[j], 0)));
    const pts = X.map((row) => ({
      x: row.reduce((s, x, i) => s + x * v1[i], 0),
      y: row.reduce((s, x, i) => s + x * v2[i], 0),
    }));
    const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
    const minx = Math.min(...xs), maxx = Math.max(...xs), miny = Math.min(...ys), maxy = Math.max(...ys);
    return pts.map((p, i) => ({
      id: units[i].id,
      x: ((p.x - minx) / (maxx - minx || 1)),
      y: ((p.y - miny) / (maxy - miny || 1)),
    }));
  }

  function renderAtlas() {
    const units = data.units.medium;
    const svg = $('#atlas-svg');
    if (!svg) return;
    svg.innerHTML = '';
    svg.setAttribute('viewBox', '0 0 640 480');
    const pts = projectUnits(units);
    const byId = new Map(units.map((u) => [u.id, u]));
    const pos = new Map(pts.map((p) => [p.id, p]));
    const W = 640, H = 480, padX = 62, padY = 48;
    const px = (p) => padX + p.x * (W - padX * 2);
    const py = (p) => padY + (1 - p.y) * (H - padY * 2);

    const mm = (tag, attrs, parent = svg) => {
      const el = document.createElementNS(SVGNS, tag);
      Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
      parent.appendChild(el);
      return el;
    };
    mm('text', { x: W - 18, y: H - 14, class: 'u-label', 'text-anchor': 'end' }).textContent = 'PC 1 →';
    mm('text', { x: 16, y: 22, class: 'u-label' }).textContent = 'PC 2 ↑';

    // faint cluster halos
    const poseUnits = units.filter((u) => u.job === 'pose');
    if (poseUnits.length) {
      const xs = poseUnits.map((u) => px(pos.get(u.id)));
      const ys = poseUnits.map((u) => py(pos.get(u.id)));
      mm('ellipse', {
        cx: (Math.min(...xs) + Math.max(...xs)) / 2,
        cy: (Math.min(...ys) + Math.max(...ys)) / 2,
        rx: Math.max(44, (Math.max(...xs) - Math.min(...xs)) / 2 + 24),
        ry: Math.max(34, (Math.max(...ys) - Math.min(...ys)) / 2 + 22),
        class: 'u-halo', stroke: '#d8c2b2',
      });
    }

    const visible = (u) => state.atlasJob === 'all' || state.atlasJob === u.job;
    units.forEach((u) => {
      const p = pos.get(u.id);
      const g = mm('g', { class: 'atlas-unit', tabindex: 0, role: 'button' });
      g.setAttribute('aria-label', `Unit ${u.id}, ${JOB[u.job].label}, side AUC ${u.pose_auc}, family AUC ${u.cat_auc}`);
      const cx = px(p), cy = py(p);
      if (u.id === data.hero_unit.id) {
        mm('circle', { cx, cy, r: 13, fill: 'none', stroke: JOB[u.job].color, 'stroke-opacity': .45 }, g);
      }
      const dot = mm('circle', {
        cx, cy, r: u.id === data.hero_unit.id ? 6.2 : 4.6,
        fill: JOB[u.job].color, 'fill-opacity': visible(u) ? .9 : .12,
        stroke: visible(u) ? '#fffdf8' : 'transparent', 'stroke-width': 1.4,
        class: 'u-dot', tabindex: -1,
      }, g);
      if (u.id === data.hero_unit.id || u.pose_auc >= 0.97) {
        const label = mm('text', {
          x: cx + 9, y: cy + 3, class: 'u-label',
          'fill-opacity': visible(u) ? 1 : .15,
        }, g);
        label.textContent = u.id;
      }
      const select = () => {
        state.atlasSelected = u.id;
        renderAtlas();
      };
      g.addEventListener('click', select);
      g.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(); }
      });
      bindHoverCard(g, () => ({
        title: `Unit ${u.id} · ${JOB[u.job].label}`,
        sub: `pref ${u.pref}`,
        imgs: u.pos.slice(0, 4).map((i) => i.img),
        footL: `side ${u.pose_auc.toFixed(2)} · family ${u.cat_auc.toFixed(2)}`,
        footR: `${u.readers.length} readers`,
      }));
      dot.style.pointerEvents = 'none';
      void byId;
    });

    $('#atlas-count').textContent = `${units.length} units · ${units.filter((u) => u.job === 'pose').length} side`;
    $$('#atlas-filters .filter-chip').forEach((b) => {
      b.setAttribute('aria-pressed', String(b.dataset.job === state.atlasJob));
      b.onclick = () => {
        state.atlasJob = b.dataset.job;
        renderAtlas();
      };
    });
    if (!state.atlasSelected) state.atlasSelected = data.hero_unit.id;
    renderAtlasDetail();
  }

  function renderAtlasDetail() {
    const root = $('#atlas-detail');
    if (!root) return;
    const u = data.units.medium.find((x) => x.id === state.atlasSelected);
    if (!u) return;
    const prefCls = u.pref === 'left' ? 0 : 1;
    const posTiles = u.per_class.flatMap((group, c) => (c % 2 === prefCls ? group.slice(0, 1) : []));
    const negTiles = u.per_class.flatMap((group, c) => (c % 2 !== prefCls ? group.slice(0, 1) : []));
    root.innerHTML = `
      <div class="ad-head"><span class="ad-id">Unit ${u.id}</span><span class="ad-job ${u.job}">${JOB[u.job].label}</span></div>
      <p class="ad-sub">side AUC ${u.pose_auc.toFixed(2)} · family AUC ${u.cat_auc.toFixed(2)}<br>pref ${u.pref} · mean ${u.mean.toFixed(2)} · max ${u.max.toFixed(2)}</p>
      <div class="ad-bars">${miniBars(u)}</div>
      <div class="tiles four" id="atlas-pos" aria-label="Strongest positive inputs"></div>
      <p class="ad-sub" style="margin-top:8px">suppresses</p>
      <div class="tiles four" id="atlas-neg"></div>
      <button class="ad-link" type="button" id="atlas-all">Open strongest example</button>`;
    const posRoot = $('#atlas-pos', root);
    const negRoot = $('#atlas-neg', root);
    posTiles.slice(0, 4).forEach((it) => posRoot.appendChild(makeTile(it, { pole: '+' })));
    negTiles.slice(0, 4).forEach((it) => negRoot.appendChild(makeTile(it, { pole: '−' })));
    $('#atlas-all', root).addEventListener('click', () => openLightbox(u.pos[0], { unitId: u.id }));
  }

  function miniBars(u) {
    const max = Math.max(...u.means, 1e-6);
    return u.means.map((v, i) => `
      <div class="bar-row" title="${className(i)}: ${v.toFixed(2)}">
        <span class="bl">${cap(data.classes[i].category).slice(0, 3)}${i % 2 ? 'R' : 'L'}</span>
        <span class="bar-track"><span class="bar-fill" style="width:${(v / max) * 100}%;background:${i % 2 ? 'var(--accent)' : 'var(--rust)'}"></span></span>
        <span class="bv">${v.toFixed(1)}</span>
      </div>`).join('');
  }

  /* ------------------------------------------------------------------ hovercard */
  const card = $('#hovercard');
  let cardOwner = null;

  function bindHoverCard(el, content) {
    const show = (e) => {
      const c = content();
      if (!c) return;
      cardOwner = el;
      card.innerHTML = `
        <div class="hc-top"><span class="hc-title">${c.title}</span><span class="hc-sub">${c.sub || ''}</span></div>
        <div class="hc-imgs">${(c.imgs || []).slice(0, 4).map((src) => `<img src="${src}" alt="" loading="lazy">`).join('')}</div>
        <div class="hc-foot"><span>${c.footL || ''}</span><span>${c.footR || ''}</span></div>`;
      card.classList.add('on');
      card.setAttribute('aria-hidden', 'false');
      placeCard(e);
    };
    const hide = () => {
      if (cardOwner !== el) return;
      cardOwner = null;
      card.classList.remove('on');
      card.setAttribute('aria-hidden', 'true');
    };
    el.addEventListener('pointerenter', show);
    el.addEventListener('pointermove', placeCard);
    el.addEventListener('pointerleave', hide);
    el.addEventListener('focus', (e) => {
      const r = el.getBoundingClientRect();
      show({ clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 });
    });
    el.addEventListener('blur', hide);
  }

  function placeCard(e) {
    if (!card.classList.contains('on') || !e) return;
    const pad = 14;
    const w = card.offsetWidth || 274;
    const h = card.offsetHeight || 150;
    let x = (e.clientX ?? 0) + pad;
    let y = (e.clientY ?? 0) + pad;
    if (x + w > innerWidth - 8) x = e.clientX - w - pad;
    if (y + h > innerHeight - 8) y = e.clientY - h - pad;
    card.style.left = `${Math.max(8, x)}px`;
    card.style.top = `${Math.max(8, y)}px`;
  }
  addEventListener('scroll', () => {
    card.classList.remove('on');
    cardOwner = null;
  }, { passive: true });

  /* ------------------------------------------------------------------ lightbox */
  const dialog = $('#lightbox');
  let currentHeat = null;

  function wireLightbox() {
    if (!dialog) return;
    $('#lb-close').addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', (e) => {
      if (e.target === dialog) dialog.close();
    });
    $('#lb-heat-toggle').addEventListener('click', () => {
      const on = dialog.classList.toggle('show-heat');
      $('#lb-heat-toggle').setAttribute('aria-pressed', String(on));
      $('#lb-heat-toggle').textContent = on ? 'Hide attribution' : 'Show attribution';
      $('#lb-heat').style.display = on ? 'block' : 'none';
    });
  }

  function openLightbox(item, ctx = {}) {
    if (!item) return;
    const info = data.images[item.img] || {};
    const cid = item.cls ?? info.cls;
    const cls = data.classes[cid];
    const act = item.act ?? info.act;
    $('#lb-img').src = item.img;
    $('#lb-img').alt = `${cls.name}, a held-out input`;
    $('#lb-title').textContent = cap(cls.name);
    $('#lb-sub').textContent = ctx.dataset
      ? 'dataset example · not scored'
      : `featured unit ${ctx.unitId ?? data.hero_unit.id} · held-out instance`;
    $('#lb-act').textContent = act != null ? signed(act) : '—';
    $('#lb-class').textContent = cls.name;
    $('#lb-pose').textContent = cls.pose;
    $('#lb-cat').textContent = cls.category;
    currentHeat = item.cam || info.cam || null;
    const heat = $('#lb-heat');
    const toggle = $('#lb-heat-toggle');
    heat.style.display = 'none';
    heat.innerHTML = currentHeat ? camSvg(currentHeat) : '';
    dialog.classList.remove('show-heat');
    toggle.setAttribute('aria-pressed', 'false');
    toggle.textContent = 'Show attribution';
    toggle.hidden = !currentHeat;
    dialog.showModal();
  }

  /* ------------------------------------------------------------------ toggles */
  function wireToggles() {
    $$('#neuron-mode button').forEach((b) => {
      b.addEventListener('click', () => {
        state.neuronMode = b.dataset.mode;
        $$('#neuron-mode button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
        renderPoles();
      });
    });
  }

  /* ------------------------------------------------------------------ footnotes */
  function wireFootnotes() {
    $$('.fn > button').forEach((b) => {
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        const fn = b.parentElement;
        const open = fn.classList.toggle('open');
        b.setAttribute('aria-expanded', String(open));
      });
    });
    document.addEventListener('click', (e) => {
      if (!e.target.closest('.fn')) $$('.fn.open').forEach((f) => {
        f.classList.remove('open');
        f.querySelector('button')?.setAttribute('aria-expanded', 'false');
      });
    });
  }

  /* ------------------------------------------------------------------ scroll ui */
  function wireScrollUI() {
    const bar = $('#progress-bar');
    if (!bar) return;
    let raf = 0;
    const update = () => {
      const max = document.documentElement.scrollHeight - innerHeight;
      bar.style.width = `${max > 0 ? Math.min(100, (scrollY / max) * 100) : 0}%`;
      raf = 0;
    };
    addEventListener('scroll', () => {
      if (!raf) raf = requestAnimationFrame(update);
    }, { passive: true });
    update();

    const links = $$('.rail a');
    const ids = links.map((a) => a.getAttribute('href').slice(1));
    const obs = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const id = entry.target.id;
        links.forEach((a) => a.classList.toggle('active', a.getAttribute('href') === `#${id}`));
        void ids;
      });
    }, { rootMargin: '-25% 0px -65% 0px' });
    ids.forEach((id) => {
      const el = document.getElementById(id);
      if (el) obs.observe(el);
    });
  }

  function observeReveals() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // Bleed figures already use transform: translateX(-50%) to centre themselves;
    // a reveal transform would overwrite it and push them off the page.
    const els = $$('figure:not(.bleed), .scope, .methods, .roadmap-grid');
    els.forEach((el) => el.classList.add('reveal'));
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.04 });
    els.forEach((el) => io.observe(el));
  }

  /* ------------------------------------------------------------------ hero canvas */
  function mountKnot() {
    const canvas = $('#knot-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const stateUI = $('#knot-state');
    const pauseBtn = $('#knot-pause');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let paused = reduced;
    let width = 0, height = 0, dpr = 1;
    const N = 300;
    const palette = ['#a95733', '#1f6468', '#b58940', '#65558c'];
    const clusterFor = (i) => Math.floor(i / (N / 4));
    const rand = (seed) => {
      const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
      return x - Math.floor(x);
    };

    const knot = [];
    for (let i = 0; i < N; i += 1) {
      const t = (i / N) * Math.PI * 2;
      knot.push({
        x: Math.sin(t) + 2 * Math.sin(2 * t),
        y: Math.cos(t) - 2 * Math.cos(2 * t),
        z: Math.sin(3 * t),
      });
    }
    const xs = knot.map((p) => p.x), ys = knot.map((p) => p.y);
    const minx = Math.min(...xs), maxx = Math.max(...xs), miny = Math.min(...ys), maxy = Math.max(...ys);
    const knotN = knot.map((p) => ({
      x: (p.x - minx) / (maxx - minx),
      y: (p.y - miny) / (maxy - miny),
      z: (p.z + 1) / 2,
    }));

    const clusterCenters = [[0.27, 0.29], [0.74, 0.3], [0.27, 0.72], [0.73, 0.7]];
    const field = [];
    for (let i = 0; i < N; i += 1) {
      const c = clusterFor(i);
      const k = i % (N / 4);
      const ring = Math.floor(Math.sqrt(k) * 1.9);
      const angle = k * 2.399963 + c * 0.7;
      const rad = 0.018 + Math.sqrt(k / (N / 4)) * 0.12;
      field.push({
        x: clusterCenters[c][0] + Math.cos(angle) * rad * (0.72 + 0.28 * rand(i)),
        y: clusterCenters[c][1] + Math.sin(angle) * rad * (0.72 + 0.28 * rand(i + 9)),
        c,
        ring,
      });
    }

    function resize() {
      const r = canvas.getBoundingClientRect();
      dpr = Math.min(2, devicePixelRatio || 1);
      width = r.width; height = r.height;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw(reduced ? 1 : phase());
    }

    let start = performance.now();
    function phase() {
      const cycle = 16000;
      const t = ((performance.now() - start) % cycle) / cycle;
      // 0-0.22 knot, 0.22-0.38 morph, 0.38-0.68 field, 0.68-0.84 morph back
      let s = 0;
      if (t < 0.22) s = 0;
      else if (t < 0.38) s = (t - 0.22) / 0.16;
      else if (t < 0.68) s = 1;
      else if (t < 0.84) s = 1 - (t - 0.68) / 0.16;
      else s = 0;
      return s * s * (3 - 2 * s);
    }

    function toXY(p) {
      const padX = width * 0.1;
      const padY = height * 0.11;
      return {
        x: padX + p.x * (width - padX * 2),
        y: padY + p.y * (height - padY * 2),
      };
    }

    function draw(sRaw) {
      if (!width) return;
      const s = Math.max(0, Math.min(1, sRaw));
      ctx.clearRect(0, 0, width, height);
      // paper grid
      ctx.save();
      ctx.strokeStyle = `rgba(27,35,35,${0.035 + s * 0.035})`;
      ctx.lineWidth = 1;
      for (let x = 0; x < width; x += 34) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke();
      }
      for (let y = 0; y < height; y += 34) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(width, y); ctx.stroke();
      }
      ctx.restore();

      const pts = knotN.map((k, i) => {
        const f = field[i];
        return {
          x: k.x * (1 - s) + f.x * s,
          y: k.y * (1 - s) + f.y * s,
          z: k.z,
          c: f.c,
        };
      });

      // field: sparse constellation + one faint ring per cluster
      if (s > 0.05) {
        ctx.save();
        clusterCenters.forEach((c) => {
          ctx.beginPath();
          ctx.arc(c[0] * width, c[1] * height, width * 0.115, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(89,108,103,${0.075 * s})`;
          ctx.lineWidth = 1;
          ctx.stroke();
        });
        ctx.lineWidth = 0.75;
        for (let i = 0; i < N; i += 1) {
          const a = pts[i];
          let best = -1;
          let bestD = Infinity;
          for (let j = 0; j < N; j += 1) {
            if (j === i || field[j].c !== a.c) continue;
            const d = Math.hypot(a.x - pts[j].x, a.y - pts[j].y);
            if (d < bestD) { bestD = d; best = j; }
          }
          if (best < 0 || bestD > 0.05) continue;
          if (i > best) continue;
          const pa = toXY(a), pb = toXY(pts[best]);
          ctx.strokeStyle = `rgba(89,108,103,${(1 - bestD / 0.05) * 0.11 * s})`;
          ctx.beginPath(); ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y); ctx.stroke();
        }
        ctx.restore();
      }

      // knot ribbon
      if (s < 0.98) {
        ctx.save();
        ctx.lineCap = 'round';
        for (let pass = 0; pass < 2; pass += 1) {
          ctx.beginPath();
          for (let i = 0; i < N; i += 1) {
            const p = toXY(pts[i]);
            if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
          }
          ctx.closePath();
          ctx.strokeStyle = pass === 0
            ? `rgba(31,100,104,${0.26 * (1 - s)})`
            : `rgba(27,35,35,${0.12 * (1 - s)})`;
          ctx.lineWidth = pass === 0 ? 9 : 1.4;
          ctx.stroke();
        }
        ctx.restore();
      }

      // dots
      pts.forEach((p, i) => {
        const q = toXY(p);
        const isField = s > 0.5;
        const r = (1.4 + p.z * 1.1) * (0.85 + s * 0.55);
        ctx.beginPath();
        ctx.arc(q.x, q.y, r, 0, Math.PI * 2);
        const col = palette[p.c];
        ctx.fillStyle = isField ? hexA(col, 0.78) : hexA(col, 0.38);
        ctx.fill();
        if (i % 17 === 0 && s < 0.4) {
          ctx.beginPath();
          ctx.arc(q.x, q.y, 5.5, 0, Math.PI * 2);
          ctx.strokeStyle = hexA(col, 0.22 * (1 - s));
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      });

      // Noun labels belong to the knot; the resolved field is the distinction.
      if (s < 0.32) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - s / 0.32);
        ctx.fillStyle = 'rgba(51,64,63,.5)';
        ctx.font = `500 ${Math.max(8, width * 0.011)}px ui-monospace, monospace`;
        ctx.textAlign = 'center';
        ['CAT', 'CAR', 'TENT', 'BOAT'].forEach((lab, i) => {
          const c = clusterCenters[i];
          ctx.fillText(lab, c[0] * width, c[1] * height + height * 0.115);
        });
        ctx.restore();
      }
    }

    function hexA(hex, a) {
      const n = parseInt(hex.slice(1), 16);
      return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
    }

    function loop() {
      if (!paused) {
        draw(phase());
        const s = phase();
        stateUI.textContent = s > 0.55 ? 'A field of distinctions, arranged by what they separate' : 'A knot, before you know what to look for';
      }
      requestAnimationFrame(loop);
    }

    new ResizeObserver(resize).observe(canvas);
    resize();
    if (!reduced) loop();
    else {
      draw(1);
      stateUI.textContent = 'A field of distinctions, arranged by what they separate';
    }
    pauseBtn.addEventListener('click', () => {
      paused = !paused;
      pauseBtn.setAttribute('aria-pressed', String(paused));
      pauseBtn.textContent = paused ? 'Play' : 'Pause';
      start = performance.now() - 6000;
    });
  }

  boot();
})();
