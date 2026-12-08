/* The frame-search lab, shared by the PRW video exhibit and the YouTube page.
 *
 * `clip` is the shape both data builders emit:
 *   { meta:{...}, frames:[{name, file, t?, dets, pids?, gt}], offsets:[], features:{dim, data} }
 *
 * The page that mounts it supplies the container; everything else — the player,
 * the query picker, the live scoring and the timeline — lives here.
 */

import { decodeFloat16 } from './data.js';
import { esc, num } from './core.js';

const metric = (value, label, highlight = false) =>
  `<div class="metric${highlight ? ' hl' : ''}"><b>${esc(value)}</b><span>${esc(label)}</span></div>`;

export function mountClipLab(host, clip) {
  const total = clip.frames.length;
  const dim = clip.features.dim;
  const feats = decodeFloat16(clip.features.data);
  const meta = clip.meta;

  host.innerHTML = `
  <div class="lab">
    <div class="stage">
      <div class="stage-top">
        <span class="label">${esc(meta.label || 'Frames')} · <span id="labTime">0.0 s</span></span>
        <span class="tiny faint" id="clock">0:00 / 0:${String(total - 1).padStart(2, '0')}</span>
      </div>
      <div class="stage-body">
        <div class="frame-wrap"><canvas id="videoCanvas" title="Click a person to search for them"></canvas></div>
        <div class="transport">
          <button class="btn primary sm" id="playBtn">Play</button>
          <button class="btn sm" id="stepBack" aria-label="previous frame">−1</button>
          <button class="btn sm" id="stepFwd" aria-label="next frame">+1</button>
          <input id="scrub" type="range" min="0" max="${total - 1}" step="1" value="0" />
          ${clip.frames.some((frame) => frame.gt && frame.gt.length) ? '<label class="tiny dim row" style="gap:5px"><input type="checkbox" id="showGt" /> annotations</label>' : ''}
        </div>
        <div class="strip" id="strip"></div>
        <div class="legend">
          <span><i class="det"></i>detection</span>
          ${clip.frames.some((frame) => frame.gt && frame.gt.length) ? '<span><i class="gt"></i>annotation (toggle)</span>' : ''}
          <span id="legendPick">click a face to pick a query</span>
        </div>
      </div>
      <div class="stage-foot">
        <span>${esc(meta.detector || '')}</span>
        <span>${esc(meta.note || '')}</span>
      </div>
    </div>

    <div>
      <div class="card">
        <div class="panel-head"><span class="h3">Your query</span><span class="chip" id="queryChip">none</span></div>
        <div class="panel-body">
          <div class="qhead" id="queryPreview">
            <div class="qplaceholder">click a person<br />in the frame</div>
            <div class="qmeta">No query yet.</div>
          </div>
        </div>
      </div>

      <div class="card mt16">
        <div class="panel-head"><span class="h3">Visibility threshold</span><b class="mono" id="thrValue">0.40</b></div>
        <div class="panel-body">
          <input id="thr" type="range" min="0.2" max="0.95" step="0.01" value="0.4" style="width:100%;accent-color:var(--accent)" />
          <div class="metrics mt12" id="videoMetrics">
            ${metric('—', 'visible frames')}${metric('—', 'current score')}${metric('—', 'best score')}${metric('—', 'identity agreement')}
          </div>
          <p class="tiny faint mt8" id="videoNote">Cosine similarity between the query crop and each detection;
          a frame counts as visible when its best detection passes the threshold.</p>
        </div>
      </div>

      <div class="card mt16" id="extraCard" hidden>
        <div class="panel-head"><span class="h3">What you are watching</span></div>
        <div class="panel-body small dim" id="extraBody"></div>
      </div>
    </div>
  </div>`;

  const canvas = host.querySelector('#videoCanvas');
  const ctx = canvas.getContext('2d');
  canvas.width = meta.width;
  canvas.height = meta.height;

  const images = new Array(total);
  clip.frames.forEach((frame, index) => {
    const image = new Image();
    image.onload = () => { if (index === state.frame) draw(); };
    image.src = `data/${frame.file}`;
    images[index] = image;
  });

  const strip = host.querySelector('#strip');
  strip.innerHTML = clip.frames.map((frame, index) =>
    `<button class="cell" data-frame="${index}" title="${esc(frame.name)}"></button>`).join('');

  const offsetOf = (frameIndex) => clip.offsets[frameIndex];

  const state = {
    frame: 0,
    playing: false,
    threshold: 0.4,
    showGt: false,
    query: null,
    perFrame: null,
    onFrame: null,
  };

  // Cosine of one picked crop against every detection in the clip, reduced to
  // the best score per frame.
  function scoresFor(frameIndex, detIndex) {
    const global = offsetOf(frameIndex) + detIndex;
    const queryFeature = feats.subarray(global * dim, (global + 1) * dim);
    const count = feats.length / dim;
    const scores = new Float32Array(count);
    for (let i = 0; i < count; i += 1) {
      let sum = 0;
      const base = i * dim;
      for (let d = 0; d < dim; d += 1) sum += queryFeature[d] * feats[base + d];
      scores[i] = sum;
    }
    const best = new Float32Array(total);
    const bestDet = new Int32Array(total);
    clip.frames.forEach((current, index) => {
      const start = offsetOf(index);
      let top = -Infinity;
      let arg = 0;
      current.dets.forEach((_, offset) => {
        const value = scores[start + offset];
        if (value > top) { top = value; arg = offset; }
      });
      best[index] = top;
      bestDet[index] = arg;
    });
    return { best, bestDet };
  }

  function setQuery(frameIndex, detIndex) {
    const frame = clip.frames[frameIndex];
    const det = frame.dets[detIndex];
    const global = offsetOf(frameIndex) + detIndex;
    const { best, bestDet } = scoresFor(frameIndex, detIndex);
    const pid = frame.pids ? frame.pids[detIndex] : -1;
    state.query = { global, frame: frameIndex, det: detIndex, pid, box: det };
    state.perFrame = { best, bestDet };
    paintQuery(frameIndex, detIndex, det, pid);
    draw();
    host.dispatchEvent(new CustomEvent('query', { detail: { frameIndex, detIndex, pid } }));
  }

  function paintQuery(frameIndex, detIndex, det, pid) {
    const frame = clip.frames[frameIndex];
    const cropCanvas = document.createElement('canvas');
    cropCanvas.width = 72;
    cropCanvas.height = 144;
    const cropCtx = cropCanvas.getContext('2d');
    const image = images[frameIndex];
    if (image && image.complete) {
      const x1 = Math.max(0, det[0]);
      const y1 = Math.max(0, det[1]);
      const x2 = Math.min(meta.width, det[2]);
      const y2 = Math.min(meta.height, det[3]);
      if (x2 - x1 >= 2 && y2 - y1 >= 2) {
        cropCtx.drawImage(image, x1, y1, x2 - x1, y2 - y1, 0, 0, 72, 144);
      }
    }
    if (image && !image.complete) {
      // The frame may still be decoding when the seed query is chosen; redraw
      // the crop once it arrives instead of leaving an empty thumbnail.
      image.addEventListener('load', () => paintQuery(frameIndex, detIndex, det, pid), { once: true });
    }

    const preview = host.querySelector('#queryPreview');
    preview.innerHTML = '';
    preview.append(cropCanvas);
    const info = document.createElement('div');
    info.className = 'qmeta';
    info.innerHTML = `picked in <span class="mono">${esc(frame.name)}</span> · detector score ${num(det[4], 3)}<br />
      ${pid > 0 ? `annotation: person <b>${pid}</b>` : 'no known identity for this box'}`;
    preview.append(info);
    host.querySelector('#queryChip').textContent = pid > 0 ? `pid ${pid}` : 'query';
    host.querySelector('#legendPick').textContent = 'click another face to change the query';
  }

  function visibleFrames() {
    if (!state.perFrame) return { frames: [], correct: 0 };
    const frames = [];
    let correct = 0;
    for (let index = 0; index < total; index += 1) {
      if (state.perFrame.best[index] >= state.threshold) {
        frames.push(index);
        const det = state.perFrame.bestDet[index];
        const pids = clip.frames[index].pids || [];
        if (state.query && state.query.pid > 0 && pids[det] === state.query.pid) correct += 1;
      }
    }
    return { frames, correct };
  }

  function paintStrip() {
    const { frames } = visibleFrames();
    const active = new Set(frames);
    strip.querySelectorAll('.cell').forEach((cell, index) => {
      cell.classList.toggle('on', active.has(index));
      cell.classList.toggle('cur', index === state.frame);
    });
  }

  function paintMetrics() {
    if (!state.perFrame) return;
    const { frames, correct } = visibleFrames();
    const current = state.perFrame.best[state.frame];
    let best = -Infinity;
    let bestIndex = 0;
    state.perFrame.best.forEach((value, index) => { if (value > best) { best = value; bestIndex = index; } });
    const show = (value) => (Number.isFinite(value) ? num(value, 3) : '—');
    host.querySelector('#videoMetrics').innerHTML = [
      metric(`${frames.length}/${total}`, 'visible frames', true),
      metric(show(current), 'current frame score'),
      metric(show(best), `best (frame ${bestIndex + 1})`),
      metric(state.query && state.query.pid > 0 ? `${correct}/${frames.length}` : '—', 'identity agreement'),
    ].join('');

    let hitSum = 0;
    let hitCount = 0;
    let missSum = 0;
    let missCount = 0;
    if (state.query && state.query.pid > 0) {
      for (let index = 0; index < total; index += 1) {
        const det = state.perFrame.bestDet[index];
        const pids = clip.frames[index].pids || [];
        if (pids[det] === state.query.pid) { hitSum += state.perFrame.best[index]; hitCount += 1; }
        else { missSum += state.perFrame.best[index]; missCount += 1; }
      }
    }
    const share = Math.round((frames.length / total) * 100);
    host.querySelector('#videoNote').innerHTML = state.query
      ? `At threshold <span class="mono">${state.threshold.toFixed(2)}</span> the query is found in
         <b>${frames.length} of ${total}</b> frames (${share}%)${state.query.pid > 0 ? `, and ${correct} of those are
         annotated as the same person` : ''}.
         ${hitCount && missCount ? `<br />For reference, the same person scores
         <span class="mono">${(hitSum / hitCount).toFixed(2)}</span> on average when present and
         <span class="mono">${(missSum / missCount).toFixed(2)}</span> when not — the annotation is only used for
         that sentence, never to choose the threshold.` : ''}`
      : 'No query yet.';
  }

  function draw() {
    const frame = clip.frames[state.frame];
    const image = images[state.frame];
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (image && image.complete) ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    else { ctx.fillStyle = '#0b0d10'; ctx.fillRect(0, 0, canvas.width, canvas.height); }

    // The detector boxes are the point of this page, so they are drawn at full
    // strength with a dark halo — at 1 px and 45% opacity they vanished into
    // the dark surveillance frames on a projector and on a phone.
    const accent = getComputedStyle(document.documentElement).getPropertyValue('--det').trim() || '#2F6FEB';
    ctx.save();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.globalAlpha = 1;
    ctx.shadowColor = 'rgba(0, 0, 0, 0.9)';
    ctx.shadowBlur = 3;
    frame.dets.forEach((det) => {
      ctx.strokeRect(det[0], det[1], det[2] - det[0], det[3] - det[1]);
    });
    ctx.restore();

    if (state.showGt) {
      const gt = getComputedStyle(document.documentElement).getPropertyValue('--gt').trim() || '#2E9E6B';
      ctx.save();
      ctx.setLineDash([6, 4]);
      ctx.strokeStyle = gt;
      ctx.lineWidth = 2;
      (frame.gt || []).forEach((box) => {
        ctx.strokeRect(box[0], box[1], box[2] - box[0], box[3] - box[1]);
      });
      ctx.restore();
    }

    if (state.query && state.perFrame) {
      const detIndex = state.perFrame.bestDet[state.frame];
      const det = frame.dets[detIndex];
      if (det) {
        const score = state.perFrame.best[state.frame];
        const hit = score >= state.threshold;
        const colour = hit
          ? (getComputedStyle(document.documentElement).getPropertyValue('--pass').trim() || '#2E9E6B')
          : (getComputedStyle(document.documentElement).getPropertyValue('--fail').trim() || '#D64545');
        ctx.strokeStyle = colour;
        ctx.lineWidth = 3;
        ctx.strokeRect(det[0], det[1], det[2] - det[0], det[3] - det[1]);
        ctx.fillStyle = colour;
        ctx.font = '600 14px ui-monospace, monospace';
        const label = `${hit ? 'found' : 'best'} ${score.toFixed(2)}`;
        const width = ctx.measureText(label).width + 8;
        ctx.fillRect(det[0], Math.max(0, det[1] - 20), width, 18);
        ctx.fillStyle = '#fff';
        ctx.fillText(label, det[0] + 4, Math.max(13, det[1] - 6));
      }
    }

    host.querySelector('#clock').textContent = `0:${String(state.frame).padStart(2, '0')} / 0:${String(total - 1).padStart(2, '0')}`;
    const time = frame.t;
    host.querySelector('#labTime').textContent = time === undefined ? `frame ${state.frame + 1}` : `${Number(time).toFixed(1)} s`;
    host.querySelector('#scrub').value = String(state.frame);
    paintStrip();
    paintMetrics();
    if (state.onFrame) state.onFrame(state.frame);
  }

  function goTo(index) {
    state.frame = Math.max(0, Math.min(total - 1, index));
    draw();
  }

  canvas.addEventListener('click', (event) => {
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((event.clientY - rect.top) / rect.height) * canvas.height;
    const frame = clip.frames[state.frame];
    let chosen = -1;
    let bestArea = Infinity;
    frame.dets.forEach((det, index) => {
      if (x >= det[0] && x <= det[2] && y >= det[1] && y <= det[3]) {
        const area = (det[2] - det[0]) * (det[3] - det[1]);
        if (area < bestArea) { bestArea = area; chosen = index; }
      }
    });
    if (chosen >= 0) setQuery(state.frame, chosen);
  });

  host.querySelector('#thr').addEventListener('input', (event) => {
    state.threshold = Number(event.target.value);
    host.querySelector('#thrValue').textContent = state.threshold.toFixed(2);
    draw();
  });
  const gtToggle = host.querySelector('#showGt');
  if (gtToggle) {
    gtToggle.addEventListener('change', (event) => {
      state.showGt = event.target.checked;
      draw();
    });
  }
  host.querySelector('#scrub').addEventListener('input', (event) => goTo(Number(event.target.value)));
  host.querySelector('#stepBack').addEventListener('click', () => goTo(state.frame - 1));
  host.querySelector('#stepFwd').addEventListener('click', () => goTo(state.frame + 1));
  strip.addEventListener('click', (event) => {
    const cell = event.target.closest('.cell');
    if (cell) goTo(Number(cell.dataset.frame));
  });

  const playButton = host.querySelector('#playBtn');
  const fps = Number(meta.playback_fps || meta.fps || 4);
  const tick = () => {
    state.frame = state.frame >= total - 1 ? 0 : state.frame + 1;
    draw();
  };
  const player = {
    play() {
      if (state.playing) return;
      state.playing = true;
      playButton.textContent = 'Pause';
      timer = setInterval(tick, 1000 / fps);
    },
    pause() {
      if (timer) { clearInterval(timer); timer = null; }
      state.playing = false;
      playButton.textContent = 'Play';
    },
  };
  let timer = null;
  playButton.addEventListener('click', () => (state.playing ? player.pause() : player.play()));

  // Seed with the person most present (annotated clips) or the largest box
  // (a clip with no identity labels, e.g. anything ingested from YouTube).
  const tally = new Map();
  clip.frames.forEach((frame) => (frame.pids || []).forEach((pid) => {
    if (pid > 0) tally.set(pid, (tally.get(pid) || 0) + 1);
  }));
  let seedPid = -1;
  let seedCount = 0;
  tally.forEach((count, pid) => { if (count > seedCount) { seedPid = pid; seedCount = count; } });

  let seedFrame = 0;
  let seedDet = 0;
  if (seedPid > 0) {
    outer: for (let index = 0; index < total; index += 1) {
      const pids = clip.frames[index].pids || [];
      for (let det = 0; det < pids.length; det += 1) {
        if (pids[det] === seedPid) { seedFrame = index; seedDet = det; break outer; }
      }
    }
  } else {
    // No identity labels: seed on the person who stays visible the longest, so
    // the exhibit opens on a face the film actually keeps showing rather than
    // on whoever happens to stand in frame one.
    // Prefer boxes that sit fully inside the frame: a person walking off the
    // edge makes a poor query crop.
    const candidates = [];
    clip.frames.forEach((frame, frameIndex) => {
      frame.dets.forEach((det, detIndex) => {
        const wide = det[2] - det[0] >= 24;
        const inside = det[0] > 2 && det[1] > 2 && det[2] < meta.width - 2 && det[3] < meta.height - 2;
        if (wide && inside) candidates.push([frameIndex, detIndex]);
      });
    });
    if (!candidates.length) {
      clip.frames.forEach((frame, frameIndex) => {
        frame.dets.forEach((_, detIndex) => candidates.push([frameIndex, detIndex]));
      });
    }
    let winner = null;
    const stride = Math.max(1, Math.ceil(candidates.length / 240));
    for (let i = 0; i < candidates.length; i += stride) {
      const [frameIndex, detIndex] = candidates[i];
      const { best } = scoresFor(frameIndex, detIndex);
      let seen = 0;
      for (let index = 0; index < total; index += 1) if (best[index] >= 0.5) seen += 1;
      if (!winner || seen > winner.seen) winner = { frameIndex, detIndex, seen };
    }
    if (winner) {
      seedFrame = winner.frameIndex;
      seedDet = winner.detIndex;
    }
  }

  draw();
  if (clip.frames[seedFrame].dets.length) {
    setQuery(seedFrame, seedDet);
    // Open the player on a frame that actually shows the seeded person, so the
    // first thing you see is the search working, not an empty opening frame.
    const scores = state.perFrame ? state.perFrame.best : [];
    if (!(scores[state.frame] >= 0.5)) {
      let top = -Infinity;
      let at = 0;
      for (let index = 0; index < total; index += 1) {
        if (scores[index] > top) { top = scores[index]; at = index; }
      }
      if (Number.isFinite(top) && top >= 0.5) goTo(at);
    }
  }

  return {
    player,
    goTo,
    frameAt(time) {
      const withTime = clip.frames.filter((frame) => frame.t !== undefined);
      if (!withTime.length) return 0;
      let best = 0;
      let bestDelta = Infinity;
      clip.frames.forEach((frame, index) => {
        if (frame.t === undefined) return;
        const delta = Math.abs(Number(frame.t) - time);
        if (delta < bestDelta) { bestDelta = delta; best = index; }
      });
      return best;
    },
    get frame() { return state.frame; },
    onFrame(callback) { state.onFrame = callback; },
    destroy() { player.pause(); },
  };
}
