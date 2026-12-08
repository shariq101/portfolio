// agents.js — four RL algorithms implemented from scratch on top of nn.js.
// REINFORCE, A2C, PPO (actor-critic family) and DQN (value-based).
//
// Common interface:
//   act(obs)            -> { action, probs, value, raw:{logp, probs} }
//   observe(o, a, r, o2, done, raw)  — buffers transitions, may trigger update
//   metrics()           -> { loss, value, advantage, entropy, q, eps, ... }

class BaseAgent {
  constructor(nin, nactions, hyper = {}) {
    this.nin = nin;
    this.nactions = nactions;
    this.lr = hyper.lr || 8e-4;
    this.gamma = hyper.gamma || 0.99;
    this.entropyCoef = hyper.entropyCoef || 0.04;
    this.valueCoef = hyper.valueCoef || 0.5;
    this.t = 1;
    this.lastMetrics = {};
  }

  metrics() { return this.lastMetrics; }
}

// ---------- REINFORCE ----------
// Monte-Carlo returns, no baseline. One update per finished episode.
class ReinforceAgent extends BaseAgent {
  constructor(nin, nactions, hyper) {
    super(nin, nactions, hyper);
    this.net = new ActorCriticNet(nin, nactions, 64);
    this.trajectory = [];
    this.updateCount = 0;
  }

  act(obs) {
    const { probs, value } = this.net.forward(obs);
    const a = sampleCategorical(probs);
    const raw = { logp: Math.log(probs[a] + 1e-9), probs };
    this.lastMetrics = { entropy: entropy(probs), value, maxP: probs[a] };
    return { action: a, probs, value, raw };
  }

  observe(obs, action, reward, nextObs, done, raw) {
    this.trajectory.push({ obs: Float32Array.from(obs), action, reward, done, logp: raw.logp });
    if (done) this.update();
  }

  update() {
    const n = this.trajectory.length;
    if (n === 0) return;
    // Monte-Carlo returns
    const returns = new Float32Array(n);
    let G = 0;
    for (let i = n - 1; i >= 0; i--) {
      G = this.trajectory[i].reward + this.gamma * G;
      returns[i] = G;
    }
    let mean = 0;
    for (let i = 0; i < n; i++) mean += returns[i];
    mean /= n;
    let varr = 0;
    for (let i = 0; i < n; i++) varr += (returns[i] - mean) ** 2;
    const std = Math.sqrt(varr / n) + 1e-8;

    this.net.zeroGrad();
    let lossSum = 0, entSum = 0, lastA = 0;
    for (let i = 0; i < n; i++) {
      const tr = this.trajectory[i];
      const { probs } = this.net.forward(tr.obs);
      const A = (returns[i] - mean) / std;
      lastA = A;
      const ent = entropy(probs);
      lossSum += -tr.logp * A - this.entropyCoef * ent;
      entSum += ent;
      const dLogits = new Float32Array(this.nactions);
      for (let j = 0; j < this.nactions; j++) {
        const onehot = j === tr.action ? 1 : 0;
        dLogits[j] = -A * (onehot - probs[j])
          - this.entropyCoef * (Math.log(probs[j] + 1e-9) + 1) * probs[j];
      }
      this.net.backward(dLogits, 0);
    }
    this.net.adamStep(this.lr, ++this.t);
    this.updateCount++;
    this.lastMetrics = {
      loss: lossSum / n,
      entropy: entSum / n,
      value: 0,
      advantage: lastA,
      updateCount: this.updateCount,
    };
    this.trajectory = [];
  }
}

// ---------- A2C ----------
// One-step-ish advantage actor-critic with n-step bootstrapping.
class A2CAgent extends BaseAgent {
  constructor(nin, nactions, hyper) {
    super(nin, nactions, hyper);
    this.net = new ActorCriticNet(nin, nactions, 64);
    this.rollout = [];
    this.nstep = hyper.nstep || 8;
    this.updateCount = 0;
  }

  act(obs) {
    const { probs, value } = this.net.forward(obs);
    const a = sampleCategorical(probs);
    const raw = { logp: Math.log(probs[a] + 1e-9), probs };
    this.lastMetrics = { entropy: entropy(probs), value, maxP: probs[a] };
    return { action: a, probs, value, raw };
  }

  observe(obs, action, reward, nextObs, done, raw) {
    this.rollout.push({ obs: Float32Array.from(obs), action, reward, done, logp: raw.logp, nextObs: Float32Array.from(nextObs) });
    if (this.rollout.length >= this.nstep || done) this.update();
  }

