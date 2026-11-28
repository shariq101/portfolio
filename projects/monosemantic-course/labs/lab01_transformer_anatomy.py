"""Lab 01 — Instrument the specimen.

A one-layer transformer in NumPy, with explicit shapes. The point is not to
train a good model; it is to make every tensor inspectable and to verify that
capturing an activation does not change the computation.

Run:  python3 lab01_transformer_anatomy.py
"""
import numpy as np

rng = np.random.default_rng(0)

# ---------------------------------------------------------------- dimensions
V, D, H, D_MLP, T = 40, 32, 4, 64, 12
DH = D // H
assert D % H == 0

# ---------------------------------------------------------------- parameters
E = rng.normal(0, 0.3, (V, D))          # token embedding
P = rng.normal(0, 0.1, (T, D))          # positional embedding
Wq = rng.normal(0, 0.25, (D, D))
Wk = rng.normal(0, 0.25, (D, D))
Wv = rng.normal(0, 0.25, (D, D))
Wo = rng.normal(0, 0.25, (D, D))
Win = rng.normal(0, 0.25, (D, D_MLP))
bin_ = np.zeros(D_MLP)
Wout = rng.normal(0, 0.25, (D_MLP, D))
bout = np.zeros(D)
Wu = rng.normal(0, 0.25, (D, V))        # unembedding


def ln(x, eps=1e-5):
    """LayerNorm without learned scale/bias: zero mean, unit variance per row."""
    mu = x.mean(-1, keepdims=True)
    sd = x.std(-1, keepdims=True)
    return (x - mu) / (sd + eps)


def softmax(x):
    x = x - x.max(-1, keepdims=True)
    e = np.exp(x)
    return e / e.sum(-1, keepdims=True)


def forward(tokens, capture=None):
    """One layer. `capture` is a dict filled with named intermediates."""
    x = E[tokens] + P[:len(tokens)]                     # (T,D)

    # attention -------------------------------------------------------------
    xn = ln(x)
    q = (xn @ Wq).reshape(T, H, DH).transpose(1, 0, 2)   # (H,T,DH)
    k = (xn @ Wk).reshape(T, H, DH).transpose(1, 0, 2)
    v = (xn @ Wv).reshape(T, H, DH).transpose(1, 0, 2)
    scores = q @ k.transpose(0, 2, 1) / np.sqrt(DH)     # (H,T,T)
    mask = np.triu(np.ones((T, T)), k=1).astype(bool)
    scores = np.where(mask, -1e9, scores)
    attn = softmax(scores)                               # (H,T,T)
    heads = attn @ v                                     # (H,T,DH)
    attn_out = heads.transpose(1, 0, 2).reshape(T, D) @ Wo
    x1 = x + attn_out                                    # (T,D)

    # MLP -------------------------------------------------------------------
    pre = ln(x1) @ Win + bin_                            # (T,D_MLP)
    h = np.maximum(pre, 0.0)                             # (T,D_MLP) post-ReLU
    mlp_out = h @ Wout + bout                            # (T,D)
    x2 = x1 + mlp_out                                    # (T,D)

    logits = ln(x2) @ Wu                                 # (T,V)

    if capture is not None:
        capture.update(x0=x, attn=attn, attn_out=attn_out, pre=pre,
                       h=h, mlp_out=mlp_out, resid=x2, logits=logits)
    return logits


tokens = rng.integers(0, V, size=T)
cap = {}
logits = forward(tokens, cap)

print("shapes")
for key in ("x0", "attn", "attn_out", "pre", "h", "mlp_out", "resid", "logits"):
    print(f"  {key:9s} {cap[key].shape}")

# ---------------------------------------------------------------- invariants
assert np.allclose(cap["attn"].sum(-1), 1.0), "attention rows must sum to 1"
assert np.all(cap["h"] >= 0), "post-ReLU activations must be nonnegative"
assert np.allclose(logits, ln(cap["resid"]) @ Wu), "logit lens must reproduce logits"

print("\nattention rows sum to 1: ok")
print("post-ReLU nonnegative:   ok")
print("final logit lens exact:  ok")

# ---------------------------------------------------------------- statistics
h = cap["h"]
l0 = (h > 1e-8).sum(-1)
print("\nMLP activation statistics")
print(f"  zero fraction       {np.mean(h == 0):.3f}")
print(f"  mean L0 per token   {l0.mean():.1f} / {D_MLP}")
print(f"  L0 range            {l0.min()}–{l0.max()}")
print(f"  dead neurons        {int(((h > 1e-8).sum(0) == 0).sum())} / {D_MLP}")
print(f"  max activation      {h.max():.3f}")

# the most active neuron is a tiny sample of one; do not over-interpret
top = np.argsort(-h.max(0))[:5]
print(f"  top neurons by max  {top.tolist()}  values {np.round(h.max(0)[top], 2).tolist()}")

# ---------------------------------------------------------------- the trap
# Capture the pre-ReLU tensor instead. The zero fraction changes, and the
# geometry is no longer the paper's object.
pre = cap["pre"]
print("\npre-ReLU vs post-ReLU (why the hook site matters)")
print(f"  pre-ReLU zero fraction   {np.mean(pre == 0):.3f}")
print(f"  post-ReLU zero fraction  {np.mean(h == 0):.3f}")
print("  negative pre-activations are information the SAE never sees.")

# ---------------------------------------------------------------- determinism
logits2 = forward(tokens)
print(f"\nforward is deterministic: {np.allclose(logits, logits2)}")
print(f"max |logit|: {np.abs(logits).max():.3f}")

# ---------------------------------------------------------------- exercise
# 1. Change the hook to capture `pre` and re-run the statistics.
# 2. Corrupt one attention row so it does not sum to 1; observe the logits.
# 3. Add a second layer and check whether the final logit lens still reproduces
#    the logits (it should: the unembedding is the same map).
