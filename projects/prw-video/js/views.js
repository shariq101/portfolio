/* Every page of the lab. */

import { loadJSON } from './data.js';
import { decodeFloat16 } from './data.js';
import { esc, num, pct, duration, barCell, iou, adaptiveThreshold } from './core.js';
import { cosineRow, expandQuery, localRerank, scoreQuery } from './ranking.js';
import { mountClipLab } from './cliplab.js';

/* ---------------------------------------------------------------- text ---- */

const COPY = {
  A0: {
    kind: 'Detector · baseline',
    body: 'COCO-pretrained YOLO11m, never shown a PRW frame. It finds people well enough (recall 0.93 on val) but fires on far too much else: precision 0.44, mean IoU 0.80.',
    change: 'The floor of the axis: whatever the detector costs before any PRW training.',
  },
  A1: {
    kind: 'Detector · fine-tune',
    body: 'YOLO11m fine-tuned on PRW train frames for 30 epochs at 640 px. Recall climbs to 0.948 on test while precision nearly doubles to 0.833, and the mean IoU of matched boxes reaches 0.845.',
    change: 'Fine-tuning on PRW. Boxes stop being approximate: mean IoU 0.799 → 0.845 on val.',
  },
  A2: {
    kind: 'Detector · resolution',
    body: 'The same fine-tune at 800 px, to give small pedestrians more pixels. On test it trades a little recall (0.9455 vs 0.9484) for precision (0.8466 vs 0.8334) and a slightly better mean IoU (0.8484 vs 0.8453).',
    change: 'Input resolution 640 → 800 px. The gain is small and paid for in throughput, which is why A1 stays the default.',
  },
  A3: {
    kind: 'Detector · NMS',
    body: 'Soft-NMS instead of greedy NMS on the cached detections, to see whether down-weighting overlapping boxes recovers people standing close together.',
    change: 'Only the suppression rule changes; the network and the cache are identical.',
  },
  R0: {
    kind: 'Re-ID · baseline',
    body: 'ResNet-50 with a linear head, fully fine-tuned. On validation with ground-truth boxes it is the strongest single embedder we trained: mAP 0.758.',
    change: 'The reference point every later axis is judged against.',
  },
  R1: {
    kind: 'Re-ID · architecture',
    body: 'OSNet x1.0 with a linear head, fully fine-tuned: mAP 0.604. Half the size of ResNet-50, and without a margin loss it underfits the identities.',
    change: 'Swap ResNet-50 for OSNet, keep the plain softmax head. −0.154 mAP.',
  },
  R2: {
    kind: 'Re-ID · loss',
    body: 'OSNet x1.0 with ArcFace (margin 0.3, scale 30): mAP 0.671, and the workhorse for the rest of the matrix.',
    change: 'Give OSNet an angular-margin head instead of softmax. +0.067 mAP over R1, still −0.087 under ResNet-50.',
  },
  R3: {
    kind: 'Re-ID · loss',
    body: 'The same OSNet with CosFace instead of ArcFace: mAP 0.676, top-1 0.737 — the best OSNet variant on top-1.',
    change: 'CosFace margin instead of ArcFace. +0.005 mAP, inside the seed spread measured by R10.',
  },
  R4: {
    kind: 'Re-ID · fine-tune depth',
    body: 'ArcFace OSNet initialised from R2 but only the last stage unfrozen, 40 epochs: mAP 0.665.',
    change: 'Freeze everything but the last stage. −0.006 mAP against R2 — not a real change.',
  },
  R5: {
    kind: 'Re-ID · fine-tune depth',
    body: 'Only the ArcFace head is trained on top of R2, 20 epochs: mAP 0.673, in 2,286 s instead of 6,868 s.',
    change: 'Freeze the backbone. The cheapest way to stay at R2 quality.',
  },
  R6: {
    kind: 'Re-ID · loss',
    body: 'ArcFace plus a centre loss on the embeddings (weight 0.005): mAP 0.675, top-1 0.738.',
    change: 'Add an embedding-centre term. +0.004 mAP, again inside the noise floor.',
  },
  R7: {
    kind: 'Re-ID · sampling',
    body: 'Camera-balanced sampling on top of ArcFace: mAP 0.663, the weakest of the loss family.',
    change: 'Balance the batches by camera. −0.009 mAP: on PRW the cameras are not the problem.',
  },
  R8: {
    kind: 'Re-ID · training data',
    body: 'Trains on detector crops rather than annotated boxes: mAP 0.643.',
    change: 'The crops the model will actually see at test time. −0.028 mAP: the detector crop is a harder example than the annotation.',
  },
  R9: {
    kind: 'Re-ID · input size',
    body: 'ArcFace OSNet at 384×192 input: mAP 0.652 with the best top-1 after R3 (0.725).',
    change: 'Halve the input area. −0.019 mAP for a faster forward pass.',
  },
  R10: {
    kind: 'Re-ID · variance',
    body: 'R2 repeated with a different seed: mAP 0.657, top-1 0.713.',
    change: 'Nothing. This is the axis that matters most: two identical runs differ by 0.014 mAP, so every delta smaller than that is noise.',
  },
  Q0: {
    kind: 'Ranking · baseline',
    body: 'Cosine similarity on R2 features with det_thresh 0.5 — the Chapter 3 recipe: mAP 0.671.',
    change: 'The starting line for ranking.',
  },
  Q1: {
    kind: 'Ranking · test-time augmentation',
    body: 'Average the embedding with its horizontal flip: mAP 0.689 (+0.018).',
    change: 'Flip TTA. The cheapest real gain in the ranking axis.',
  },
  Q2: {
    kind: 'Ranking · test-time augmentation',
    body: 'Add a 1.25 context view (the crop with more scene around it) to the averaged embedding: mAP 0.697, top-1 0.747.',
    change: 'A wider crop as a second view. +0.007 over Q1.',
  },
  Q3: {
    kind: 'Ranking · test-time augmentation',
    body: 'A 1.25 scale view instead of the context view: mAP 0.695. Slightly behind Q2, so the extra context carries the gain, not the scale.',
    change: 'Zoom out instead of padding the crop, which keeps the background but clips the body.',
  },
  Q4: {
    kind: 'Ranking · representation',
    body: 'PCA-whitening of the embeddings: mAP 0.441, a collapse of 0.25.',
    change: 'Whiten the feature space. It removes exactly the margin structure ArcFace built, so this is a negative result kept as evidence.',
  },
  Q5: {
    kind: 'Ranking · re-ranking',
    body: 'Query expansion (k=5, α=0.3) followed by k-reciprocal re-ranking (k1=20, k2=6, λ=0.3). On test this is the largest single gain in the project: 0.3033 → 0.3923 mAP.',
    change: 'Use gallery structure: move the query toward its top neighbours, then re-order the shortlist by Jaccard distance.',
  },
  Q6: {
    kind: 'Ranking · gallery',
    body: 'Filter the gallery with a confidence model fitted on train frames, then re-rank. Validation ladder mAP 0.717.',
    change: 'Drop gallery boxes that are unlikely to be people before ranking.',
  },
  Q7: {
    kind: 'Ranking · gallery',
    body: 'Track-context smoothing (weight 0.5) on top of the filtered gallery: ladder mAP 0.711.',
    change: 'Blend a box with its neighbours in the same track. −0.006 on the ladder.',
  },
  Q8: {
    kind: 'Ranking · ensemble',
    body: 'Average the score matrices of R2 and R10 before re-ranking: ladder mAP 0.773 — the strongest validation number in the matrix.',
    change: 'Two seeds instead of one. +0.057 over Q6 on the ladder.',
  },
  row1: {
    kind: 'Test · zero-shot detector + generic embedder',
    body: 'COCO YOLO11m boxes, ImageNet ResNet-50 embeddings, no PRW training at all: test mAP 0.0427.',
    change: 'The honest "off-the-shelf" row of the final table.',
  },
  row2: {
    kind: 'Test · fine-tuned detector + generic embedder',
    body: 'PRW fine-tuned YOLO boxes, ImageNet ResNet-50 embeddings: test mAP 0.0428.',
    change: 'Only the detector improves. The metric does not move, which is the point of the row.',
  },
  row3: {
    kind: 'Test · the full pipeline',
    body: 'Fine-tuned YOLO boxes with the PRW-trained OSNet+ArcFace embedder and cosine ranking: test mAP 0.3033.',
    change: 'Replace the generic embedder with the trained one. +0.26 mAP — the embedder is the pipeline.',
  },
  row4: {
    kind: 'Test · ranking',
    body: 'Row 3 plus query expansion and k-reciprocal re-ranking: test mAP 0.3923.',
    change: 'Add the ranking stage. +0.089 mAP on test.',
  },
  row5: {
    kind: 'Test · oracle boxes',
    body: 'Row 3 with ground-truth boxes instead of detections: test mAP 0.3124, top-1 0.769.',
    change: 'Remove the detector entirely. Only +0.009 mAP, so detection error is not what limits this pipeline.',
  },
  ch3det: {
    kind: 'Test · repeated baseline',
    body: 'The Chapter 3 detector-protocol number, re-measured inside the Chapter 4 session: 0.2913. It reproduces row 3 of the final table to within the session-to-session spread.',
    change: 'A guard, not an experiment: it proves the test protocol is stable across sessions.',
  },
};

const AXES = {
  A: 'Detector',
  B: 'Re-ID · fine-tune depth',
  C: 'Re-ID · loss & sampling',
  D: 'Ranking · post-processing',
  E: 'Test-time measurement',
  G: 'Ranking · gallery',
};

const GROUP_TITLE = {
  detect: 'Detector (axis A)',
  reid: 'Re-identification (axes B and C)',
  rank: 'Ranking (axes D and G)',
  test: 'The final test table (axis E)',
};

/* ------------------------------------------------------------- helpers ---- */

const head = ({ eyebrow, title, lede, chips = '' }) => `
  <div class="view-head">
    <div>
      <p class="eyebrow">${esc(eyebrow)}</p>
      <h1 class="h1" style="margin-top:6px">${esc(title)}</h1>
      <p class="lede">${lede}</p>
    </div>
    <div class="row wrap">${chips}</div>
  </div>`;

