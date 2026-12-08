/* The ranking stage, in the browser.
 *
 * This is a line-by-line port of `src/ranking/tta.py::expand_queries` and
 * `src/ranking/rerank.py::{k_reciprocal_rerank, local_rerank}`, including the
 * reference implementation's column-max normalization followed by a transpose
 * and its "reassign the original scores in the new order" step. It has to be a
 * faithful port: the page shows its mAP next to the reference mAP that the
 * Python code produced on the very same shipped embeddings.
 */

export function cosineRow(query, features, count, dim, offset = 0) {
  const scores = new Float32Array(count);
  for (let i = 0; i < count; i += 1) {
    let sum = 0;
    const base = offset + i * dim;
    for (let d = 0; d < dim; d += 1) sum += query[d] * features[base + d];
    scores[i] = sum;
  }
  return scores;
}

/* q' = normalize(q + alpha * mean(top-k gallery neighbours of q)) */
export function expandQuery(query, features, count, dim, k = 5, alpha = 0.3) {
  const base = cosineRow(query, features, count, dim);
  const order = Array.from({ length: count }, (_, i) => i)
    .sort((a, b) => base[b] - base[a])
    .slice(0, Math.min(k, count));
  const mean = new Float32Array(dim);
  for (const index of order) {
    for (let d = 0; d < dim; d += 1) mean[d] += features[index * dim + d] / order.length;
  }
  const expanded = new Float32Array(dim);
  let norm = 0;
  for (let d = 0; d < dim; d += 1) {
    expanded[d] = query[d] + alpha * mean[d];
    norm += expanded[d] * expanded[d];
  }
  norm = Math.max(Math.sqrt(norm), 1e-12);
  for (let d = 0; d < dim; d += 1) expanded[d] /= norm;
  return expanded;
}

function squaredDistances(stack, n, dim) {
  const out = new Float64Array(n * n);
  const norms = new Float64Array(n);
  for (let i = 0; i < n; i += 1) {
    let s = 0;
    for (let d = 0; d < dim; d += 1) s += stack[i * dim + d] ** 2;
    norms[i] = s;
  }
  for (let i = 0; i < n; i += 1) {
    for (let j = 0; j < n; j += 1) {
      let dot = 0;
      const baseI = i * dim;
      const baseJ = j * dim;
      for (let d = 0; d < dim; d += 1) dot += stack[baseI + d] * stack[baseJ + d];
      const value = norms[i] + norms[j] - 2 * dot;
      out[i * n + j] = value > 0 ? value : 0;
    }
  }
  return out;
}

function reciprocalNeighbours(rank, index, k, n) {
  const forward = [];
  const width = Math.min(k + 1, n);
  for (let i = 0; i < width; i += 1) forward.push(rank[index * n + i]);
  const kept = [];
  for (const candidate of forward) {
    let pointsBack = false;
    for (let i = 0; i < width; i += 1) {
      if (rank[candidate * n + i] === index) { pointsBack = true; break; }
    }
    if (pointsBack) kept.push(candidate);
  }
  return kept;
}

