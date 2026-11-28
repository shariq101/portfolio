#!/usr/bin/env python3
"""A small character-level transformer restorer.

This is a teaching-scale version of Ithaca's restoration head: a transformer
encoder over characters, trained to predict masked spans, evaluated with
beam search over the masked positions.

Usage:
  python3 03_neural_restoration.py --work work --epochs 8
  python3 03_neural_restoration.py --work work --smoke
"""
from __future__ import annotations

import argparse
import json
import math
import os
import random

import torch
import torch.nn as nn
from torch.utils.data import Dataset, DataLoader

from common import ALPHABET, bootstrap_ci, clean_text, load_corpus, make_trial

MASK = "[MASK]"
VOCAB = list(ALPHABET) + [MASK]
STOI = {c: i for i, c in enumerate(VOCAB)}
MASK_ID = STOI[MASK]


class SpanDataset(Dataset):
    def __init__(self, texts: list[str], max_len: int = 200, seed: int = 3):
        self.texts = texts
        self.max_len = max_len
        self.rng = random.Random(seed)

    def __len__(self) -> int:
        return len(self.texts)

    def __getitem__(self, idx: int):
        text = self.texts[idx][: self.max_len]
        ids = [STOI.get(c, 0) for c in text]
        labels = [-100] * len(ids)
        if len(ids) > 16:
            span = self.rng.randint(1, 6)
            start = self.rng.randint(4, len(ids) - span - 2)
            for i in range(start, start + span):
                labels[i] = ids[i]
                ids[i] = MASK_ID
        pad = self.max_len - len(ids)
        ids += [0] * pad
        labels += [-100] * pad
        return torch.tensor(ids), torch.tensor(labels)


class TinyRestorer(nn.Module):
    def __init__(self, d_model: int = 96, layers: int = 2, heads: int = 4,
                 max_len: int = 200, dropout: float = 0.1):
        super().__init__()
        self.emb = nn.Embedding(len(VOCAB), d_model, padding_idx=0)
        self.pos = nn.Embedding(max_len, d_model)
        layer = nn.TransformerEncoderLayer(
            d_model=d_model, nhead=heads, dim_feedforward=4 * d_model,
            dropout=dropout, batch_first=True, norm_first=True,
            activation="gelu",
        )
        self.encoder = nn.TransformerEncoder(layer, num_layers=layers)
        self.norm = nn.LayerNorm(d_model)
        self.head = nn.Linear(d_model, len(VOCAB))

    def forward(self, x):
        b, n = x.shape
        pos = torch.arange(n, device=x.device).unsqueeze(0).expand(b, n)
        h = self.emb(x) + self.pos(pos)
        h = self.encoder(h)
        return self.head(self.norm(h))


def train(model, loader, epochs: int, lr: float, device: str) -> None:
    opt = torch.optim.AdamW(model.parameters(), lr=lr, weight_decay=0.01)
    lossf = nn.CrossEntropyLoss(ignore_index=-100)
    model.train()
    for ep in range(epochs):
        total, n = 0.0, 0
        for x, y in loader:
            x, y = x.to(device), y.to(device)
            opt.zero_grad()
            logits = model(x)
            loss = lossf(logits.reshape(-1, logits.size(-1)), y.reshape(-1))
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            opt.step()
            total += loss.item() * x.size(0)
            n += x.size(0)
        print(f"epoch {ep + 1}/{epochs}  loss {total / max(1, n):.4f}")