  update() {
    const n = this.rollout.length;
    if (n === 0) return;
    // n-step returns with bootstrap from the last next-state
    const returns = new Float32Array(n);
    let R = this.rollout[n - 1].done ? 0 : this.net.forward(this.rollout[n - 1].nextObs).value;
    for (let i = n - 1; i >= 0; i--) {
      const tr = this.rollout[i];
      R = tr.done ? tr.reward : tr.reward + this.gamma * R;
      // done segments end the return accumulation
      if (!tr.done && i + 1 < n && this.rollout[i + 1].done) R = tr.reward;
      returns[i] = R;
    }

    this.net.zeroGrad();
    // normalize advantages to steady the update
    const advs = new Float32Array(n);
    const values = new Float32Array(n);
    for (let i = 0; i < n; i++) values[i] = this.net.forward(this.rollout[i].obs).value;
    let am = 0;
    for (let i = 0; i < n; i++) { advs[i] = returns[i] - values[i]; am += advs[i]; }
    am /= n;
    let asd = 0;
    for (let i = 0; i < n; i++) asd += (advs[i] - am) ** 2;
    asd = Math.sqrt(asd / n) + 1e-8;

    let lossSum = 0, valSum = 0, advSum = 0, entSum = 0;
    for (let i = 0; i < n; i++) {
      const tr = this.rollout[i];
      const A = (advs[i] - am) / asd;
      const value = values[i];
      const { probs } = this.net.forward(tr.obs);
      const ent = entropy(probs);
      lossSum += -tr.logp * A + this.valueCoef * (returns[i] - value) ** 2 - this.entropyCoef * ent;
      valSum += value; advSum += A; entSum += ent;
      const dLogits = new Float32Array(this.nactions);
      for (let j = 0; j < this.nactions; j++) {
        const onehot = j === tr.action ? 1 : 0;
        dLogits[j] = -A * (onehot - probs[j])
          - this.entropyCoef * (Math.log(probs[j] + 1e-9) + 1) * probs[j];
      }
      this.net.backward(dLogits, -2 * this.valueCoef * (returns[i] - value));
    }
    this.net.adamStep(this.lr, ++this.t);
    this.updateCount++;
    this.lastMetrics = {
      loss: lossSum / n,
      value: valSum / n,
      advantage: advSum / n,
      entropy: entSum / n,
      updateCount: this.updateCount,
    };
    this.rollout = [];
  }
}

// ---------- PPO ----------
// Clipped surrogate objective with GAE.
class PPOAgent extends BaseAgent {
  constructor(nin, nactions, hyper) {
    super(nin, nactions, hyper);
    this.net = new ActorCriticNet(nin, nactions, 64);
    this.clipEps = hyper.clipEps || 0.2;
    this.gaeLambda = hyper.gaeLambda || 0.95;
    this.rolloutLen = hyper.rolloutLen || 64;
    this.epochs = 2;
    this.rollout = [];
    this.updateCount = 0;
  }

  act(obs) {
    const { probs, value } = this.net.forward(obs);
    const a = sampleCategorical(probs);
    const raw = { logp: Math.log(probs[a] + 1e-9), probs };
    this.lastMetrics = { entropy: entropy(probs), value, maxP: probs[a] };
    return { action: a, probs, value, raw };
  }

  observe(obs, action, reward, nextObs, done, raw) {
    this.rollout.push({ obs: Float32Array.from(obs), action, reward, done, logp: raw.logp, nextObs: Float32Array.from(nextObs) });
    if (this.rollout.length >= this.rolloutLen || done) this.update();
  }

  update() {
    const n = this.rollout.length;
    if (n === 0) return;

    // GAE(lambda)
    const advs = new Float32Array(n);
    const returns = new Float32Array(n);
    const values = new Float32Array(n);
    for (let i = 0; i < n; i++) values[i] = this.net.forward(this.rollout[i].obs).value;
    const nextValue = this.rollout[n - 1].done ? 0 : this.net.forward(this.rollout[n - 1].nextObs).value;

    let gae = 0;
    for (let i = n - 1; i >= 0; i--) {
      const tr = this.rollout[i];
      const nv = i + 1 < n ? values[i + 1] : nextValue;
      const nonTerminal = tr.done ? 0 : 1;
      const delta = tr.reward + this.gamma * nv * nonTerminal - values[i];
      gae = delta + this.gamma * this.gaeLambda * nonTerminal * gae;
      advs[i] = gae;
      returns[i] = gae + values[i];
    }

    // normalize advantages
    let mean = 0;
    for (let i = 0; i < n; i++) mean += advs[i];
    mean /= n;
    let varr = 0;
    for (let i = 0; i < n; i++) varr += (advs[i] - mean) ** 2;
    const std = Math.sqrt(varr / n) + 1e-8;

    this.net.zeroGrad();
    let lossSum = 0, entSum = 0, valSum = 0, advSum = 0, clipFrac = 0;
    for (let epoch = 0; epoch < this.epochs; epoch++) {
      for (let i = 0; i < n; i++) {
        const tr = this.rollout[i];
        const { probs, value } = this.net.forward(tr.obs);
        const A = (advs[i] - mean) / std;
        const logp = Math.log(probs[tr.action] + 1e-9);
        const ratio = Math.exp(logp - tr.logp);
        const clipped = Math.max(1 - this.clipEps, Math.min(1 + this.clipEps, ratio));
        const useUnclipped = (A >= 0 && ratio <= 1 + this.clipEps) || (A < 0 && ratio >= 1 - this.clipEps);
        if (!useUnclipped) clipFrac++;
        const ent = entropy(probs);
        lossSum += -(useUnclipped ? ratio : clipped) * A
          + this.valueCoef * (returns[i] - value) ** 2
          - this.entropyCoef * ent;
        valSum += value; entSum += ent; advSum += A;
        if (useUnclipped) {
          const dLogits = new Float32Array(this.nactions);
          for (let j = 0; j < this.nactions; j++) {
            const onehot = j === tr.action ? 1 : 0;
            dLogits[j] = -A * ratio * (onehot - probs[j])
              - this.entropyCoef * (Math.log(probs[j] + 1e-9) + 1) * probs[j];
          }
          this.net.backward(dLogits, -2 * this.valueCoef * (returns[i] - value));
        }
      }
      this.net.adamStep(this.lr, ++this.t);
      this.net.zeroGrad();
    }
    this.updateCount++;
    this.lastMetrics = {
      loss: lossSum / (n * this.epochs),
      value: valSum / n,
      advantage: advSum / n,
      entropy: entSum / n,
      clipFrac: clipFrac / (n * this.epochs),
      updateCount: this.updateCount,
    };
    this.rollout = [];
  }
}