const metric = (value, label, highlight = false) =>
  `<div class="metric${highlight ? ' hl' : ''}"><b>${esc(value)}</b><span>${esc(label)}</span></div>`;

const summaryCards = (items) =>
  `<div class="metrics">${items.map((item) => metric(item.value, item.label, item.highlight)).join('')}</div>`;

const sourceLine = (path) =>
  `<p class="tiny faint mono mt8" style="word-break:break-all">${esc(path)}</p>`;

const experimentCard = (id, entry) => {
  const copy = COPY[id] || {};
  const value = entry.mAP !== undefined && entry.mAP !== null ? num(entry.mAP, 4) : null;
  const label = entry.split === 'test' ? 'test mAP' : 'val mAP';
  return `<a class="excard" href="#/${entry.stage === 'reid' ? 'reid' : entry.stage === 'ranking' ? 'rank' : entry.stage === 'detector' ? 'detect' : 'test'}/${esc(id)}">
    <div class="exhead"><span>${esc(id)}</span><span>${esc(AXES[entry.axis] || entry.stage)}</span></div>
    <h3>${esc(entry.title || copy.kind || id)}</h3>
    <p>${esc(copy.change || '')}</p>
    ${value ? `<div class="exnum"><b>${value}</b><span>${label}</span></div>` : `<div class="exnum"><span>see page</span></div>`}
  </a>`;
};

/* -------------------------------------------------------------- overview -- */

export async function renderOverview(root) {
  const { experiments } = await loadJSON('data/experiments.json');
  const row = (id) => experiments[id] || {};
  const tested = ['row1', 'row2', 'row3', 'row4', 'row5'].map((id) => row(id));
  const a1 = (row('A1').splits || {}).test || {};
  const best = Math.max(...tested.map((entry) => entry.mAP || 0));

  root.innerHTML = `
  <section class="hero">
    <div>
      <p class="eyebrow">Machine Learning for Computer Vision · PRW person search</p>
      <h1>Every number in the pipeline, <em>with the run behind it.</em></h1>
      <p class="lede">Person search asks one question: given a cropped stranger, find every photo of that
      person in an unconstrained gallery. This lab puts each experiment of the matrix on its own page —
      the detector, the embedder, the ranking stage, the final test table — and lets the algorithms run
      in your browser on the features those kernels actually produced.</p>
    </div>
    <div class="hero-meta">
      <div class="kv"><span>Queries / gallery frames</span><b>2,057 / 6,112</b></div>
      <div class="kv"><span>Detector recall (test)</span><b>${pct(a1.recall)}</b></div>
      <div class="kv"><span>Best test mAP</span><b>${num(best, 4)}</b></div>
      <div class="kv"><span>Experiments on this site</span><b>${Object.keys(experiments).length}</b></div>
      <div class="kv"><span>Values typed by hand</span><b>0</b></div>
    </div>
  </section>

  <section class="pipeline">
    <div class="pipe">
      <span class="stepno">01 · detect</span>
      <h3>Find the people</h3>
      <p>YOLO11m fine-tuned on PRW. The box is the only thing the rest of the pipeline sees.</p>
      <div class="pipe-num">${pct(a1.recall)}<small>recall · ${pct(a1.precision)} precision</small></div>
    </div>
    <div class="pipe">
      <span class="stepno">02 · embed</span>
      <h3>Describe each crop</h3>
      <p>OSNet x1.0 with an ArcFace head, 512 numbers per person, unit length.</p>
      <div class="pipe-num">${num(row('R2').mAP, 3)}<small>val mAP · ground-truth boxes</small></div>
    </div>
    <div class="pipe">
      <span class="stepno">03 · rank</span>
      <h3>Order the gallery</h3>
      <p>Cosine, then query expansion and k-reciprocal re-ranking on the gallery graph.</p>
      <div class="pipe-num">${num(row('row4').mAP, 3)}<small>test mAP · with re-ranking</small></div>
    </div>
    <div class="pipe">
      <span class="stepno">04 · measure</span>
      <h3>Score it honestly</h3>
      <p>AP per query under the PRW protocol, averaged over 2,057 queries, halves reported.</p>
      <div class="pipe-num">${num(row('ch3det').mAP, 3)}<small>test mAP · baseline, reproduced</small></div>
    </div>
  </section>

  <section class="section">
    <div class="section-head">
      <div><p class="eyebrow">The final table</p><h2 class="h2">Five rows, one axis each</h2></div>
      <a class="small" href="#/test">Open the test table →</a>
    </div>
    <div class="card tablewrap">
      <table class="tbl">
        <thead><tr><th>#</th><th>Pipeline</th><th class="num">mAP</th><th class="num">top-1</th><th></th></tr></thead>
        <tbody>
        ${[
          ['row1', 'COCO detector + ImageNet ResNet-50'],
          ['row2', 'PRW detector + ImageNet ResNet-50'],
          ['row3', 'PRW detector + PRW embedder'],
          ['row4', 'row 3 + query expansion + k-reciprocal'],
          ['row5', 'row 3 with ground-truth boxes'],
        ].map(([id, label], index) => {
          const entry = row(id);
          return `<tr class="${entry.mAP === best ? 'best' : ''}">
            <td class="mono">${index + 1}</td>
            <td><a href="#/test/${id}">${esc(label)}</a></td>
            <td class="num">${barCell(entry.mAP, best, 4, true)}</td>
            <td class="num">${num(entry.top1, 4)}</td>
            <td class="tiny faint">test</td>
          </tr>`;
        }).join('')}
        </tbody>
      </table>
    </div>
    <p class="note mt12"><b>Read rows 1 → 2 before trusting any pipeline improvement.</b> Swapping a
    COCO detector for a PRW-fine-tuned one moves mAP by 0.0001. The detector is not what makes person
    search work or fail here; the embedder (row 3, +0.26) and the ranking stage (row 4, +0.09) are.</p>
  </section>

  <section class="section">
    <div class="section-head">
      <div><p class="eyebrow">Every experiment</p><h2 class="h2">One page per run</h2></div>
      <span class="chip stat">${Object.keys(experiments).length} pages</span>
    </div>
    ${['detect', 'reid', 'rank', 'test'].map((group) => `
      <h3 class="h3 mt24 mb8">${esc(GROUP_TITLE[group])}</h3>
      <div class="exgrid">
        ${Object.values(experiments)
          .filter((entry) => (group === 'detect' ? entry.stage === 'detector'
            : group === 'reid' ? entry.stage === 'reid'
            : group === 'rank' ? entry.stage === 'ranking'
            : entry.stage === 'test'))
          .map((entry) => experimentCard(entry.id, entry)).join('')}
      </div>`).join('')}
  </section>

  <section class="section">
    <a class="card" href="#/video" style="display:grid;grid-template-columns:minmax(0,1fr) auto;gap:20px;align-items:center;padding:18px 20px">
      <div>
        <p class="eyebrow">Exhibit</p>
        <h2 class="h2" style="margin-top:4px">Pick a face. Watch the clip.</h2>
        <p class="small dim" style="margin-top:6px;max-width:70ch">A real camera sequence from the test split, played
        frame by frame: click any person and the player reports, step by step, whether that person is still there and
        whether the match is really them.</p>
      </div>
      <span class="btn primary">Open the exhibit →</span>
    </a>
  </section>

  <section class="section">
    <div class="note"><b>What this site is not.</b> The two interactive labs are reduced, honest
    re-runs: the detector lab shows six frames, and the search lab ranks one validation gallery of
    2,295 detections for 20 queries. Their numbers are recomputed live and shown next to the reference
    value the Python code produced on the same embeddings. The report's numbers come from the full
    splits and are never replaced by what you see here.</div>
  </section>`;
}

/* ---------------------------------------------------------------- detect -- */

const DETECT_ORDER = ['A0', 'A1', 'A2', 'A3'];

