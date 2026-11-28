"""Lab 04 — Train, diagnose, revive.

A complete NumPy SAE on synthetic sparse activations, with the paper's
pre-encoder bias, unit-norm decoder, L1 penalty and neuron resampling. The
comparison is resampling vs no resampling at matched updates.

Run:  python3 lab04_sae.py
"""
import numpy as np

rng = np.random.default_rng(3)
D_IN, N_TRUE, M = 8, 12, 32
P = 0.06
STEPS, BATCH, LR, LAM = 2600, 128, 0.012, 0.12


def true_dirs(seed=0):
    r = np.random.default_rng(seed)
    A = r.normal(size=(D_IN, N_TRUE))
    return A / np.linalg.norm(A, axis=0, keepdims=True)


DIRS = true_dirs()


def sample(n, r):
    x = np.zeros((n, D_IN))
    for i in range(n):
        active = r.random(N_TRUE) < P
        if not active.any():
            active[r.integers(N_TRUE)] = True
        amps = r.uniform(0.4, 1.6, size=active.sum())
        x[i] = DIRS[:, active] @ amps
        x[i] += r.normal(0, 0.03, D_IN)
    return x


class SAE:
    def __init__(self, m=M, seed=0):
        r = np.random.default_rng(seed)
        self.m = m
        self.We = r.normal(0, 0.1, (m, D_IN))
        self.be = np.zeros(m)
        self.Wd = r.normal(size=(D_IN, m))
        self.Wd /= np.linalg.norm(self.Wd, axis=0, keepdims=True)
        self.bd = np.zeros(D_IN)
        self.bpre = np.zeros(D_IN)
        self.last_fire = np.zeros(m, dtype=int)
        self.step = 0
        self.opt = {}

    def encode(self, X):
        pre = (X - self.bpre) @ self.We.T + self.be
        return np.maximum(pre, 0.0), pre

    def decode(self, H):
        return H @ self.Wd.T + self.bd

    def adam(self, key, param, grad, lr=LR):
        if key not in self.opt:
            self.opt[key] = [np.zeros_like(param), np.zeros_like(param)]
        m, v = self.opt[key]
        m[:] = 0.9 * m + 0.1 * grad
        v[:] = 0.999 * v + 0.001 * grad ** 2
        t = self.step + 1
        param -= lr * (m / (1 - 0.9 ** t)) / (np.sqrt(v / (1 - 0.999 ** t)) + 1e-8)

    def train_step(self, X):
        B = X.shape[0]
        H, pre = self.encode(X)
        Xh = self.decode(H)
        E = Xh - X
        loss = np.mean(np.sum(E ** 2, 1)) + LAM * np.mean(np.sum(H, 1))

        dXh = 2 * E / B
        gWd = dXh.T @ H
        gbd = dXh.sum(0)
        dH = dXh @ self.Wd + LAM / B
        dZ = dH * (pre > 0)
        gWe = dZ.T @ (X - self.bpre)
        gbe = dZ.sum(0)
        gbpre = -(dZ @ self.We).sum(0)

        self.adam("We", self.We, gWe)
        self.adam("be", self.be, gbe)
        self.adam("Wd", self.Wd, gWd)
        self.adam("bd", self.bd, gbd)
        self.adam("bpre", self.bpre, gbpre)
        self.Wd /= np.linalg.norm(self.Wd, axis=0, keepdims=True)

        fired = (H > 1e-6).any(0)
        self.last_fire[fired] = self.step
        self.step += 1
        return loss, H

    def resample(self, X, age=350):
        dead = (self.step - self.last_fire) > age
        if not dead.any():
            return 0
        H, _ = self.encode(X)
        loss = np.sum((self.decode(H) - X) ** 2, 1)
        p = loss ** 2
        p = p / p.sum()
        idx = rng.choice(len(X), size=dead.sum(), p=p)
        new = X[idx] / (np.linalg.norm(X[idx], axis=1, keepdims=True) + 1e-8)
        self.Wd[:, dead] = new.T
        alive_norm = np.linalg.norm(self.We[~dead], axis=1).mean()
        self.We[dead] = 0.2 * alive_norm * new
        self.be[dead] = 0.0
        self.last_fire[dead] = self.step
        for key in ("We", "be", "Wd"):
            if key in self.opt:
                m, v = self.opt[key]
                if key == "We":
                    m[dead] = 0; v[dead] = 0
                elif key == "be":
                    m[dead] = 0; v[dead] = 0
                else:
                    m[:, dead] = 0; v[:, dead] = 0
        return int(dead.sum())


def run(resample=True, steps=STEPS, seed=0):
    r = np.random.default_rng(seed)
    sae = SAE(seed=seed)
    losses = []
    for step in range(steps):
        X = sample(BATCH, r)
        loss, _ = sae.train_step(X)
        losses.append(loss)
        if resample and step > 0 and step % 300 == 0:
            sae.resample(sample(1024, r))
    return sae, losses


def diagnostics(sae, seed=99):
    r = np.random.default_rng(seed)
    X = sample(4096, r)
    H, _ = sae.encode(X)
    density = (H > 1e-6).mean(0)
    Xh = sae.decode(H)
    mse = np.mean(np.sum((Xh - X) ** 2, 1))
    l0 = (H > 1e-6).sum(1).mean()
    cos = []
    for j in range(sae.m):
        d = sae.Wd[:, j]
        cos.append(np.abs(DIRS.T @ d).max())
    return density, mse, l0, np.array(cos)


print("training two SAEs at matched updates")
print(f"{'condition':>14} {'MSE':>8} {'L0':>6} {'dead':>6} {'live':>6} {'best cos':>9}")
results = {}
for label, flag in (("resampling", True), ("no resampling", False)):
    sae, losses = run(resample=flag, seed=5)
    density, mse, l0, cos = diagnostics(sae)
    dead = int((density == 0).sum())
    live = int((density > 1e-6).sum())
    results[label] = (sae, density, mse, l0, cos)
    print(f"{label:>14} {mse:8.4f} {l0:6.2f} {dead:6d} {live:6d} {cos.max():9.3f}")

print("\ndensity histogram (resampling run)")
density = results["resampling"][1]
bins = [(-np.inf, -6), (-6, -5), (-5, -4), (-4, -3), (-3, -2), (-2, 0)]
for lo, hi in bins:
    n = int(((density > (0 if lo == -np.inf else 10 ** lo)) & (density <= 10 ** hi)).sum())
    print(f"  ({lo:>4}, {hi:>2}]  {n:3d}  {'#' * n}")

print("\nlatent occupancy (top 10 by density)")
for j in np.argsort(-density)[:10]:
    print(f"  latent {j:2d}  density {density[j]:.5f}  best true cos {results['resampling'][4][j]:.2f}")

print("\ninterpretation prompts")
print("  - Dead latents are capacity, not features. Resampling should lower the dead count.")
print("  - 'Live' is not 'interpretable'. Inspect the revived latents before claiming a win.")
print("  - If the density histogram has no gap, the run is under-trained or over-sparse.")
