#!/usr/bin/env python3
"""Normalize an inscription corpus and write deterministic splits.

Usage:
  python3 01_prepare_corpus.py --input data/teaching_corpus.json --out work
  python3 01_prepare_corpus.py --input LED.json --out work --holdout-province Gallia
"""
from __future__ import annotations

import argparse
import json
import os
import re

from common import clean_text, load_corpus, split_by_inscription, split_by_province


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--input", default="data/teaching_corpus.json")
    ap.add_argument("--out", default="work")
    ap.add_argument("--test-every", type=int, default=4,
                    help="every Nth inscription is held out (default 4)")
    ap.add_argument("--holdout-province", default=None,
                    help="optional province-level held-out split")
    args = ap.parse_args()

    items = load_corpus(args.input)
    cleaned = []
    for it in items:
        text = clean_text(it.get("text", ""))
        if len(text) < 20:
            continue
        cleaned.append({**it, "text": text, "n_chars": len(text)})

    if args.holdout_province:
        train, test = split_by_province(cleaned, args.holdout_province)
        split_name = f"province:{args.holdout_province}"
    else:
        train, test = split_by_inscription(cleaned, args.test_every)
        split_name = f"inscription:every-{args.test_every}"

    os.makedirs(args.out, exist_ok=True)
    with open(os.path.join(args.out, "train.json"), "w", encoding="utf-8") as fh:
        json.dump(train, fh, indent=1)
    with open(os.path.join(args.out, "test.json"), "w", encoding="utf-8") as fh:
        json.dump(test, fh, indent=1)
    manifest = {
        "source": args.input,
        "split": split_name,
        "n_total": len(cleaned),
        "n_train": len(train),
        "n_test": len(test),
        "chars_train": sum(len(x["text"]) for x in train),
        "chars_test": sum(len(x["text"]) for x in test),
        "note": "Teaching corpus only unless --input points to a licensed corpus.",
    }
    with open(os.path.join(args.out, "manifest.json"), "w", encoding="utf-8") as fh:
        json.dump(manifest, fh, indent=1)

    print(json.dumps(manifest, indent=2))
    print(f"\nwrote {args.out}/train.json, test.json, manifest.json")


if __name__ == "__main__":
    main()