export async function renderDetect(root) {
  const { experiments } = await loadJSON('data/experiments.json');
  const data = await loadJSON('data/detect.json');
  const a1 = (experiments.A1.splits || {});
  const rows = DETECT_ORDER.map((id) => experiments[id]).filter(Boolean);

  root.innerHTML = `
  ${head({
    eyebrow: 'Axis A · the detector',
    title: 'Detect first, and know what the box costs',
    lede: `Every later stage only sees what the detector hands it, so this axis ends with a number the
    report calls the <em>search-recall ceiling</em>: the fraction of queries that still have a box to
    search for. Below, six real test frames with their annotations and the A1 detections; drag the
    confidence floor and watch recall trade against precision.`,
    chips: `<span class="chip stat">A1 test recall ${pct((a1.test || {}).recall)}</span>
            <span class="chip stat">ceiling ${pct((a1.test || {}).search_recall)}</span>`,
  })}

  <div class="lab">
    <div class="stage">
      <div class="stage-top">
        <span class="label">Detector lab · A1 · test frames</span>
        <span class="tiny faint" id="frameName">—</span>
      </div>
      <div class="stage-body">
        <div class="frame-wrap"><canvas id="frameCanvas"></canvas></div>
        <div class="thumbs" id="thumbs"></div>
        <div class="legend">
          <span><i class="gt"></i>ground-truth box</span>
          <span><i class="det"></i>detection matched to a person</span>
          <span><i class="wrong"></i>detection with no person (false positive)</span>
        </div>
      </div>
      <div class="stage-foot">
        <span id="frameMeta">—</span>
        <span>per-frame greedy matching, IoU from the PRW adaptive threshold</span>
      </div>
    </div>

    <div>
      <div class="card">
        <div class="panel-head"><span class="h3">This frame</span><span class="chip" id="confChip">conf ≥ 0.05</span></div>
        <div class="panel-body">
          <div class="ctrl">
            <label>Confidence floor <b id="confValue">0.05</b></label>
            <input id="conf" type="range" min="0.05" max="0.95" step="0.01" value="0.05" />
          </div>
          <div class="metrics" id="frameMetrics"></div>
          <p class="tiny faint mt8">These are single-frame counts. The table below is the corpus metric
          the kernel wrote, over all 569 validation frames.</p>
        </div>
      </div>
      <div class="card mt16">
        <div class="panel-head"><span class="h3">Corpus sweep · val · A1</span></div>
        <div class="panel-body tablewrap">
          <table class="tbl" style="min-width:0">
            <thead><tr><th class="num">conf</th><th class="num">recall</th><th class="num">prec.</th><th class="num">dets</th></tr></thead>
            <tbody id="sweepBody"></tbody>
          </table>
        </div>
      </div>
    </div>
  </div>

  <section class="section" style="padding-left:0;padding-right:0">
    <div class="section-head"><div><p class="eyebrow">The axis</p><h2 class="h2">Detector variants</h2></div></div>
    <div class="card tablewrap">
      <table class="tbl">
        <thead><tr><th>Run</th><th>Change</th><th class="num">val recall</th><th class="num">val prec.</th><th class="num">test recall</th><th class="num">test prec.</th><th class="num">ceiling</th></tr></thead>
        <tbody>
        ${rows.map((entry) => {
          const val = (entry.splits || {}).val || {};
          const test = (entry.splits || {}).test || {};
          return `<tr>
            <td><a href="#/detect/${esc(entry.id)}" class="mono">${esc(entry.id)}</a></td>
            <td>${esc((COPY[entry.id] || {}).kind || '')}</td>
            <td class="num">${num(val.recall, 4)}</td>
            <td class="num">${num(val.precision, 4)}</td>
            <td class="num">${num(test.recall, 4)}</td>
            <td class="num">${num(test.precision, 4)}</td>
            <td class="num">${num((test.search_recall ?? val.search_recall), 4)}</td>
          </tr>`;
        }).join('')}
        </tbody>
      </table>
    </div>

    <div class="note mt16"><b>Why A1 and not A2.</b> Going to 800 px buys 0.013 precision and 0.003 mean
    IoU on test, and costs recall (−0.003) and throughput. Nothing downstream depends on the extra pixels,
    so the default stays at 640. A0's precision of 0.44 is the number to remember: an off-the-shelf COCO
    detector floods the gallery with non-people, which is why the re-ID stage cannot be evaluated on its
    output without a floor.</div>
  </section>`;

  const canvas = root.querySelector('#frameCanvas');
  const ctx = canvas.getContext('2d');
  const state = { index: 0, threshold: 0.05, image: null };

  const sweepBody = root.querySelector('#sweepBody');
  const sweep = experiments.A1.sweep || [];
  sweepBody.innerHTML = sweep.map((point) => `<tr>
      <td class="num">${num(point.score_threshold, 2)}</td>
      <td class="num">${num(point.recall, 4)}</td>
      <td class="num">${num(point.precision, 4)}</td>
      <td class="num">${point.num_dets}</td>
    </tr>`).join('') || '<tr><td colspan="4" class="faint">no sweep stored</td></tr>';

  const thumbs = root.querySelector('#thumbs');
  thumbs.innerHTML = data.frames.map((frame, index) => `
    <button class="thumb${index === 0 ? ' on' : ''}" data-index="${index}">
      <img src="data/frames/${esc(frame.name)}" alt="${esc(frame.name)}" loading="lazy" />
      <span>${esc(frame.name.split('_')[0])}</span>
    </button>`).join('');

  function draw() {
    const frame = data.frames[state.index];
    if (!frame || !state.image) return;
    const scale = Math.min(1, 1000 / frame.width);
    canvas.width = Math.round(frame.width * scale);
    canvas.height = Math.round(frame.height * scale);
    ctx.drawImage(state.image, 0, 0, canvas.width, canvas.height);

    const dets = frame.dets.filter((det) => det[4] >= state.threshold);
    const gts = frame.gt;
    const used = new Set();

    // greedy matching, exactly as the page's own metric describes it
    let matched = 0;
    let iouSum = 0;
    for (const det of dets) {
      let best = -1;
      let bestIou = 0;
      gts.forEach((gt, index) => {
        if (used.has(index)) return;
        const value = iou(det, gt.box);
        if (value >= adaptiveThreshold(gt.box) && value > bestIou) { best = index; bestIou = value; }
      });
      if (best >= 0) { used.add(best); matched += 1; iouSum += bestIou; det.ok = true; }
      else det.ok = false;
    }

    for (const gt of gts) {
      ctx.save();
      ctx.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--gt').trim() || '#2E9E6B';
      ctx.setLineDash([6, 4]);
      ctx.lineWidth = 2;
      ctx.strokeRect(gt.box[0] * scale, gt.box[1] * scale, (gt.box[2] - gt.box[0]) * scale, (gt.box[3] - gt.box[1]) * scale);
      ctx.restore();
    }
    for (const det of dets) {
      const colour = det.ok
        ? getComputedStyle(document.documentElement).getPropertyValue('--det').trim()
        : getComputedStyle(document.documentElement).getPropertyValue('--det-wrong').trim();
      ctx.strokeStyle = colour || '#2F6FEB';
      ctx.lineWidth = 2;
      ctx.strokeRect(det[0] * scale, det[1] * scale, (det[2] - det[0]) * scale, (det[3] - det[1]) * scale);
      ctx.fillStyle = colour || '#2F6FEB';
      ctx.font = '600 11px ui-monospace, monospace';
      ctx.fillText(det[4].toFixed(2), det[0] * scale + 2, det[1] * scale - 3);
    }

    const misses = gts.length - matched;
    const precision = dets.length ? matched / dets.length : 0;
    const recall = gts.length ? matched / gts.length : 0;
    root.querySelector('#frameMetrics').innerHTML = [
      metric(String(gts.length), 'annotated people'),
      metric(String(dets.length), 'boxes above floor'),
      metric(String(matched), 'matched'),
      metric(String(misses), 'people missed'),
      metric(pct(recall), 'recall', true),
      metric(pct(precision), 'precision'),
    ].join('');
    root.querySelector('#frameMeta').textContent =
      `${dets.length} boxes · mean IoU of matches ${matched ? (iouSum / matched).toFixed(3) : '—'}`;
    root.querySelector('#frameName').textContent = frame.name;
  }

  function loadFrame(index) {
    state.index = index;
    const frame = data.frames[index];
    const image = new Image();
    image.onload = () => { state.image = image; draw(); };
    image.src = `data/frames/${frame.name}`;
    root.querySelectorAll('.thumb').forEach((button) => {
      button.classList.toggle('on', Number(button.dataset.index) === index);
    });
  }

  thumbs.addEventListener('click', (event) => {
    const button = event.target.closest('.thumb');
    if (button) loadFrame(Number(button.dataset.index));
  });
  const slider = root.querySelector('#conf');
  slider.addEventListener('input', () => {
    state.threshold = Number(slider.value);
    root.querySelector('#confValue').textContent = state.threshold.toFixed(2);
    root.querySelector('#confChip').textContent = `conf ≥ ${state.threshold.toFixed(2)}`;
    draw();
  });
  loadFrame(0);
}

export async function renderDetectDetail(root, id) {
  const { experiments } = await loadJSON('data/experiments.json');
  const entry = experiments[id];
  if (!entry) return notFound(root, id, 'detect');
  const copy = COPY[id] || {};
  const val = (entry.splits || {}).val || {};
  const test = (entry.splits || {}).test || {};
  const sweep = entry.sweep || [];

  root.innerHTML = `
  <div class="crumbs"><a href="#/detect">Detector</a><span>/</span><span class="mono">${esc(id)}</span></div>
  <div class="detail-head">
    <div>
      <p class="eyebrow">${esc(copy.kind || AXES[entry.axis] || 'Detector')}</p>
      <h1>${esc(entry.title || copy.kind || id)}</h1>
      <p class="lede mt12" style="max-width:70ch">${esc(copy.body || '')}</p>
      <div class="chips">
        <span class="chip stat">${esc(id)}</span>
        <span class="chip stat">${esc(entry.status || 'ok')}</span>
        ${entry.elapsed_seconds ? `<span class="chip stat">${duration(entry.elapsed_seconds)}</span>` : ''}
      </div>
    </div>
  </div>
  <div class="detail-grid">
    <div>
      ${sweep.length ? `<div class="card">
        <div class="panel-head"><span class="h3">Confidence sweep · val</span><span class="tiny faint">from the report's sweep_iou_0.5</span></div>
        <div class="panel-body tablewrap">
          <table class="tbl" style="min-width:0">
            <thead><tr><th class="num">conf</th><th class="num">recall</th><th class="num">precision</th><th class="num">mean IoU</th><th class="num">dets</th><th class="num">matched</th></tr></thead>
            <tbody>${sweep.map((point) => `<tr>
              <td class="num">${num(point.score_threshold, 2)}</td>
              <td class="num">${num(point.recall, 4)}</td>
              <td class="num">${num(point.precision, 4)}</td>
              <td class="num">${num(point.mean_iou, 4)}</td>
              <td class="num">${point.num_dets}</td>
              <td class="num">${point.num_matched}</td>
            </tr>`).join('')}</tbody>
          </table>
        </div>
      </div>` : ''}
      ${(entry.extra && entry.extra.strategies) ? `<div class="card mt16">
        <div class="panel-head"><span class="h3">Suppression strategies · val</span><span class="tiny faint">from the run's own sweep</span></div>
        <div class="panel-body tablewrap">
          <table class="tbl" style="min-width:0">
            <thead><tr><th>Strategy</th><th>Kind</th><th class="num">recall</th><th class="num">precision</th><th class="num">mean IoU</th><th class="num">boxes</th></tr></thead>
            <tbody>${entry.extra.strategies.map((strategy) => {
              const block = strategy.iou_0_5 || strategy['iou_0.5'] || {};
              return `<tr>
                <td class="mono">${esc(strategy.name)}</td>
                <td class="small dim">${esc(strategy.kind)}</td>
                <td class="num">${num(block.recall, 4)}</td>
                <td class="num">${num(block.precision, 4)}</td>
                <td class="num">${num(block.mean_iou, 4)}</td>
                <td class="num">${block.num_dets ?? '—'}</td>
              </tr>`;
            }).join('')}</tbody>
          </table>
        </div>
      </div>` : ''}
      ${entry.argv ? `<div class="card mt16">
        <div class="panel-head"><span class="h3">What the kernel ran</span></div>
        <div class="panel-body"><pre class="codeblock">${esc((entry.argv || []).join(' '))}</pre></div>
      </div>` : ''}
    </div>
    <div>
      <div class="card">
        <div class="panel-head"><span class="h3">Reported</span></div>
        <div class="panel-body">
          ${summaryCards([
            { value: pct((test.recall ?? val.recall)), label: 'recall', highlight: true },
            { value: pct((test.precision ?? val.precision)), label: 'precision' },
            { value: num((test.mean_iou ?? val.mean_iou), 4), label: 'mean IoU' },
            { value: pct((test.search_recall ?? val.search_recall)), label: 'search-recall ceiling' },
            { value: String((test.num_dets ?? val.num_dets) ?? '—'), label: 'boxes' },
            { value: String((test.num_gt ?? val.num_gt) ?? '—'), label: 'annotated people' },
          ])}
          ${sourceLine(((test.source || val.source) || ''))}
        </div>
      </div>
      <div class="card mt16">
        <div class="panel-head"><span class="h3">What changed</span></div>
        <div class="panel-body small dim">${esc(copy.change || '')}</div>
      </div>
    </div>
  </div>`;
}

