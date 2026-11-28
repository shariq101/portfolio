"""Lab 05 — Build an evaluation that can fail.

A synthetic SAE, a known target direction, and a battery of metrics with
baselines. The question is whether the dictionary's features explain the
target better than random directions of the same norm.

Run:  python3 lab05_evaluation.py
"""
import numpy as np

rng = np.random.default_rng(4)
D, N_TRUE, M = 16, 10, 40
P, STEPS, BATCH, LR, LAM = 0.08, 2200, 128, 0.015, 0.12

# ---------------------------------------------------------------- ground truth
A = rng.normal(size=(D, N_TRUE))
DIRS = A / np.linalg.norm(A, axis=0, keepdims=True)


def sample(n, r):
    X = np.zeros((n, D))
    for i in range(n):
        active = r.random(N_TRUE) < P
        if not active.any():
            active[r.integers(N_TRUE)] = True
        X[i] = DIRS[:, active] @ r.uniform(0.4, 1.6, active.sum())
        X[i] += r.normal(0, 0.03, D)
    return X


# ---------------------------------------------------------------- minimal SAE
class SAE:
    def __init__(self):
        r = np.random.default_rng(0)
        self.We = r.normal(0, 0.1, (M, D))
        self.be = np.zeros(M)
        self.Wd = r.normal(size=(D, M))
        self.Wd /= np.linalg.norm(self.Wd, axis=0, keepdims=True)
        self.bd = np.zeros(D)
        self.bpre = np.zeros(D)
        self.opt = {}
        self.t = 0

    def adam(self, k, p, g):
        if k not in self.opt:
            self.opt[k] = [np.zeros_like(p), np.zeros_like(p)]
        m, v = self.opt[k]
        m[:] = 0.9 * m + 0.1 * g
        v[:] = 0.999 * v + 0.001 * g * g
        t = self.t + 1
        p -= LR * (m / (1 - 0.9 ** t)) / (np.sqrt(v / (1 - 0.999 ** t)) + 1e-8)

    def step(self, X, update=True):
        B = len(X)
        pre = (X - self.bpre) @ self.We.T + self.be
        H = np.maximum(pre, 0)
        Xh = H @ self.Wd.T + self.bd
        E = Xh - X
        if not update:
            return H, Xh, pre
        loss = np.mean(np.sum(E ** 2, 1)) + LAM * np.mean(np.sum(H, 1))
        dXh = 2 * E / B
        dH = dXh @ self.Wd + LAM / B
        dZ = dH * (pre > 0)
        self.t += 1
        self.adam("We", self.We, dZ.T @ (X - self.bpre))
        self.adam("be", self.be, dZ.sum(0))
        self.adam("Wd", self.Wd, dXh.T @ H)
        self.adam("bd", self.bd, dXh.sum(0))
        self.adam("bpre", self.bpre, -(dZ @ self.We).sum(0))
        self.Wd /= np.linalg.norm(self.Wd, axis=0, keepdims=True)
        return loss


sae = SAE()
r = np.random.default_rng(1)
for _ in range(STEPS):
    sae.step(sample(BATCH, r))

X = sample(4096, np.random.default_rng(9))
H, Xh, pre = sae.step(X, update=False)
density = (H > 1e-6).mean(0)
L0 = (H > 1e-6).sum(1).mean()
mse = np.mean(np.sum((Xh - X) ** 2, 1))

print("dictionary diagnostics")
print(f"  reconstruction MSE   {mse:.4f}")
print(f"  mean L0              {L0:.2f} / {M}")
print(f"  dead latents         {(density == 0).sum():d}")
print(f"  median density       {np.median(density[density > 0]):.5f}")
print(f"  best cos to a true direction  {max(np.abs(DIRS.T @ sae.Wd[:, j]).max() for j in range(M)):.3f}")

# ---------------------------------------------------------------- loss recovered
target = DIRS[:, 0]
y = X @ target
pred = Xh @ target
L_clean = np.mean((y - y) ** 2)            # the clean model is exact for this scalar
L_sae = np.mean((pred - y) ** 2)
L_zero = np.mean((0 - y) ** 2)
recovered = 1 - (L_sae - L_clean) / (L_zero - L_clean)
print(f"\nloss recovered on a held-out target: {recovered:.3f}")

# ---------------------------------------------------------------- ablation
base = np.mean((pred - y) ** 2)
effects = []
for j in range(M):
    Xh_abl = Xh - np.outer(H[:, j], sae.Wd[:, j])
    effects.append(np.mean((Xh_abl @ target - y) ** 2) - base)
effects = np.array(effects)
order = np.argsort(-effects)[:5]
print("\ntop ablation effects on the target")
for j in order:
    print(f"  latent {j:2d}  density {density[j]:.5f}  delta MSE {effects[j]:+.5f}")

# random-direction control: same norm as a decoder column
control = []
for _ in range(20):
    u = rng.normal(size=D); u /= np.linalg.norm(u)
    control.append(np.mean(((Xh - np.outer(H[:, 0], u)) @ target - y) ** 2) - base)
print(f"  random-direction control delta MSE: {np.mean(control):+.5f} (sd {np.std(control):.5f})")

# ---------------------------------------------------------------- random baseline
rand_best = []
for _ in range(200):
    u = rng.normal(size=D); u /= np.linalg.norm(u)
    rand_best.append(np.abs(DIRS.T @ u).max())
sae_best = [np.abs(DIRS.T @ sae.Wd[:, j]).max() for j in range(M)]
print("\nbest true-direction cosine")
print(f"  SAE features      mean {np.mean(sae_best):.3f}  max {np.max(sae_best):.3f}")
print(f"  random directions mean {np.mean(rand_best):.3f}  max {np.max(rand_best):.3f}")

print("\nwhat this does and does not show")
print("  - The SAE recovers some true directions better than random: good.")
print("  - Random directions can score high by chance; compare best-of-n, not a single draw.")
print("  - Reconstruction and loss recovered are not interpretability. Inspect the features.")
print("  - A feature can be causally effective and still be absorbed; measure recall too.")
