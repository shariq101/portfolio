/* The measured circuit microscope.
   Every photograph and number below comes from data/experiment.json. */
(() => {
  'use strict';

  const NS = 'http://www.w3.org/2000/svg';
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const FAMILY_COLOR = {
    feline: '#e1815d',
    canine: '#67d3c2',
    equid: '#e5b66a',
    bovid: '#a99ce8',
  };
  const JOB_COLOR = {
    pose: '#e1815d',
    category: '#e5b66a',
    mixed: '#a99ce8',
    unclear: '#829a92',
  };
  const JOB_LABEL = { pose: 'side', category: 'family', mixed: 'mixed', unclear: 'unclear' };
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const VIEW = { w: 1280, h: 800, cx: 520, cy: 414, fr: 70, ring: 236 };
  const INPUT = { x: 42, y: 112, w: 188, h: 64, step: 74 };
  const READER = { x: 884, y: 150, dx: 94, dy: 66, size: 42 };

  let booted = false;
  let data = null;

  const fmt = (n, d = 0) => Number(n).toLocaleString(undefined, {
    minimumFractionDigits: d, maximumFractionDigits: d,
  });
  const signed = (v) => `${v >= 0 ? '+' : ''}${Number(v).toFixed(3)}`;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const className = (cid) => data.classes[cid]?.name || `class ${cid}`;

  function boot(payload) {
    if (booted) return;
    const candidate = payload?.data || window.__ap10k?.data;
    if (!candidate) return;
    booted = true;
    data = candidate;
    init();
  }

  if (window.__ap10k?.data) boot(window.__ap10k);
  else document.addEventListener('ap10k:ready', (e) => boot(e.detail), { once: true });

  document.addEventListener('ap10k:error', () => {
    const empty = $('#lab-stage-empty');
    if (empty) empty.textContent = 'The experiment bundle could not be loaded.';
  });

  function init() {
    const stage = $('#circuit-stage');
    const svg = $('#circuit-svg');
    const telemetry = $('#lab-telemetry');
    const classRail = $('#lab-classes');
    const tableRoot = $('#circuit-table');
    const playBtn = $('#lab-play');
    const copyBtn = $('#lab-copy-link');
    const copyState = $('#lab-copy-state');
    const meshBtn = $('#lab-mesh');
    const downloadBtn = $('#circuit-download');
    const dialog = $('#lightbox');
    if (!stage || !svg || !telemetry || !classRail || !tableRoot) return;

    const units = [...data.units.medium].sort((a, b) => a.id - b.id);
    const byId = new Map(units.map((u) => [u.id, u]));
    const readerMap = new Map();

    units.forEach((u) => {
      u.readers.forEach((r) => {
        if (!readerMap.has(r.id)) {
          readerMap.set(r.id, {
            id: r.id,
            img: r.pos[0]?.img,
            cls: r.pos[0]?.cls,
            incoming: [],
          });
        }
        readerMap.get(r.id).incoming.push({ unitId: u.id, w: r.w });
      });
    });
    const readers = [...readerMap.values()].sort((a, b) => a.id - b.id);
    const readerById = new Map(readers.map((r) => [r.id, r]));

    const urlState = readUrlState();
    let focusId = urlState.unit ?? (byId.has(data.hero) ? data.hero : units[0].id);
    let classIndex = urlState.classIndex ?? 0;
    let selectedReader = urlState.reader ?? null;
    let showMesh = urlState.mesh ?? true;
    let playing = !reduced && !urlState.hasState;
    let timer = 0;
    let copyReset = 0;
    let card;
    let defs;
    let scene;

    const countNeighbours = units.reduce((n, u) => n + u.neighbours.length, 0);
    const countReaders = units.reduce((n, u) => n + u.readers.length, 0);
    $('#lab-unit-count').textContent = String(units.length);
    $('#lab-neighbour-count').textContent = String(countNeighbours);
    $('#lab-reader-count').textContent = String(countReaders);
    $('#lab-test-count').textContent = fmt(data.meta.test);
    $('#circuit-download').textContent = `Download all ${countNeighbours + countReaders} measured edges (.csv)`;

    classRail.innerHTML = '';
    data.classes.forEach((c, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'lab-class';
      b.dataset.classId = String(i);
      b.style.setProperty('--class-color', FAMILY_COLOR[c.category] || '#67d3c2');
      b.innerHTML = `<i aria-hidden="true"></i><span>${c.name}</span><b>—</b>`;
      b.setAttribute('aria-label', `Play ${c.name}`);
      b.addEventListener('click', () => { setClass(i, { push: true }); if (playing) schedule(); });
      classRail.appendChild(b);
    });

    buildTelemetryEvents();
    playBtn.addEventListener('click', () => setPlaying(!playing));
    if (copyBtn) copyBtn.addEventListener('click', copyViewLink);
    if (dialog) {
      const syncDialogState = () => {
        if (dialog.open) return;
        if (!new URLSearchParams(location.search).has('lightbox')) return;
        syncUrl({ push: true });
      };
      dialog.addEventListener('close', syncDialogState);
      new MutationObserver(syncDialogState).observe(dialog, { attributes: true, attributeFilter: ['open'] });
    }
    meshBtn.addEventListener('click', () => {
      showMesh = !showMesh;
      meshBtn.setAttribute('aria-pressed', String(showMesh));
      svg.classList.toggle('is-mesh-off', !showMesh);
      syncUrl({ push: true });
    });
    window.addEventListener('popstate', applyHistoryState);
    downloadBtn.addEventListener('click', downloadEdges);

    function currentUnit() { return byId.get(focusId); }

    function readUrlState() {
      const params = new URLSearchParams(location.search);
      const integer = (key) => {
        const raw = params.get(key);
        if (raw === null || raw.trim() === '') return null;
        const value = Number(raw);
        return Number.isInteger(value) ? value : null;
      };
      const unit = integer('unit');
      const klass = integer('class');
      const reader = integer('reader');
      const mesh = params.get('mesh');
      const lightbox = params.get('lightbox');
      const validUnit = unit !== null && byId.has(unit) ? unit : null;
      const validClass = klass !== null && klass >= 1 && klass <= data.classes.length ? klass - 1 : null;
      const validReader = reader !== null && readerById.has(reader) ? reader : null;
      const validMesh = mesh === '1' ? true : mesh === '0' ? false : null;
      const validLightbox = lightbox === '1' ? true : lightbox === '0' ? false : null;
      return {
        unit: validUnit,
        classIndex: validClass,
        reader: validReader,
        mesh: validMesh,
        lightbox: validLightbox,
        hasState: validUnit !== null || validClass !== null || validReader !== null || validMesh !== null || validLightbox !== null,
      };
    }

    function syncUrl({ push = false } = {}) {
      const url = new URL(location.href);
      url.searchParams.set('unit', String(focusId));
      url.searchParams.set('class', String(classIndex + 1));
      url.searchParams.set('mesh', showMesh ? '1' : '0');
      if (selectedReader === null) url.searchParams.delete('reader');
      else url.searchParams.set('reader', String(selectedReader));
      if (dialog?.open) url.searchParams.set('lightbox', '1');
      else url.searchParams.delete('lightbox');
      if (url.href === location.href) return;
      if (push) history.pushState(null, '', url.href);
      else history.replaceState(null, '', url.href);
    }

    function applyHistoryState() {
      const next = readUrlState();
      focusId = next.unit ?? (byId.has(data.hero) ? data.hero : units[0].id);
      classIndex = next.classIndex ?? 0;
      selectedReader = next.reader ?? null;
      showMesh = next.mesh ?? true;
      const wantsLightbox = next.lightbox === true;
      if (!wantsLightbox && dialog?.open) dialog.close();
      render();
      setPlaying(false, false);
      if (wantsLightbox) {
        const spec = activeSpec(currentUnit());
        if (spec) inspect(spec, focusId, { push: false });
        else if (dialog?.open) dialog.close();
      }
    }

    function copyViewLink() {
      if (!copyBtn) return;
      syncUrl();
      const link = location.href;
      const finish = (copied) => {
        clearTimeout(copyReset);
        copyBtn.classList.toggle('is-copied', copied);
        copyBtn.textContent = copied ? 'Copied' : 'Copy link';
        if (copyState) copyState.textContent = copied ? 'Link copied' : 'Copy failed';
        copyReset = setTimeout(() => {
          copyBtn.classList.remove('is-copied');
          copyBtn.textContent = 'Copy link';
          if (copyState) copyState.textContent = '';
        }, 2200);
      };
      const fallback = () => {
        const helper = document.createElement('textarea');
        helper.value = link;
        helper.setAttribute('readonly', '');
        helper.style.position = 'fixed';
        helper.style.top = '-1000px';
        helper.style.opacity = '0';
        document.body.appendChild(helper);
        helper.select();
        let copied = false;
        try { copied = document.execCommand('copy'); } catch { /* clipboard access was refused */ }
        helper.remove();
        finish(copied);
      };
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(link).then(() => finish(true), fallback);
      } else {
        fallback();
      }
    }

    function activeSpec(unit = currentUnit()) {
      const item = unit.per_class[classIndex]?.[0];
      return item || unit.pos[0] || null;
    }

    function makePositions(unit) {
      const positions = new Map();
      positions.set(unit.id, { x: VIEW.cx, y: VIEW.cy, focus: true });
      const others = units.filter((u) => u.id !== unit.id);
      others.forEach((u, i) => {
        const angle = -Math.PI / 2 + (i / others.length) * Math.PI * 2;
        positions.set(u.id, {
          x: VIEW.cx + Math.cos(angle) * VIEW.ring,
          y: VIEW.cy + Math.sin(angle) * VIEW.ring,
        });
      });
      return positions;
    }

    function unitReaderPath(from, to) {
      const midX = (from.x + to.x) / 2;
      const midY = (from.y + to.y) / 2;
      const bend = from.focus ? -16 : 10;
      return `M ${from.x} ${from.y} C ${midX} ${midY + bend}, ${midX + 18} ${to.y}, ${to.x - 20} ${to.y}`;
    }

    function inputPath(from, to) {
      const sx = from.x + from.w;
      const sy = from.y + INPUT.h / 2;
      return `M ${sx} ${sy} C ${sx + 48} ${sy}, ${to.x - 150} ${to.y}, ${to.x - 84} ${to.y}`;
    }

    function unitUnitPath(a, b) {
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const midX = (a.x + b.x) / 2 - dy * 0.04;
      const midY = (a.y + b.y) / 2 + dx * 0.04;
      return `M ${a.x} ${a.y} Q ${midX} ${midY} ${b.x} ${b.y}`;
    }

    function add(tag, attrs = {}, parent = scene) {
      const el = document.createElementNS(NS, tag);
      Object.entries(attrs).forEach(([k, v]) => {
        if (v !== null && v !== undefined) el.setAttribute(k, String(v));
      });
      parent.appendChild(el);
      return el;
    }

    function text(value, attrs = {}, parent = scene) {
      const el = add('text', attrs, parent);
      el.textContent = value;
      return el;
    }

    function makeClip(id, x, y, r, round = false) {
      const clip = add('clipPath', { id }, defs);
      if (round) add('circle', { cx: x, cy: y, r }, clip);
      else add('rect', { x, y, width: r * 2, height: r * 2, rx: 3 }, clip);
      return `url(#${id})`;
    }

    function nodeLabel(g, value, attrs = {}) {
      return text(value, { class: 'lab-node-label', ...attrs }, g);
    }

    function render() {
      const focus = currentUnit();
      const positions = makePositions(focus);
      svg.innerHTML = '';
      svg.setAttribute('viewBox', `0 0 ${VIEW.w} ${VIEW.h}`);
      svg.setAttribute('aria-labelledby', 'circuit-svg-title circuit-svg-desc');
      svg.classList.toggle('is-mesh-off', !showMesh);
      meshBtn.setAttribute('aria-pressed', String(showMesh));

      const title = add('title', { id: 'circuit-svg-title' }, svg);
      title.textContent = `Measured circuit around unit ${focus.id}`;
      const desc = add('desc', { id: 'circuit-svg-desc' }, svg);
      desc.textContent = `A live map of ${units.length} units and ${readers.length} readers. The focused unit is unit ${focus.id}; its five strongest measured neighbours are highlighted, along with its four strongest positive readers. All other exported edges remain visible as a faint mesh.`;

      scene = add('g', { class: 'lab-scene' }, svg);
      defs = add('defs', {}, svg);

      drawGrid();
      drawLaneMarks();
      const flowLayer = add('g', { class: 'lab-flow-layer' }, scene);

      drawMeshUnitEdges(positions);
      drawReaderEdges(focus, positions, flowLayer);
      drawFocusEdges(focus, positions);
      drawInputEdges(focus, flowLayer);

      drawInputNodes(focus);
      drawUnitNodes(focus, positions);
      drawFocusNode(focus);
      drawReaderNodes(focus);

      // Put focus strokes above the faint mesh but below the nodes.
      const edgeLayer = scene.querySelector('.lab-edge-focus-layer');
      if (edgeLayer) scene.insertBefore(edgeLayer, scene.querySelector('.lab-node-layer'));

      stage.classList.add('is-ready');
      $('#lab-focus-label').textContent = `unit ${focus.id}`;
      syncClassRail(focus);
      renderTelemetry(focus);
      renderTable(focus);
      setClass(classIndex, { announce: false, sync: false });
      applyReaderSelection(false);
    }

    function drawGrid() {
      const bg = add('rect', { x: 0, y: 0, width: VIEW.w, height: VIEW.h, fill: '#091314' });
      bg.setAttribute('aria-hidden', 'true');
      const pattern = add('pattern', { id: 'lab-grid-pattern', width: 32, height: 32, patternUnits: 'userSpaceOnUse' }, defs);
      add('path', { d: 'M 32 0 H 0 V 32', fill: 'none', stroke: '#8eafa5', 'stroke-opacity': '.065', 'stroke-width': '.7' }, pattern);
      add('rect', { x: 0, y: 0, width: VIEW.w, height: VIEW.h, fill: 'url(#lab-grid-pattern)', 'aria-hidden': 'true' }, scene);
      const glow = add('radialGradient', { id: 'lab-centre-glow', cx: '50%', cy: '50%', r: '50%' }, defs);
      add('stop', { offset: '0%', 'stop-color': '#3b8d7d', 'stop-opacity': '.18' }, glow);
      add('stop', { offset: '100%', 'stop-color': '#3b8d7d', 'stop-opacity': '0' }, glow);
      add('circle', { cx: VIEW.cx, cy: VIEW.cy, r: 355, fill: 'url(#lab-centre-glow)', 'aria-hidden': 'true' }, scene);
    }

    function drawLaneMarks() {
      const labels = [
        [42, 'HELD-OUT SPECIMENS', '8 CLASS EXEMPLARS'],
        [292, 'UNIT LAYER', '32 RELU UNITS · 5 NEIGHBOURS EACH'],
        [884, 'READER LAYER', '32 RELU READERS · 4 WEIGHTS EACH'],
      ];
      labels.forEach(([x, main, sub]) => {
        text(main, { x, y: 31, class: 'lab-lane-label' });
        text(sub, { x, y: 47, class: 'lab-lane-sub' });
      });
      add('line', { x1: 258, y1: 65, x2: 258, y2: 758, class: 'lab-lane-line' });
      add('line', { x1: 790, y1: 65, x2: 790, y2: 758, class: 'lab-lane-line' });
      add('line', { x1: 28, y1: 64, x2: 1252, y2: 64, class: 'lab-lane-line' });
      add('line', { x1: 28, y1: 758, x2: 1252, y2: 758, class: 'lab-lane-line' });
      add('path', { d: 'M 28 56 v 8 M 20 64 h 8 M 1252 56 v 8 M 1244 64 h 8', class: 'lab-cross' });
      text('01', { x: 28, y: 778, class: 'lab-axis-label' });
      text('32', { x: 490, y: 778, class: 'lab-axis-label' });
      text('32', { x: 920, y: 778, class: 'lab-axis-label' });
      text('LIVE PLAYBACK · RECORDED HELD-OUT ACTIVATIONS', { x: 1252, y: 778, class: 'lab-axis-label', 'text-anchor': 'end' });
    }

    function drawMeshUnitEdges(positions) {
      const mesh = add('g', { class: 'lab-edge-mesh-layer', 'aria-hidden': 'true' }, scene);
      const unique = new Map();
      units.forEach((u) => u.neighbours.forEach((n) => {
        const a = Math.min(u.id, n.id);
        const b = Math.max(u.id, n.id);
        const key = `${a}:${b}`;
        if (!unique.has(key) || Math.abs(n.r) > Math.abs(unique.get(key).r)) {
          unique.set(key, { a, b, r: n.r });
        }
      }));
      unique.forEach(({ a, b }) => {
        const pa = positions.get(a);
        const pb = positions.get(b);
        if (!pa || !pb || (a === focusId || b === focusId)) return;
        add('path', { d: unitUnitPath(pa, pb), class: 'lab-edge lab-edge-mesh' }, mesh);
      });
    }

    function drawReaderEdges(focus, positions, flowLayer) {
      const mesh = add('g', { class: 'lab-edge-reader-layer' }, scene);
      const focusEdges = add('g', { class: 'lab-edge-focus-layer' }, scene);
      units.forEach((u) => {
        const from = positions.get(u.id);
        if (!from) return;
        u.readers.forEach((r) => {
          const target = readerPositions().get(r.id);
          if (!target) return;
          const isFocus = u.id === focus.id;
          const path = add('path', {
            d: unitReaderPath(from, target),
            class: `lab-edge ${isFocus ? 'lab-edge-reader-focus' : 'lab-edge-mesh lab-edge-reader-mesh'}`,
            'data-reader-id': r.id,
            'data-unit-id': u.id,
            'aria-hidden': 'true',
          }, isFocus ? focusEdges : mesh);
          if (isFocus) path.setAttribute('marker-end', 'url(#lab-arrow)');
          if (isFocus) {
            add('path', {
              d: unitReaderPath(from, target),
              class: 'lab-flow',
              'data-reader-flow': r.id,
              'aria-hidden': 'true',
            }, flowLayer);
          }
        });
      });
      const marker = add('marker', {
        id: 'lab-arrow', viewBox: '0 0 8 8', refX: 7, refY: 4,
        markerWidth: 5, markerHeight: 5, orient: 'auto-start-reverse',
      }, defs);
      add('path', { d: 'M 0 0 L 8 4 L 0 8 z', class: 'lab-edge-marker' }, marker);

      // Keep a handle for mesh precedence; focus edges are raised below nodes.
    }

    function drawFocusEdges(focus, positions) {
      const group = add('g', { class: 'lab-edge-neighbour-layer' }, scene);
      focus.neighbours.forEach((n) => {
        const target = positions.get(n.id);
        if (!target) return;
        add('path', {
          d: unitUnitPath({ x: VIEW.cx, y: VIEW.cy }, target),
          class: 'lab-edge lab-edge-neighbour',
          'data-neighbour-id': n.id,
          'aria-hidden': 'true',
        }, group);
      });
    }

    function drawInputEdges(focus, flowLayer) {
      const group = add('g', { class: 'lab-input-edge-layer' }, scene);
      data.classes.forEach((c, i) => {
        const spec = focus.per_class[i]?.[0];
        const from = inputBox(i);
        add('path', {
          d: inputPath(from, { x: VIEW.cx, y: VIEW.cy }),
          class: 'lab-edge lab-edge-input',
          stroke: FAMILY_COLOR[c.category] || '#67d3c2',
          'stroke-opacity': spec ? '0.3' : '0',
          'data-class-id': i,
          'data-act': spec?.act ?? '',
          'aria-hidden': 'true',
        }, group);
        if (spec) {
          add('path', {
            d: inputPath(from, { x: VIEW.cx, y: VIEW.cy }),
            class: 'lab-flow lab-flow-input',
            stroke: FAMILY_COLOR[c.category] || '#67d3c2',
            'data-class-flow': i,
            'aria-hidden': 'true',
          }, flowLayer);
        }
      });
    }

    function inputBox(i) {
      return { x: INPUT.x, y: INPUT.y + i * INPUT.step, w: INPUT.w, h: INPUT.h };
    }

    function readerPositions() {
      const map = new Map();
      readers.forEach((r, i) => {
        map.set(r.id, {
          x: READER.x + (i % 4) * READER.dx,
          y: READER.y + Math.floor(i / 4) * READER.dy,
          focus: false,
        });
      });
      return map;
    }

    function drawInputNodes(focus) {
      const layer = add('g', { class: 'lab-node-layer lab-input-layer' }, scene);
      data.classes.forEach((c, i) => {
        const spec = focus.per_class[i]?.[0];
        if (!spec) return;
        const box = inputBox(i);
        const g = add('g', {
          class: 'lab-node lab-input-node',
          tabindex: 0,
          role: 'button',
          'data-class-id': i,
          'aria-label': `${c.name}, held-out exemplar, activation ${signed(spec.act)}. Select this class.`,
        }, layer);
        const clip = makeClip(`lab-input-clip-${i}`, box.x + 8, box.y + 9, 23);
        add('rect', { x: box.x, y: box.y, width: box.w, height: box.h, rx: 4, class: 'lab-input-card' }, g);
        add('rect', { x: box.x, y: box.y, width: 3, height: box.h, rx: 1.5, fill: FAMILY_COLOR[c.category] || '#67d3c2', opacity: .9 }, g);
        add('image', {
          href: spec.img, x: box.x + 8, y: box.y + 9, width: 46, height: 46,
          preserveAspectRatio: 'xMidYMid slice', class: 'lab-input-image',
          'clip-path': clip, 'aria-hidden': 'true',
        }, g);
        text(c.name, { x: box.x + 64, y: box.y + 27, class: 'lab-input-title' }, g);
        text(signed(spec.act), { x: box.x + box.w - 12, y: box.y + 45, class: 'lab-input-value' }, g);
        text(`a · ${c.pose} / ${c.category}`, { x: box.x + 64, y: box.y + 47, class: 'lab-input-tag' }, g);
        add('circle', { cx: box.x + box.w - 14, cy: box.y + 14, r: 3, class: 'lab-input-active-mark' }, g);
        bindNode(g, () => setClass(i), `${className(i)} · top held-out exemplar · activation ${signed(spec.act)}`);
      });
    }

    function drawUnitNodes(focus, positions) {
      const layer = add('g', { class: 'lab-node-layer lab-unit-layer' }, scene);
      const neighbourMap = new Map(focus.neighbours.map((n) => [n.id, n]));
      positions.forEach((p, id) => {
        if (p.focus) return;
        const u = byId.get(id);
        if (!u) return;
        const neighbour = neighbourMap.get(id);
        const g = add('g', {
          class: `lab-node lab-unit-node${neighbour ? ' is-neighbour' : ''}`,
          tabindex: 0,
          role: 'button',
          'data-unit-id': id,
          'aria-label': `Unit ${id}. Side AUC ${u.pose_auc.toFixed(3)}, family AUC ${u.cat_auc.toFixed(2)}.${neighbour ? ` Correlation ${neighbour.r.toFixed(3)} with the focused unit.` : ''} Focus this unit.`,
        }, layer);
        const clip = makeClip(`lab-unit-clip-${id}`, p.x, p.y, 19);
        add('circle', { cx: p.x, cy: p.y, r: 23, class: 'lab-node-halo' }, g);
        add('circle', { cx: p.x, cy: p.y, r: 21, class: 'lab-node-ring' }, g);
        add('image', {
          href: u.pos[0]?.img || '', x: p.x - 19, y: p.y - 19, width: 38, height: 38,
          preserveAspectRatio: 'xMidYMid slice', class: 'lab-node-image',
          'clip-path': clip, 'aria-hidden': 'true',
        }, g);
        add('circle', { cx: p.x + 14, cy: p.y - 14, r: 4, fill: JOB_COLOR[u.job] || '#829a92', class: 'lab-reader-dot', 'aria-hidden': 'true' }, g);
        nodeLabel(g, `u${id}`, { x: p.x, y: p.y + 31 });
        if (neighbour) nodeLabel(g, `r ${neighbour.r.toFixed(2)}`, { x: p.x, y: p.y + 42, class: 'lab-node-sub' });
        const title = add('title', {}, g);
        title.textContent = `unit ${id} · ${JOB_LABEL[u.job]} · ${u.pref}-facing · side AUC ${u.pose_auc.toFixed(3)} · family AUC ${u.cat_auc.toFixed(2)}${neighbour ? ` · r ${neighbour.r.toFixed(3)}` : ''}`;
        bindNode(g, () => focusUnit(id), `unit ${id} · ${JOB_LABEL[u.job]} · side ${u.pose_auc.toFixed(2)} · family ${u.cat_auc.toFixed(2)}${neighbour ? ` · r ${neighbour.r.toFixed(3)}` : ''}`);
      });
    }

    function drawFocusNode(focus) {
      const spec = activeSpec(focus);
      const g = add('g', {
        class: 'lab-node lab-focus-node',
        tabindex: 0,
        role: 'button',
        'data-unit-id': focus.id,
        'aria-label': `Focused unit ${focus.id}. Side AUC ${focus.pose_auc.toFixed(3)}, family AUC ${focus.cat_auc.toFixed(2)}. Open the live exemplar.`,
      }, scene);
      const clip = makeClip('lab-focus-clip', VIEW.cx, VIEW.cy, VIEW.fr);
      add('circle', { cx: VIEW.cx, cy: VIEW.cy, r: VIEW.fr + 34, class: 'lab-node-halo', opacity: .2 }, g);
      add('circle', { cx: VIEW.cx, cy: VIEW.cy, r: VIEW.fr + 22, class: 'lab-focus-ring-2' }, g);
      add('circle', { cx: VIEW.cx, cy: VIEW.cy, r: VIEW.fr + 10, class: 'lab-focus-shell' }, g);
      add('image', {
        href: spec?.img || '', x: VIEW.cx - VIEW.fr, y: VIEW.cy - VIEW.fr,
        width: VIEW.fr * 2, height: VIEW.fr * 2, preserveAspectRatio: 'xMidYMid slice',
        class: 'lab-node-image', 'clip-path': clip, 'aria-hidden': 'true',
      }, g);
      add('circle', { cx: VIEW.cx, cy: VIEW.cy, r: VIEW.fr, class: 'lab-focus-ring' }, g);
      text(`U${focus.id} · FOCUS`, { x: VIEW.cx, y: VIEW.cy - VIEW.fr - 20, class: 'lab-focus-label' }, g);
      text(className(classIndex), { x: VIEW.cx, y: VIEW.cy - VIEW.fr - 6, class: 'lab-focus-class', id: 'lab-center-class' }, g);
      text(`unit ${focus.id}`, { x: VIEW.cx, y: VIEW.cy + VIEW.fr + 28, class: 'lab-focus-label' }, g);
      text(`side AUC ${focus.pose_auc.toFixed(3)} · family ${focus.cat_auc.toFixed(2)}`, { x: VIEW.cx, y: VIEW.cy + VIEW.fr + 43, class: 'lab-focus-sub' }, g);
      drawClassProfile(focus, g);
      const title = add('title', {}, g);
      title.textContent = `unit ${focus.id} · ${JOB_LABEL[focus.job]} · ${focus.pref}-facing · side AUC ${focus.pose_auc.toFixed(3)} · family AUC ${focus.cat_auc.toFixed(2)}`;
      bindNode(g, () => inspect(spec, focus.id), `unit ${focus.id} · ${JOB_LABEL[focus.job]} · side AUC ${focus.pose_auc.toFixed(3)} · family AUC ${focus.cat_auc.toFixed(2)} · click to inspect the live exemplar`);
    }

    function drawClassProfile(focus, parent) {
      const vals = data.classes.map((_, i) => Number(focus.per_class[i]?.[0]?.act || 0));
      const max = Math.max(...vals, 0.001);
      const startX = VIEW.cx - 52;
      const baseY = VIEW.cy + VIEW.fr + 59;
      data.classes.forEach((c, i) => {
        const h = 2 + (vals[i] / max) * 18;
        const x = startX + i * 13;
        add('line', {
          x1: x, x2: x, y1: baseY, y2: baseY - 22,
          class: 'lab-focus-tick',
        }, parent);
        add('line', {
          x1: x, x2: x, y1: baseY, y2: baseY - h,
          class: `lab-focus-spark${i === classIndex ? ' is-active' : ''}`,
          stroke: FAMILY_COLOR[c.category] || '#67d3c2',
          'data-profile-class': i,
          'aria-hidden': 'true',
        }, parent);
      });
    }

    function drawReaderNodes(focus) {
      const layer = add('g', { class: 'lab-node-layer lab-reader-layer' }, scene);
      const focusWeights = new Map(focus.readers.map((r) => [r.id, r.w]));
      readers.forEach((reader, i) => {
        const p = readerPositions().get(reader.id);
        if (!p) return;
        const isFocusReader = focusWeights.has(reader.id);
        const g = add('g', {
          class: `lab-node lab-reader-node${isFocusReader ? ' is-focused-reader' : ''}`,
          tabindex: 0,
          role: 'button',
          'data-reader-id': reader.id,
          'aria-label': `Reader ${reader.id}. ${isFocusReader ? `Weight ${focusWeights.get(reader.id).toFixed(3)} from the focused unit. ` : ''}${reader.incoming.length} exported top-4 incoming connections. Select this reader.`,
        }, layer);
        const clip = makeClip(`lab-reader-clip-${reader.id}`, p.x, p.y, 19);
        add('circle', { cx: p.x, cy: p.y, r: 23, class: 'lab-node-halo' }, g);
        add('circle', { cx: p.x, cy: p.y, r: 21, class: 'lab-node-ring' }, g);
        add('image', {
          href: reader.img || '', x: p.x - 19, y: p.y - 19, width: 38, height: 38,
          preserveAspectRatio: 'xMidYMid slice', class: 'lab-node-image',
          'clip-path': clip, 'aria-hidden': 'true',
        }, g);
        add('circle', {
          cx: p.x + 14, cy: p.y - 14, r: 4,
          fill: FAMILY_COLOR[data.classes[reader.cls]?.category] || '#67d3c2',
          class: 'lab-reader-dot', 'aria-hidden': 'true',
        }, g);
        nodeLabel(g, `r${reader.id}`, { x: p.x, y: p.y + 31 });
        if (isFocusReader) {
          text(focusWeights.get(reader.id).toFixed(3), {
            x: p.x + 23, y: p.y + 5, class: 'lab-reader-weight', 'text-anchor': 'start',
          }, g);
        }
        const maxIn = reader.incoming.reduce((best, x) => Math.max(best, x.w), 0);
        const title = add('title', {}, g);
        title.textContent = `reader ${reader.id} · ${reader.incoming.length} exported incoming weights · strongest ${maxIn.toFixed(3)}`;
        bindNode(g, () => selectReader(reader.id), `reader ${reader.id} · ${reader.incoming.length} exported incoming weights · strongest ${maxIn.toFixed(3)} · click to isolate`);
      });
    }

    function bindNode(g, activate, hoverText) {
      g.addEventListener('pointerenter', () => setReadout(hoverText));
      g.addEventListener('focus', () => setReadout(hoverText));
      g.addEventListener('pointerleave', resetReadout);
      g.addEventListener('blur', resetReadout);
      g.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        activate();
      });
      g.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        e.stopPropagation();
        activate();
      });
    }

    function setReadout(value) {
      const el = $('#lab-update');
      if (el) el.textContent = value;
    }

    function baseReadout(focus) {
      const rs = focus.neighbours.map((n) => n.r);
      const ws = focus.readers.map((r) => r.w);
      const rRange = rs.length ? `${Math.min(...rs).toFixed(2)}–${Math.max(...rs).toFixed(2)}` : '—';
      const wRange = ws.length ? `${Math.min(...ws).toFixed(3)}–${Math.max(...ws).toFixed(3)}` : '—';
      return `${focus.neighbours.length} neighbours · r ${rRange} · ${focus.readers.length} readers · w ${wRange}. Hover a node to inspect; click a unit to move the focus.`;
    }

    function resetReadout() {
      if (!telemetry) return;
      setReadout(baseReadout(currentUnit()));
    }

    function focusUnit(id) {
      if (!byId.has(id) || id === focusId) return;
      focusId = id;
      selectedReader = null;
      render();
      syncUrl({ push: true });
    }

    function syncClassRail(focus) {
      $$('.lab-class', classRail).forEach((b, i) => {
        const spec = focus.per_class[i]?.[0];
        b.querySelector('b').textContent = spec ? signed(spec.act) : '—';
      });
    }

    function setClass(index, opts = {}) {
      classIndex = (index + data.classes.length) % data.classes.length;
      const focus = currentUnit();
      const spec = activeSpec(focus);
      if (!spec) return;
      const maxAct = Math.max(0.001, ...focus.per_class.map((arr) => Math.abs(arr?.[0]?.act || 0)));
      const strength = Math.abs(spec.act) / maxAct;
      $$('.lab-class', classRail).forEach((b, i) => b.setAttribute('aria-pressed', String(i === classIndex)));
      $$('.lab-input-node', svg).forEach((g) => g.classList.toggle('is-active', Number(g.dataset.classId) === classIndex));
      $$('.lab-edge-input', svg).forEach((p) => {
        const act = Number(p.dataset.act || 0);
        const s = Math.abs(act) / maxAct;
        p.classList.toggle('is-active', Number(p.dataset.classId) === classIndex);
        p.setAttribute('stroke-opacity', String(0.11 + s * 0.34));
        p.setAttribute('stroke-width', String(0.9 + s * 1.15));
      });
      $$('.lab-flow-input', svg).forEach((p) => p.classList.toggle('is-active', Number(p.dataset.classFlow) === classIndex));
      const focusNode = $('.lab-focus-node', svg);
      if (focusNode) {
        const img = $('image', focusNode);
        if (img) img.setAttribute('href', spec.img);
      }
      const centerClass = $('#lab-center-class');
      if (centerClass) centerClass.textContent = className(classIndex);
      $$('.lab-focus-spark', svg).forEach((bar) => bar.classList.toggle('is-active', Number(bar.dataset.profileClass) === classIndex));
      if ($('#lab-live-img')) {
        $('#lab-live-img').src = spec.img;
        $('#lab-live-img').alt = `${className(classIndex)}, held-out exemplar`;
      }
      if ($('#lab-live-class')) $('#lab-live-class').textContent = className(classIndex);
      if ($('#lab-live-detail')) {
        $('#lab-live-detail').textContent = `top held-out exemplar · unit ${focus.id} activation ${signed(spec.act)}`;
      }
      $('#lab-playback-count').textContent = `${String(classIndex + 1).padStart(2, '0')} / ${String(data.classes.length).padStart(2, '0')}`;
      if (opts.announce !== false) setReadout(`${className(classIndex)} · unit ${focus.id} activation ${signed(spec.act)} · strength ${(strength * 100).toFixed(0)}% of this unit's class maximum`);
      if (opts.sync !== false) syncUrl({ push: opts.push === true });
    }

    function schedule() {
      clearInterval(timer);
      if (!playing) return;
      timer = setInterval(() => setClass(classIndex + 1), 3000);
    }

    function setPlaying(next, announce = true) {
      playing = Boolean(next);
      card = $('.lab-card');
      if (card) card.classList.toggle('is-paused', !playing);
      if (playBtn) {
        const label = playing ? 'Pause playback' : 'Resume playback';
        playBtn.setAttribute('aria-pressed', String(playing));
        playBtn.setAttribute('aria-label', label);
        $('.lab-play-icon', playBtn).textContent = playing ? 'Ⅱ' : '▶';
        $('.lab-play-copy', playBtn).textContent = label;
      }
      const stateLabel = $('#lab-play-state');
      if (stateLabel) stateLabel.textContent = playing ? 'playing' : 'paused';
      clearInterval(timer);
      if (playing) schedule();
      if (announce) setReadout(playing ? 'Held-out activation playback resumed.' : 'Held-out activation playback paused. Every node remains inspectable.');
    }

    function buildTelemetryEvents() {
      if (downloadBtn) downloadBtn.addEventListener('click', downloadEdges);
    }

    function renderTelemetry(focus) {
      const live = activeSpec(focus);
      telemetry.innerHTML = `
        <div class="lab-meta-block">
          <span class="lab-meta-kicker">focused unit</span>
          <div class="lab-focus-meta">
            <img src="${focus.pos[0]?.img || ''}" alt="" loading="lazy">
            <div class="lab-meta-main">
              <b>unit ${focus.id} <strong>· ${JOB_LABEL[focus.job]}</strong></b>
              <small>prefers ${focus.pref}-facing profiles · ${focus.pref} pole</small>
            </div>
          </div>
          <div class="lab-meta-values">
            <span>side AUC <b>${focus.pose_auc.toFixed(3)}</b></span>
            <span>family AUC <b>${focus.cat_auc.toFixed(2)}</b></span>
            <span>max <b>${focus.max.toFixed(3)}</b></span>
          </div>
          <button class="lab-open-exemplar" id="lab-inspect" type="button">Inspect live exemplar ↗</button>
        </div>
        <div class="lab-meta-block">
          <span class="lab-meta-kicker">live held-out input</span>
          <div class="lab-live-meta">
            <img id="lab-live-img" src="${live?.img || ''}" alt="${className(classIndex)}">
            <div class="lab-meta-main">
              <b id="lab-live-class">${className(classIndex)}</b>
              <small id="lab-live-detail">top held-out exemplar · unit ${focus.id} activation ${signed(live?.act || 0)}</small>
            </div>
          </div>
          <div class="lab-meta-values">
            <span>class <b>${classIndex + 1} / ${data.classes.length}</b></span>
            <span>held-out exemplar <b>#${live?.source_id ?? '—'}</b></span>
            <span>playing <b>${playing ? 'yes' : 'paused'}</b></span>
          </div>
        </div>
        <div class="lab-meta-block">
          <span class="lab-meta-kicker">measured network around it</span>
          <p class="lab-update" id="lab-update" aria-live="polite">${baseReadout(focus)}</p>
          <div class="lab-chipline">
            <span class="lab-chipline-label">five neighbours</span>
            ${focus.neighbours.map((n) => `<button class="lab-chip" type="button" data-focus-unit="${n.id}">u${n.id}<b>${n.r.toFixed(3)}</b></button>`).join('')}
            <span class="lab-chipline-label">four readers</span>
            ${focus.readers.map((r) => `<button class="lab-chip is-reader" type="button" data-select-reader="${r.id}">r${r.id}<b>${r.w.toFixed(3)}</b></button>`).join('')}
          </div>
        </div>`;
      $('#lab-inspect').addEventListener('click', () => inspect(live, focus.id));
      $$('[data-focus-unit]', telemetry).forEach((b) => b.addEventListener('click', () => focusUnit(Number(b.dataset.focusUnit))));
      $$('[data-select-reader]', telemetry).forEach((b) => b.addEventListener('click', () => selectReader(Number(b.dataset.selectReader))));
      resetReadout();
    }

    function renderTable(focus) {
      const rows = [];
      data.classes.forEach((c, i) => {
        const spec = focus.per_class[i]?.[0];
        rows.push([c.name, `unit ${focus.id}`, 'held-out activation', spec ? signed(spec.act) : '—']);
      });
      focus.neighbours.forEach((n) => rows.push([`unit ${n.id}`, `unit ${focus.id}`, 'activation correlation', n.r.toFixed(3)]));
      focus.readers.forEach((r) => rows.push([`unit ${focus.id}`, `reader ${r.id}`, 'positive reader weight', r.w.toFixed(3)]));
      tableRoot.innerHTML = `
        <table>
          <caption>Focused record · unit ${focus.id} · ${rows.length} measured connections. The graph shows all ${units.length} units and ${readers.length} readers; the full ${countNeighbours + countReaders}-edge ledger downloads below.</caption>
          <thead><tr><th>Source</th><th>Target</th><th>Measure</th><th>Value</th></tr></thead>
          <tbody>${rows.map((r) => `<tr><td>${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td><td>${r[3]}</td></tr>`).join('')}</tbody>
        </table>`;
      $('#circuit-ledger-summary').textContent = `Open the measured ledger · ${rows.length} edges around unit ${focus.id}`;
    }

    function selectReader(id) {
      if (!readerById.has(id)) return;
      selectedReader = selectedReader === id ? null : id;
      applyReaderSelection(true);
      syncUrl({ push: true });
    }

    function applyReaderSelection(announce) {
      const reader = selectedReader != null ? readerById.get(selectedReader) : null;
      const incomingIds = new Set(reader ? reader.incoming.map((x) => x.unitId) : []);
      $$('.lab-reader-node', svg).forEach((g) => {
        const active = reader && Number(g.dataset.readerId) === reader.id;
        g.classList.toggle('is-selected-reader', Boolean(active));
      });
      $$('.lab-unit-node', svg).forEach((g) => {
        g.classList.toggle('is-connected', incomingIds.has(Number(g.dataset.unitId)));
      });
      $$('.lab-edge-reader-layer .lab-edge', svg).forEach((p) => {
        p.classList.toggle('is-reader-selected', Boolean(reader) && Number(p.dataset.readerId) === reader.id);
      });
      $$('.lab-chip[data-select-reader]', telemetry).forEach((b) => {
        b.classList.toggle('is-active', Boolean(reader) && Number(b.dataset.selectReader) === reader.id);
      });
      if (!announce) return;
      if (!reader) {
        resetReadout();
        return;
      }
      const strongest = reader.incoming.reduce((a, b) => (b.w > a.w ? b : a));
      setReadout(`reader ${reader.id} · ${reader.incoming.length} exported incoming weights · strongest w ${strongest.w.toFixed(3)} from unit ${strongest.unitId} · click again to release`);
    }

    function inspect(item, unitId = focusId, opts = {}) {
      if (!item) return;
      const dialog = $('#lightbox');
      if (!dialog) return;
      const info = data.images[item.img] || {};
      const cid = item.cls ?? info.cls;
      const cls = data.classes[cid];
      const act = item.act ?? info.act;
      $('#lb-img').src = item.img;
      $('#lb-img').alt = `${cls.name}, a held-out input`;
      $('#lb-title').textContent = `${cls.name.charAt(0).toUpperCase()}${cls.name.slice(1)}`;
      $('#lb-sub').textContent = `focused unit ${unitId} · held-out instance`;
      $('#lb-act').textContent = act != null ? signed(act) : '—';
      $('#lb-class').textContent = cls.name;
      $('#lb-pose').textContent = cls.pose;
      $('#lb-cat').textContent = cls.category;
      $('#lb-heat').style.display = 'none';
      $('#lb-heat').innerHTML = '';
      const toggle = $('#lb-heat-toggle');
      toggle.hidden = true;
      toggle.setAttribute('aria-pressed', 'false');
      dialog.classList.remove('show-heat');
      if (playing) setPlaying(false, false);
      if (!dialog.open) dialog.showModal();
      syncUrl({ push: opts.push !== false });
    }

    function downloadEdges() {
      const rows = ['record_type,source,target,measure,value'];
      units.forEach((u) => u.neighbours.forEach((n) => {
        rows.push(`neighbour_correlation,unit ${u.id},unit ${n.id},pearson_r,${n.r.toFixed(3)}`);
      }));
      units.forEach((u) => u.readers.forEach((r) => {
        rows.push(`reader_weight,unit ${u.id},reader ${r.id},linear_weight,${r.w.toFixed(3)}`);
      }));
      const blob = new Blob([`${rows.join('\n')}\n`], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'ap10k-measured-circuit-edges.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setReadout(`Downloaded ${countNeighbours + countReaders} measured edge records: ${countNeighbours} neighbour correlations and ${countReaders} reader weights.`);
    }

    // `render()` is the single source of truth for the scene. Start playback
    // only after the graph exists so every live update has a target.
    render();
    setPlaying(playing, false);
    if (urlState.lightbox) {
      const spec = activeSpec(currentUnit());
      if (spec) inspect(spec, focusId, { push: false });
    }
    if (urlState.hasState) syncUrl();
  }
})();