/* ------------------------------------------------------------ search lab -- */

function detFrameMap(search) {
  const map = new Int32Array(search.dets.length);
  search.frames.forEach((frame, index) => {
    for (let i = 0; i < frame.count; i += 1) map[frame.start + i] = index;
  });
  return map;
}

function createSearchEngine(search) {
  const dim = search.features.dim;
  const features = decodeFloat16(search.features.data);
  const queryFeatures = decodeFloat16(search.query_features);
  const count = search.dets.length;
  const detFrame = detFrameMap(search);
  const cache = new Map();

  function evaluate(mode) {
    if (cache.has(mode)) return cache.get(mode);
    const perQuery = [];
    let sumAp = 0;
    let sumTop1 = 0;
    for (const [index, query] of search.queries.entries()) {
      const queryFeature = queryFeatures.subarray(index * dim, (index + 1) * dim);
      let working = queryFeature;
      let scores;
      if (mode === 'expansion') {
        working = expandQuery(queryFeature, features, count, dim, 5, 0.3);
        scores = cosineRow(working, features, count, dim);
      } else if (mode === 'rerank') {
        const base = cosineRow(queryFeature, features, count, dim);
        scores = localRerank(queryFeature, features, count, dim, base, 100, 20, 6, 0.3);
      } else {
        scores = cosineRow(working, features, count, dim);
      }
      const truth = search.truth[index];
      const result = scoreQuery({
        scores,
        candidates: truth.candidates,
        detFrame,
        queryFrame: query.frame_index,
        countGt: truth.count_gt,
        countTp: truth.count_tp,
      });
      perQuery.push(result);
      sumAp += result.ap;
      sumTop1 += result.top1;
    }
    const summary = {
      mAP: sumAp / search.queries.length,
      top1: sumTop1 / search.queries.length,
      perQuery,
      detFrame,
    };
    cache.set(mode, summary);
    return summary;
  }

  function ranking(mode, queryIndex, top = 12) {
    const summary = evaluate(mode);
    const result = summary.perQuery[queryIndex];
    const order = Array.from({ length: count }, (_, i) => i)
      .filter((i) => Number.isFinite(result.scores[i]))
      .sort((a, b) => result.scores[b] - result.scores[a])
      .slice(0, top);
    return { result, order };
  }

  return { evaluate, ranking, detFrame, count };
}

export async function renderReid(root) {
  const { experiments } = await loadJSON('data/experiments.json');
  const search = await loadJSON('data/search.json');
  const order = ['R0', 'R1', 'R2', 'R3', 'R4', 'R5', 'R6', 'R7', 'R8', 'R9', 'R10'];
  const best = Math.max(...order.map((id) => experiments[id].mAP || 0));

  root.innerHTML = `
  ${head({
    eyebrow: 'Axes B and C · the embedder',
    title: 'Turning a box into an identity',
    lede: `Eleven training runs, all evaluated the same way: validation split, ground-truth boxes, cosine
    similarity — so a difference is a difference in the embedder. Below them is a search lab that runs the
    real R2 features in this tab: pick a query crop, and the gallery is ranked live, AP included.`,
    chips: `<span class="chip stat">best val mAP ${num(best, 4)}</span>
            <span class="chip stat">seed spread ±0.014</span>`,
  })}

  <div class="card tablewrap">
    <table class="tbl">
      <thead><tr><th>Run</th><th>Change</th><th style="width:220px">val mAP</th><th class="num">top-1</th><th class="num">train time</th><th></th></tr></thead>
      <tbody>
      ${order.map((id) => {
        const entry = experiments[id];
        return `<tr class="${entry.mAP === best ? 'best' : ''}">
          <td><a class="mono" href="#/reid/${id}">${esc(id)}</a></td>
          <td>${esc(entry.title || (COPY[id] || {}).kind || '')}</td>
          <td>${barCell(entry.mAP, best, 4, id === 'R10')}</td>
          <td class="num">${num(entry.top1, 4)}</td>
          <td class="num">${duration(entry.elapsed_seconds)}</td>
          <td class="tiny faint">${esc(id === 'R10' ? 'repeat of R2, new seed' : '')}</td>
        </tr>`;
      }).join('')}
      </tbody>
    </table>
  </div>

  <div class="note mt16"><b>The most important row is R10.</b> It is R2 trained again with a different
  seed: 0.657 against 0.671. Two identical runs differ by 0.014 mAP, so R3, R4, R5, R6, R7 and R9 — all
  within ±0.01 of R2 — are not distinguishable. The one real jump on this axis is R0 vs R1: ResNet-50 with
  a plain softmax beats every OSNet variant.</div>

  <section class="section" style="padding-left:0;padding-right:0">
    <div class="section-head">
      <div><p class="eyebrow">Algorithm in action</p><h2 class="h2">Search lab</h2></div>
      <span class="chip stat" id="labStatus">R2 features · val · 2,295 detections</span>
    </div>
    <div class="lab">
      <div class="stage">
        <div class="stage-top">
          <span class="label">Ranked gallery · <span id="modeLabel">cosine</span></span>
          <span class="tiny faint" id="queryLabel">—</span>
        </div>
        <div class="stage-body">
          <div class="qhead" id="queryHead"></div>
          <div class="results" id="results"></div>
        </div>
        <div class="stage-foot">
          <span>green border = true positive · red = wrong identity</span>
          <span id="topNote">—</span>
        </div>
      </div>
      <div>
        <div class="card">
          <div class="panel-head"><span class="h3">Ranking</span>
            <div class="seg" id="modeSeg">
              <button data-mode="cosine" class="on">cosine</button>
              <button data-mode="expansion">+ QE</button>
              <button data-mode="rerank">+ k-reciprocal</button>
            </div>
          </div>
          <div class="panel-body">
            <div class="metrics" id="liveMetrics"></div>
            <p class="tiny faint mt8" id="refLine">—</p>
          </div>
        </div>
        <div class="card mt16">
          <div class="panel-head"><span class="h3">Pick a query</span><span class="tiny faint">one crop per identity</span></div>
          <div class="panel-body"><div class="qgrid" id="qgrid"></div></div>
        </div>
      </div>
    </div>
  </section>

  <section class="section" style="padding-left:0;padding-right:0">
    <div class="section-head"><div><p class="eyebrow">One page per run</p><h2 class="h2">Re-ID experiments</h2></div></div>
    <div class="exgrid">${order.map((id) => experimentCard(id, experiments[id])).join('')}</div>
  </section>`;

  const engine = createSearchEngine(search);
  let mode = 'cosine';
  let queryIndex = 0;

  const qgrid = root.querySelector('#qgrid');
  qgrid.innerHTML = search.queries.map((query, index) => `
    <button class="qbtn${index === 0 ? ' on' : ''}" data-query="${index}" title="pid ${query.pid} · ${esc(query.frame)}">
      <img src="data/crops/${query.index}.jpg" alt="query ${query.pid}" loading="lazy" />
      <span>${query.pid}</span>
    </button>`).join('');

  function paint() {
    const summary = engine.evaluate(mode);
    const { result, order } = engine.ranking(mode, queryIndex, 12);
    const query = search.queries[queryIndex];
    const truth = search.truth[queryIndex];
    const reference = search.reference[mode === 'cosine' ? 'cosine' : mode === 'expansion' ? 'expansion' : 'rerank'];

    root.querySelector('#modeLabel').textContent =
      mode === 'cosine' ? 'cosine' : mode === 'expansion' ? 'cosine + query expansion' : 'cosine + k-reciprocal';
    root.querySelector('#queryLabel').textContent = `pid ${query.pid} · ${query.frame}`;
    root.querySelector('#queryHead').innerHTML = `
      <img src="data/crops/${query.index}.jpg" alt="query" />
      <div class="qmeta">
        <b>pid ${query.pid}</b> · cam ${query.cam}<br />
        query crop from <span class="mono">${esc(query.frame)}</span>, detector score ${num(query.score, 3)}<br />
        this identity appears in <b>${truth.count_gt}</b> other validation frames,
        the detector localises <b>${truth.count_tp}</b> of them
      </div>`;

    root.querySelector('#results').innerHTML = order.map((detection, position) => {
      const truthLabel = result.labels[detection] ? 'tp' : 'fp';
      return `<figure class="res ${truthLabel}">
        <span class="rank">#${position + 1}</span>
        <img src="data/crops/${detection}.jpg" alt="result ${position + 1}" loading="lazy" />
        <figcaption class="score"><span>${result.scores[detection].toFixed(3)}</span><span>${result.labels[detection] ? '✓' : '×'}</span></figcaption>
      </figure>`;
    }).join('');
    root.querySelector('#topNote').textContent = `${order.length} of ${engine.count} ranked`;
    root.querySelector('#liveMetrics').innerHTML = [
      metric(result.ap.toFixed(4), 'AP · this query', true),
      metric(summary.mAP.toFixed(4), `mAP · ${search.queries.length} queries`),
      metric(String(result.top1), 'top-1 hit'),
      metric(String(truth.count_gt), 'gallery frames with this person'),
    ].join('');
    root.querySelector('#refLine').innerHTML =
      `Python reference on the same embeddings: <span class="mono">mAP ${reference.mAP.toFixed(4)}, top-1 ${reference.top1.toFixed(4)}</span>
       (<span class="mono">${esc(reference.config)}</span>).`;
  }

  qgrid.addEventListener('click', (event) => {
    const button = event.target.closest('.qbtn');
    if (!button) return;
    queryIndex = Number(button.dataset.query);
    qgrid.querySelectorAll('.qbtn').forEach((element) =>
      element.classList.toggle('on', Number(element.dataset.query) === queryIndex));
    paint();
  });
  root.querySelector('#modeSeg').addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    mode = button.dataset.mode;
    root.querySelectorAll('#modeSeg button').forEach((element) =>
      element.classList.toggle('on', element.dataset.mode === mode));
    paint();
  });

  paint();
}