/* Jaccard distances from item 0 to every item (the gallery part of the row). */
function kReciprocalDistances(queryFeatures, galleryFeatures, galleryCount, k1, k2, lambda) {
  const dim = queryFeatures.length;
  const n = galleryCount + 1;
  const stack = new Float32Array(n * dim);
  stack.set(queryFeatures, 0);
  for (let i = 0; i < galleryCount; i += 1) {
    stack.set(galleryFeatures.subarray(i * dim, (i + 1) * dim), (i + 1) * dim);
  }

  let distances = squaredDistances(stack, n, dim);

  // Column-max normalization, then transpose — reproduced from the reference.
  const columnMax = new Float64Array(n);
  for (let j = 0; j < n; j += 1) {
    let best = 0;
    for (let i = 0; i < n; i += 1) best = Math.max(best, distances[i * n + j]);
    columnMax[j] = Math.max(best, 1e-12);
  }
  const normalised = new Float64Array(n * n);
  for (let i = 0; i < n; i += 1) {
    for (let j = 0; j < n; j += 1) {
      normalised[j * n + i] = distances[i * n + j] / columnMax[j];
    }
  }
  distances = normalised;

  const rank = new Int32Array(n * n);
  const row = new Int32Array(n);
  for (let i = 0; i < n; i += 1) {
    for (let j = 0; j < n; j += 1) row[j] = j;
    row.sort((a, b) => distances[i * n + a] - distances[i * n + b]);
    rank.set(row, i * n);
  }

  const vectors = new Float64Array(n * n);
  for (let index = 0; index < n; index += 1) {
    const reciprocal = reciprocalNeighbours(rank, index, k1, n);
    const expanded = new Set(reciprocal);
    for (const candidate of reciprocal) {
      const candidateSet = reciprocalNeighbours(rank, candidate, Math.round(k1 / 2), n);
      if (!candidateSet.length) continue;
      const overlap = candidateSet.filter((value) => reciprocal.includes(value)).length;
      if (overlap > (2 / 3) * candidateSet.length) candidateSet.forEach((v) => expanded.add(v));
    }
    let total = 0;
    const weights = new Map();
    for (const item of expanded) {
      const weight = Math.exp(-distances[index * n + item]);
      weights.set(item, weight);
      total += weight;
    }
    if (total <= 0) continue;
    for (const [item, weight] of weights) vectors[index * n + item] = weight / total;
  }

  let smoothed = vectors;
  if (k2 > 1) {
    smoothed = new Float64Array(n * n);
    for (let index = 0; index < n; index += 1) {
      const neighbours = Math.min(k2, n);
      for (let d = 0; d < n; d += 1) {
        let sum = 0;
        for (let i = 0; i < neighbours; i += 1) sum += vectors[rank[index * n + i] * n + d];
        smoothed[index * n + d] = sum / neighbours;
      }
    }
  }

  const out = new Float64Array(galleryCount);
  for (let j = 1; j < n; j += 1) {
    let minSum = 0;
    for (let d = 0; d < n; d += 1) minSum += Math.min(smoothed[d], smoothed[j * n + d]);
    const jaccard = 1 - minSum / Math.max(2 - minSum, 1e-12);
    out[j - 1] = jaccard * (1 - lambda) + distances[0 * n + j] * lambda;
  }
  return out;
}

/* Re-rank the top `shortlist` hits, then hand the old scores back in the new
   order so the global score calibration (and det_thresh) is untouched. */
export function localRerank(query, features, count, dim, scores, shortlist = 100, k1 = 20, k2 = 6, lambda = 0.3) {
  const width = Math.min(shortlist, count);
  const candidates = Array.from({ length: count }, (_, i) => i)
    .sort((a, b) => scores[b] - scores[a])
    .slice(0, width);

  const gallery = new Float32Array(width * dim);
  for (let i = 0; i < width; i += 1) {
    gallery.set(features.subarray(candidates[i] * dim, (candidates[i] + 1) * dim), i * dim);
  }
  const distances = kReciprocalDistances(query, gallery, width, Math.min(k1, Math.max(1, width - 1)), k2, lambda);
  const order = Array.from({ length: width }, (_, i) => i).sort((a, b) => distances[a] - distances[b]);
  const sorted = candidates.map((index) => scores[index]).sort((a, b) => b - a);

  const updated = Float32Array.from(scores);
  order.forEach((source, position) => { updated[candidates[source]] = sorted[position]; });
  return updated;
}

/* sklearn.metrics.average_precision_score, for a {0,1} label vector. */
export function averagePrecision(labels, scores) {
  const indices = Array.from({ length: labels.length }, (_, i) => i)
    .sort((a, b) => scores[b] - scores[a]);
  const positives = labels.reduce((sum, value) => sum + value, 0);
  if (!positives) return 0;
  let tp = 0;
  let fp = 0;
  let previousRecall = 0;
  let ap = 0;
  for (const index of indices) {
    if (labels[index]) {
      tp += 1;
      const recall = tp / positives;
      ap += (recall - previousRecall) * (tp / (tp + fp));
      previousRecall = recall;
    } else {
      fp += 1;
    }
  }
  return ap;
}

/* One query under the PRW protocol: exclude the query's own frame, pick the
   best-scored true-positive candidate per gallery frame, AP x detector recall. */
export function scoreQuery({ scores, candidates, detFrame, queryFrame, countGt, countTp }) {
  const labels = new Uint8Array(scores.length);
  const byFrame = new Map();
  for (const [frame, detection] of candidates) {
    if (frame === queryFrame) continue;
    const best = byFrame.get(frame);
    if (best === undefined || scores[detection] > scores[best]) byFrame.set(frame, detection);
  }
  for (const detection of byFrame.values()) labels[detection] = 1;

  const masked = Float32Array.from(scores);
  for (let i = 0; i < masked.length; i += 1) if (detFrame[i] === queryFrame) masked[i] = -Infinity;

  const ap = averagePrecision(labels, masked) * (countGt ? countTp / countGt : 0);
  let best = 0;
  for (let i = 1; i < masked.length; i += 1) if (masked[i] > masked[best]) best = i;
  return { ap, top1: labels[best] === 1 ? 1 : 0, labels, scores: masked };
}
