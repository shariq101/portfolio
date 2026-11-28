#!/usr/bin/env python3
"""Turn makemore's names.txt into compact JS tables for the instruments.

Emits assets/data/names-data.js with real bigram counts over the 27-symbol
alphabet (a-z plus '.'), a sample of names, and the aggregate stats quoted in
the lessons. No runtime fetch, so the course works from file:// too.
"""
import json
import pathlib
import random

root = pathlib.Path(__file__).resolve().parent.parent
raw = (root / "data/names.txt").read_text(encoding="utf-8").splitlines()
names = [n.strip().lower() for n in raw if n.strip()]
clean = [n for n in names if all("a" <= c <= "z" for c in n)]

chars = "." + "abcdefghijklmnopqrstuvwxyz"
ix = {c: i for i, c in enumerate(chars)}
C = [[0] * 27 for _ in range(27)]
for n in clean:
    s = "." + n + "."
    for a, b in zip(s, s[1:]):
        C[ix[a]][ix[b]] += 1

total = sum(sum(row) for row in C)
rng = random.Random(7)
sample = rng.sample(clean, 200)
top = sorted(((C[i][j], chars[i] + chars[j]) for i in range(27) for j in range(27)), reverse=True)[:14]

out = {
    "chars": chars,
    "counts": C,
    "total": total,
    "nNames": len(clean),
    "names": sample,
    "topPairs": [{"p": p, "c": c} for c, p in top],
}
dst = root / "assets/data/names-data.js"
dst.write_text(
    "window.KC = window.KC || {};\nKC.namesData = "
    + json.dumps(out, separators=(",", ":"))
    + ";\n",
    encoding="utf-8",
)
print(f"names={len(clean)} pairs={total} bytes={dst.stat().st_size}")
print("top:", ", ".join(f"{p}:{c}" for c, p in top[:8]))
print("distinct bigrams:", sum(1 for i in range(27) for j in range(27) if C[i][j]))
print("first-letter top:", sorted(((C[0][j], chars[j]) for j in range(1, 27)), reverse=True)[:6])