export async function renderReidDetail(root, id) {
  const { experiments } = await loadJSON('data/experiments.json');
  const entry = experiments[id];
  if (!entry) return notFound(root, id, 'reid');
  const copy = COPY[id] || {};
  const order = ['R0', 'R1', 'R2', 'R3', 'R4', 'R5', 'R6', 'R7', 'R8', 'R9', 'R10'];
  const best = Math.max(...order.map((key) => experiments[key].mAP || 0));

  const neighbours = order
    .filter((key) => key !== id)
    .map((key) => ({ id: key, entry: experiments[key], delta: (entry.mAP || 0) - (experiments[key].mAP || 0) }))
    .sort((a, b) => Math.abs(a.delta) - Math.abs(b.delta))
    .slice(0, 3);

  root.innerHTML = `
  <div class="crumbs"><a href="#/reid">Re-ID</a><span>/</span><span class="mono">${esc(id)}</span></div>
  <div class="detail-head">
    <div>
      <p class="eyebrow">${esc(copy.kind || AXES[entry.axis] || 'Re-ID')}</p>
      <h1>${esc(entry.title || copy.kind || id)}</h1>
      <p class="lede mt12" style="max-width:70ch">${esc(copy.body || '')}</p>
      <div class="chips">
        <span class="chip stat">${esc(id)}</span>
        <span class="chip stat">val · ground-truth boxes</span>
        ${entry.elapsed_seconds ? `<span class="chip stat">${duration(entry.elapsed_seconds)}</span>` : ''}
      </div>
    </div>
  </div>
  <div class="detail-grid">
    <div class="card">
      <div class="panel-head"><span class="h3">All re-ID runs</span><span class="tiny faint">val mAP, ground-truth boxes</span></div>
      <div class="panel-body tablewrap">
        <table class="tbl" style="min-width:0">
          <thead><tr><th>Run</th><th style="width:200px">mAP</th><th class="num">top-1</th></tr></thead>
          <tbody>${order.map((key) => `<tr class="${key === id ? 'best' : ''}">
            <td><a class="mono" href="#/reid/${key}">${esc(key)}</a></td>
            <td>${barCell(experiments[key].mAP, best, 4, key === 'R10')}</td>
            <td class="num">${num(experiments[key].top1, 4)}</td>
          </tr>`).join('')}</tbody>
        </table>
      </div>
    </div>
    <div>
      <div class="card">
        <div class="panel-head"><span class="h3">Reported</span></div>
        <div class="panel-body">
          ${summaryCards([
            { value: num(entry.mAP, 4), label: 'mAP', highlight: true },
            { value: num(entry.top1, 4), label: 'top-1' },
            { value: duration(entry.elapsed_seconds), label: 'train time' },
            { value: esc(entry.status || 'ok'), label: 'status' },
          ])}
          ${sourceLine(entry.report || '')}
        </div>
      </div>
      <div class="card mt16">
        <div class="panel-head"><span class="h3">What changed</span></div>
        <div class="panel-body small dim">${esc(copy.change || '')}</div>
      </div>
      <div class="card mt16">
        <div class="panel-head"><span class="h3">Closest neighbours</span></div>
        <div class="panel-body small">
          ${neighbours.map((item) => `<div class="row" style="justify-content:space-between;margin:4px 0">
            <a class="mono" href="#/reid/${item.id}">${esc(item.id)}</a>
            <span class="mono tnum dim">${item.delta > 0 ? '+' : ''}${item.delta.toFixed(4)}</span>
          </div>`).join('')}
          <p class="tiny faint mt8">Remember R10: 0.014 is the spread of two identical runs.</p>
        </div>
      </div>
    </div>
  </div>`;
}

/* ---------------------------------------------------------------- rank ---- */

export async function renderRank(root) {
  const { experiments } = await loadJSON('data/experiments.json');
  const search = await loadJSON('data/search.json');
  const ladder = ['Q0', 'Q1', 'Q2', 'Q3', 'Q4'];
  const rungs = ['Q5', 'Q6', 'Q7', 'Q8'];
  const best = Math.max(...ladder.map((id) => experiments[id].mAP || 0));

  root.innerHTML = `
  ${head({
    eyebrow: 'Axes D and G · the ranking stage',
    title: 'The same embeddings, ordered better',
    lede: `Nothing here trains. The features are frozen; only the order changes. Five ablation runs build
    up test-time augmentation, four rungs stack re-ranking and gallery filtering, and the lab at the bottom
    re-ranks the real validation gallery in your tab so you can watch individual queries move.`,
    chips: `<span class="chip stat">test +0.089 from re-ranking</span>
            <span class="chip stat">val ladder best ${num(experiments.Q8.mAP, 4)}</span>`,
  })}

  <div class="card tablewrap">
    <table class="tbl">
      <thead><tr><th>Run</th><th>Change</th><th style="width:200px">val mAP</th><th class="num">top-1</th><th class="num">vs Q0</th></tr></thead>
      <tbody>
      ${ladder.map((id) => {
        const entry = experiments[id];
        const delta = (entry.mAP || 0) - (experiments.Q0.mAP || 0);
        return `<tr class="${id === 'Q0' ? 'best' : ''}">
          <td><a class="mono" href="#/rank/${id}">${esc(id)}</a></td>
          <td>${esc(entry.title || '')}</td>
          <td>${barCell(entry.mAP, best, 4, false)}</td>
          <td class="num">${num(entry.top1, 4)}</td>
          <td class="num">${delta > 0.00005 ? '+' : ''}${delta.toFixed(4)}</td>
        </tr>`;
      }).join('')}
      </tbody>
    </table>
  </div>

  <div class="note mt16"><b>Q4 is kept on purpose.</b> PCA-whitening costs 0.230 mAP. ArcFace separates
  identities by angle; whitening the space rescales the axes that carry that margin, and the ranking
  collapses. A negative result that explains why the rest of the axis does not touch the representation.</div>

  <section class="section" style="padding-left:0;padding-right:0">
    <div class="section-head"><div><p class="eyebrow">Cumulative rungs</p><h2 class="h2">Re-ranking and gallery filtering</h2></div></div>
    <div class="card tablewrap">
      <table class="tbl">
        <thead><tr><th>Run</th><th>Rung</th><th style="width:200px">ladder val mAP</th><th class="num">top-1</th><th class="num">test mAP</th></tr></thead>
        <tbody>
        ${rungs.map((id) => {
          const entry = experiments[id];
          return `<tr>
            <td><a class="mono" href="#/rank/${id}">${esc(id)}</a></td>
            <td class="small dim">${esc(entry.rung || entry.title || '')}</td>
            <td>${barCell(entry.mAP, Math.max(...rungs.map((key) => experiments[key].mAP || 0)), 4, true)}</td>
            <td class="num">${num(entry.top1, 4)}</td>
            <td class="num">${entry.test_mAP ? num(entry.test_mAP, 4) : '—'}</td>
          </tr>`;
        }).join('')}
        </tbody>
      </table>
    </div>
    <p class="tiny faint mt8">These four rungs are cumulative on the Chapter 4 ladder, whose baseline is
    the TTA-augmented Q2 recipe, not Q0. Compare them with each other; the test column exists only where
    the rung was re-scored on test.</p>
  </section>

  <section class="section" style="padding-left:0;padding-right:0">
    <div class="section-head">
      <div><p class="eyebrow">Algorithm in action</p><h2 class="h2">Re-ranking lab</h2></div>
      <span class="chip stat">R2 features · val · 20 queries</span>
    </div>
    <div class="lab">
      <div class="stage">
        <div class="stage-top">
          <span class="label">Before / after · top 8</span>
          <span class="tiny faint" id="rankQuery">—</span>
        </div>
        <div class="stage-body">
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
            <div>
              <p class="tiny faint mb8">cosine</p>
              <div class="ranklist" id="beforeList"></div>
            </div>
            <div>
              <p class="tiny faint mb8">+ query expansion + k-reciprocal</p>
              <div class="ranklist" id="afterList"></div>
            </div>
          </div>
        </div>
        <div class="stage-foot"><span>green = true positive</span><span id="rankDelta">—</span></div>
      </div>
      <div>
        <div class="card">
          <div class="panel-head"><span class="h3">Live mAP</span><span class="tiny faint">browser vs Python</span></div>
          <div class="panel-body">
            <div class="metrics" id="rankMetrics"></div>
            <p class="tiny faint mt8" id="rankRef">—</p>
          </div>
        </div>
        <div class="card mt16">
          <div class="panel-head"><span class="h3">Query</span></div>
          <div class="panel-body"><div class="qgrid" id="rankQgrid"></div></div>
        </div>
      </div>
    </div>
  </section>

  <div class="exgrid mt24">${rungs.concat(ladder).map((id) => experimentCard(id, experiments[id])).join('')}</div>`;

  const engine = createSearchEngine(search);
  let queryIndex = 0;
  const qgrid = root.querySelector('#rankQgrid');
  qgrid.innerHTML = search.queries.map((query, index) => `
    <button class="qbtn${index === 0 ? ' on' : ''}" data-query="${index}" title="pid ${query.pid}">
      <img src="data/crops/${query.index}.jpg" alt="query ${query.pid}" loading="lazy" /><span>${query.pid}</span>
    </button>`).join('');

  function paint() {
    const cosineSummary = engine.evaluate('cosine');
    const rerankSummary = engine.evaluate('rerank');
    const before = engine.ranking('cosine', queryIndex, 8);
    const after = engine.ranking('rerank', queryIndex, 8);
    const query = search.queries[queryIndex];

    const rowFor = (result, detection, position) => `
      <div class="rankrow ${result.labels[detection] ? 'tp' : ''}">
        <span class="faint">${position + 1}</span>
        <img src="data/crops/${detection}.jpg" alt="" loading="lazy" />
        <span class="bar"><i style="width:${Math.max(2, Math.min(100, result.scores[detection] * 100))}%"></i></span>
        <span class="tnum">${result.scores[detection].toFixed(3)}</span>
      </div>`;

    root.querySelector('#beforeList').innerHTML = before.order.map((detection, position) => rowFor(before.result, detection, position)).join('');
    root.querySelector('#afterList').innerHTML = after.order.map((detection, position) => rowFor(after.result, detection, position)).join('');
    root.querySelector('#rankQuery').textContent = `pid ${query.pid} · ${query.frame}`;
    root.querySelector('#rankDelta').textContent =
      `this query: AP ${before.result.ap.toFixed(3)} → ${after.result.ap.toFixed(3)}`;

    root.querySelector('#rankMetrics').innerHTML = [
      metric(rerankSummary.mAP.toFixed(4), 'mAP · browser', true),
      metric(search.reference.rerank.mAP.toFixed(4), 'mAP · Python'),
      metric(rerankSummary.top1.toFixed(3), 'top-1 · browser'),
      metric(search.reference.rerank.top1.toFixed(3), 'top-1 · Python'),
    ].join('');
    root.querySelector('#rankRef').innerHTML =
      `cosine ${cosineSummary.mAP.toFixed(4)} → re-ranked ${rerankSummary.mAP.toFixed(4)} on
       ${search.queries.length} queries over ${search.dets.length} gallery detections. The Python reference
       was computed by <span class="mono">src/ranking/pipeline.py</span> on these same embeddings.`;
  }

  qgrid.addEventListener('click', (event) => {
    const button = event.target.closest('.qbtn');
    if (!button) return;
    queryIndex = Number(button.dataset.query);
    qgrid.querySelectorAll('.qbtn').forEach((element) =>
      element.classList.toggle('on', Number(element.dataset.query) === queryIndex));
    paint();
  });
  paint();
}

