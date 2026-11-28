#!/usr/bin/env python3
"""Parallel retrieval baseline.

TF-IDF over inscriptions, damaged queries, and a leave-one-out evaluation
against province and date metadata. This is the transparent counterpart of
Aeneas's embedding retrieval, not a reproduction of it.

Usage:
  python3 04_retrieval.py --input data/teaching_corpus.json --damage 0.4
"""
from __future__ import annotations

import argparse
import json
import random
import re

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from common import bootstrap_ci, clean_text, load_corpus


def damage(text: str, frac: float) -> str:
    toks = text.split()
    kept = [t for i, t in enumerate(toks)
            if i == 0 or i == len(toks) - 1 or (i % 10) / 10 >= frac]
    return " ".join(kept)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--input", default="data/teaching_corpus.json")
    ap.add_argument("--damage", type=float, default=0.4)
    ap.add_argument("--k", type=int, default=5)
    ap.add_argument("--out", default="work/retrieval_results.json")
    args = ap.parse_args()

    items = load_corpus(args.input)
    texts = [clean_text(x["text"]) for x in items]
    vec = TfidfVectorizer(analyzer="word", ngram_range=(1, 2), min_df=1)
    X = vec.fit_transform(texts)

    results = []
    province_hits1 = province_hits3 = 0
    date_errors = []
    for i, item in enumerate(items):
        q = damage(texts[i], args.damage)
        qv = vec.transform([q])
        sims = cosine_similarity(qv, X)[0]
        sims[i] = -1.0
        order = sims.argsort()[::-1][: args.k]
        top = items[order[0]]
        same1 = top.get("province") == item.get("province")
        same3 = any(items[j].get("province") == item.get("province") for j in order[:3])
        province_hits1 += same1
        province_hits3 += same3
        mid = (item.get("from", 0) + item.get("to", 0)) / 2
        tmid = (top.get("from", 0) + top.get("to", 0)) / 2
        date_errors.append(abs(tmid - mid))
        results.append({
            "id": item["id"],
            "province": item.get("province"),
            "top_id": top["id"],
            "top_province": top.get("province"),
            "same_province": bool(same1),
            "same_province_top3": bool(same3),
            "date_gap": abs(tmid - mid),
            "score": float(sims[order[0]]),
        })

    provs = {}
    for it in items:
        provs[it.get("province")] = provs.get(it.get("province"), 0) + 1
    majority = max(provs.values()) / len(items)

    summary = {
        "n": len(items),
        "damage": args.damage,
        "province_top1": province_hits1 / len(items),
        "province_top3": province_hits3 / len(items),
        "province_majority": majority,
        "date_mae": sum(date_errors) / len(date_errors),
        "province_top1_ci": bootstrap_ci([1.0 if r["same_province"] else 0.0 for r in results]),
    }
    payload = {"config": vars(args), "summary": summary, "items": results}
    with open(args.out, "w", encoding="utf-8") as fh:
        json.dump(payload, fh, indent=1)
    print(json.dumps(summary, indent=2))
    print(f"wrote {args.out}")


if __name__ == "__main__":
    main()
