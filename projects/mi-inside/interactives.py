"""Interactive plates attached to chapters.

Each demo is drawn by assets/labs.js from a small, fixed specification. Badges
say whether the numbers are measured (the experiment scripts) or illustrative
(a toy used to make a mechanism graspable).
"""
from __future__ import annotations

import html

DEMOS = [
    dict(
        id="attention", chapter="ch06", badge="ILLUSTRATIVE",
        title="Attention, head by head",
        note="Hover any cell to read one query-key weight, click to pin a query, and switch between a previous-token head, an induction head and a content head. The pattern is the mechanism; the weights are the claim.",
        foot="The same grid is what activation patching edits: a head is a pattern plus a payload, not a pattern alone.",
    ),
    dict(
        id="superposition", chapter="ch09", badge="MEASURED",
        title="Five features, two dimensions",
        note="Drag the sparsity penalty. The five directions spread apart, interference falls, and the measured loss follows the sweep from 0.099 to 0.004.",
        foot="No sharp transition at d=2, n=5: superposition degrades smoothly, which is why the geometry is a measurement rather than a metaphor.",
    ),
    dict(
        id="dictionary", chapter="ch13", badge="MEASURED",
        title="What a dictionary trade-off costs",
        note="Raise target L0 and watch reconstruction hold near 1.00 while dead features climb from 16 to 37 and recovery falls from 12 to 7 of 20.",
        foot="A dictionary that reconstructs is not a dictionary that recovers: the two numbers measure different things.",
    ),
    dict(
        id="circuit", chapter="ch07", badge="ILLUSTRATIVE",
        title="Ablate a circuit, watch the metric move",
        note="Toggle head classes in an additive toy. Removing the name movers does not zero the behaviour, because the induction path doubles as a backup.",
        foot="Necessity is relative to the model you ablate; sufficiency is relative to the model you keep.",
    ),
    dict(
        id="lens", chapter="ch23", badge="ILLUSTRATIVE",
        title="What the lens reads, layer by layer",
        note="Move the layer slider. The ranking sharpens with depth, and the readout tracks the measured lens accuracy from 0.502 to 1.0.",
        foot="A lens reads the residual stream against the unembedding; it reports what a state would say, not what it is used for.",
    ),
]

BY_CHAPTER = {d["chapter"]: d for d in DEMOS}


def block(d: dict) -> str:
    return (
        f'<section class="iplate" id="demo-{d["id"]}" data-demo="{d["id"]}" aria-label="{html.escape(d["title"])}">'
        f'<header class="demo-head"><p class="eyebrow">Interactive · {d["badge"]}</p>'
        f'<h3>{html.escape(d["title"])}</h3>'
        f'<p class="small">{html.escape(d["note"])}</p></header>'
        f'<div class="demo-stage"></div>'
        f'<p class="demo-foot">{html.escape(d["foot"])}</p></section>'
    )