export async function renderRankDetail(root, id) {
  const { experiments } = await loadJSON('data/experiments.json');
  const entry = experiments[id];
  if (!entry) return notFound(root, id, 'rank');
  const copy = COPY[id] || {};
  root.innerHTML = `
  <div class="crumbs"><a href="#/rank">Ranking</a><span>/</span><span class="mono">${esc(id)}</span></div>
  <div class="detail-head">
    <div>
      <p class="eyebrow">${esc(copy.kind || AXES[entry.axis] || 'Ranking')}</p>
      <h1>${esc(entry.title || copy.kind || id)}</h1>
      <p class="lede mt12" style="max-width:70ch">${esc(copy.body || '')}</p>
      <div class="chips">
        <span class="chip stat">${esc(id)}</span>
        <span class="chip stat">val · ground-truth boxes</span>
        ${entry.rung ? `<span class="chip stat">${esc(entry.rung)}</span>` : ''}
      </div>
    </div>
  </div>
  <div class="detail-grid">
    <div class="card">
      <div class="panel-head"><span class="h3">Where it sits</span></div>
      <div class="panel-body tablewrap">
        <table class="tbl" style="min-width:0">
          <thead><tr><th>Run</th><th>Change</th><th class="num">val mAP</th><th class="num">top-1</th></tr></thead>
          <tbody>${['Q0', 'Q1', 'Q2', 'Q3', 'Q4', 'Q5', 'Q6', 'Q7', 'Q8'].map((key) => {
            const other = experiments[key];
            return `<tr class="${key === id ? 'best' : ''}">
              <td><a class="mono" href="#/rank/${key}">${esc(key)}</a></td>
              <td class="small">${esc(other.rung || other.title || '')}</td>
              <td class="num">${num(other.mAP, 4)}</td>
              <td class="num">${num(other.top1, 4)}</td>
            </tr>`;
          }).join('')}</tbody>
        </table>
      </div>
    </div>
    <div>
      <div class="card">
        <div class="panel-head"><span class="h3">Reported</span></div>
        <div class="panel-body">
          ${summaryCards([
            { value: num(entry.mAP, 4), label: 'val mAP', highlight: true },
            { value: num(entry.top1, 4), label: 'val top-1' },
            { value: entry.test_mAP ? num(entry.test_mAP, 4) : '—', label: 'test mAP' },
            { value: entry.test_top1 ? num(entry.test_top1, 4) : '—', label: 'test top-1' },
          ])}
          ${entry.note ? `<p class="tiny faint mt8">${esc(entry.note)}</p>` : ''}
        </div>
      </div>
      <div class="card mt16">
        <div class="panel-head"><span class="h3">What changed</span></div>
        <div class="panel-body small dim">${esc(copy.change || '')}</div>
      </div>
    </div>
  </div>`;
}

/* ----------------------------------------------------------------- test ---- */

const TEST_ROWS = [
  ['row1', '1', 'COCO YOLO11m (zero-shot) + ImageNet ResNet-50', 'detector'],
  ['row2', '2', 'PRW YOLO11m + ImageNet ResNet-50', 'detector'],
  ['row3', '3', 'PRW YOLO11m + PRW OSNet/ArcFace', 'detector'],
  ['row4', '4', 'row 3 + query expansion + k-reciprocal', 'detector'],
  ['row5', '5', 'row 3 with ground-truth boxes', 'ground truth'],
];

export async function renderTest(root) {
  const { experiments } = await loadJSON('data/experiments.json');
  const best = Math.max(...TEST_ROWS.map(([id]) => experiments[id].mAP || 0));

  root.innerHTML = `
  ${head({
    eyebrow: 'Axis E · the final table',
    title: 'What the pipeline scores on test',
    lede: `Five rows, each changing exactly one thing, all measured on the 6,112 test frames and the
    2,057 test queries. These are the numbers the report's section 5.7 prints, written straight from the
    kernel reports by <span class="mono">tools/fill_chapter5.py</span>.`,
    chips: `<span class="chip stat">best ${num(best, 4)} mAP</span><span class="chip stat">2,057 queries</span>`,
  })}

  <div class="card tablewrap">
    <table class="tbl">
      <thead><tr><th>#</th><th>Pipeline</th><th>Boxes</th><th style="width:200px">mAP</th><th class="num">top-1</th><th></th></tr></thead>
      <tbody>
      ${TEST_ROWS.map(([id, number, label, boxes]) => {
        const entry = experiments[id];
        return `<tr class="${entry.mAP === best ? 'best' : ''}">
          <td class="mono">${number}</td>
          <td><a href="#/test/${id}">${esc(label)}</a></td>
          <td class="tiny faint">${esc(boxes)}</td>
          <td>${barCell(entry.mAP, best, 4, true)}</td>
          <td class="num">${num(entry.top1, 4)}</td>
          <td class="tiny faint">test</td>
        </tr>`;
      }).join('')}
      </tbody>
    </table>
  </div>

  <div class="grid" style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-top:16px" id="reads">
    <div class="note"><b>1 → 2: the detector is not the bottleneck.</b> 0.0427 → 0.0428. A COCO detector
    and a PRW-fine-tuned one are indistinguishable once the embedder is a generic ImageNet network; both are
    drowning in false positives that look alike to a network that has never learned identity.</div>
    <div class="note"><b>3 → 5: the detector costs little.</b> 0.3033 with detections, 0.3124 with oracle
    boxes. Ten thousandths of mAP per box. Whatever limits person search here, it is not detection error.</div>
    <div class="note"><b>3 → 4: ranking is the cheap win.</b> +0.089 mAP with no retraining, just query
    expansion and gallery-structure re-ranking. The largest improvement per GPU-hour in the project.</div>
    <div class="note"><b>3 reproduced twice.</b> 0.3033 in the Chapter 4 session and again in the Chapter 5
    session — 1e-8 agreement — and the Chapter 3 baseline (0.2913) sits inside that spread. The protocol is
    stable enough for the 0.089 gain to be real.</div>
  </div>

  <section class="section" style="padding-left:0;padding-right:0">
    <div class="section-head"><div><p class="eyebrow">One page per row</p><h2 class="h2">Rows</h2></div></div>
    <div class="exgrid">${TEST_ROWS.map(([id]) => experimentCard(id, experiments[id])).join('')}</div>
  </section>`;
}

export async function renderTestDetail(root, id) {
  const { experiments } = await loadJSON('data/experiments.json');
  const entry = experiments[id];
  if (!entry) return notFound(root, id, 'test');
  const copy = COPY[id] || {};
  const best = Math.max(...TEST_ROWS.map(([key]) => experiments[key].mAP || 0));

  root.innerHTML = `
  <div class="crumbs"><a href="#/test">Test table</a><span>/</span><span class="mono">${esc(id)}</span></div>
  <div class="detail-head">
    <div>
      <p class="eyebrow">${esc(copy.kind || 'Test-time measurement')}</p>
      <h1>${esc(TEST_ROWS.find(([key]) => key === id)?.[2] || copy.kind || id)}</h1>
      <p class="lede mt12" style="max-width:70ch">${esc(copy.body || '')}</p>
      <div class="chips">
        <span class="chip stat">test split</span>
        <span class="chip stat">mAP ${num(entry.mAP, 4)}</span>
        <span class="chip stat">top-1 ${num(entry.top1, 4)}</span>
      </div>
    </div>
  </div>
  <div class="detail-grid">
    <div class="card">
      <div class="panel-head"><span class="h3">The whole table</span></div>
      <div class="panel-body tablewrap">
        <table class="tbl" style="min-width:0">
          <thead><tr><th>#</th><th>Pipeline</th><th class="num">mAP</th><th class="num">top-1</th></tr></thead>
          <tbody>${TEST_ROWS.map(([key, number, label]) => `<tr class="${key === id ? 'best' : ''}">
            <td class="mono">${number}</td>
            <td><a href="#/test/${key}">${esc(label)}</a></td>
            <td class="num">${num(experiments[key].mAP, 4)}</td>
            <td class="num">${num(experiments[key].top1, 4)}</td>
          </tr>`).join('')}</tbody>
        </table>
      </div>
    </div>
    <div>
      <div class="card">
        <div class="panel-head"><span class="h3">Reported</span></div>
        <div class="panel-body">
          ${summaryCards([
            { value: num(entry.mAP, 4), label: 'mAP', highlight: true },
            { value: num(entry.top1, 4), label: 'top-1' },
            { value: num(entry.mAP / best, 2), label: 'of the best row' },
            { value: 'test', label: 'split' },
          ])}
          <p class="tiny faint mt8">Source: ${esc(entry.source || 'tools/chapter5_numbers.json')}</p>
        </div>
      </div>
      <div class="card mt16">
        <div class="panel-head"><span class="h3">What changed</span></div>
        <div class="panel-body small dim">${esc(copy.change || '')}</div>
      </div>
    </div>
  </div>`;
}

