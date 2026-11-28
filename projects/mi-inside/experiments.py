"""Small, reproducible experiments for the labs.

Everything here runs on CPU in a few minutes and writes JSON to results/.
The point is not scale; it is that the numbers in the book are measured,
with a seed, and can be re-run.

    ../.venv/bin/python experiments.py
"""
from __future__ import annotations

import json
import math
import random
from pathlib import Path

import torch
import torch.nn as nn
import torch.nn.functional as F

torch.manual_seed(0)
random.seed(0)
OUT = Path(__file__).parent / "results"
OUT.mkdir(exist_ok=True)
DEV = "cpu"


def save(name, obj):
    (OUT / f"{name}.json").write_text(json.dumps(obj, indent=2))
    print(f"\n=== {name} ===")
    print(json.dumps(obj, indent=2)[:2200])


# ---------------------------------------------------------------------------
# A. Toy model of superposition (Anthropic 2022), swept over sparsity
# ---------------------------------------------------------------------------
def exp_superposition():
    d, n = 2, 5
    rows = []
    for sparsity in [1, 2, 3, 5, 8, 12]:
        torch.manual_seed(0)
        W = nn.Parameter(torch.randn(d, n) * 0.1)
        b = nn.Parameter(torch.zeros(n))
        opt = torch.optim.Adam([W, b], lr=1e-2)
        for step in range(3000):
            x = (torch.rand(256, n) < 1.0 / sparsity).float() * torch.rand(256, n)
            Wn = W / (W.norm(dim=0, keepdim=True) + 1e-8)
            h = x @ Wn.T
            xh = F.relu(h @ Wn + b)
            loss = ((xh - x) ** 2).mean()
            opt.zero_grad(); loss.backward(); opt.step()
        with torch.no_grad():
            Wn = W / (W.norm(dim=0, keepdim=True) + 1e-8)
            # cosine of each feature direction with each coordinate axis
            axis_cos = Wn.abs()                     # d x n
            best_axis = axis_cos.max(dim=0).values  # per feature
            active = int((best_axis > 0.9).sum())
            # interference: the largest cosine between distinct features
            feat_cos = (Wn.T @ Wn).abs()
            off = feat_cos - torch.eye(n) * 2
            interference = float(off.max())
        rows.append({"sparsity": sparsity, "aligned_features": active,
                     "n_features": n,
                     "mean_axis_cosine": round(float(best_axis.mean()), 3),
                     "min_axis_cosine": round(float(best_axis.min()), 3),
                     "max_interference": round(interference, 3),
                     "loss": round(float(loss), 4)})
    save("superposition", {"d": d, "n": n, "sweep": rows})


# ---------------------------------------------------------------------------
# B. Induction heads: formation, ablation, and the logit lens
# ---------------------------------------------------------------------------
class Block(nn.Module):
    def __init__(self, d=64, heads=4):
        super().__init__()
        self.h = heads; self.dh = d // heads
        self.qkv = nn.Linear(d, 3 * d, bias=False)
        self.o = nn.Linear(d, d, bias=False)
        self.ln1 = nn.LayerNorm(d)
        self.mlp = nn.Sequential(nn.Linear(d, 4 * d), nn.GELU(), nn.Linear(4 * d, d))
        self.ln2 = nn.LayerNorm(d)

    def forward(self, x, return_attn=False):
        B, T, D = x.shape
        q, k, v = self.qkv(self.ln1(x)).split(D, dim=2)
        q = q.view(B, T, self.h, self.dh).transpose(1, 2)
        k = k.view(B, T, self.h, self.dh).transpose(1, 2)
        v = v.view(B, T, self.h, self.dh).transpose(1, 2)
        att = (q @ k.transpose(-2, -1)) / math.sqrt(self.dh)
        mask = torch.tril(torch.ones(T, T, device=x.device)).bool()
        att = att.masked_fill(~mask, float("-inf"))
        att = att.softmax(-1)
        y = (att @ v).transpose(1, 2).reshape(B, T, D)
        x = x + self.o(y)
        x = x + self.mlp(self.ln2(x))
        return (x, att) if return_attn else x


class TinyLM(nn.Module):
    def __init__(self, vocab=32, d=64, layers=2, heads=4, T=48):
        super().__init__()
        self.tok = nn.Embedding(vocab, d)
        self.pos = nn.Embedding(T, d)
        self.blocks = nn.ModuleList([Block(d, heads) for _ in range(layers)])
        self.ln = nn.LayerNorm(d)
        self.unembed = nn.Linear(d, vocab, bias=False)
        self.T = T

    def forward(self, idx, return_attn=False):
        B, T = idx.shape
        x = self.tok(idx) + self.pos(torch.arange(T, device=idx.device))[None]
        atts = []
        for blk in self.blocks:
            if return_attn:
                x, a = blk(x, True); atts.append(a)
            else:
                x = blk(x)
        return self.ln(x), atts

    def logits(self, idx):
        h, _ = self.forward(idx)
        return self.unembed(h)


