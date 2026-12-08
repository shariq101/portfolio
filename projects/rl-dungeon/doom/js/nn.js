// nn.js — tiny hand-written neural network with Adam.
// Supports Linear layers, ReLU / tanh activations, softmax output,
// categorical sampling, and manual gradients for policy / value heads.

class Linear {
  constructor(nin, nout, scale = 0.1) {
    this.nin = nin;
    this.nout = nout;
    this.W = new Float32Array(nin * nout);
    this.b = new Float32Array(nout);
    const std = scale * Math.sqrt(2.0 / nin);
    for (let i = 0; i < this.W.length; i++) this.W[i] = gauss() * std;
    // Adam state
    this.mW = new Float32Array(nin * nout);
    this.vW = new Float32Array(nin * nout);
    this.mb = new Float32Array(nout);
    this.vb = new Float32Array(nout);
  }

  forward(x) {
    // x: Float32Array[nin] -> out: Float32Array[nout]
    const out = new Float32Array(this.nout);
    for (let o = 0; o < this.nout; o++) {
      let s = this.b[o];
      const wo = o * this.nin;
      for (let i = 0; i < this.nin; i++) s += this.W[wo + i] * x[i];
      out[o] = s;
    }
    this._lastInput = x;
    return out;
  }

  // dOut: gradient w.r.t. output. Accumulates param grads, returns grad w.r.t. input.
  backward(dOut) {
    const x = this._lastInput;
    const dIn = new Float32Array(this.nin);
    if (!this._gW) {
      this._gW = new Float32Array(this.W.length);
      this._gb = new Float32Array(this.b.length);
    }
    for (let o = 0; o < this.nout; o++) {
      const g = dOut[o];
      if (g === 0) continue;
      const wo = o * this.nin;
      this._gb[o] += g;
      for (let i = 0; i < this.nin; i++) {
        this._gW[wo + i] += g * x[i];
        dIn[i] += g * this.W[wo + i];
      }
    }
    return dIn;
  }

  zeroGrad() {
    if (this._gW) this._gW.fill(0);
    if (this._gb) this._gb.fill(0);
  }

  adamStep(lr, t, beta1 = 0.9, beta2 = 0.999, eps = 1e-8) {
    if (!this._gW) { this._gW = new Float32Array(this.W.length); this._gb = new Float32Array(this.b.length); }
    const bc1 = 1 - Math.pow(beta1, t);
    const bc2 = 1 - Math.pow(beta2, t);
    for (let i = 0; i < this.W.length; i++) {
      const g = Math.max(-1, Math.min(1, this._gW[i]));
      this.mW[i] = beta1 * this.mW[i] + (1 - beta1) * g;
      this.vW[i] = beta2 * this.vW[i] + (1 - beta2) * g * g;
      this.W[i] -= lr * (this.mW[i] / bc1) / (Math.sqrt(this.vW[i] / bc2) + eps);
    }
    for (let i = 0; i < this.b.length; i++) {
      const g = Math.max(-1, Math.min(1, this._gb[i]));
      this.mb[i] = beta1 * this.mb[i] + (1 - beta1) * g;
      this.vb[i] = beta2 * this.vb[i] + (1 - beta2) * g * g;
      this.b[i] -= lr * (this.mb[i] / bc1) / (Math.sqrt(this.vb[i] / bc2) + eps);
    }
  }

  copyFrom(other) {
    this.W.set(other.W);
    this.b.set(other.b);
  }
}