// ---------- DQN ----------
// Deep Q-learning with replay buffer and frozen target network.
class DQNAgent extends BaseAgent {
  constructor(nin, nactions, hyper) {
    super(nin, nactions, hyper);
    this.net = new QNet(nin, nactions, 64);
    this.target = new QNet(nin, nactions, 64);
    this.target.copyFrom(this.net);
    this.bufferSize = hyper.bufferSize || 30000;
    this.buffer = new Array(this.bufferSize);
    this.bufIdx = 0;
    this.bufLen = 0;
    this.batchSize = hyper.batchSize || 32;
    this.epsStart = hyper.epsStart || 1.0;
    this.epsEnd = hyper.epsEnd || 0.05;
    this.epsDecay = hyper.epsDecay || 5000;
    this.targetSync = hyper.targetSync || 500;
    this.trainFreq = hyper.trainFreq || 4;
    this.eps = this.epsStart;
    this.steps = 0;
    this.updateCount = 0;
  }

  act(obs) {
    const q = this.net.forward(obs);
    this.steps++;
    this.eps = Math.max(this.epsEnd, this.epsStart - (this.epsStart - this.epsEnd) * (this.steps / this.epsDecay));
    const a = Math.random() < this.eps
      ? Math.floor(Math.random() * this.nactions)
      : argmax(q);
    let bestQ = -Infinity;
    for (let j = 0; j < this.nactions; j++) bestQ = Math.max(bestQ, q[j]);
    const probs = softmax(q);
    this.lastMetrics = { q: bestQ, qMean: (q.reduce((s, v) => s + v, 0)) / this.nactions, eps: this.eps, entropy: entropy(probs) };
    return { action: a, probs, value: bestQ, raw: { q } };
  }

  observe(obs, action, reward, nextObs, done) {
    this.buffer[this.bufIdx] = { obs: Float32Array.from(obs), action, reward, nextObs: Float32Array.from(nextObs), done };
    this.bufIdx = (this.bufIdx + 1) % this.bufferSize;
    this.bufLen = Math.min(this.bufLen + 1, this.bufferSize);
    if (this.bufLen >= this.batchSize && this.steps % this.trainFreq === 0) this.trainStep();
    if (this.steps % this.targetSync === 0) this.target.copyFrom(this.net);
  }

  trainStep() {
    const B = this.batchSize;
    this.net.zeroGrad();
    let lossSum = 0;
    for (let b = 0; b < B; b++) {
      const tr = this.buffer[(Math.random() * this.bufLen) | 0];
      const nq = this.target.forward(tr.nextObs);
      const target = tr.reward + this.gamma * nq[argmax(nq)] * (tr.done ? 0 : 1);
      const q = this.net.forward(tr.obs);
      const diff = q[tr.action] - target;
      const huber = Math.abs(diff) < 1 ? 0.5 * diff * diff : Math.abs(diff) - 0.5;
      lossSum += huber;
      const dQ = new Float32Array(this.nactions);
      dQ[tr.action] = Math.abs(diff) < 1 ? diff : Math.sign(diff);
      this.net.backward(dQ);
    }
    this.net.adamStep(this.lr, ++this.t);
    this.updateCount++;
    this.lastMetrics = { ...this.lastMetrics, loss: lossSum / B, updateCount: this.updateCount };
  }
}

function argmax(arr) {
  let bi = 0;
  for (let i = 1; i < arr.length; i++) if (arr[i] > arr[bi]) bi = i;
  return bi;
}

const AGENTS = { REINFORCE: ReinforceAgent, A2C: A2CAgent, PPO: PPOAgent, DQN: DQNAgent };
