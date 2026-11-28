"""Lab 03 — Sparse coding from scratch.

OMP, ISTA, a brute-force oracle, and a coherence sweep. The question is not
"does it reconstruct?" but "does it recover the support?" — the two come apart
as the dictionary becomes coherent.

Run:  python3 lab03_sparse_coding.py
"""
import itertools
import numpy as np

rng = np.random.default_rng(2)


def make_dict(m, d, mu=0.0, seed=0):
    """Unit-norm atoms, interpolated toward a shared direction by mu."""
    r = np.random.default_rng(seed)
    U = r.normal(size=(d, m))
    U /= np.linalg.norm(U, axis=0, keepdims=True)
    shared = r.normal(size=d)
    shared /= np.linalg.norm(shared)
    D = (1 - mu) * U + mu * shared[:, None]
    D /= np.linalg.norm(D, axis=0, keepdims=True)
    return D


def coherence(D):
    G = D.T @ D
    np.fill_diagonal(G, 0)
    return np.abs(G).max()


def soft(z, t):
    return np.sign(z) * np.maximum(np.abs(z) - t, 0.0)


def omp(D, x, s, tol=1e-8):
    m = D.shape[1]
    support, resid = [], x.copy()
    for _ in range(s):
        corr = np.abs(D.T @ resid)
        if support:
            corr[support] = -1
        j = int(np.argmax(corr))
        support.append(j)
        A = D[:, support]
        coef, *_ = np.linalg.lstsq(A, x, rcond=None)
        resid = x - A @ coef
        if np.linalg.norm(resid) < tol:
            break
    f = np.zeros(m)
    f[support] = coef
    return f


def ista(D, x, lam=0.1, iters=400):
    L = np.linalg.eigvalsh(D.T @ D).max()
    f = np.zeros(D.shape[1])
    for _ in range(iters):
        f = soft(f - (D.T @ (D @ f - x)) / L, lam / L)
    return f


def brute_force(D, x, s):
    m = D.shape[1]
    best, best_resid = None, np.inf
    for S in itertools.combinations(range(m), s):
        A = D[:, S]
        coef, *_ = np.linalg.lstsq(A, x, rcond=None)
        r = np.linalg.norm(x - A @ coef)
        if r < best_resid:
            best_resid, best = r, (S, coef)
    return best


def support(f, thresh=1e-6):
    return tuple(np.flatnonzero(np.abs(f) > thresh))


print("dictionary coherence (m=32, d=16)")
for mu in (0.0, 0.3, 0.6, 0.9):
    D = make_dict(32, 16, mu)
    print(f"  mu={mu:.1f}  coherence={coherence(D):.3f}")

# ---------------------------------------------------------------- oracle check
print("\nwell-conditioned check (m=4, d=8, s=2): does OMP match the oracle?")
D_easy = np.eye(8)[:, :4]   # exactly orthonormal: a correctness sanity check
hits = 0
for _ in range(20):
    S = rng.choice(4, size=2, replace=False)
    coef = rng.uniform(0.8, 1.5, size=2) * rng.choice([-1, 1], size=2)
    x = D_easy[:, S] @ coef
    hits += support(omp(D_easy, x, 2)) == tuple(sorted(S))
print(f"  OMP exact support   {hits}/20")

print("\nbrute-force comparison on a hard dictionary (m=8, d=4, s=2; 2x overcomplete)")
D = make_dict(8, 4, mu=0.0, seed=5)
ok_omp = ok_ista = ok_obj = 0
trials = 30
for _ in range(trials):
    S = rng.choice(8, size=2, replace=False)
    coef = rng.uniform(0.8, 1.5, size=2) * rng.choice([-1, 1], size=2)
    x = D[:, S] @ coef
    truth = tuple(sorted(S))
    f_omp = omp(D, x, 2)
    f_ista = ista(D, x, lam=0.02, iters=800)
    ok_omp += support(f_omp) == truth
    ok_ista += support(f_ista) == truth
    S_bf, c_bf = brute_force(D, x, 2)
    f_bf = np.zeros(8); f_bf[list(S_bf)] = c_bf
    ok_obj += np.linalg.norm(x - D @ f_omp) <= np.linalg.norm(x - D @ f_bf) + 1e-8
print(f"  OMP exact support   {ok_omp}/{trials}")
print(f"  ISTA exact support  {ok_ista}/{trials}")
print(f"  OMP matches oracle residual  {ok_obj}/{trials}  (greedy selection is not optimal here)")

# ---------------------------------------------------------------- phase sweep
print("\nphase sweep: exact support recovery (30 trials each)")
print(f"{'mu':>5} " + " ".join(f"s={s:<4}" for s in (1, 2, 3, 4)))
for mu in (0.0, 0.3, 0.6, 0.9):
    D = make_dict(32, 16, mu, seed=11)
    row = []
    for s in (1, 2, 3, 4):
        hits = 0
        for _ in range(30):
            S = rng.choice(32, size=s, replace=False)
            coef = rng.uniform(0.8, 1.5, size=s) * rng.choice([-1, 1], size=s)
            x = D[:, S] @ coef
            hits += support(omp(D, x, s)) == tuple(sorted(S))
        row.append(hits / 30)
    print(f"{mu:5.1f} " + " ".join(f"{v:<5.2f}" for v in row))

# ---------------------------------------------------------------- shrinkage
print("\nL1 shrinkage (orthonormal dictionary)")
y = np.array([2.0, 1.0, 0.4, -1.5])
for lam in (0.0, 0.2, 0.5):
    print(f"  lambda={lam:.1f}  {soft(y, lam)}")

# ---------------------------------------------------------------- exercise
# 1. Replace OMP's single-atom selection with a two-atom lookahead. Does it
#    improve recovery at mu=0.6? At what cost?
# 2. Tune ISTA's lambda so support recovery peaks. Compare to the lambda that
#    minimizes MSE. They are not the same.
# 3. Run both on real activations (Lab 04's X) at matched L0. Which is more
#    interpretable? You will need a human or an LLM judge.