function gauss() {
  let u = 0, v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

function relu(x) {
  const out = new Float32Array(x.length);
  for (let i = 0; i < x.length; i++) out[i] = x[i] > 0 ? x[i] : 0;
  return out;
}

function reluBackward(dOut, x) {
  const dIn = new Float32Array(x.length);
  for (let i = 0; i < x.length; i++) dIn[i] = x[i] > 0 ? dOut[i] : 0;
  return dIn;
}

function tanhArr(x) {
  const out = new Float32Array(x.length);
  for (let i = 0; i < x.length; i++) out[i] = Math.tanh(x[i]);
  return out;
}

function tanhBackward(dOut, y) {
  const dIn = new Float32Array(y.length);
  for (let i = 0; i < y.length; i++) dIn[i] = dOut[i] * (1 - y[i] * y[i]);
  return dIn;
}

function softmax(logits) {
  let m = -Infinity;
  for (let i = 0; i < logits.length; i++) m = Math.max(m, logits[i]);
  const out = new Float32Array(logits.length);
  let sum = 0;
  for (let i = 0; i < logits.length; i++) { out[i] = Math.exp(logits[i] - m); sum += out[i]; }
  for (let i = 0; i < logits.length; i++) out[i] /= sum;
  return out;
}

function sampleCategorical(probs) {
  let r = Math.random();
  for (let i = 0; i < probs.length; i++) {
    r -= probs[i];
    if (r <= 0) return i;
  }
  return probs.length - 1;
}

function entropy(probs) {
  let h = 0;
  for (let i = 0; i < probs.length; i++) if (probs[i] > 0) h -= probs[i] * Math.log(probs[i]);
  return h;
}

// A two-hidden-layer MLP with a policy head and (optionally) a value head.
class ActorCriticNet {
  constructor(nin, nactions, hidden = 64) {
    this.nin = nin;
    this.nactions = nactions;
    this.h1 = new Linear(nin, hidden, 1.0);
    this.h2 = new Linear(hidden, hidden, 1.0);
    this.pi = new Linear(hidden, nactions, 0.01);
    this.v = new Linear(hidden, 1, 1.0);
    this.layers = [this.h1, this.h2, this.pi, this.v];
  }

  forward(x) {
    this._x = x;
    this._a1 = this.h1.forward(x);
    this._z1 = relu(this._a1);
    this._a2 = this.h2.forward(this._z1);
    this._z2 = relu(this._a2);
    const logits = this.pi.forward(this._z2);
    const probs = softmax(logits);
    const value = this.v.forward(this._z2)[0];
    return { logits, probs, value };
  }

  // backward for policy gradient: dLogits given, plus dValue scalar
  backward(dLogits, dValue = 0) {
    let d = this.pi.backward(dLogits);
    d = reluBackward(d, this._a2);
    d = this.h2.backward(d);
    d = reluBackward(d, this._a1);
    this.h1.backward(d);
    if (dValue !== 0) {
      const dv = new Float32Array([dValue]);
      let dv2 = this.v.backward(dv);
      dv2 = reluBackward(dv2, this._a2);
      // accumulate into shared trunk
      let dAcc = this.h2.backward(dv2);
      dAcc = reluBackward(dAcc, this._a1);
      this.h1.backward(dAcc);
    }
  }

  zeroGrad() { for (const l of this.layers) l.zeroGrad(); }
  adamStep(lr, t) { for (const l of this.layers) l.adamStep(lr, t); }

  copyTrunkFrom(other) {
    this.h1.copyFrom(other.h1);
    this.h2.copyFrom(other.h2);
    this.pi.copyFrom(other.pi);
    this.v.copyFrom(other.v);
  }
}

// Value-only net (not currently used but kept for DQN variant)
class QNet {
  constructor(nin, nactions, hidden = 64) {
    this.nin = nin;
    this.nactions = nactions;
    this.h1 = new Linear(nin, hidden, 1.0);
    this.h2 = new Linear(hidden, hidden, 1.0);
    this.q = new Linear(hidden, nactions, 0.01);
    this.layers = [this.h1, this.h2, this.q];
  }

  forward(x) {
    this._x = x;
    this._a1 = this.h1.forward(x);
    this._z1 = relu(this._a1);
    this._a2 = this.h2.forward(this._z1);
    this._z2 = relu(this._a2);
    return this.q.forward(this._z2); // Q values per action
  }

  backward(dQ) {
    let d = this.q.backward(dQ);
    d = reluBackward(d, this._a2);
    d = this.h2.backward(d);
    d = reluBackward(d, this._a1);
    this.h1.backward(d);
  }

  zeroGrad() { for (const l of this.layers) l.zeroGrad(); }
  adamStep(lr, t) { for (const l of this.layers) l.adamStep(lr, t); }
  copyFrom(other) {
    this.h1.copyFrom(other.h1);
    this.h2.copyFrom(other.h2);
    this.q.copyFrom(other.q);
  }
}