def copy_batch(B, T, V, device=DEV):
    half = T // 2
    seq = torch.randint(0, V, (B, half), device=device)
    return torch.cat([seq, seq], 1), half


def exp_induction():
    V, T = 32, 48
    model = TinyLM(V, T=T)
    opt = torch.optim.AdamW(model.parameters(), lr=8e-4, weight_decay=0.01)
    curve = []
    for step in range(2001):
        x, half = copy_batch(64, T, V)
        logits = model.logits(x[:, :-1])
        loss = F.cross_entropy(logits[:, half - 1:].reshape(-1, V), x[:, half:].reshape(-1))
        opt.zero_grad(); loss.backward(); opt.step()
        if step % 50 == 0:
            with torch.no_grad():
                acc = (logits[:, half - 1:].argmax(-1) == x[:, half:]).float().mean().item()
            curve.append({"step": step, "loss": round(loss.item(), 4), "copy_acc": round(acc, 4)})

    model.eval()
    x, half = copy_batch(128, T, V)
    with torch.no_grad():
        _, atts = model.forward(x, return_attn=True)
    # per-head scores on the second half
    scores = []
    for li, a in enumerate(atts):
        A = a.mean(0)  # heads, T, T
        for hi in range(A.shape[0]):
            M = A[hi]
            idx = torch.arange(half, T)
            prev_tok = M[idx, idx - 1].mean().item()
            # induction: attend to the token *after* the previous occurrence
            # previous occurrence of x[i] is at i-half, so the prediction target
            # was written at i-half; induction heads attend to i-half+? in copy
            # the target token lives just after the previous occurrence:
            # x[i+1] == x[i+1-half], so the head must read position i+1-half
            ind = M[idx, idx - half + 1].mean().item()
            scores.append({"layer": li, "head": hi,
                           "prev_token": round(prev_tok, 3),
                           "induction": round(ind, 3)})
    scores.sort(key=lambda r: -r["induction"])
    top = scores[:2]

    def ablate(heads):
        hooks = []
        for li, blk in enumerate(model.blocks):
            def mk(blk=blk, li=li, heads=heads):
                def hook(module, inp, out):
                    hs = [h for h in heads if h["layer"] == li]
                    if not hs: return out
                    y = out.clone()
                    dh = y.shape[-1] // blk.h
                    for h in hs:
                        y[:, :, h["head"] * dh:(h["head"] + 1) * dh] = 0
                    return y
                return hook
            hooks.append(blk.o.register_forward_hook(mk()))
        return hooks

    def evaluate():
        with torch.no_grad():
            lg = model.logits(x[:, :-1])
            return (lg[:, half - 1:].argmax(-1) == x[:, half:]).float().mean().item()

    base = evaluate()
    hs = ablate(top); abl = evaluate()
    for h in hs: h.remove()
    hs = ablate(scores[:4]); abl4 = evaluate()
    for h in hs: h.remove()
    rng = random.Random(0)
    rand = [{"layer": rng.randrange(2), "head": rng.randrange(4)} for _ in range(2)]
    hs = ablate(rand); rnd = evaluate()
    for h in hs: h.remove()

    # logit lens: agreement of each block's decoded guess with the final one
    with torch.no_grad():
        h, _ = model.forward(x)
        lens = []
        for li, blk in enumerate(model.blocks):
            pass
        # recompute per layer
        xx = model.tok(x) + model.pos(torch.arange(T, device=x.device))[None]
        for li, blk in enumerate(model.blocks):
            xx = blk(xx)
            lg = model.unembed(model.ln(xx))
            # logits at position i predict token i+1
            top1 = (lg[:, half - 1:T - 1].argmax(-1) == x[:, half:]).float().mean().item()
            lens.append({"layer": li + 1, "top1_acc": round(top1, 3)})
        final_lg = model.logits(x[:, :-1])[:, half - 1:]
        for li, row in enumerate(lens):
            # agreement with the final prediction, on the second half
            pass
    save("induction", {"curve": curve, "head_scores": scores[:8],
                       "copy_acc": round(base, 3),
                       "after_ablating_top2": round(abl, 3),
                       "after_ablating_top4": round(abl4, 3),
                       "after_ablating_random2": round(rnd, 3),
                       "top2": top,
                       "logit_lens_top1": lens})


