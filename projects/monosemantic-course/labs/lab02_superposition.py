"""Lab 02 — Train the superposition toy model.

N features, D dimensions, sparse inputs. We train the tied-weight
reconstruction x_hat = ReLU(W W^T x) and measure how many distinct directions
survive as sparsity changes. W has one row per feature.

Run:  python3 lab02_superposition.py
"""
import numpy as np

rng = np.random.default_rng(1)
D, N = 2, 5
STEPS, BATCH, LR = 1200, 256, 0.02


def sample(n, p, r):
    x = (r.random((BATCH, n)) < p).astype(float)
    empty = x.sum(1) == 0
    x[empty, r.integers(0, n, size=empty.sum())] = 1.0
    return x


def train(n=N, p=0.05, steps=STEPS, seed=0):
    r = np.random.default_rng(seed)
    W = r.normal(size=(n, D))                     # row i = feature direction
    W /= np.linalg.norm(W, axis=1, keepdims=True)
    m = np.zeros_like(W)
    v = np.zeros_like(W)
    t = 0
    losses = []

    for step in range(steps):
        x = sample(n, p, r)                       # (B,n)
        B = x.shape[0]
        z = x @ W                                 # (B,D) code
        pre = z @ W.T                             # (B,n)
        rec = np.maximum(pre, 0.0)                # (B,n)
        diff = x - rec
        loss = np.mean(diff ** 2)

        # Two paths: pre = (x W^T) W^T.
        drec = -2.0 * diff / B * (pre > 0)        # (B,n)
        dz = drec @ W                             # (B,D)
        gW = drec.T @ z + x.T @ dz                # (n,D)

        m = 0.9 * m + 0.1 * gW
        v = 0.999 * v + 0.001 * gW ** 2
        t += 1
        mh = m / (1 - 0.9 ** t)
        vh = v / (1 - 0.999 ** t)
        W -= LR * mh / (np.sqrt(vh) + 1e-8)
        W /= np.linalg.norm(W, axis=1, keepdims=True)

        if step % 20 == 0:
            losses.append(loss)

    return W, losses


def distinct_directions(W, thresh=0.9):
    """Count rows that are not near-duplicates of an earlier row."""
    kept = []
    for i in range(W.shape[0]):
        if not kept:
            kept.append(i); continue
        cos = np.abs(W[i] @ W[kept].T)
        if cos.max() < thresh:
            kept.append(i)
    return len(kept)


def max_pairwise_cos(W):
    G = W @ W.T
    np.fill_diagonal(G, 0)
    return np.abs(G).max()


print("sparsity sweep (5 features, 2 dimensions)")
print(f"{'p':>6} {'distinct':>9} {'max|cos|':>9} {'loss':>9}")
for p in (0.02, 0.05, 0.10, 0.20, 0.40, 0.60):
    W, losses = train(p=p, seed=3)
    print(f"{p:6.2f} {distinct_directions(W):9d} {max_pairwise_cos(W):9.3f} {losses[-1]:9.3f}")

print("\ndirection count vs number of features (p = 0.05)")
print(f"{'n':>3} {'distinct':>9} {'max|cos|':>9}")
for n in (2, 3, 5, 8):
    W, _ = train(n=n, p=0.05, seed=4)
    print(f"{n:3d} {distinct_directions(W):9d} {max_pairwise_cos(W):9.3f}")

# ---------------------------------------------------------------- gradient check
print("\nfinite-difference gradient check")
r = np.random.default_rng(7)
W0 = r.normal(size=(N, D))
W0 /= np.linalg.norm(W0, axis=1, keepdims=True)
x = np.array([1.0, 0.0, 0.0, 1.0, 0.0])
z = x @ W0
pre = z @ W0.T
rec = np.maximum(pre, 0)
diff = x - rec
drec = -2 * diff * (pre > 0)
dz = drec @ W0
gW = np.outer(drec, z) + np.outer(x, dz)
eps = 1e-6
num = np.zeros_like(W0)
for i in range(W0.shape[0]):
    for j in range(W0.shape[1]):
        Wp = W0.copy(); Wp[i, j] += eps
        Wm = W0.copy(); Wm[i, j] -= eps
        fp = np.sum((x - np.maximum((x @ Wp) @ Wp.T, 0)) ** 2)
        fm = np.sum((x - np.maximum((x @ Wm) @ Wm.T, 0)) ** 2)
        num[i, j] = (fp - fm) / (2 * eps)
print(f"max |analytic - numeric|: {np.abs(gW - num).max():.2e}")
print("(The training loop averages over a batch; this checks one example.)")

# ---------------------------------------------------------------- geometry
print("\nlearned geometry at p = 0.02 (the pentagon regime)")
W, _ = train(p=0.02, seed=11)
print("  pairwise cosines")
print(np.round(W @ W.T, 2))

# ---------------------------------------------------------------- exercise
# 1. Sweep p with n = 8 and find where the distinct count collapses to D.
# 2. Add importance weights I_i; make one feature 100x more important.
# 3. Make features correlated: P(x_i = 1 | x_j = 1) = 0.8. Does superposition
#    become more or less attractive? (Challenge 02.)