@torch.no_grad()
def restore(model, text: str, start: int, end: int, beam: int = 12,
            top_k: int = 8, max_len: int = 200) -> list[dict]:
    model.eval()
    prefix, suffix = text[:start], text[end:]
    # Build ids directly: [MASK] is one token, not a sequence of characters.
    ids = ([STOI.get(c, 0) for c in prefix]
           + [MASK_ID] * (end - start)
           + [STOI.get(c, 0) for c in suffix])[:max_len]
    pad = max_len - len(ids)
    x = torch.tensor([ids + [0] * pad], dtype=torch.long)
    logits = model(x)[0]
    span_positions = range(len(prefix), min(len(prefix) + (end - start), max_len))
    probs = [torch.softmax(logits[p], dim=-1) for p in span_positions]

    beams = [("", 0.0)]
    for p in probs:
        top = torch.topk(p, top_k)
        nxt = []
        for s, score in beams:
            for prob, ix in zip(top.values.tolist(), top.indices.tolist()):
                ch = VOCAB[ix]
                if ch == MASK:
                    continue
                nxt.append((s + ch, score + math.log(max(prob, 1e-12))))
        nxt.sort(key=lambda t: -t[1])
        beams = nxt[:beam]

    results = [{"fill": s, "len": len(s), "score": sc} for s, sc in beams]
    results.sort(key=lambda r: -r["score"])
    return results


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--work", default="work")
    ap.add_argument("--epochs", type=int, default=8)
    ap.add_argument("--d-model", type=int, default=96)
    ap.add_argument("--layers", type=int, default=2)
    ap.add_argument("--heads", type=int, default=4)
    ap.add_argument("--batch", type=int, default=16)
    ap.add_argument("--lr", type=float, default=1e-3)
    ap.add_argument("--gap", type=int, default=6)
    ap.add_argument("--trials", type=int, default=20)
    ap.add_argument("--seed", type=int, default=11)
    ap.add_argument("--smoke", action="store_true")
    ap.add_argument("--out", default=None)
    args = ap.parse_args()

    if args.smoke:
        args.epochs, args.trials, args.gap = 2, 4, 4

    random.seed(args.seed)
    torch.manual_seed(args.seed)
    device = "cuda" if torch.cuda.is_available() else "cpu"

    train_items = load_corpus(os.path.join(args.work, "train.json"))
    test_items = load_corpus(os.path.join(args.work, "test.json"))
    texts = [clean_text(x["text"]) for x in train_items]

    ds = SpanDataset(texts, max_len=200, seed=args.seed)
    dl = DataLoader(ds, batch_size=args.batch, shuffle=True, drop_last=False)
    model = TinyRestorer(args.d_model, args.layers, args.heads).to(device)
    print(f"device={device} params={sum(p.numel() for p in model.parameters()):,}")
    train(model, dl, args.epochs, args.lr, device)

    rng = random.Random(args.seed + 1)
    items = []
    for _ in range(args.trials):
        trial = make_trial(test_items, rng, args.gap)
        results = restore(model, trial["text"], trial["start"],
                          trial["start"] + len(trial["gold"]))
        rank = next((i + 1 for i, r in enumerate(results) if r["fill"] == trial["gold"]), 10 ** 6)
        items.append({
            "id": trial["ins"]["id"],
            "gold": trial["gold"],
            "rank": rank,
            "top_fill": results[0]["fill"] if results else "",
            "gap": len(trial["gold"]),
            "length_ok": bool(results) and results[0]["len"] == len(trial["gold"]),
            "formulaic": trial["gold"] in " ".join(texts),
        })

    ranks = [x["rank"] for x in items]
    summary = {
        "top1": sum(r <= 1 for r in ranks) / len(ranks),
        "top5": sum(r <= 5 for r in ranks) / len(ranks),
        "top10": sum(r <= 10 for r in ranks) / len(ranks),
        "top20": sum(r <= 20 for r in ranks) / len(ranks),
        "length_accuracy": sum(x["length_ok"] for x in items) / len(items),
        "n": len(items),
    }
    for key in ("top1", "top5", "top20"):
        summary[key + "_ci"] = bootstrap_ci(
            [1.0 if x["rank"] <= int(key[3:]) else 0.0 for x in items])

    out = args.out or os.path.join(args.work, "neural_results.json")
    with open(out, "w", encoding="utf-8") as fh:
        json.dump({"config": vars(args), "summary": summary, "items": items}, fh, indent=1)
    print(f"Top-1 {summary['top1']:.3f}  Top-5 {summary['top5']:.3f}  "
          f"Top-20 {summary['top20']:.3f}")
    print(f"wrote {out}")


if __name__ == "__main__":
    main()
