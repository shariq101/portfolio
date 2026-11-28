#!/usr/bin/env python3
"""Character n-gram restoration baseline.

Known-length and unknown-length conditions, beam search, Top-k accuracy,
MRR, and a per-item JSON file for 05_evaluate.py.

Usage:
  python3 02_ngram_restoration.py --work work --order 5 --gap 6 --trials 20
  python3 02_ngram_restoration.py --work work --order 5 --gap 6 --unknown
  python3 02_ngram_restoration.py --work work --smoke
"""
from __future__ import annotations

import argparse
import json
import os
import random

from common import (bootstrap_ci, load_corpus, make_trial, mrr, rank_of,
                    restore_gap, train_ngram)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--work", default="work")
    ap.add_argument("--order", type=int, default=5)
    ap.add_argument("--gap", type=int, default=6)
    ap.add_argument("--trials", type=int, default=20)
    ap.add_argument("--beam", type=int, default=8)
    ap.add_argument("--top-k", type=int, default=8)
    ap.add_argument("--unknown", action="store_true",
                    help="do not reveal the gap length")
    ap.add_argument("--max-extra", type=int, default=4,
                    help="max extra characters tried in unknown-length mode")
    ap.add_argument("--seed", type=int, default=7)
    ap.add_argument("--out", default=None)
    ap.add_argument("--smoke", action="store_true", help="3 trials, gap 4")
    args = ap.parse_args()

    train = load_corpus(os.path.join(args.work, "train.json"))
    test = load_corpus(os.path.join(args.work, "test.json"))
    if not train or not test:
        raise SystemExit("empty train or test split")

    if args.smoke:
        args.trials, args.gap = 3, 4

    train_text = " ".join(x["text"] for x in train)
    lm = train_ngram(train_text, args.order)
    rng = random.Random(args.seed)

    items = []
    char1 = char5 = char_n = 0
    for _ in range(args.trials):
        trial = make_trial(test, rng, args.gap)
        max_len = trial["gold"].__len__() + (args.max_extra if args.unknown else 0)
        lengths = None if args.unknown else [len(trial["gold"])]
        results = restore_gap(
            lm, trial["text"], trial["start"], trial["start"] + len(trial["gold"]),
            max_len=max_len, beam=args.beam, top_k=args.top_k,
            length_penalty=-0.08 if args.unknown else 0.0,
            lengths=lengths,
        )
        rank = rank_of(results, trial["gold"])
        # Per-character accuracy with teacher-forced left context. Exact-span
        # accuracy is the headline metric, but on a small corpus the gold span
        # is often outside the beam; this shows what the model does know.
        item_char1 = item_char5 = 0
        for i, ch in enumerate(trial["gold"]):
            ctx = (trial["text"][:trial["start"]] + trial["gold"][:i])[-args.order:]
            top_chars = [c for c, _ in lm.next_top(ctx, 5)]
            char_n += 1
            if top_chars and top_chars[0] == ch:
                item_char1 += 1
                char1 += 1
            if ch in top_chars:
                item_char5 += 1
                char5 += 1
        top = results[0] if results else {"fill": "", "len": 0, "score": 0.0}
        items.append({
            "id": trial["ins"]["id"],
            "province": trial["ins"].get("province"),
            "gold": trial["gold"],
            "rank": rank,
            "top_fill": top["fill"],
            "top_len": top["len"],
            "gap": len(trial["gold"]),
            "length_ok": top["len"] == len(trial["gold"]),
            "formulaic": trial["gold"] in train_text,
            "score": top["score"],
            "char_top1": item_char1 / max(1, len(trial["gold"])),
            "char_top5": item_char5 / max(1, len(trial["gold"])),
        })

    ranks = [x["rank"] for x in items]
    summary = {
        "top1": sum(r <= 1 for r in ranks) / len(ranks),
        "top5": sum(r <= 5 for r in ranks) / len(ranks),
        "top10": sum(r <= 10 for r in ranks) / len(ranks),
        "top20": sum(r <= 20 for r in ranks) / len(ranks),
        "mrr": mrr(ranks, cutoff=20),
        "length_accuracy": sum(x["length_ok"] for x in items) / len(items),
        "char_top1": char1 / max(1, char_n),
        "char_top5": char5 / max(1, char_n),
        "n": len(items),
    }
    for key in ("top1", "top5", "top10", "top20"):
        vals = [1.0 if x["rank"] <= int(key[3:]) else 0.0 for x in items]
        summary[key + "_ci"] = bootstrap_ci(vals)

    out = args.out or os.path.join(
        args.work, "ngram_results_%s%s.json" % (
            "unknown" if args.unknown else "known", args.order))
    payload = {
        "config": vars(args),
        "summary": summary,
        "items": items,
    }
    with open(out, "w", encoding="utf-8") as fh:
        json.dump(payload, fh, indent=1)

    print(f"order={args.order} gap={args.gap} unknown={args.unknown} n={len(items)}")
    print(f"Top-1 {summary['top1']:.3f}  Top-5 {summary['top5']:.3f}  "
          f"Top-20 {summary['top20']:.3f}  MRR {summary['mrr']:.3f}  "
          f"length {summary['length_accuracy']:.3f}  "
          f"char@1 {summary['char_top1']:.3f}  char@5 {summary['char_top5']:.3f}")
    print(f"wrote {out}")
    print("\nexample:")
    for x in items[:3]:
        print(f"  {x['id']} gap={x['gap']} gold={x['gold']!r} "
              f"top={x['top_fill']!r} rank={x['rank']} formulaic={x['formulaic']}")


if __name__ == "__main__":
    main()
