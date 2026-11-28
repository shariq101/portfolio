#!/usr/bin/env python3
"""Evaluate a run, with uncertainty and a paired comparison.

Usage:
  python3 05_evaluate.py --results work/ngram_results_known5.json
  python3 05_evaluate.py --results work/neural_results.json \
      --baseline work/ngram_results_known5.json
"""
from __future__ import annotations

import argparse
import json
import random

from common import bootstrap_ci, mrr


def summarise(items: list[dict]) -> dict:
    ranks = [x["rank"] for x in items]
    out = {
        "n": len(ranks),
        "top1": sum(r <= 1 for r in ranks) / len(ranks),
        "top5": sum(r <= 5 for r in ranks) / len(ranks),
        "top10": sum(r <= 10 for r in ranks) / len(ranks),
        "top20": sum(r <= 20 for r in ranks) / len(ranks),
        "mrr": mrr(ranks, 20),
        "length_accuracy": sum(bool(x.get("length_ok")) for x in items) / len(items),
        "formulaic_share": sum(bool(x.get("formulaic")) for x in items) / len(items),
    }
    if "char_top1" in items[0]:
        out["char_top1"] = sum(x["char_top1"] for x in items) / len(items)
        out["char_top5"] = sum(x["char_top5"] for x in items) / len(items)
    for k in ("top1", "top5", "top20"):
        vals = [1.0 if r <= int(k[3:]) else 0.0 for r in ranks]
        out[k + "_ci"] = bootstrap_ci(vals)
    return out


def stratified(items: list[dict]) -> dict:
    groups = {"formulaic": [x for x in items if x.get("formulaic")],
              "non_formulaic": [x for x in items if not x.get("formulaic")]}
    out = {}
    for name, group in groups.items():
        if group:
            out[name] = summarise(group)
    return out


def paired_permutation(a: list[dict], b: list[dict], k: int = 20,
                       n_perm: int = 5000, seed: int = 5) -> dict:
    by_id = {x["id"] + "|" + x["gold"]: x for x in b}
    pairs = [(x, by_id[x["id"] + "|" + x["gold"]]) for x in a
             if x["id"] + "|" + x["gold"] in by_id]
    if not pairs:
        return {"error": "no matched items"}
    diffs = []
    for x, y in pairs:
        diffs.append((1.0 if x["rank"] <= k else 0.0) -
                     (1.0 if y["rank"] <= k else 0.0))
    obs = sum(diffs) / len(diffs)
    rng = random.Random(seed)
    null = []
    for _ in range(n_perm):
        s = 0.0
        for d in diffs:
            s += d if rng.random() < 0.5 else -d
        null.append(s / len(diffs))
    p = sum(abs(v) >= abs(obs) for v in null) / len(null)
    return {"n_pairs": len(pairs), "observed_diff_top%d" % k: obs,
            "p_two_sided": p}


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--results", required=True)
    ap.add_argument("--baseline", default=None)
    ap.add_argument("--out", default=None)
    args = ap.parse_args()

    with open(args.results, encoding="utf-8") as fh:
        run = json.load(fh)
    items = run["items"]
    report = {"run": args.results, "config": run.get("config", {}),
              "overall": summarise(items), "strata": stratified(items)}

    if args.baseline:
        with open(args.baseline, encoding="utf-8") as fh:
            base = json.load(fh)
        report["baseline"] = args.baseline
        report["paired_top20"] = paired_permutation(items, base["items"], 20)
        report["paired_top1"] = paired_permutation(items, base["items"], 1)

    print(json.dumps(report, indent=2))
    if args.out:
        with open(args.out, "w", encoding="utf-8") as fh:
            json.dump(report, fh, indent=1)
        print(f"wrote {args.out}")


if __name__ == "__main__":
    main()
