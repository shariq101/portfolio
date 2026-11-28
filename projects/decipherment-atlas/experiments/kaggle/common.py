"""Shared utilities for the Decipherment Atlas experiment pack.

Nothing here needs a GPU. The n-gram model is deliberately small and
transparent so that the harness can be checked against the browser labs.
"""
from __future__ import annotations

import json
import math
import random
import re
from dataclasses import dataclass
from typing import Iterable

ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ "
ALLOWED = set(ALPHABET)


def load_corpus(path: str) -> list[dict]:
    with open(path, encoding="utf-8") as fh:
        data = json.load(fh)
    if not isinstance(data, list):
        raise ValueError("corpus file must contain a JSON list of records")
    return data


def clean_text(text: str) -> str:
    text = text.upper()
    text = re.sub(r"[^A-Z ]+", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def split_by_inscription(items: list[dict], test_every: int = 4) -> tuple[list[dict], list[dict]]:
    """Deterministic split by inscription, never by character."""
    train = [it for i, it in enumerate(items) if i % test_every != 0]
    test = [it for i, it in enumerate(items) if i % test_every == 0]
    return train, test


def split_by_province(items: list[dict], held_out: str) -> tuple[list[dict], list[dict]]:
    train = [it for it in items if it.get("province") != held_out]
    test = [it for it in items if it.get("province") == held_out]
    return train, test


@dataclass
class NGramLM:
    order: int
    maps: list[dict]
    totals: list[dict]
    unigram: dict
    total: int
    vocab: set
    backoff: float = 0.4
    alpha: float = 0.1

    def score(self, ctx: str, ch: str) -> float:
        if ch not in ALLOWED:
            return -12.0
        penalty = 0.0
        for k in range(min(len(ctx), self.order), 0, -1):
            key = ctx[-k:]
            m = self.maps[k].get(key)
            if m and ch in m:
                return math.log10(m[ch] / self.totals[k][key]) + penalty
            penalty += math.log10(self.backoff)
        V = len(self.vocab)
        return math.log10((self.unigram.get(ch, 0) + self.alpha) /
                          (self.total + self.alpha * V)) + penalty

    def logp(self, text: str) -> float:
        total = 0.0
        for i, ch in enumerate(text):
            ctx = text[max(0, i - self.order):i]
            total += self.score(ctx, ch)
        return total

    def next_top(self, ctx: str, k: int = 5) -> list[tuple[str, float]]:
        cands = [(ch, self.score(ctx, ch)) for ch in ALPHABET]
        cands.sort(key=lambda x: -x[1])
        cands = cands[:k]
        z = sum(10 ** p for _, p in cands)
        return [(ch, 10 ** p / z) for ch, p in cands]


def train_ngram(text: str, order: int = 5) -> NGramLM:
    maps = [dict() for _ in range(order + 1)]
    totals = [dict() for _ in range(order + 1)]
    unigram: dict[str, int] = {}
    total = 0
    for i, ch in enumerate(text):
        unigram[ch] = unigram.get(ch, 0) + 1
        total += 1
        for k in range(1, min(order, i) + 1):
            ctx = text[i - k:i]
            m = maps[k].setdefault(ctx, {})
            m[ch] = m.get(ch, 0) + 1
            totals[k][ctx] = totals[k].get(ctx, 0) + 1
    return NGramLM(order, maps, totals, unigram, total, set(text))


def restore_gap(lm: NGramLM, full: str, start: int, end: int,
                max_len: int, beam: int = 8, top_k: int = 8,
                length_penalty: float = 0.0,
                lengths: list[int] | None = None) -> list[dict]:
    """Ranked fills for the span [start, end). Mirrors lab07.

    If `lengths` is given, only those fill lengths are searched. This matters:
    a known-length gap must not be allowed to compete against shorter fills.
    """
    prefix, suffix = full[:start], full[end:]
    results: list[dict] = []
    if lengths is None:
        lengths = list(range(1, max_len + 1))
    for L in lengths:
        beams = [("", 0.0)]
        for _ in range(L):
            nxt = []
            for s, p in beams:
                ctx = (prefix + s)[-lm.order:]
                for ch, prob in lm.next_top(ctx, top_k):
                    nxt.append((s + ch, p + math.log10(max(prob, 1e-12))))
            nxt.sort(key=lambda x: -x[1])
            beams = nxt[:beam]
        for s, _ in beams:
            text = prefix + s + suffix
            results.append({
                "fill": s,
                "len": L,
                "score": lm.logp(text) + length_penalty * L,
            })
    results.sort(key=lambda r: -r["score"])
    return results


def rank_of(results: Iterable[dict], gold: str) -> int:
    for i, r in enumerate(results, start=1):
        if r["fill"] == gold:
            return i
    return 10 ** 6


def make_trial(items: list[dict], rng: random.Random, gap: int) -> dict:
    ins = rng.choice(items)
    text = clean_text(ins["text"])
    start = rng.randint(6, max(7, len(text) - gap - 6))
    return {"ins": ins, "text": text, "start": start,
            "gold": text[start:start + gap]}


def bootstrap_ci(values: list[float], n: int = 1000,
                 confidence: float = 0.95) -> tuple[float, float, float]:
    if not values:
        return (0.0, 0.0, 0.0)
    rng = random.Random(12345)
    means = []
    for _ in range(n):
        sample = [values[rng.randrange(len(values))] for _ in values]
        means.append(sum(sample) / len(sample))
    means.sort()
    lo = means[int((1 - confidence) / 2 * n)]
    hi = means[int((1 + confidence) / 2 * n) - 1]
    return sum(values) / len(values), lo, hi


def mrr(ranks: list[int], cutoff: int = 20) -> float:
    return sum(1.0 / r for r in ranks if r <= cutoff) / max(1, len(ranks))
