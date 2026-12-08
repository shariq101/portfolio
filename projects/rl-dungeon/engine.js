/* ==========================================================================
   DUNGEON//RL — environment + learners
   --------------------------------------------------------------------------
   A 33x23 room-and-corridor dungeon, four actions, five features, and seven
   learners implemented from the update rules up. No dependencies, no build
   step. Every number the site prints comes from this file running in the tab.
   ========================================================================== */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.RL = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var W = 33;
  var H = 23;
  var N_ACTIONS = 4;
  var DX = [0, 1, 0, -1];
  var DY = [-1, 0, 1, 0];
  var ACTION_NAME = ["N", "E", "S", "W"];

  /* reward contract */
  var R_STEP = -0.02;
  var R_WALL = -0.06;
  var R_ACID = -1;
  var R_POTION = 1;
  var R_RELIC = 3;
  var R_EXIT = 10;
  var MAX_STEPS = 200;

  /* feature ids */
  var F_NONE = 0;
  var F_EXIT = 1;
  var F_POTION = 2;
  var F_RELIC = 3;
  var F_ACID = 4;

  function mulberry32(a) {
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function center(r) {
    return { x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) };
  }

  function generateDungeon(seed) {
    seed = seed >>> 0;
    var rng = mulberry32(seed);
    var floor = new Uint8Array(W * H);
    var feature = new Uint8Array(W * H);
    var rooms = [];
    var tries = 0;

    while (rooms.length < 9 && tries < 600) {
      tries++;
      var w = 4 + Math.floor(rng() * 4);
      var h = 3 + Math.floor(rng() * 3);
      var x = 2 + Math.floor(rng() * (W - w - 4));
      var y = 2 + Math.floor(rng() * (H - h - 4));
      var ok = true;
      for (var i = 0; i < rooms.length; i++) {
        var o = rooms[i];
        if (x < o.x + o.w + 2 && x + w + 2 > o.x && y < o.y + o.h + 2 && y + h + 2 > o.y) {
          ok = false;
          break;
        }
      }
      if (ok) rooms.push({ x: x, y: y, w: w, h: h });
    }

    function carve(cx, cy) {
      if (cx > 0 && cx < W - 1 && cy > 0 && cy < H - 1) floor[cy * W + cx] = 1;
    }
    function carveH(x1, x2, yy) {
      var a = Math.min(x1, x2);
      var b = Math.max(x1, x2);
      for (var cx = a; cx <= b; cx++) carve(cx, yy);
    }
    function carveV(y1, y2, xx) {
      var a = Math.min(y1, y2);
      var b = Math.max(y1, y2);
      for (var cy = a; cy <= b; cy++) carve(xx, cy);
    }

    rooms.forEach(function (r) {
      for (var yy = r.y; yy < r.y + r.h; yy++) {
        for (var xx = r.x; xx < r.x + r.w; xx++) floor[yy * W + xx] = 1;
      }
    });

    /* connect rooms, nearest first */
    var connected = [0];
    var pending = [];
    for (var ri = 1; ri < rooms.length; ri++) pending.push(ri);

    while (pending.length) {
      var bestA = -1;
      var bestB = -1;
      var bestD = 1e9;
      for (var ci = 0; ci < connected.length; ci++) {
        var ca = center(rooms[connected[ci]]);
        for (var pj = 0; pj < pending.length; pj++) {
          var cb = center(rooms[pending[pj]]);
          var d = Math.abs(ca.x - cb.x) + Math.abs(ca.y - cb.y);
          if (d < bestD) {
            bestD = d;
            bestA = connected[ci];
            bestB = pending[pj];
          }
        }
      }
      var A = center(rooms[bestA]);
      var B = center(rooms[bestB]);
      if (rng() < 0.5) {
        carveH(A.x, B.x, A.y);
        carveV(A.y, B.y, B.x);
      } else {
        carveV(A.y, B.y, A.x);
        carveH(A.x, B.x, B.y);
      }
      connected.push(bestB);
      pending.splice(pending.indexOf(bestB), 1);
    }

    /* two extra corridors make loops, so no single route owns the map */
    for (var loop = 0; loop < 2; loop++) {
      var r1 = rooms[Math.floor(rng() * rooms.length)];
      var r2 = rooms[Math.floor(rng() * rooms.length)];
      if (r1 === r2) continue;
      var c1 = center(r1);
      var c2 = center(r2);
      if (rng() < 0.5) {
        carveH(c1.x, c2.x, c1.y);
        carveV(c1.y, c2.y, c2.x);
      } else {
        carveV(c1.y, c2.y, c1.x);
        carveH(c1.x, c2.x, c2.y);
      }
    }

    /* distance from the entrance */
    var startC = center(rooms[0]);
    var start = startC.y * W + startC.x;
    var dist = new Int16Array(W * H);
    dist.fill(-1);
    var queue = [start];
    var head = 0;
    dist[start] = 0;
    while (head < queue.length) {
      var cur = queue[head++];
      var cx = cur % W;
      var cy = (cur / W) | 0;
      for (var k = 0; k < 4; k++) {
        var nx = cx + DX[k];
        var ny = cy + DY[k];
        if (nx < 0 || nx >= W || ny < 0 || ny >= H) continue;
        var ni = ny * W + nx;
        if (!floor[ni] || dist[ni] >= 0) continue;
        dist[ni] = dist[cur] + 1;
        queue.push(ni);
      }
    }

    /* stairs in a mid-distance room: far enough to be a journey, close
       enough that a tabular learner meets them early in training */
    var exit = start;
    var far = -1;
    var roomMax = 0;
    rooms.forEach(function (r) {
      var c = center(r);
      var i = c.y * W + c.x;
      if (dist[i] > roomMax) roomMax = dist[i];
    });
    var target = Math.max(10, roomMax * 0.62);
    var bestDelta = 1e9;
    rooms.forEach(function (r) {
      var c = center(r);
      var i = c.y * W + c.x;
      if (dist[i] < 9) return;
      var delta = Math.abs(dist[i] - target);
      if (delta < bestDelta) {
        bestDelta = delta;
        exit = i;
        far = dist[i];
      }
    });
    if (dist[exit] < 0) {
      for (var i2 = 0; i2 < W * H; i2++) {
        if (floor[i2] && dist[i2] > far) {
          far = dist[i2];
          exit = i2;
        }
      }
    }
    feature[exit] = F_EXIT;

    var floorCount = 0;
    var candidates = [];
    for (var idx = 0; idx < W * H; idx++) {
      if (!floor[idx]) continue;
      floorCount++;
      if (idx !== start && idx !== exit && dist[idx] >= 5) candidates.push(idx);
    }
    for (var s = candidates.length - 1; s > 0; s--) {
      var j = Math.floor(rng() * (s + 1));
      var tmp = candidates[s];
      candidates[s] = candidates[j];
      candidates[j] = tmp;
    }

    var cursor = 0;
    function place(kind, count) {
      var placed = 0;
      while (placed < count && cursor < candidates.length) {
        var cell = candidates[cursor++];
        if (feature[cell] !== F_NONE) continue;
        feature[cell] = kind;
        placed++;
      }
    }
    place(F_POTION, 6);
    place(F_RELIC, 3);
    place(F_ACID, 6);

    return {
      W: W,
      H: H,
      seed: seed,
      floor: floor,
      feature: feature,
      rooms: rooms,
      start: start,
      exit: exit,
      dist: dist,
      floorCount: floorCount,
      shortestPath: far,
    };
  }

  /* ------------------------------------------------------------------ env */

  function Env(dungeon, seed, options) {
    this.d = dungeon;
    this.rng = mulberry32(((seed || 1) ^ 0x9e3779b9) >>> 0);
    options = options || {};
    this.randomSpawn = options.randomSpawn !== false;
    this.spawnRate = options.spawnRate == null ? 0.7 : options.spawnRate;
    this.seen = new Uint8Array(W * H);
    this.visited = new Uint8Array(W * H);
    this.visits = new Uint32Array(W * H);
    this.coverage = 0;
    this.reset();
  }

  Env.prototype.markSeen = function (i) {
    var x = i % W;
    var y = (i / W) | 0;
    for (var oy = -1; oy <= 1; oy++) {
      for (var ox = -1; ox <= 1; ox++) {
        var nx = x + ox;
        var ny = y + oy;
        if (nx < 0 || nx >= W || ny < 0 || ny >= H) continue;
        this.seen[ny * W + nx] = 1;
      }
    }
  };

  Env.prototype.reset = function () {
    var spawn = this.d.start;
    if (this.randomSpawn && this.rng() < this.spawnRate) {
      for (var tries = 0; tries < 32; tries++) {
        var pick = Math.floor(this.rng() * W * H);
        if (this.d.floor[pick]) {
          spawn = pick;
          break;
        }
      }
    }
    this.s = spawn;
    this.spawn = spawn;
    this.t = 0;
    this.episodeReturn = 0;
    this.done = false;
    this.taken = new Uint8Array(W * H);
    this.trail = [this.s];
    this.markSeen(this.s);
    if (!this.visited[this.s]) {
      this.visited[this.s] = 1;
      this.coverage++;
    }
    this.visits[this.s]++;
    return this.s;
  };

  Env.prototype.step = function (a) {
    var x = this.s % W;
    var y = (this.s / W) | 0;
    var nx = x + DX[a];
    var ny = y + DY[a];
    var blocked = nx < 0 || nx >= W || ny < 0 || ny >= H || !this.d.floor[ny * W + nx];
    var s2 = this.s;
    var r = R_STEP;

    if (blocked) {
      r = R_WALL;
    } else {
      s2 = ny * W + nx;
      var f = this.d.feature[s2];
      if (f === F_ACID && !this.taken[s2]) {
        this.taken[s2] = 1;
        r = R_ACID;
      } else if (f === F_POTION && !this.taken[s2]) {
        this.taken[s2] = 1;
        r = R_POTION;
      } else if (f === F_RELIC && !this.taken[s2]) {
        this.taken[s2] = 1;
        r = R_RELIC;
      } else if (f === F_EXIT) {
        r = R_EXIT;
        this.done = true;
      }
    }

    this.s = s2;
    this.t++;
    this.episodeReturn += r;
    this.markSeen(s2);
    this.visits[s2]++;
    if (!this.visited[s2]) {
      this.visited[s2] = 1;
      if (this.d.floor[s2]) this.coverage++;
    }
    this.trail.push(s2);
    if (this.trail.length > 180) this.trail.shift();
    if (this.t >= MAX_STEPS) this.done = true;
    return { s: s2, r: r, done: this.done };
  };

  Env.prototype.coveragePct = function () {
    return this.d.floorCount ? (100 * this.coverage) / this.d.floorCount : 0;
  };

  /* --------------------------------------------------------------- helpers */

  function softmaxInto(logits, off, out) {
    var m = -Infinity;
    for (var k = 0; k < 4; k++) if (logits[off + k] > m) m = logits[off + k];
    var sum = 0;
    for (var k2 = 0; k2 < 4; k2++) {
      var e = Math.exp(logits[off + k2] - m);
      out[k2] = e;
      sum += e;
    }
    for (var k3 = 0; k3 < 4; k3++) out[k3] /= sum;
    return out;
  }

  function argmax4(arr) {
    var b = 0;
    for (var k = 1; k < 4; k++) if (arr[k] > arr[b]) b = k;
    return b;
  }

  function maxQ(Q, s) {
    var base = s * 4;
    var m = Q[base];
    for (var k = 1; k < 4; k++) if (Q[base + k] > m) m = Q[base + k];
    return m;
  }

  function greedyQ(Q, s) {
    var base = s * 4;
    var b = 0;
    var m = Q[base];
    for (var k = 1; k < 4; k++) {
      if (Q[base + k] > m) {
        m = Q[base + k];
        b = k;
      }
    }
    return b;
  }

  function hardOneHot(a) {
    var p = [0, 0, 0, 0];
    p[a] = 1;
    return p;
  }

  function sample4(p, rng) {
    var u = rng();
    var acc = 0;
    for (var k = 0; k < 4; k++) {
      acc += p[k];
      if (u < acc) return k;
    }
    return 3;
  }

  /* ---------------------------------------------------------------- agents */

  class Agent {
    constructor(seed) {
      this.rng = mulberry32((seed || 7) >>> 0);
      this.gamma = 0.98;
      this.updates = 0;
      this.lastReward = 0;
      this.lastTd = 0;
      this.tdEma = 0;
      this.entropyEma = Math.log(4);
    }
    act() {
      return 0;
    }
    learn() {}
    endEpisode() {}
    epsilon() {
      return 0;
    }
    valueOf() {
      return 0;
    }
    mapValue(s) {
      return this.valueOf(s);
    }
    valueLabel() {
      return "V(s)";
    }
    policy() {
      return [0.25, 0.25, 0.25, 0.25];
    }
    actionValues() {
      return null;
    }
    bestAction(s) {
      return argmax4(this.policy(s));
    }
    trackTd(d) {
      this.lastTd = d;
      this.tdEma = this.tdEma * 0.99 + Math.abs(d) * 0.01;
    }
    trackEntropy(p) {
      var h = 0;
      for (var k = 0; k < 4; k++) if (p[k] > 1e-9) h -= p[k] * Math.log(p[k]);
      this.entropyEma = this.entropyEma * 0.995 + h * 0.005;
      return h;
    }
    metrics() {
      return {
        updates: this.updates,
        td: this.tdEma,
        epsilon: this.epsilon(),
        entropy: this.entropyEma,
      };
    }
  }

  /* TD(0): prediction under a fixed random policy ------------------------- */

  class TD0 extends Agent {
    constructor(seed) {
      super(seed);
      this.V = new Float32Array(W * H);
      this.alpha = 0.15;
      this.gamma = 0.99;
    }
    act() {
      return Math.floor(this.rng() * 4);
    }
    learn(s, a, r, s2, done) {
      var target = r + (done ? 0 : this.gamma * this.V[s2]);
      var d = target - this.V[s];
      this.V[s] += this.alpha * d;
      this.trackTd(d);
      this.updates++;
      this.lastReward = r;
    }
    valueOf(s) {
      return this.V[s];
    }
    metrics() {
      return { updates: this.updates, td: this.tdEma, policy: "uniform random", alpha: this.alpha };
    }
  }

  /* Q-learning: off-policy control --------------------------------------- */

  class QLearning extends Agent {
    constructor(seed) {
      super(seed);
      this.Q = new Float32Array(W * H * 4);
      this.Q.fill(0.5); /* optimistic start: unvisited moves stay attractive */
      this.alpha = 0.25;
      this.gamma = 0.99;
      this.eps = 0.8;
      this.epsMin = 0.02;
      this.epsDecay = 0.975;
      this.lastAction = 0;
    }
    epsilon() {
      return this.eps;
    }
    greedy(s) {
      return greedyQ(this.Q, s);
    }
    act(s) {
      this.lastAction = this.rng() < this.eps ? Math.floor(this.rng() * 4) : this.greedy(s);
      return this.lastAction;
    }
    learn(s, a, r, s2, done) {
      var target = r + (done ? 0 : this.gamma * maxQ(this.Q, s2));
      var i = s * 4 + a;
      var d = target - this.Q[i];
      this.Q[i] += this.alpha * d;
      this.trackTd(d);
      this.updates++;
      this.lastReward = r;
    }
    endEpisode() {
      this.eps = Math.max(this.epsMin, this.eps * this.epsDecay);
    }
    valueOf(s) {
      return maxQ(this.Q, s);
    }
    actionValues(s) {
      return this.Q.subarray(s * 4, s * 4 + 4);
    }
    policy(s) {
      return hardOneHot(this.greedy(s));
    }
    metrics() {
      return {
        updates: this.updates,
        td: this.tdEma,
        epsilon: this.eps,
        alpha: this.alpha,
        gamma: this.gamma,
      };
    }
  }

  /* SARSA: on-policy control --------------------------------------------- */

  class SARSA extends QLearning {
    constructor(seed) {
      super(seed);
      this.eps = 0.8;
      this.pending = -1;
      this.lastAction = 0;
    }
    act(s) {
      if (this.pending >= 0) {
        var a = this.pending;
        this.pending = -1;
        this.lastAction = a;
        return a;
      }
      this.lastAction = this.rng() < this.eps ? Math.floor(this.rng() * 4) : this.greedy(s);
      return this.lastAction;
    }
    learn(s, a, r, s2, done) {
      var a2 = 0;
      if (!done) {
        a2 = this.rng() < this.eps ? Math.floor(this.rng() * 4) : this.greedy(s2);
        this.pending = a2;
      }
      var target = r + (done ? 0 : this.gamma * this.Q[s2 * 4 + a2]);
      var i = s * 4 + a;
      var d = target - this.Q[i];
      this.Q[i] += this.alpha * d;
      this.trackTd(d);
      this.updates++;
      this.lastReward = r;
    }
  }

  /* one-step actor-critic ------------------------------------------------ */

  class ActorCritic extends Agent {
    constructor(seed) {
      super(seed);
      this.logits = new Float32Array(W * H * 4);
      this.V = new Float32Array(W * H);
      this.alphaV = 0.25;
      this.alphaP = 0.09;
      this.gamma = 0.99;
      this.entropyCoef = 0.04;
      this.deltaRms = 0.5;
      this._p = [0, 0, 0, 0];
    }
    probs(s) {
      return softmaxInto(this.logits, s * 4, this._p);
    }
    act(s) {
      var p = this.probs(s);
      return sample4(p, this.rng);
    }
    learn(s, a, r, s2, done) {
      var delta = r + (done ? 0 : this.gamma * this.V[s2]) - this.V[s];
      this.V[s] += this.alphaV * delta;
      this.deltaRms = this.deltaRms * 0.99 + Math.abs(delta) * 0.01;
      var adv = delta / (this.deltaRms + 0.5);
      var p = this.probs(s);
      var base = s * 4;
      var H = 0;
      var logp = [0, 0, 0, 0];
      for (var h = 0; h < 4; h++) {
        logp[h] = Math.log(p[h] + 1e-8);
        H -= p[h] * logp[h];
      }
      for (var k = 0; k < 4; k++) {
        this.logits[base + k] +=
          this.alphaP * adv * ((k === a ? 1 : 0) - p[k]) -
          this.alphaP * this.entropyCoef * p[k] * (logp[k] + H);
      }
      this.trackEntropy(p);
      this.trackTd(delta);
      this.updates++;
      this.lastReward = r;
    }
    valueOf(s) {
      return this.V[s];
    }
    policy(s) {
      return softmaxInto(this.logits, s * 4, this._p);
    }
    metrics() {
      return {
        updates: this.updates,
        td: this.tdEma,
        entropy: this.entropyEma,
        alphaP: this.alphaP,
        alphaV: this.alphaV,
        gamma: this.gamma,
        entropyCoef: this.entropyCoef,
      };
    }
  }

  /* PPO: clipped surrogate + GAE ---------------------------------------- */

  class PPO extends Agent {
    constructor(seed) {
      super(seed);
      this.logits = new Float32Array(W * H * 4);
      this.V = new Float32Array(W * H);
      this.gamma = 0.99;
      this.lambda = 0.95;
      this.clip = 0.2;
      this.alphaP = 0.12;
      this.alphaV = 0.25;
      this.epochs = 4;
      this.rollout = 256;
      this.entropyCoef = 0.01;
      this._p = [0, 0, 0, 0];
      this.buf = [];
      this.lastLogp = 0;
      this.clipEma = 0;
      this.klEma = 0;
      this.policyLoss = 0;
      this.valueLoss = 0;
    }
    probs(s) {
      return softmaxInto(this.logits, s * 4, this._p);
    }
    act(s) {
      var p = this.probs(s);
      var a = sample4(p, this.rng);
      this.lastLogp = Math.log(p[a] + 1e-8);
      return a;
    }
    learn(s, a, r, s2, done) {
      this.buf.push([s, a, r, s2, done ? 1 : 0, this.lastLogp]);
      this.updates++;
      this.lastReward = r;
      if (this.buf.length >= this.rollout) this.flush();
    }
    endEpisode() {
      if (this.buf.length >= 48) this.flush();
    }
    flush() {
      var B = this.buf;
      var n = B.length;
      if (!n) return;
      var adv = new Float32Array(n);
      var ret = new Float32Array(n);
      var lastAdv = 0;
      for (var i = n - 1; i >= 0; i--) {
        var b = B[i];
        var delta = b[2] + (b[4] ? 0 : this.gamma * this.V[b[3]]) - this.V[b[0]];
        lastAdv = delta + (b[4] ? 0 : this.gamma * this.lambda * lastAdv);
        adv[i] = lastAdv;
        ret[i] = lastAdv + this.V[b[0]];
      }
      var mean = 0;
      for (var a1 = 0; a1 < n; a1++) mean += adv[a1];
      mean /= n;
      var vs = 0;
      for (var a2 = 0; a2 < n; a2++) vs += (adv[a2] - mean) * (adv[a2] - mean);
      var std = Math.sqrt(vs / n) + 1e-6;

      var clipHits = 0;
      var kl = 0;
      var pl = 0;
      var vl = 0;
      var logp = [0, 0, 0, 0];

      for (var epoch = 0; epoch < this.epochs; epoch++) {
        for (var t = 0; t < n; t++) {
          var tr = B[t];
          var s = tr[0];
          var act = tr[1];
          var oldLogp = tr[5];
          var A = (adv[t] - mean) / std;
          var p = this.probs(s);
          var base = s * 4;
          var ratio = Math.exp(Math.log(p[act] + 1e-8) - oldLogp);
          var clipped = Math.max(Math.min(ratio, 1 + this.clip), 1 - this.clip);
          if (ratio > 1 + this.clip || ratio < 1 - this.clip) clipHits++;
          pl += -Math.min(ratio * A, clipped * A);
          kl += oldLogp - Math.log(p[act] + 1e-8);

          var coef = A >= 0 ? (ratio > 1 + this.clip ? 0 : ratio) : ratio < 1 - this.clip ? 0 : ratio;
          var H = 0;
          for (var k = 0; k < 4; k++) {
            logp[k] = Math.log(p[k] + 1e-8);
            H -= p[k] * logp[k];
          }
          for (var k2 = 0; k2 < 4; k2++) {
            var g =
              coef * A * ((k2 === act ? 1 : 0) - p[k2]) -
              this.entropyCoef * p[k2] * (logp[k2] + H);
            this.logits[base + k2] += this.alphaP * g;
          }
          var vd = ret[t] - this.V[s];
          this.V[s] += this.alphaV * vd;
          vl += vd * vd;
        }
      }
      var total = this.epochs * n;
      this.clipEma = this.clipEma * 0.9 + (clipHits / total) * 0.1;
      this.klEma = this.klEma * 0.9 + (kl / total) * 0.1;
      this.policyLoss = pl / total;
      this.valueLoss = vl / total;
      this.trackEntropy(this.probs(B[B.length - 1][0]));
      this.buf = [];
    }
    valueOf(s) {
      return this.V[s];
    }
    policy(s) {
      return softmaxInto(this.logits, s * 4, this._p);
    }
    metrics() {
      return {
        updates: this.updates,
        td: this.tdEma,
        entropy: this.entropyEma,
        clip: this.clipEma,
        kl: this.klEma,
        loss: this.policyLoss,
        valueLoss: this.valueLoss,
        buffer: this.buf.length,
      };
    }
  }

  /* GRPO: group-relative policy optimisation ---------------------------- */

  class GRPO extends Agent {
    constructor(seed) {
      super(seed);
      this.logits = new Float32Array(W * H * 4);
      this.clip = 0.2;
      this.beta = 0.02;
      this.alphaP = 0.08;
      this.epochs = 4;
      this.groupSize = 8;
      this._p = [0, 0, 0, 0];
      this._ref = [0, 0, 0, 0];
      this.traj = [];
      this.group = [];
      this.epRet = 0;
      this.lastLogp = 0;
      this.lastGroup = [];
      this.groupMean = 0;
      this.groupStd = 0;
      this.klEma = 0;
      this.lastReturns = [];
    }
    probs(s) {
      return softmaxInto(this.logits, s * 4, this._p);
    }
    act(s) {
      var p = this.probs(s);
      var a = sample4(p, this.rng);
      this.lastLogp = Math.log(p[a] + 1e-8);
      return a;
    }
    learn(s, a, r, s2, done) {
      this.traj.push([s, a, this.lastLogp]);
      this.epRet += r;
      this.updates++;
      this.lastReward = r;
      if (done) this.closeEpisode();
    }
    closeEpisode() {
      this.group.push({ ret: this.epRet, traj: this.traj });
      this.lastReturns.push(this.epRet);
      if (this.lastReturns.length > 12) this.lastReturns.shift();
      this.traj = [];
      this.epRet = 0;
      if (this.group.length >= this.groupSize) this.update();
    }
    update() {
      var G = this.group;
      var n = G.length;
      var mean = 0;
      var i;
      for (i = 0; i < n; i++) mean += G[i].ret;
      mean /= n;
      var vs = 0;
      for (i = 0; i < n; i++) vs += (G[i].ret - mean) * (G[i].ret - mean);
      var std = Math.sqrt(vs / n) + 1e-6;
      this.groupMean = mean;
      this.groupStd = std;
      this.lastGroup = G.map(function (g) {
        return { ret: g.ret, adv: (g.ret - mean) / std };
      });

      var ref = Float32Array.from(this.logits);
      var clipHits = 0;
      var klSum = 0;
      var total = 0;
      var logp = [0, 0, 0, 0];

      for (var epoch = 0; epoch < this.epochs; epoch++) {
        for (var gi = 0; gi < n; gi++) {
          var g = G[gi];
          var A = (g.ret - mean) / std;
          for (var ti = 0; ti < g.traj.length; ti++) {
            var tr = g.traj[ti];
            var s = tr[0];
            var act = tr[1];
            var oldLogp = tr[2];
            var p = this.probs(s);
            var base = s * 4;
            var ratio = Math.exp(Math.log(p[act] + 1e-8) - oldLogp);
            if (ratio > 1 + this.clip || ratio < 1 - this.clip) clipHits++;
            var coef = A >= 0 ? (ratio > 1 + this.clip ? 0 : ratio) : ratio < 1 - this.clip ? 0 : ratio;
            softmaxInto(ref, base, this._ref);
            klSum += Math.log(p[act] + 1e-8) - Math.log(this._ref[act] + 1e-8);
            for (var k = 0; k < 4; k++) logp[k] = Math.log(p[k] + 1e-8);
            for (var k2 = 0; k2 < 4; k2++) {
              /* clipped surrogate + KL to the frozen reference (k1 estimator) */
              var grad = (coef * A - this.beta) * ((k2 === act ? 1 : 0) - p[k2]);
              this.logits[base + k2] += this.alphaP * grad;
            }
            total++;
          }
        }
      }
      this.klEma = this.klEma * 0.85 + (klSum / Math.max(1, total)) * 0.15;
      this.trackEntropy(this.probs(G[0].traj[0][0]));
      this.group = [];
    }
    valueOf(s) {
      var p = this.probs(s);
      return Math.max(p[0], p[1], p[2], p[3]);
    }
    mapValue(s) {
      return this.valueOf(s);
    }
    valueLabel() {
      return "π(a*|s)";
    }
    policy(s) {
      return softmaxInto(this.logits, s * 4, this._p);
    }
    metrics() {
      return {
        updates: this.updates,
        entropy: this.entropyEma,
        kl: this.klEma,
        spread: this.groupStd,
        groupMean: this.groupMean,
        groupStd: this.groupStd,
        beta: this.beta,
        groupSize: this.groupSize,
      };
    }
  }

  /* PBT: a population of Q-learners ------------------------------------- */

  class PBT {
    constructor(seed) {
      this.rng = mulberry32((seed || 11) >>> 0);
      this.P = 6;
      this.perMember = 3;
      this.members = [];
      this.gen = 0;
      this.genEpisodes = 0;
      this.active = 0;
      this.leader = 0;
      this.totalUpdates = 0;
      this.tdEma = 0;
      this.lastTd = 0;
      this.lastReward = 0;
      this.lastBest = 0;
      this.lastMean = 0;
      this.lastStatus = "";
      this.history = [];
      for (var i = 0; i < this.P; i++) this.members.push(this.newMember());
    }
    newMember() {
      return {
        Q: new Float32Array(W * H * 4).fill(0.5),
        alpha: 0.1 + this.rng() * 0.3,
        gamma: 0.96 + this.rng() * 0.03,
        eps: 0.45 + this.rng() * 0.55,
        epsDecay: 0.93 + this.rng() * 0.06,
        round: [],
        score: 0,
      };
    }
    epsilon() {
      return this.members[this.active].eps;
    }
    act(s) {
      var m = this.members[this.active];
      return this.rng() < m.eps ? Math.floor(this.rng() * 4) : greedyQ(m.Q, s);
    }
    learn(s, a, r, s2, done) {
      var m = this.members[this.active];
      var target = r + (done ? 0 : m.gamma * maxQ(m.Q, s2));
      var i = s * 4 + a;
      var d = target - m.Q[i];
      m.Q[i] += m.alpha * d;
      this.lastTd = this.lastTd * 0.99 + Math.abs(d) * 0.01;
      this.totalUpdates++;
      this.lastReward = r;
    }
    endEpisode(ret) {
      var m = this.members[this.active];
      m.round.push(ret);
      m.eps = Math.max(0.02, m.eps * m.epsDecay);
      if (m.round.length >= this.perMember) {
        var sum = 0;
        for (var i = 0; i < m.round.length; i++) sum += m.round[i];
        m.score = sum / m.round.length;
      }
      this.refreshStats();
      this.genEpisodes++;
      if (this.genEpisodes >= this.perMember) {
        this.genEpisodes = 0;
        this.active++;
      }
      if (this.active >= this.P) {
        this.evolve();
        this.active = 0;
      }
      this.refreshStats();
    }
    evolve() {
      var self = this;
      var order = this.members
        .map(function (m, i) {
          return { i: i, score: m.score };
        })
        .sort(function (a, b) {
          return b.score - a.score;
        });
      this.leader = order[0].i;
      this.lastBest = order[0].score;
      var mean = 0;
      order.forEach(function (o) {
        mean += o.score;
      });
      this.lastMean = mean / order.length;
      var top = order.slice(0, this.P / 2);
      var bottom = order.slice(this.P / 2);
      var moves = [];
      bottom.forEach(function (b) {
        var donor = top[Math.floor(self.rng() * top.length)];
        var m = self.members[b.i];
        var d = self.members[donor.i];
        m.Q.set(d.Q);
        m.alpha = Math.min(0.5, Math.max(0.03, d.alpha * Math.exp((self.rng() * 2 - 1) * 0.25)));
        m.gamma = Math.min(0.999, Math.max(0.85, 1 - (1 - d.gamma) * Math.exp((self.rng() * 2 - 1) * 0.08)));
        m.eps = Math.min(1, Math.max(0.15, d.eps * Math.exp((self.rng() * 2 - 1) * 0.2)));
        m.epsDecay = Math.min(0.998, Math.max(0.9, d.epsDecay + (self.rng() * 2 - 1) * 0.01));
        moves.push("#" + b.i + "\u2190#" + donor.i);
      });
      this.lastStatus = moves.join("  ");
      this.history.push({ gen: this.gen, best: this.lastBest, mean: this.lastMean });
      this.gen++;
      this.members.forEach(function (m) {
        m.round = [];
      });
    }
    refreshStats() {
      var best = -Infinity;
      var sum = 0;
      this.members.forEach(function (m) {
        if (m.score > best) best = m.score;
        sum += m.score;
      });
      this.lastMean = sum / this.members.length;
      if (best > -Infinity) this.lastBest = best;
    }
    valueOf(s) {
      return maxQ(this.members[this.active].Q, s);
    }
    mapValue(s) {
      return maxQ(this.members[this.leader].Q, s);
    }
    valueLabel() {
      return "leader max Q";
    }
    policy(s) {
      return hardOneHot(greedyQ(this.members[this.leader].Q, s));
    }
    bestAction(s) {
      return greedyQ(this.members[this.leader].Q, s);
    }
    actionValues(s) {
      return this.members[this.active].Q.subarray(s * 4, s * 4 + 4);
    }
    metrics() {
      return {
        updates: this.totalUpdates,
        td: this.lastTd,
        epsilon: this.epsilon(),
        best: this.lastBest,
        mean: this.lastMean,
        generation: this.gen,
        member: this.active,
        leader: this.leader,
      };
    }
  }

  /* AlphaZero-lite: PUCT search, with policy and value distilled from it -- */

  function azSoftmax(table, s, out) {
    var m = -Infinity;
    for (var k = 0; k < 4; k++) {
      var z = table[s * 4 + k];
      if (z > m) m = z;
    }
    var sum = 0;
    for (var k2 = 0; k2 < 4; k2++) {
      var e = Math.exp(table[s * 4 + k2] - m);
      out[k2] = e;
      sum += e;
    }
    for (var k3 = 0; k3 < 4; k3++) out[k3] /= sum;
    return out;
  }

  function azNode(agent, p, mask, t) {
    return {
      p: p,
      mask: mask,
      t: t,
      N: [0, 0, 0, 0],
      W: [0, 0, 0, 0],
      P: azSoftmax(agent.prior, p, [0, 0, 0, 0]),
      children: null,
    };
  }

  function azExpand(agent, node) {
    var kids = new Array(4);
    for (var a = 0; a < 4; a++) {
      var st = agent.stepModel(node.p, node.mask, a);
      kids[a] = azNode(agent, st.p, st.mask, node.t + 1);
    }
    node.children = kids;
  }

  class AlphaZero extends Agent {
    constructor(seed) {
      super(seed);
      this.V = new Float32Array(W * H);
      this.prior = new Float32Array(W * H * 4);
      this.gamma = 0.99;
      this.sims = 32;
      this.cPuct = 1.7;
      this.alphaV = 0.2;
      this.alphaP = 0.3;
      this.eps = 0.15;
      this.epsMin = 0.08;
      this.epsDecay = 0.99995;
      this.world = null;
      this.env = null;
      this.featureTiles = [];
      this.bitOf = {};
      this.visitPolicy = [0.25, 0.25, 0.25, 0.25];
      this.visitQ = [0, 0, 0, 0];
      this.lastS = -1;
      this.rootValue = 0;
      this.depthEma = 0;
      this.trees = 0;
      this._p = [0, 0, 0, 0];
    }
    attach(env) {
      this.env = env;
      this.world = env.d;
      var feats = [];
      for (var i = 0; i < env.d.feature.length; i++) if (env.d.feature[i]) feats.push(i);
      this.featureTiles = feats;
      this.bitOf = {};
      for (var k = 0; k < feats.length; k++) this.bitOf[feats[k]] = k;
    }
    maskNow() {
      var mask = 0;
      if (!this.env) return mask;
      var taken = this.env.taken;
      for (var i = 0; i < this.featureTiles.length; i++) {
        if (taken[this.featureTiles[i]]) mask |= 1 << i;
      }
      return mask;
    }
    /* the same reward contract and one-time pickups, replayed inside the tree */
    stepModel(p, mask, a) {
      var x = p % W;
      var y = (p / W) | 0;
      var nx = x + DX[a];
      var ny = y + DY[a];
      var out = { p: p, mask: mask, r: R_STEP, done: false };
      if (nx < 0 || nx >= W || ny < 0 || ny >= H || !this.world.floor[ny * W + nx]) {
        out.r = R_WALL;
        return out;
      }
      var p2 = ny * W + nx;
      out.p = p2;
      var f = this.world.feature[p2];
      var idx = this.bitOf[p2];
      var bit = idx === undefined ? 0 : 1 << idx;
      if (f === F_ACID && !(mask & bit)) {
        out.mask = mask | bit;
        out.r = R_ACID;
      } else if (f === F_POTION && !(mask & bit)) {
        out.mask = mask | bit;
        out.r = R_POTION;
      } else if (f === F_RELIC && !(mask & bit)) {
        out.mask = mask | bit;
        out.r = R_RELIC;
      } else if (f === F_EXIT) {
        out.r = R_EXIT;
        out.done = true;
      }
      return out;
    }
    search(p0, mask0, t0) {
      var root = azNode(this, p0, mask0, t0);
      var total = 0;
      var depthSum = 0;
      var nodes = 1;
      var maxDepth = 12;

      for (var sim = 0; sim < this.sims; sim++) {
        var node = root;
        var p = p0;
        var mask = mask0;
        var t = t0;
        var path = [];
        var terminal = false;

        while (node.children && path.length < maxDepth) {
          var a = 0;
          var best = -Infinity;
          var sq = Math.sqrt(total + 1);
          for (var k = 0; k < 4; k++) {
            var q = node.N[k] ? node.W[k] / node.N[k] : 0;
            var score = q + (this.cPuct * node.P[k] * sq) / (1 + node.N[k]);
            if (score > best) {
              best = score;
              a = k;
            }
          }
          var st = this.stepModel(p, mask, a);
          path.push([node, a, st.r]);
          p = st.p;
          mask = st.mask;
          t += 1;
          if (st.done || t >= MAX_STEPS) {
            terminal = true;
            break;
          }
          node = node.children[a];
        }

        var v;
        if (terminal) {
          v = 0;
        } else {
          v = this.V[p];
          if (!node.children && path.length < maxDepth) {
            azExpand(this, node);
            nodes += 4;
          }
        }

        for (var i = path.length - 1; i >= 0; i--) {
          var e = path[i];
          v = e[2] + this.gamma * v;
          e[0].W[e[1]] += v;
          e[0].N[e[1]] += 1;
        }
        total += 1;
        depthSum += path.length;
      }

      var q4 = [0, 0, 0, 0];
      var pi = [0.25, 0.25, 0.25, 0.25];
      var sum = 0;
      var value = 0;
      for (var j = 0; j < 4; j++) {
        q4[j] = root.N[j] ? root.W[j] / root.N[j] : this.V[p0];
        sum += root.N[j];
      }
      if (sum > 0) {
        for (var j2 = 0; j2 < 4; j2++) {
          pi[j2] = root.N[j2] / sum;
          value += pi[j2] * q4[j2];
        }
      }
      this.trees += 1;
      return { q: q4, policy: pi, value: value, depth: depthSum / Math.max(1, this.sims), nodes: nodes };
    }
    act(s) {
      if (!this.world) return Math.floor(this.rng() * 4);
      var res = this.search(s, this.maskNow(), this.env ? this.env.t : 0);
      this.lastS = s;
      this.visitQ = res.q;
      this.visitPolicy = res.policy;
      this.rootValue = res.value;
      this.depthEma = this.depthEma * 0.85 + res.depth * 0.15;
      this.eps = Math.max(this.epsMin, this.eps * this.epsDecay);
      if (this.rng() < this.eps) return Math.floor(this.rng() * 4);
      return argmax4(res.q);
    }
    learn(s, a, r, s2, done) {
      var target = r + (done ? 0 : this.gamma * this.V[s2]);
      var d = target - this.V[s];
      this.V[s] += this.alphaV * d;
      this.trackTd(d);

      var p = azSoftmax(this.prior, s, this._p);
      var base = s * 4;
      if (this.lastS === s) {
        for (var k = 0; k < 4; k++) this.prior[base + k] += this.alphaP * (this.visitPolicy[k] - p[k]);
      }
      this.trackEntropy(p);
      this.updates++;
      this.lastReward = r;
    }
    endEpisode() {
      this.lastS = -1;
    }
    valueOf(s) {
      return this.V[s];
    }
    policy(s) {
      if (s === this.lastS) return this.visitPolicy;
      return azSoftmax(this.prior, s, this._p);
    }
    actionValues(s) {
      return s === this.lastS ? this.visitQ : null;
    }
    metrics() {
      return {
        updates: this.updates,
        td: this.tdEma,
        entropy: this.entropyEma,
        epsilon: this.eps,
        depth: this.depthEma,
        root: this.rootValue,
        sims: this.sims,
        trees: this.trees,
      };
    }
  }

  function create(kind, seed) {
    switch (kind) {
      case "td":
        return new TD0(seed);
      case "sarsa":
        return new SARSA(seed);
      case "qlearning":
        return new QLearning(seed);
      case "actor-critic":
        return new ActorCritic(seed);
      case "ppo":
        return new PPO(seed);
      case "grpo":
        return new GRPO(seed);
      case "pbt":
        return new PBT(seed);
      case "mcts":
        return new AlphaZero(seed);
    }
    return new QLearning(seed);
  }

  return {
    W: W,
    H: H,
    N_ACTIONS: N_ACTIONS,
    DX: DX,
    DY: DY,
    ACTION_NAME: ACTION_NAME,
    MAX_STEPS: MAX_STEPS,
    REWARD: {
      step: R_STEP,
      wall: R_WALL,
      acid: R_ACID,
      potion: R_POTION,
      relic: R_RELIC,
      exit: R_EXIT,
    },
    FEATURE: { none: F_NONE, exit: F_EXIT, potion: F_POTION, relic: F_RELIC, acid: F_ACID },
    generateDungeon: generateDungeon,
    Env: Env,
    create: create,
    agents: {
      TD0: TD0,
      SARSA: SARSA,
      QLearning: QLearning,
      ActorCritic: ActorCritic,
      PPO: PPO,
      GRPO: GRPO,
      PBT: PBT,
      AlphaZero: AlphaZero,
    },
  };
});