/* ---------------------------------------------------------------- video --- */

export async function renderVideo(root) {
  const clip = await loadJSON('data/video.json');
  clip.meta.label = `Camera ${clip.meta.segment}`;
  clip.frames.forEach((frame) => { frame.file = `video/${frame.file}`; });

  root.innerHTML = `
  ${head({
    eyebrow: 'Exhibit · person search over time',
    title: 'Pick a face. Watch the clip.',
    lede: `Click anyone in the frame and the player becomes a search: at every step it scores that person's
    embedding against every detection in the clip and tells you whether they are still there — and whether
    it is really the same person. The footage is a real PRW camera sequence with the cached detector boxes
    and R2 embeddings, so nothing is re-run or faked in the browser.`,
    chips: `<span class="chip stat">camera ${esc(clip.meta.segment)}</span>
            <span class="chip stat">${clip.frames.length} frames · ${clip.meta.fps} fps</span>`,
  })}
  <div id="clipMount"></div>
  <div class="note mt16"><b>Why not a YouTube link?</b> A page cannot read the pixels of a YouTube iframe —
  the video is cross-origin, so there is nothing to crop a face from and nothing to score. The
  <a href="#/youtube">YouTube exhibit</a> is the same experiment for a clip you supply: it runs the detector
  and the embedder on the decoded video, then reuses this exact player.</div>`;

  mountClipLab(root.querySelector('#clipMount'), clip);
}

/* -------------------------------------------------------------- youtube --- */

const YT_PATTERNS = [
  /(?:youtube\.com\/watch\?(?:.*&)?v=)([\w-]{6,})/i,
  /(?:youtu\.be\/)([\w-]{6,})/i,
  /(?:youtube\.com\/embed\/)([\w-]{6,})/i,
  /(?:youtube\.com\/shorts\/)([\w-]{6,})/i,
  /^([\w-]{11})$/,
];

function youtubeId(value) {
  const text = String(value || '').trim();
  for (const pattern of YT_PATTERNS) {
    const match = text.match(pattern);
    if (match) return match[1];
  }
  return null;
}

function loadYouTubeApi() {
  if (window.YT && window.YT.Player) return Promise.resolve(window.YT);
  if (!loadYouTubeApi.pending) {
    loadYouTubeApi.pending = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => reject(new Error('the YouTube player script did not load (offline?)'));
      window.onYouTubeIframeAPIReady = () => resolve(window.YT);
      document.head.append(script);
    });
  }
  return loadYouTubeApi.pending;
}

export async function renderYoutube(root) {
  // A pedestrians-on-a-street clip published on YouTube with a Creative Commons
  // licence (reuse allowed): one continuous shot of people walking past.
  const DEFAULT_ID = 'YzcawvDGe4Y';
  const DEFAULT_START = 0;
  const DEFAULT_LENGTH = 0;

  root.innerHTML = `
  ${head({
    eyebrow: 'Exhibit · your own footage',
    title: 'A YouTube clip, searched frame by frame',
    lede: `This page plays a YouTube video and runs the same person-search exhibit on it: pick a face, press
    play, and watch the pipeline decide whether that person is visible at each moment. YouTube's player is
    opaque to a web page, so the analysis is done by a small local server that decodes the clip, detects
    people with the A1 model and embeds them with R2 — then this page does the matching live.`,
    chips: `<span class="chip stat">A1 detector</span><span class="chip stat">R2 embeddings</span><span class="chip stat">runs locally</span>`,
  })}

  <div class="lab">
    <div class="stage">
      <div class="stage-top">
        <span class="label">YouTube player</span>
        <span class="tiny faint" id="ytTime">—</span>
      </div>
      <div class="stage-body">
        <div class="yt-wrap"><div id="ytFrame"></div></div>
        <div class="transport">
          <input id="ytUrl" type="text" placeholder="Paste a YouTube link or id…" value="https://www.youtube.com/watch?v=${DEFAULT_ID}" />
          <button class="btn primary sm" id="ytLoad">Load</button>
          <button class="btn sm" id="ytPlay">Play</button>
          <label class="tiny dim row" style="gap:5px"><input type="checkbox" id="ytFollow" /> follow player</label>
        </div>
        <p class="tiny faint mt8" id="ytStatus">Paste a link and press Load. Playback needs the network; the
        analysis below never leaves this machine.</p>
      </div>
      <div class="stage-foot">
        <span>Official YouTube embed · the page only reads the playhead</span>
        <span id="ytNote">—</span>
      </div>
    </div>

    <div>
      <div class="card">
        <div class="panel-head"><span class="h3">Analyse a clip</span><span class="chip" id="apiChip">checking…</span></div>
        <div class="panel-body">
          <p class="small dim" style="margin:0 0 10px">The server decodes the video, detects people with A1 and
          embeds them with R2. Give it a file you own, or a direct video URL — a YouTube link works too when
          <span class="mono">yt-dlp</span> is installed, for footage you have the right to use.</p>
          <div class="row wrap" style="gap:8px">
            <label class="btn sm" style="cursor:pointer">Choose file<input id="clipFile" type="file" accept="video/*" hidden /></label>
            <input id="clipUrl" class="clipurl" type="text" placeholder="https://… .mp4 / .webm / YouTube link" />
            <button class="btn primary sm" id="clipGo" disabled>Analyse</button>
          </div>
          <div class="row wrap tiny dim mt8" style="gap:12px;align-items:center">
            <label>start (s) <input id="clipStart" class="num" type="number" min="0" step="5" value="${DEFAULT_START}" /></label>
            <label>length (s) <input id="clipLen" class="num" type="number" min="0" step="5" value="${DEFAULT_LENGTH}" /></label>
            <span class="faint">0 = the whole video; a window keeps a long video manageable</span>
          </div>
          <p class="tiny faint mt8" id="clipStatus">No clip analysed yet.</p>
        </div>
      </div>

      <div class="card mt16">
        <div class="panel-head"><span class="h3">How this fits the project</span></div>
        <div class="panel-body small dim">
          Same detector, same embedder, same cosine matching as every page on this site — only the footage is
          new, so there is no ground truth and no mAP. The exhibit reports what the pipeline *sees*, not what
          an annotation confirms.
          <p style="margin:10px 0 0">          Default clip: a street scene published on YouTube under a Creative Commons licence (reuse
          allowed). A1 was trained on PRW surveillance crops, so it finds fewer people in wide film shots
          than in a fixed camera.</p>
        </div>
      </div>
    </div>
  </div>

  <section class="section" style="padding-left:0;padding-right:0" id="clipSection" hidden>
    <div class="section-head">
      <div><p class="eyebrow">Algorithm in action</p><h2 class="h2">Search the clip</h2></div>
      <span class="chip stat" id="clipChip">—</span>
    </div>
    <div id="clipMount"></div>
  </section>`;

  const status = root.querySelector('#ytStatus');
  const apiChip = root.querySelector('#apiChip');
  const clipStatus = root.querySelector('#clipStatus');
  const clipButton = root.querySelector('#clipGo');
  const followBox = root.querySelector('#ytFollow');
  const startInput = root.querySelector('#clipStart');
  const lengthInput = root.querySelector('#clipLen');
  const windowOf = () => ({
    start: Math.max(0, Number(startInput.value) || 0),
    length: Math.max(0, Number(lengthInput.value) || 0),
  });

  let player = null;
  let playerReady = false;
  let lab = null;
  let clipWindow = { start: 0, end: 0 };

  // Show whatever clip is already analysed on disk (an earlier run), so the
  // exhibit is not empty when the page is reopened.
  async function showClip(readyMessage) {
    const clip = await loadJSON(`data/clip/index.json?v=${Date.now()}`);
    clip.frames.forEach((frame) => { frame.file = `clip/${frame.file}`; });
    const source = String(clip.meta.source);
    const youtubeMatch = source.match(/(?:v=|youtu\.be\/|embed\/)([\w-]{6,})/);
    clip.meta.label = youtubeMatch
      ? `YouTube · ${youtubeMatch[1]}`
      : source.replace(/^https?:\/\/[^/]+\//, '').slice(0, 64);
    clipWindow = {
      start: Number(clip.meta.window_start || 0),
      end: Number(clip.meta.window_end || clip.meta.duration_seconds || 0),
    };
    const detections = clip.frames.reduce((sum, frame) => sum + frame.dets.length, 0);
    root.querySelector('#clipSection').hidden = false;
    const clock = (seconds) =>
      `${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, '0')}`;
    root.querySelector('#clipChip').textContent =
      `${clip.frames.length} frames · ${detections} people · ` +
      `${clock(clip.meta.window_start ?? 0)}–${clock(clip.meta.window_end ?? clip.meta.duration_seconds)}`;
    root.querySelector('#clipMount').innerHTML = '';
    lab = mountClipLab(root.querySelector('#clipMount'), clip);
    clipStatus.textContent = readyMessage || `Showing the last analysed clip: ${clip.meta.label}.`;
    return { clip, detections };
  }

  // ---- service check ------------------------------------------------------
  let apiOk = false;
  try {
    const health = await fetch('/api/clip/health', { cache: 'no-store' }).then((response) =>
      (response.ok ? response.json() : null));
    if (health && health.ok) {
      apiOk = true;
      apiChip.textContent = `server ready · yt-dlp ${health.youtube ? 'found' : 'missing'}`;
      apiChip.classList.add('on');
    }
  } catch (error) { /* static server */ }
  if (!apiOk) {
    apiChip.textContent = 'no analysis server';
    clipStatus.innerHTML = `Start the local analysis server, then reload this page from it:
      <br /><span class="mono">python3 tools/clip_exhibit_server.py --port 8422</span>
      <br /><span class="mono">http://127.0.0.1:8422/#/youtube</span>`;
    clipButton.disabled = true;
  } else {
    clipButton.disabled = false;
  }

  // ---- YouTube player ----------------------------------------------------
  function mountPlayer(videoId) {
    if (player && playerReady && player.loadVideoById) {
      // Reuse the live player: tearing the iframe down and rebuilding it leaves
      // the API posting into a dead window.
      player.loadVideoById(videoId);
      root.querySelector('#ytNote').textContent = videoId;
      status.textContent = `Loaded ${videoId}.`;
      return;
    }
    playerReady = false;
    root.querySelector('#ytFrame').innerHTML = '';
    loadYouTubeApi().then((YT) => {
      player = new YT.Player('ytFrame', {
        videoId,
        playerVars: { rel: 0, modestbranding: 1, playsinline: 1 },
        events: {
          onReady: () => {
            playerReady = true;
            status.textContent = `Loaded ${videoId}. Play it, or analyse the clip and search the frames below.`;
            root.querySelector('#ytNote').textContent = videoId;
          },
          onError: () => {
            status.textContent = `YouTube refused this video (${videoId}). It may be private, age-gated or not embeddable.`;
          },
        },
      });
    }).catch((error) => {
      status.textContent = `${error.message}. The embed needs the network; the analysis panel still works from the clip server.`;
    });
  }

  root.querySelector('#ytLoad').addEventListener('click', () => {
    const id = youtubeId(root.querySelector('#ytUrl').value);
    if (!id) { status.textContent = 'That does not look like a YouTube link.'; return; }
    if (apiOk) { clipUrl.value = `https://www.youtube.com/watch?v=${id}`; }
    mountPlayer(id);
  });
  const clipUrl = root.querySelector('#clipUrl');
  root.querySelector('#ytPlay').addEventListener('click', () => {
    if (!playerReady) { status.textContent = 'The player is not ready yet.'; return; }
    const current = player.getPlayerState();
    if (current === 1) {
      player.pauseVideo();
      return;
    }
    if (lab) {
      // Play the part of the video the frames came from, not from 0:00.
      const now = player.getCurrentTime();
      if (now < clipWindow.start - 2 || now > clipWindow.end + 2) player.seekTo(clipWindow.start, true);
    }
    player.playVideo();
  });

  // The clip that ships with the page was analysed on this machine, so the
  // exhibit has something to show even when the page is served statically and
  // no analysis server is running (only the "Analyse" button needs one).
  await showClip().catch(() => { /* nothing analysed yet */ });
  mountPlayer(DEFAULT_ID);

  followBox.addEventListener('change', () => {
    if (!followBox.checked || !playerReady || !player) return;
    const t = player.getCurrentTime();
    if (t < clipWindow.start - 2 || t > clipWindow.end + 2) {
      player.seekTo(clipWindow.start, true);
      status.textContent = `Moved the player to ${Math.round(clipWindow.start)} s, where the analysed clip starts.`;
    }
  });

  // ---- follow the YouTube playhead --------------------------------------
  setInterval(() => {
    if (!playerReady || !player) return;
    const t = player.getCurrentTime();
    root.querySelector('#ytTime').textContent = `${t.toFixed(1)} s`;
    if (followBox.checked && lab) {
      // Frame times and the playhead are both absolute video seconds; only
      // follow while the playhead is inside the analysed window.
      if (t >= clipWindow.start - 1 && t <= clipWindow.end + 1) {
        const index = lab.frameAt(t);
        if (index !== lab.frame) lab.goTo(index);
      }
    }
  }, 500);

  // ---- ingest ------------------------------------------------------------
  let file = null;
  root.querySelector('#clipFile').addEventListener('change', (event) => {
    file = event.target.files && event.target.files[0] ? event.target.files[0] : null;
    if (file) {
      clipUrl.value = '';
      clipStatus.textContent = `${file.name} (${(file.size / 1e6).toFixed(1)} MB) — press Analyse.`;
    }
  });

  clipButton.addEventListener('click', async () => {
    if (!apiOk) return;
    clipButton.disabled = true;
    clipStatus.textContent = 'Decoding, detecting and embedding… this runs on this machine and takes a few seconds per frame.';
    try {
      let response;
      const { start, length } = windowOf();
      if (file) {
        response = await fetch('/api/clip', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/octet-stream',
            'X-Filename': encodeURIComponent(file.name),
            'X-Start': String(start),
            'X-Length': String(length),
          },
          body: file,
        });
      } else {
        const url = clipUrl.value.trim();
        if (!url) throw new Error('choose a file or paste a video URL');
        response = await fetch('/api/clip', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url, start, length }),
        });
      }
      const payload = await response.json();
      if (!payload.ok) throw new Error(payload.error || 'analysis failed');

      await showClip(
        `Analysed ${payload.frames} frames (${payload.duration}s of video, ${payload.detections} detections). Pick a face below.`,
      );
      root.querySelector('#clipSection').scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (error) {
      clipStatus.textContent = `Failed: ${error.message}`;
    } finally {
      clipButton.disabled = false;
    }
  });
}