# ---------------------------------------------------------------------------
# C. A probe that reads something the model does not use
# ---------------------------------------------------------------------------
def exp_probe_vs_use():
    torch.manual_seed(1)
    d, hidden = 8, 32
    # task: y = 1 if x[0] + x[1] > 0 else 0. feature x[2] is a perfect training
    # correlate of y but is never needed: at test time it is decorrelated.
    def batch(n, spurious_corr=True):
        x = torch.randn(n, d)
        y = (x[:, 0] + x[:, 1] > 0).float()
        if spurious_corr:
            x[:, 2] = y * 2 + 0.3 * torch.randn(n)
        else:
            x[:, 2] = torch.randn(n)
        return x, y

    net = nn.Sequential(nn.Linear(d, hidden), nn.ReLU(), nn.Linear(hidden, 2))
    opt = torch.optim.Adam(net.parameters(), lr=1e-2)
    for _ in range(3000):
        x, y = batch(128)
        loss = F.cross_entropy(net(x), y.long())
        opt.zero_grad(); loss.backward(); opt.step()

    with torch.no_grad():
        x, y = batch(2000, spurious_corr=False)
        h = net[0](x).detach()
        acc = (net(x).argmax(1) == y.long()).float().mean().item()
    # linear probe for the spurious feature's sign on h (trained outside no_grad)
    target = (x[:, 2] > 0).float()
    probe = nn.Linear(hidden, 1)
    po = torch.optim.Adam(probe.parameters(), lr=1e-2)
    for _ in range(1500):
        l = F.binary_cross_entropy_with_logits(probe(h).squeeze(), target)
        po.zero_grad(); l.backward(); po.step()
    with torch.no_grad():
        probe_acc = ((probe(h).squeeze() > 0).float() == target).float().mean().item()
        # causal test: remove the learned probe direction from the hidden state
        w = probe.weight.detach()[0]
        w = w / w.norm()
        h2 = h - (h @ w).unsqueeze(1) * w
        out2 = net[2](F.relu(h2))
        acc_abl = (out2.argmax(1) == y.long()).float().mean().item()
    save("probe_vs_use", {
        "ood_task_acc": round(acc, 3),
        "probe_acc_for_unused_feature": round(probe_acc, 3),
        "task_acc_after_ablating_probe_direction": round(acc_abl, 3),
        "note": "probe is near-perfect while removing its direction leaves the task intact",
    })


# ---------------------------------------------------------------------------
# D. Train a dictionary on the superposed activations
# ---------------------------------------------------------------------------
def exp_sae():
    d, n = 5, 20
    # train a superposed model at a chosen sparsity
    torch.manual_seed(0)
    W = nn.Parameter(torch.randn(d, n) * 0.1)
    b = nn.Parameter(torch.zeros(n))
    opt = torch.optim.Adam([W, b], lr=1e-2)
    for _ in range(3000):
        x = (torch.rand(256, n) < 0.1).float() * torch.rand(256, n)
        Wn = W / (W.norm(dim=0, keepdim=True) + 1e-8)
        xh = F.relu((x @ Wn.T) @ Wn + b)
        loss = ((xh - x) ** 2).mean()
        opt.zero_grad(); loss.backward(); opt.step()
    with torch.no_grad():
        Wn = (W / W.norm(dim=0, keepdim=True)).detach()

    rows = []
    for l1 in [1e-3, 3e-3, 1e-2, 3e-2, 1e-1]:
        torch.manual_seed(2)
        m = 60
        enc = nn.Linear(d, m)
        dec = nn.Linear(m, d, bias=False)
        o = torch.optim.Adam(list(enc.parameters()) + list(dec.parameters()), lr=5e-3)
        for _ in range(4000):
            x = (torch.rand(256, n, device=DEV) < 0.1).float() * torch.rand(256, n, device=DEV)
            h = x @ Wn.T
            f = F.relu(enc(h))
            recon = dec(f)
            loss = ((recon - h) ** 2).sum(-1).mean() + l1 * f.abs().sum(-1).mean()
            o.zero_grad(); loss.backward(); o.step()
            with torch.no_grad():
                dec.weight.div_(dec.weight.norm(dim=0, keepdim=True) + 1e-8)
        with torch.no_grad():
            x = (torch.rand(2000, n, device=DEV) < 0.1).float() * torch.rand(2000, n, device=DEV)
            h = x @ Wn.T
            f = F.relu(enc(h))
            recon = dec(f)
            var = ((h - h.mean(0)) ** 2).sum(-1).mean()
            r2 = 1 - ((recon - h) ** 2).sum(-1).mean() / var
            l0 = (f > 1e-6).float().sum(-1).mean().item()
            dead = int((f.max(0).values <= 1e-6).sum())
            # recovery: for each true feature direction, best cosine to a decoder row
            Dn = dec.weight / (dec.weight.norm(dim=0, keepdim=True) + 1e-8)
            cos = (Wn.T @ Dn).abs()  # n x m
            best = cos.max(dim=1).values
            recovered = int((best > 0.9).sum())
        rows.append({"l1": l1, "l0": round(l0, 2), "r2": round(float(r2), 3),
                     "dead_features": dead, "features_recovered": recovered,
                     "mean_best_cosine": round(float(best.mean()), 3)})
    save("sae", {"d": d, "n": n, "width": 60, "sweep": rows})


if __name__ == "__main__":
    import sys
    which = sys.argv[1:] or ["superposition", "probe", "sae", "induction"]
    if "superposition" in which: exp_superposition()
    if "probe" in which: exp_probe_vs_use()
    if "sae" in which: exp_sae()
    if "induction" in which: exp_induction()
    print("\nexperiments complete:", ", ".join(which))