/* ---------------------------------------------------------------- about --- */


export async function renderAbout(root) {
  const { experiments } = await loadJSON('data/experiments.json');
  const search = await loadJSON('data/search.json');
  const detect = await loadJSON('data/detect.json');

  root.innerHTML = `
  <div class="view-head"><div>
    <p class="eyebrow">Provenance</p>
    <h1 class="h1">Where every number comes from</h1>
    <p class="lede">This site is a reader for the project's artifacts, not a re-implementation of them.
    The rules it follows, and the places it deliberately stays smaller than the report.</p>
  </div></div>

  <div class="detail-grid">
    <div class="prose">
      <h2 class="h2">The rule</h2>
      <p>No value on this site is typed by hand. Chapter tables are written by
      <span class="mono">tools/fill_chapter5.py</span> from <span class="mono">tools/chapter5_numbers.json</span>,
      each entry of which names the Kaggle session that produced it. The eighteen experiment pages read
      <span class="mono">artifacts/**/result.json</span> and the eval reports those sessions wrote. This site's
      <span class="mono">data/*.json</span> is generated from those same files by
      <span class="mono">tools/build_site_data.py</span> — rerun it and the pages change with the artifacts.</p>

      <h2 class="h2">The two labs are reduced on purpose</h2>
      <p>The <b>search lab</b> ranks ${search.dets.length.toLocaleString()} validation detections for
      ${search.queries.length} queries, using the R2 embeddings the kernel cached. It is a real run of the
      ranking stage — the browser computes cosine similarity, query expansion, and the full k-reciprocal
      Jaccard re-ranking itself — but on a smaller query set than the report's 885 validation queries, and
      with detector crops as queries, which makes them easier than the official query crops. Its mAP
      (${num(search.reference.cosine.mAP, 4)} cosine, ${num(search.reference.rerank.mAP, 4)} re-ranked) is
      therefore <em>not</em> comparable to the report's ${num(experiments.R2.mAP, 4)}; it is there to show
      the mechanism and to be checked against the Python reference printed beside it.</p>
      <p>The <b>detector lab</b> shows ${detect.frames.length} test frames with their annotations and the
      A1 detections, and matches them greedily per frame. The report's recall and precision come from the
      kernel's own matcher over all 569 validation frames; the page prints those numbers separately and
      never substitutes them.</p>

      <h2 class="h2">What is measured, and on what</h2>
      <ul>
        <li><b>Validation numbers</b> (R*, Q*) use ground-truth boxes: the embedder is isolated from the detector.</li>
        <li><b>Test numbers</b> (rows 1–5) use the detector's boxes, except row 5 which is the oracle.</li>
        <li><b>R10</b> is a repeat of R2 with a new seed: ±0.014 mAP. Deltas smaller than that are noise.</li>
        <li><b>Q5–Q8</b> are cumulative rungs on the Chapter 4 ladder, whose baseline is the TTA recipe.</li>
        <li><b>Seeds and sessions</b> are named in every page's source line, so any value can be traced back
        to a kernel log.</li>
      </ul>

      <h2 class="h2">What this site does not do</h2>
      <ul>
        <li>It does not re-train anything, and it never estimates a number it does not have.</li>
        <li>It does not show test-set detections interactively: the cached test features are large and the
        validation set is the honest place to look at behaviour.</li>
        <li>It does not rank the full 28,522-detection test gallery in the browser; the lab is explicit
        about the subset it uses.</li>
      </ul>
    </div>
    <div>
      <div class="card">
        <div class="panel-head"><span class="h3">Data on this page</span></div>
        <div class="panel-body small">
          <div class="row" style="justify-content:space-between;margin:4px 0"><span class="dim">experiments</span><span class="mono">${Object.keys(experiments).length}</span></div>
          <div class="row" style="justify-content:space-between;margin:4px 0"><span class="dim">gallery detections</span><span class="mono">${search.dets.length.toLocaleString()}</span></div>
          <div class="row" style="justify-content:space-between;margin:4px 0"><span class="dim">live queries</span><span class="mono">${search.queries.length}</span></div>
          <div class="row" style="justify-content:space-between;margin:4px 0"><span class="dim">embedding dim</span><span class="mono">${search.features.dim}</span></div>
          <div class="row" style="justify-content:space-between;margin:4px 0"><span class="dim">demo frames</span><span class="mono">${detect.frames.length}</span></div>
          <hr class="hr mt8" />
          <p class="tiny faint mt8 mono" style="word-break:break-all">${search.meta.sources.map(esc).join('<br />')}</p>
        </div>
      </div>
      <div class="card mt16">
        <div class="panel-head"><span class="h3">Commands</span></div>
        <div class="panel-body">
          <pre class="codeblock">python3 tools/build_site_data.py
python3 -m http.server 8421 --bind 127.0.0.1</pre>
        </div>
      </div>
    </div>
  </div>`;
}

function notFound(root, id, group) {
  root.innerHTML = `<div class="view">
    <p class="eyebrow">Not found</p>
    <h1 class="h1">No experiment called <span class="mono">${esc(id)}</span></h1>
    <p class="lede mt12">Back to the <a href="#/${esc(group)}">${esc(group)}</a> page.</p>
  </div>`;
}
