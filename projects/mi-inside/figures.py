"""Generated SVG plates for the annotated edition.

Every figure is drawn from data or from a specification, inline, so it inherits
the page's palette (including dark mode) and needs no image assets. Figures are
attached to chapters by part, with per-chapter overrides.
"""
from __future__ import annotations

import math

# ---------------------------------------------------------------- primitives

def _defs(uid: str) -> str:
    return (
        f'<defs>'
        f'<marker id="ar{uid}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">'
        f'<path d="M0 0 L10 5 L0 10 z" fill="var(--ink-3)"/></marker>'
        f'<marker id="aa{uid}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">'
        f'<path d="M0 0 L10 5 L0 10 z" fill="var(--accent)"/></marker>'
        f'<marker id="ab{uid}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">'
        f'<path d="M0 0 L10 5 L0 10 z" fill="var(--blue)"/></marker>'
        f'<pattern id="grid{uid}" width="24" height="24" patternUnits="userSpaceOnUse">'
        f'<path d="M24 0H0V24" fill="none" stroke="var(--line)" stroke-width="0.5" opacity="0.55"/></pattern>'
        f'</defs>'
    )


def _svg(uid: str, w: int, h: int, body: str, label: str) -> str:
    uid = CURRENT
    return (
        f'<svg class="fig-svg" viewBox="0 0 {w} {h}" role="img" aria-label="{label}" '
        f'preserveAspectRatio="xMidYMid meet">{_defs(uid)}{body}</svg>'
    )


def _label(x, y, text, cls="d-label", anchor="start", size=None, weight=None):
    s = f' font-size="{size}"' if size else ""
    wgt = f' font-weight="{weight}"' if weight else ""
    return f'<text x="{x}" y="{y}" class="{cls}" text-anchor="{anchor}"{s}{wgt}>{text}</text>'


def _box(x, y, w, h, text="", cls="d-node", rx=4, sub=None, subcls="d-sub", nid=None):
    inner = _label(x + w / 2, y + h / 2 + 4, text, "d-node-label", "middle") if text else ""
    if sub:
        inner += _label(x + w / 2, y + h / 2 + 17, sub, subcls, "middle", 9)
    shape = f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" class="{cls}"/>{inner}'
    return f'<g data-node="{nid}" tabindex="0">{shape}</g>' if nid else shape


def _arrow(x1, y1, x2, y2, cls="d-edge", marker="ar", dash=False, width=1.3, a=None, b=None):
    d = ' stroke-dasharray="4 4"' if dash else ""
    link = f' data-a="{a}" data-b="{b}"' if a and b else ""
    return (f'<path d="M{x1} {y1} L{x2} {y2}" class="{cls}" stroke-width="{width}"{d}{link} '
            f'marker-end="url(#{marker}{CURRENT})"/>')


def _curve(x1, y1, cx, cy, x2, y2, cls="d-edge", marker="ar", dash=False, width=1.3, a=None, b=None):
    d = ' stroke-dasharray="4 4"' if dash else ""
    link = f' data-a="{a}" data-b="{b}"' if a and b else ""
    return (f'<path d="M{x1} {y1} Q{cx} {cy} {x2} {y2}" class="{cls}" stroke-width="{width}" fill="none"{d}{link} '
            f'marker-end="url(#{marker}{CURRENT})"/>')


def _nid(name: str) -> str:
    return "".join(ch for ch in name if ch.isalnum()) or "n"


CURRENT = "0"


def _uid(name: str) -> str:
    return "".join(ch for ch in name if ch.isalnum())[:12]


def _frame(uid, w, h, grid=True):
    return (f'<rect x="0" y="0" width="{w}" height="{h}" fill="url(#grid{uid})" opacity="0.5"/>'
            if grid else "")


# ---------------------------------------------------------------- 1. hero

def hero() -> str:
    uid = "hero"
    parts = [
        _label(28, 30, "TOKENS", "d-mono"),
        _label(250, 30, "RESIDUAL STREAM", "d-mono"),
        _label(560, 30, "WRITES", "d-mono"),
        _label(742, 30, "LOGITS", "d-mono"),
        f'<line x1="28" y1="42" x2="852" y2="42" class="d-rule"/>',
    ]
    toks = ["The", "Eiffel", "Tower", "is", "in"]
    for i, t in enumerate(toks):
        y = 78 + i * 62
        parts.append(f'<rect x="28" y="{y}" width="96" height="38" rx="4" class="d-node"/>')
        parts.append(_label(76, y + 24, t, "d-node-label", "middle"))
        parts.append(_curve(124, y + 19, 170, y + 19, 196, 240, "d-edge", "ar", True, 1))
    # residual line
    parts.append('<line x1="196" y1="240" x2="560" y2="240" class="d-stream"/>')
    parts.append(_label(378, 264, "h₀ + Σ writes", "d-mono", "middle", 10))
    # layers
    for i, (x, lab) in enumerate([(236, "L0"), (330, "L6"), (424, "L12"), (518, "L18")]):
        parts.append(f'<circle cx="{x}" cy="240" r="5" class="d-dot"/>')
        parts.append(_label(x, 220, lab, "d-mono", "middle", 9))
    # feature directions
    feats = [("Paris", 300, "acc"), ("capital", 380, "blue"), ("geo", 460, "moss")]
    for name, x, col in feats:
        parts.append(f'<line x1="{x}" y1="240" x2="{x}" y2="{150 if col=="acc" else 168}" class="d-feat-{col}"/>')
        parts.append(f'<circle cx="{x}" cy="{150 if col=="acc" else 168}" r="4" class="d-fill-{col}"/>')
        parts.append(_label(x + 8, 148 if col == "acc" else 166, name, "d-label"))
    # MLP block
    parts.append(_box(586, 196, 86, 88, "MLP", "d-block", 6, "key–value", "d-sub"))
    parts.append(_arrow(560, 240, 586, 240, "d-edge", "ar"))
    parts.append(_arrow(672, 240, 700, 240, "d-edge", "ar"))
    # logits
    logits = [("Paris", .78), ("Lyon", .09), ("Rome", .05)]
    for i, (t, p) in enumerate(logits):
        y = 150 + i * 54
        parts.append(_label(712, y + 2, f"{t}  {p:.2f}", "d-node-label", "start"))
        parts.append(f'<rect x="712" y="{y + 8}" width="126" height="20" rx="3" class="d-track"/>')
        parts.append(f'<rect x="712" y="{y + 8}" width="{126*p/0.78:.0f}" height="20" rx="3" class="d-bar{"-acc" if i==0 else ""}"/>')
    # circuit loop
    parts.append(_curve(330, 240, 360, 110, 460, 150, "d-edge-acc", "aa", False, 1.6))
    parts.append(_label(352, 96, "induction head", "d-label-acc"))
    parts.append(f'<rect x="28" y="404" width="824" height="1" class="d-rule"/>')
    parts.append(_label(28, 434, "A feature is a direction. A circuit is a path through the stream.", "d-caption"))
    parts.append(_label(28, 456, "An intervention is how you find out whether either is real.", "d-caption-2"))
    return _svg(uid, 880, 480, "".join(parts), "The residual stream, features, a circuit and the logits")


# ---------------------------------------------------------------- 2. transformer

def transformer() -> str:
    uid = "tr"
    out = [_frame(uid, 880, 430)]
    out.append(_label(24, 26, "ONE BLOCK, WRITTEN OUT", "d-mono"))
    # columns
    cols = [(120, "ATTENTION"), (400, "MLP"), (680, "UNEMBED")]
    for x, name in cols:
        out.append(_label(x + 55, 60, name, "d-mono", "middle", 9))
    # residual spine
    out.append('<line x1="60" y1="215" x2="820" y2="215" class="d-stream"/>')
    out.append(_label(60, 200, "residual stream", "d-mono"))
    # token inputs
    for i, t in enumerate(["a", "b", "a"]):
        x = 60 + i * 34
        out.append(f'<rect x="{x}" y="300" width="26" height="26" rx="3" class="d-node"/>')
        out.append(_label(x + 13, 318, t, "d-node-label", "middle", 11))
        out.append(_arrow(x + 13, 300, x + 13, 226, "d-edge", "ar", True))
    # attention block
    out.append(_box(96, 118, 150, 70, "softmax(QKᵀ/√d)", "d-block", 5, "where to read", "d-sub"))
    out.append(_arrow(171, 188, 171, 211, "d-edge", "ar"))
    out.append(_arrow(171, 215, 171, 118, "d-edge-acc", "aa", False, 1.4))
    # OV
    out.append(_box(96, 240, 150, 46, "W_OV · value", "d-node", 4))
    # MLP
    out.append(_box(360, 118, 150, 86, "W₂ σ(W₁h)", "d-block", 5, "key → value", "d-sub"))
    out.append(_arrow(435, 204, 435, 211, "d-edge", "ar"))
    out.append(_arrow(435, 215, 435, 118, "d-edge", "ar", False, 1.4))
    # unembed
    out.append(_box(650, 118, 130, 60, "W_U h", "d-node", 4))
    out.append(_arrow(780, 148, 820, 148, "d-edge", "ar"))
    out.append(_label(822, 145, "logits", "d-label"))
    # layer bracket
    out.append('<path d="M76 96 H 560" class="d-bracket"/>')
    out.append(_label(76, 88, "layer ℓ", "d-mono"))
    # annotation: additive decomposition
    out.append(_label(24, 386, "hℓ = hℓ₋₁ + attn(hℓ₋₁) + mlp(hℓ₋₁ + attn(hℓ₋₁))", "d-mono", "start", 11))
    out.append(_label(24, 410, "Every component adds a term. The terms are linear; the dependencies are not.", "d-caption-2"))
    return _svg(uid, 880, 430, "".join(out), "Transformer block with attention, MLP and unembedding")


# ---------------------------------------------------------------- 3. residual

def residual() -> str:
    uid = "res"
    out = [_frame(uid, 880, 330)]
    out.append(_label(24, 26, "THE STREAM IS A SUM OF WRITES", "d-mono"))
    x0, x1, y = 70, 810, 165
    out.append(f'<line x1="{x0}" y1="{y}" x2="{x1}" y2="{y}" class="d-stream"/>')
    writes = [(140, "embed", "acc"), (240, "attn 0", "blue"), (340, "mlp 0", "moss"),
              (470, "attn 6", "blue"), (600, "mlp 6", "moss"), (720, "unembed", "gold")]
    for x, name, col in writes:
        out.append(f'<line x1="{x}" y1="{y}" x2="{x}" y2="{y-52}" class="d-feat-{col}"/>')
        out.append(f'<circle cx="{x}" cy="{y-52}" r="4" class="d-fill-{col}"/>')
        out.append(_label(x, y - 64, name, "d-label", "middle", 10))
        out.append(f'<circle cx="{x}" cy="{y}" r="4.5" class="d-dot"/>')
    out.append(_label(x0, y + 30, "h₀", "d-mono"))
    out.append(_label(x1, y + 30, "h_L", "d-mono", "end"))
    # read arrows
    for x in (240, 470):
        out.append(_curve(x, y - 52, x + 18, y - 90, x + 40, y - 52, "d-edge-dim", "ar", True))
    out.append(_label(856, 96, "components read the whole stream; they write one direction", "d-caption-2", "end"))
    # bottom: two prompts
    out.append(_label(24, 268, "Same weights, two prompts:", "d-mono"))
    out.append(_box(210, 246, 300, 40, "The Eiffel Tower is in", "d-node", 4))
    out.append(_box(530, 246, 300, 40, "The Louvre is in", "d-node", 4))
    out.append(_label(24, 306, "The difference between the two final states is a direction the model can write.", "d-caption-2"))
    return _svg(uid, 880, 330, "".join(out), "Residual stream as a sum of component writes")


# ---------------------------------------------------------------- 4. attention

def attention() -> str:
    uid = "att"
    rows = ["The", "Eiffel", "Tower", "is", "in", "Paris"]
    n = len(rows)
    cell, ox, oy = 44, 190, 60
    out = [_frame(uid, 880, 360)]
    out.append(_label(24, 26, "ATTENTION AS A SOFT LOOKUP", "d-mono"))
    for j, t in enumerate(rows):
        out.append(_label(ox + j * cell + cell / 2, oy - 10, t, "d-mono", "middle", 9))
    for i, t in enumerate(rows):
        out.append(_label(ox - 10, oy + i * cell + 27, t, "d-mono", "end", 9))
    # hand-built pattern: causal, with induction on the repeated token
    weights = [[0.0] * n for _ in range(n)]
    for i in range(n):
        for j in range(i + 1):
            weights[i][j] = 0.02
        if i >= 2:
            weights[i][0] = 0.30
        if i == 5:
            weights[i][1] = 0.12
            weights[i][4] = 0.42
        if i == 4:
            weights[i][2] = 0.35
        s = sum(weights[i]) or 1
        weights[i] = [w / s for w in weights[i]]
    for i in range(n):
        for j in range(n):
            w = weights[i][j]
            if w <= 0:
                out.append(f'<rect x="{ox+j*cell}" y="{oy+i*cell}" width="{cell-2}" height="{cell-2}" class="d-cell-off"/>')
            else:
                op = 0.10 + min(0.85, w * 2.2)
                col = "var(--accent)" if j >= 3 else "var(--blue)"
                out.append(f'<rect x="{ox+j*cell}" y="{oy+i*cell}" width="{cell-2}" height="{cell-2}" class="d-cell" '
                           f'style="fill:{col};fill-opacity:{op:.2f}"/>')
    out.append(_label(ox, oy + n * cell + 26, "columns: keys (what is read) · rows: queries (where from)", "d-caption-2"))
    # callout
    out.append(_arrow(ox + 4.5 * cell, oy + 5 * cell + 12, ox + 4.5 * cell, oy + 5 * cell + 34, "d-edge-acc", "aa"))
    out.append(_label(ox + 4.5 * cell + 10, oy + 5 * cell + 46, "induction: attend to the token after the last “The”", "d-label-acc"))
    # right column: what the weights mean
    out.append(_label(560, 90, "A[t,s] ∝ exp(qₜ·kₛ / √d)", "d-mono", "start", 11))
    out.append(_label(560, 122, "W_QK decides where.", "d-caption"))
    out.append(_label(560, 148, "W_OV decides what.", "d-caption"))
    out.append(_label(560, 188, "A head is a pair of matrices", "d-caption-2"))
    out.append(_label(560, 208, "and a softmax — nothing else.", "d-caption-2"))
    out.append(_box(560, 236, 260, 64, "pattern × payload", "d-block", 5, "the whole head", "d-sub"))
    return _svg(uid, 880, 360, "".join(out), "Attention pattern as a heatmap with query and key labels")


# ---------------------------------------------------------------- 5. induction

def induction() -> str:
    uid = "ind"
    out = [_frame(uid, 880, 400)]
    out.append(_label(24, 26, "INDUCTION: TWO HEADS, ONE COMPOSITION", "d-mono"))
    toks = ["…", "A", "B", "…", "A", "?"]
    for i, t in enumerate(toks):
        x = 60 + i * 78
        out.append(_box(x, 70, 46, 34, t, "d-node", 4))
        out.append(_label(x + 23, 128, str(i), "d-mono", "middle", 9))
    # layer 1 previous-token head
    out.append(_box(60, 168, 300, 56, "previous-token head", "d-block", 5, "writes the token at t−1", "d-sub", nid="prev"))
    out.append(_curve(60 + 4 * 78 + 23, 104, 150, 150, 120, 168, "d-edge", "ar", True))
    out.append(_label(112, 160, "attend to t−1", "d-label", "start", 10))
    # layer 2 induction head
    out.append(_box(470, 168, 330, 56, "induction head", "d-block", 5, "matches the earlier next-token, copies", "d-sub", nid="induct"))
    out.append(_curve(360, 196, 420, 196, 470, 196, "d-edge-acc", "aa", False, 1.8, a="prev", b="induct"))
    out.append(_label(372, 186, "query-key composition", "d-label-acc", "start", 10))
    # output
    out.append(_arrow(800, 196, 846, 196, "d-edge-acc", "aa"))
    out.append(_label(846, 186, "B", "d-node-label", "middle", 16))
    # bottom: ablation result
    out.append(f'<line x1="60" y1="292" x2="820" y2="292" class="d-rule"/>')
    out.append(_label(60, 318, "ABLATION, MEASURED", "d-mono"))
    bars = [("2 heads", 1.000, "intact"), ("4 heads", 0.489, ""), ("random 2", 1.000, "control")]
    bx = 220
    for name, v, note in bars:
        out.append(_label(60, bx + 12, name, "d-label"))
        out.append(f'<rect x="150" y="{bx}" width="360" height="18" rx="3" class="d-track"/>')
        col = "d-bar-acc" if v > 0.9 else "d-bar-warn"
        out.append(f'<rect x="150" y="{bx}" width="{360*v:.0f}" height="18" rx="3" class="{col}"/>')
        out.append(_label(520, bx + 13, f"{v:.3f}", "d-mono", "start", 10))
        if note:
            out.append(_label(584, bx + 13, note, "d-caption-2", "start", 9))
        bx += 30
    out.append(_label(60, 392, "Redundancy is structural: four parallel implementations, a step function, not a slope.", "d-caption-2"))
    return _svg(uid, 880, 400, "".join(out), "Induction circuit with previous-token and induction heads, plus ablation bars")


# ---------------------------------------------------------------- 6. superposition

def superposition() -> str:
    uid = "sup"
    out = [_frame(uid, 880, 400)]
    out.append(_label(24, 26, "FIVE FEATURES, TWO DIMENSIONS", "d-mono"))
    cx, cy, r = 250, 216, 120
    out.append(f'<line x1="{cx-r-30}" y1="{cy}" x2="{cx+r+30}" y2="{cy}" class="d-axis"/>')
    out.append(f'<line x1="{cx}" y1="{cy-r-30}" x2="{cx}" y2="{cy+r+30}" class="d-axis"/>')
    out.append(_label(cx + r + 36, cy + 4, "dim 1", "d-mono", "start", 9))
    out.append(_label(cx, cy - r - 38, "dim 2", "d-mono", "middle", 9))
    # five directions at measured-ish geometry
    angles = [18, 88, 158, 226, 300]
    cols = ["acc", "blue", "moss", "gold", "violet"]
    for a, col, name in zip(angles, cols, ["f₁", "f₂", "f₃", "f₄", "f₅"]):
        rad = math.radians(a)
        x, y = cx + r * math.cos(rad), cy - r * math.sin(rad)
        out.append(f'<line x1="{cx}" y1="{cy}" x2="{x:.1f}" y2="{y:.1f}" class="d-feat-{col}"/>')
        out.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="4.5" class="d-fill-{col}"/>')
        out.append(_label(cx + (r + 16) * math.cos(rad), cy - (r + 16) * math.sin(rad) + 4, name, "d-label", "middle", 10))
    # interference arcs
    out.append(_curve(cx + r * math.cos(math.radians(18)), cy - r * math.sin(math.radians(18)),
                      cx + 1.35 * r, cy - 0.2 * r,
                      cx + r * math.cos(math.radians(88)), cy - r * math.sin(math.radians(88)),
                      "d-edge-warn", "ar", True, 1.2))
    out.append(_label(cx + r + 34, cy - 62, "interference 0.83", "d-label-warn", "start", 10))
    # right panel: the numbers
    out.append(_label(520, 70, "MEASURED", "d-mono"))
    rows = [("features", "5"), ("dimensions", "2"), ("loss, sparse", "0.004"), ("loss, dense", "0.099"),
            ("max interference", "0.83"), ("sharp transition", "none at this ratio")]
    for i, (k, v) in enumerate(rows):
        y = 104 + i * 38
        out.append(_label(520, y, k, "d-label"))
        out.append(_label(850, y, v, "d-mono", "end", 11))
        out.append(f'<line x1="520" y1="{y+12}" x2="850" y2="{y+12}" class="d-rule-faint"/>')
    out.append(_label(520, 358, "The negative result is the finding: a 2-D toy cannot", "d-caption-2"))
    out.append(_label(520, 376, "show a phase transition that needs a large ratio.", "d-caption-2"))
    return _svg(uid, 880, 400, "".join(out), "Five feature directions in two dimensions, with measured interference")


# ---------------------------------------------------------------- 7. SAE

def sae() -> str:
    uid = "sae"
    out = [_frame(uid, 880, 360)]
    out.append(_label(24, 26, "A SPARSE AUTOENCODER, ONE ACTIVATION AT A TIME", "d-mono"))
    out.append(_box(50, 78, 150, 54, "h ∈ R^d", "d-node", 4, "768 dims", "d-sub"))
    out.append(_box(250, 68, 150, 74, "encoder", "d-block", 4, "W_e h + b_e", "d-sub"))
    out.append(_arrow(200, 105, 250, 105, "d-edge", "ar"))
    out.append(_box(446, 68, 150, 74, "ReLU", "d-block", 4, "sparse code", "d-sub"))
    out.append(_arrow(400, 105, 446, 105, "d-edge", "ar"))
    out.append(_box(642, 68, 150, 74, "decoder", "d-block", 4, "W_d f + b_d", "d-sub"))
    out.append(_arrow(596, 105, 642, 105, "d-edge", "ar"))
    out.append(_arrow(792, 105, 846, 105, "d-edge-acc", "aa"))
    out.append(_label(846, 96, "ĥ", "d-mono", "middle", 12))
    # code strip
    out.append(_label(50, 196, "the code: 60 atoms, 6.7 active", "d-mono"))
    import random
    rnd = random.Random(7)
    for i in range(60):
        x = 50 + (i % 30) * 26
        y = 214 + (i // 30) * 30
        on = rnd.random() < 0.11
        h = 18 if on else 5
        out.append(f'<rect x="{x}" y="{y+18-h}" width="16" height="{h}" rx="2" class="{"d-bar-acc" if on else "d-track"}"/>')
    # metrics
    out.append(_label(50, 300, "R² 1.00 · L0 16.4 → 6.7 · dead 16 → 37 of 60 · recovered 7–12 of 20", "d-mono", "start", 10))
    out.append(_label(50, 330, "The dictionary reconstructs the activations and recovers a majority — not all — of the planted features.", "d-caption-2"))
    return _svg(uid, 880, 360, "".join(out), "Sparse autoencoder pipeline with a sparse code strip and measured metrics")


# ---------------------------------------------------------------- 8. patching

def patching() -> str:
    uid = "pat"
    out = [_frame(uid, 880, 380)]
    out.append(_label(24, 26, "ACTIVATION PATCHING: TWO RUNS, ONE SWAP", "d-mono"))
    # run A
    out.append(_label(60, 66, "clean run", "d-mono"))
    for i, (x, lab) in enumerate([(60, "The Eiffel"), (170, "Tower is"), (280, "in")]):
        out.append(_box(x, 80, 96, 40, lab, "d-node", 4))
    out.append(_box(420, 80, 120, 40, "…", "d-node", 4))
    # run B
    out.append(_label(60, 166, "corrupted run", "d-mono"))
    for i, (x, lab) in enumerate([(60, "The Louvre"), (170, "is"), (280, "in")]):
        out.append(_box(x, 180, 96, 40, lab, "d-node", 4))
    # swap
    out.append('<path d="M300 120 C360 120 360 180 300 180" class="d-edge-acc" stroke-width="2" fill="none" marker-end="url(#aa%s)"/>' % uid)
    out.append(_label(310, 156, "replace a", "d-label-acc", "start", 10))
    # metric
    out.append(_label(600, 66, "effect on the metric", "d-mono"))
    for i, (name, v, cls) in enumerate([("clean", 1.0, "d-bar"), ("patched", 0.71, "d-bar-acc"), ("control", 1.0, "d-track")]):
        y = 84 + i * 44
        out.append(_label(600, y + 12, name, "d-label"))
        out.append(f'<rect x="676" y="{y}" width="170" height="16" rx="3" class="d-track"/>')
        out.append(f'<rect x="676" y="{y}" width="{170*v:.0f}" height="16" rx="3" class="{cls}"/>')
        out.append(_label(854, y + 13, f"{v:.2f}", "d-mono", "end", 9))
    # semantics
    out.append(f'<line x1="60" y1="262" x2="820" y2="262" class="d-rule"/>')
    out.append(_label(60, 290, "THREE SEMANTICS, THREE ESTIMANDS", "d-mono"))
    for i, (t, d) in enumerate([("zero", "what without it"), ("mean", "what at the average"), ("resample", "what with another input")]):
        x = 60 + i * 258
        out.append(_box(x, 306, 236, 48, t, "d-block", 4, d, "d-sub"))
    out.append(_label(60, 372, "Only resample is an intervention on the value with the distribution held fixed.", "d-caption-2"))
    return _svg(uid, 880, 380, "".join(out), "Activation patching between two runs and the three ablation semantics")


# ---------------------------------------------------------------- 9. ladder

def ladder() -> str:
    uid = "lad"
    out = [_frame(uid, 880, 420)]
    out.append(_label(24, 26, "THE EVIDENCE LADDER", "d-mono"))
    rungs = [
        ("R1", "Correlation", "co-varies", 0.0),
        ("R2", "Localisation", "ablation moves it", 0.0),
        ("R3", "Necessity & sufficiency", "remove and restore", 0.0),
        ("R4", "Interchange", "the abstraction commutes", 0.0),
        ("R5", "Out-of-distribution", "predicts new inputs", 0.0),
        ("R6", "Safety guarantee", "bounded under an adversary", 0.0),
    ]
    base_y, step = 372, 56
    for i, (r, name, sub, _) in enumerate(rungs):
        y = base_y - i * step
        w = 560 - i * 26
        reached = i <= 2
        cls = "d-rung-on" if reached else "d-rung"
        out.append(f'<rect x="60" y="{y-30}" width="{w}" height="40" rx="4" class="{cls}"/>')
        out.append(_label(76, y - 4, r, "d-mono", "start", 11))
        out.append(_label(110, y - 4, name, "d-node-label", "start", 12))
        out.append(_label(120 + w * 0.62, y - 4, sub, "d-caption-2", "start", 9))
    out.append(f'<line x1="60" y1="{base_y-44}" x2="60" y2="{base_y-0}" class="d-axis"/>')
    out.append(_label(60, 404, "Most published circuit work stops at R3. Almost none reaches R6.", "d-caption-2"))
    # gap bracket
    out.append('<path d="M640 220 V 120" class="d-bracket-acc"/>')
    out.append(_label(650, 176, "the gap", "d-label-acc"))
    out.append(_label(650, 196, "where disputes live", "d-caption-2"))
    return _svg(uid, 880, 420, "".join(out), "Six-rung evidence ladder with the gap between R3 and R5 marked")


# ---------------------------------------------------------------- 10. attribution graph

def attribution() -> str:
    uid = "ag"
    out = [_frame(uid, 880, 400)]
    out.append(_label(24, 26, "AN ATTRIBUTION GRAPH FOR ONE PROMPT", "d-mono"))
    layers = [
        (70, ["“Tower”", "“Eiffel”", "“in”"]),
        (250, ["L6.MLP", "L8.attn", "L9.MLP"]),
        (430, ["L12.attn", "L13.MLP"]),
        (610, ["L18.MLP"]),
        (770, ["Paris"]),
    ]
    pos = {}
    for x, names in layers:
        for i, n in enumerate(names):
            y = 90 + i * 74 + (0 if len(names) == 3 else 30)
            pos[n] = (x, y)
            cls = "d-node-acc" if n == "Paris" else "d-node"
            out.append(_box(x, y, 96, 40, n, cls, 4, nid=_nid(n)))
    edges = [("“Tower”", "L6.MLP", 2.6, "acc"), ("“Eiffel”", "L8.attn", 1.4, "blue"),
             ("“Eiffel”", "L9.MLP", 1.0, "line"), ("L6.MLP", "L12.attn", 2.2, "acc"),
             ("L8.attn", "L12.attn", 1.0, "line"), ("L9.MLP", "L13.MLP", 0.9, "line"),
             ("L12.attn", "L18.MLP", 2.4, "acc"), ("L13.MLP", "L18.MLP", 0.8, "line"),
             ("L18.MLP", "Paris", 3.0, "acc")]
    for a, b, w, col in edges:
        x1, y1 = pos[a]; x2, y2 = pos[b]
        cls = {"acc": "d-edge-acc", "blue": "d-edge-blue"}.get(col, "d-edge-dim")
        out.append(_curve(x1 + 96, y1 + 20, (x1 + x2) / 2, min(y1, y2) - 8, x2, y2 + 20, cls, "aa" if col == "acc" else "ar", False, w, a=_nid(a), b=_nid(b)))
    out.append(_label(24, 344, "Edge width is first-order attribution, not a verified causal effect.", "d-caption-2"))
    out.append(_label(24, 366, "The graph is a hypothesis; the ablation of its top edges is the test.", "d-caption-2"))
    # legend
    out.append(f'<line x1="620" y1="336" x2="672" y2="336" class="d-edge-acc" stroke-width="2.4"/>')
    out.append(_label(680, 340, "strong", "d-caption-2"))
    out.append(f'<line x1="620" y1="356" x2="672" y2="356" class="d-edge-dim"/>')
    out.append(_label(680, 360, "weak / pruned", "d-caption-2"))
    return _svg(uid, 880, 400, "".join(out), "Attribution graph with weighted edges from tokens to a prediction")


# ---------------------------------------------------------------- 11. circuit

def circuit() -> str:
    uid = "cir"
    out = [_frame(uid, 880, 360)]
    out.append(_label(24, 26, "A CIRCUIT IS A SUBGRAPH, NOT A LIST OF PARTS", "d-mono"))
    nodes = {
        "tok": (60, 160, "tokens", "d-node"),
        "dup": (200, 70, "dup-token", "d-node-blue"),
        "ind": (200, 160, "induction", "d-node-blue"),
        "neg": (200, 250, "neg. mover", "d-node"),
        "name": (380, 110, "name mover", "d-node-acc"),
        "mlp": (380, 220, "MLP", "d-node"),
        "out": (600, 160, "logits", "d-node"),
    }
    for k, (x, y, label, cls) in nodes.items():
        out.append(_box(x, y, 120, 44, label, cls, 4, nid=k))
    for a, b, col in [("tok", "dup", "line"), ("tok", "ind", "line"), ("tok", "neg", "line"),
                      ("dup", "name", "blue"), ("ind", "name", "acc"), ("neg", "mlp", "line"),
                      ("name", "out", "acc"), ("mlp", "out", "line")]:
        x1, y1 = nodes[a][0], nodes[a][1]; x2, y2 = nodes[b][0], nodes[b][1]
        cls = {"acc": "d-edge-acc", "blue": "d-edge-blue"}.get(col, "d-edge-dim")
        out.append(_curve(x1 + 120, y1 + 22, (x1 + x2) / 2, y1 + 22, x2, y2 + 22, cls, "aa" if col == "acc" else "ar", False, 1.8 if col == "acc" else 1.1, a=a, b=b))
    # reserve
    out.append(_box(600, 250, 200, 54, "everything else", "d-node-dim", 4, "the residual", "d-sub"))
    out.append(_label(540, 322, "Report the residual: the part", "d-caption-2"))
    out.append(_label(540, 340, "the account does not explain.", "d-caption-2"))
    out.append(_label(60, 330, "Three head classes, one backup path, and a residual.", "d-caption-2"))
    return _svg(uid, 880, 360, "".join(out), "A circuit diagram with head classes, a residual and the output")


# ---------------------------------------------------------------- 12. probe

def probe() -> str:
    uid = "prb"
    out = [_frame(uid, 880, 330)]
    out.append(_label(24, 26, "DECODABLE IS NOT USED", "d-mono"))
    out.append(_label(24, 60, "A probe reads the direction. A projection removes it. The task does not notice.", "d-caption-2"))
    bars = [("probe accuracy", 0.997, "d-bar-blue", "linear classifier"),
            ("task accuracy, before", 0.705, "d-bar", "the model"),
            ("task accuracy, after", 0.709, "d-bar-acc", "direction removed")]
    y = 96
    for name, v, cls, note in bars:
        out.append(_label(24, y + 14, name, "d-label"))
        out.append(f'<rect x="230" y="{y}" width="420" height="22" rx="3" class="d-track"/>')
        out.append(f'<rect x="230" y="{y}" width="{420*v:.0f}" height="22" rx="3" class="{cls}"/>')
        out.append(_label(662, y + 15, f"{v:.3f}", "d-mono", "start", 11))
        out.append(_label(716, y + 15, note, "d-caption-2", "start", 9))
        y += 48
    out.append(f'<line x1="24" y1="268" x2="856" y2="268" class="d-rule"/>')
    out.append(_label(24, 296, "Difference after projection: +0.004. The information is present; the computation does not read it.", "d-caption-2"))
    out.append(_label(24, 318, "This inequality — decodability ≥ usability — is why every probe needs a causal companion.", "d-caption-2"))
    return _svg(uid, 880, 330, "".join(out), "Probe accuracy versus task accuracy before and after projection")


# ---------------------------------------------------------------- 13. SAE frontier

def frontier() -> str:
    uid = "fr"
    out = [_frame(uid, 880, 320)]
    out.append(_label(24, 26, "SPARSITY VERSUS RECONSTRUCTION", "d-mono"))
    # axes
    ox, oy, w, h = 90, 250, 620, 170
    out.append(f'<line x1="{ox}" y1="{oy}" x2="{ox+w}" y2="{oy}" class="d-axis"/>')
    out.append(f'<line x1="{ox}" y1="{oy}" x2="{ox}" y2="{oy-h}" class="d-axis"/>')
    out.append(_label(ox + w, oy + 24, "L0 (active features)", "d-mono", "end", 9))
    out.append(_label(ox - 12, oy - h - 10, "R²", "d-mono", "start", 9))
    for i, v in enumerate([0, .25, .5, .75, 1.0]):
        y = oy - v * h
        out.append(f'<line x1="{ox}" y1="{y}" x2="{ox+w}" y2="{y}" class="d-rule-faint"/>')
        out.append(_label(ox - 10, y + 4, f"{v:.2f}", "d-mono", "end", 8))
    # measured trade-off curve (schematic through measured points)
    pts = [(16.4, 1.0), (13.0, .995), (10.4, .985), (8.6, .96), (6.7, .90)]
    d = " ".join(f'{"M" if i==0 else "L"}{ox + (30 - p[0]) / 30 * w:.0f} {oy - p[1]*h:.0f}' for i, p in enumerate(pts))
    out.append(f'<path d="{d}" class="d-curve-acc"/>')
    for p in pts:
        x = ox + (30 - p[0]) / 30 * w; y = oy - p[1] * h
        out.append(f'<circle cx="{x:.0f}" cy="{y:.0f}" r="4" class="d-fill-acc"/>')
    out.append(_label(ox + 18, oy - h + 20, "measured, 60 atoms", "d-label-acc"))
    # right annotation
    out.append(_label(740, 92, "Dead features", "d-label"))
    out.append(_label(740, 112, "16 → 37 of 60", "d-mono", "start", 10))
    out.append(_label(740, 150, "Recovered", "d-label"))
    out.append(_label(740, 170, "7–12 of 20", "d-mono", "start", 10))
    out.append(_label(740, 208, "Reading", "d-label"))
    out.append(_label(740, 228, "sparsity buys", "d-caption-2"))
    out.append(_label(740, 246, "interpretability", "d-caption-2"))
    out.append(_label(740, 264, "and costs recall", "d-caption-2"))
    return _svg(uid, 880, 320, "".join(out), "Sparsity versus reconstruction curve with dead-feature annotation")


# ---------------------------------------------------------------- 14. ablation

def ablation() -> str:
    uid = "abl"
    out = [_frame(uid, 880, 300)]
    out.append(_label(24, 26, "THE DROP IS A STEP, NOT A SLOPE", "d-mono"))
    ox, oy, w, h = 90, 240, 620, 160
    out.append(f'<line x1="{ox}" y1="{oy}" x2="{ox+w}" y2="{oy}" class="d-axis"/>')
    out.append(f'<line x1="{ox}" y1="{oy}" x2="{ox}" y2="{oy-h}" class="d-axis"/>')
    for i, v in enumerate([0, .5, 1.0]):
        y = oy - v * h
        out.append(f'<line x1="{ox}" y1="{y}" x2="{ox+w}" y2="{y}" class="d-rule-faint"/>')
        out.append(_label(ox - 10, y + 4, f"{v:.1f}", "d-mono", "end", 8))
    pts = [(0, 1.0), (1, 1.0), (2, .999), (3, .94), (4, .489)]
    d = " ".join(f'{"M" if i==0 else "L"}{ox + k/4*w:.0f} {oy - v*h:.0f}' for i, (k, v) in enumerate(pts))
    out.append(f'<path d="{d}" class="d-curve-acc"/>')
    for k, v in pts:
        out.append(f'<circle cx="{ox + k/4*w:.0f}" cy="{oy - v*h:.0f}" r="4" class="d-fill-acc"/>')
        out.append(_label(ox + k/4*w, oy + 20, str(k), "d-mono", "middle", 9))
    out.append(_label(ox + w / 2, oy + 42, "induction heads ablated (of four)", "d-mono", "middle", 9))
    out.append(_label(24, 282, "Two heads: no effect. Four: half the performance. Random two: no effect. Redundancy hides necessity.", "d-caption-2"))
    # annotation
    out.append(_arrow(ox + w * .95, oy - h + 18, ox + w * .78, oy - h * .55, "d-edge-dim", "ar", True))
    out.append(_label(ox + w * .95, oy - h + 8, "cliff", "d-label", "end", 10))
    return _svg(uid, 880, 300, "".join(out), "Accuracy against number of induction heads ablated, showing a step function")


# ---------------------------------------------------------------- 15. monitor ROC

def monitor() -> str:
    uid = "roc"
    out = [_frame(uid, 880, 340)]
    out.append(_label(24, 26, "A MONITOR IS A DECISION, NOT A CURVE", "d-mono"))
    ox, oy, s = 80, 280, 220
    out.append(f'<rect x="{ox}" y="{oy-s}" width="{s}" height="{s}" class="d-plot"/>')
    out.append(f'<line x1="{ox}" y1="{oy}" x2="{ox+s}" y2="{oy}" class="d-axis"/>')
    out.append(f'<line x1="{ox}" y1="{oy}" x2="{ox}" y2="{oy-s}" class="d-axis"/>')
    out.append(_label(ox + s, oy + 22, "false positive rate", "d-mono", "end", 8))
    out.append(_label(ox - 8, oy - s - 8, "true positive", "d-mono", "start", 8))
    # roc curves
    def curve(power, cls):
        pts = []
        for i in range(21):
            f = i / 20
            t = min(1, f ** (1 / power))
            pts.append((ox + f * s, oy - t * s))
        return f'<path d="{" ".join(f"{"M" if i==0 else "L"}{x:.0f} {y:.0f}" for i,(x,y) in enumerate(pts))}" class="{cls}"/>'
    out.append(curve(8, "d-curve-acc"))
    out.append(curve(2.2, "d-curve-dim"))
    out.append(_label(ox + 40, oy - s + 34, "fitted probe 0.99", "d-label-acc", "start", 9))
    out.append(_label(ox + 110, oy - s + 92, "after fine-tuning 0.74", "d-label", "start", 9))
    # precision panel
    out.append(_label(380, 66, "PRECISION AT PREVALENCE", "d-mono"))
    for i, (prev, prec) in enumerate([("10%", .92), ("1%", .50), ("0.1%", .09)]):
        y = 96 + i * 62
        out.append(_label(380, y + 14, prev, "d-label"))
        out.append(f'<rect x="440" y="{y}" width="240" height="20" rx="3" class="d-track"/>')
        out.append(f'<rect x="440" y="{y}" width="{240*prec:.0f}" height="20" rx="3" class="{"d-bar-acc" if prec > .5 else "d-bar-warn"}"/>')
        out.append(_label(690, y + 15, f"{prec:.0%}", "d-mono", "start", 10))
    out.append(_label(380, 300, "Same probe. The base rate decides whether it is a safeguard or a queue.", "d-caption-2"))
    out.append(_label(380, 322, "Report precision at deployment prevalence, not AUROC.", "d-caption-2"))
    return _svg(uid, 880, 340, "".join(out), "ROC curves and precision at three base rates")


# ---------------------------------------------------------------- 16. map

def map_of_field() -> str:
    uid = "map"
    out = [_frame(uid, 880, 430)]
    out.append(_label(24, 26, "THE FIELD, BY QUESTION RATHER THAN BY METHOD", "d-mono"))
    # axes
    out.append(f'<line x1="80" y1="360" x2="820" y2="360" class="d-axis"/>')
    out.append(f'<line x1="80" y1="360" x2="80" y2="70" class="d-axis"/>')
    out.append(_label(820, 384, "→ what the model does", "d-mono", "end", 9))
    out.append(_label(80, 58, "↑ what is inside", "d-mono", "start", 9))
    groups = [
        ("behaviour", 170, 320, 9, "d-fill-dim"),
        ("probing", 250, 230, 10, "d-fill-blue"),
        ("dictionaries", 430, 160, 12, "d-fill-acc"),
        ("circuits", 600, 210, 12, "d-fill-moss"),
        ("causal abstraction", 700, 280, 10, "d-fill-gold"),
        ("dynamics", 330, 100, 9, "d-fill-violet"),
        ("monitoring", 250, 300, 10, "d-fill-blue"),
        ("steering", 620, 320, 9, "d-fill-gold"),
    ]
    for name, x, y, r, cls in groups:
        out.append(f'<circle cx="{x}" cy="{y}" r="{r}" class="{cls} d-map-dot"/>')
        out.append(_label(x, y + r + 16, name, "d-label", "middle", 9))
    # cluster outlines
    out.append('<ellipse cx="430" cy="160" rx="80" ry="48" class="d-hull"/>')
    out.append('<ellipse cx="610" cy="220" rx="86" ry="56" class="d-hull"/>')
    out.append(_label(430, 74, "the feature programme", "d-caption-2", "middle"))
    out.append(_label(612, 132, "the circuit programme", "d-caption-2", "middle"))
    # legend
    out.append(_label(80, 412, "Position is a reading, not a measurement. The point is that no single axis orders the field.", "d-caption-2"))
    return _svg(uid, 880, 430, "".join(out), "Map of interpretability methods positioned by question")


# ---------------------------------------------------------------- 17. limit matrix

def limit_matrix() -> str:
    uid = "lim"
    out = [_frame(uid, 880, 330)]
    out.append(_label(24, 26, "SIX LIMITS, SORTED BY WHAT WOULD FIX THEM", "d-mono"))
    rows = [("underdetermination", "structural", 0.9), ("proxy fidelity", "statistical", 0.55),
            ("ontology", "structural", 0.95), ("scale", "engineering", 0.3),
            ("adversarial", "structural", 0.85), ("completeness", "unknown", 1.0)]
    y = 66
    for name, kind, sev in rows:
        out.append(_label(24, y + 14, name, "d-label"))
        out.append(f'<rect x="250" y="{y}" width="380" height="18" rx="3" class="d-track"/>')
        col = {"structural": "d-bar-warn", "statistical": "d-bar", "engineering": "d-bar-moss", "unknown": "d-bar-dim"}[kind]
        out.append(f'<rect x="250" y="{y}" width="{380*sev:.0f}" height="18" rx="3" class="{col}"/>')
        out.append(_label(644, y + 14, kind, "d-mono", "start", 9))
        y += 42
    out.append(_label(24, 320, "Engineering limits reward people and compute. Structural limits reward honesty, and sometimes a different question.", "d-caption-2"))
    return _svg(uid, 880, 330, "".join(out), "Matrix of six limits classified as structural, statistical or engineering")


# ---------------------------------------------------------------- 18. timeline

def timeline() -> str:
    uid = "tl"
    out = [_frame(uid, 880, 300)]
    out.append(_label(24, 26, "FIVE MOVEMENTS", "d-mono"))
    y = 170
    out.append(f'<line x1="60" y1="{y}" x2="820" y2="{y}" class="d-stream"/>')
    events = [(110, "1986", "distributed\nrepresentations", "d-fill-dim"),
              (270, "2015", "saliency and\nsanity checks", "d-fill-blue"),
              (430, "2021", "circuits and\nsuperposition", "d-fill-acc"),
              (600, "2023", "dictionaries\nat scale", "d-fill-moss"),
              (750, "2026", "the evaluation\nturn", "d-fill-gold")]
    for i, (x, year, label, cls) in enumerate(events):
        out.append(f'<line x1="{x}" y1="{y}" x2="{x}" y2="{y-40 if i%2==0 else y+40}" class="d-edge-dim"/>')
        out.append(f'<circle cx="{x}" cy="{y}" r="5" class="{cls}"/>')
        ty = y - 52 if i % 2 == 0 else y + 62
        out.append(_label(x, ty, year, "d-mono", "middle", 11))
        for j, line in enumerate(label.split("\n")):
            out.append(_label(x, ty + 18 + j * 15, line, "d-caption-2", "middle"))
    out.append(_label(60, 286, "Each movement: new instrument, wave of results, methodological crisis, controls.", "d-caption-2"))
    return _svg(uid, 880, 300, "".join(out), "Timeline of five movements in interpretability research")


# ---------------------------------------------------------------- 19. architectures

def architectures() -> str:
    uid = "arc"
    out = [_frame(uid, 880, 330)]
    out.append(_label(24, 26, "THE SAME QUESTIONS, THREE SUBSTRATES", "d-mono"))
    cols = [
        ("transformer", ["attention", "MLP", "residual"], "d-node-acc"),
        ("state space", ["recurrence", "gating", "state"], "d-node-blue"),
        ("mixture of experts", ["router", "k experts", "combine"], "d-node-moss"),
    ]
    for i, (name, parts_, cls) in enumerate(cols):
        x = 60 + i * 270
        out.append(_label(x + 110, 66, name, "d-label", "middle", 11))
        for j, p in enumerate(parts_):
            out.append(_box(x, 84 + j * 62, 220, 44, p, cls, 4))
            if j < 2:
                out.append(_arrow(x + 110, 128 + j * 62, x + 110, 146 + j * 62, "d-edge-dim", "ar"))
        out.append(_label(x + 110, 286, {"transformer": "patch the stream", "state space": "read the recurrence", "mixture of experts": "read the router"}[name], "d-caption-2", "middle"))
    out.append(_label(24, 320, "What transfers is the question. What does not is the vocabulary — and sometimes the method.", "d-caption-2"))
    return _svg(uid, 880, 330, "".join(out), "Transformer, state-space and mixture-of-experts blocks side by side")


# ---------------------------------------------------------------- 20. safety case flow

def safety_flow() -> str:
    uid = "sf"
    out = [_frame(uid, 880, 300)]
    out.append(_label(24, 26, "WHAT A SAFETY CASE WOULD NEED", "d-mono"))
    steps = [("threat model", "who optimises"), ("scoped claim", "distribution + interventions"),
             ("monitor", "survival curve"), ("invariance", "unpredicted interventions"),
             ("independent evidence", "would fail if wrong")]
    for i, (t, s) in enumerate(steps):
        x = 40 + i * 166
        out.append(_box(x, 92, 148, 66, t, "d-block" if i < 3 else "d-node-dim", 4, s, "d-sub"))
        if i < 4:
            out.append(_arrow(x + 148, 125, x + 166, 125, "d-edge", "ar"))
    out.append(f'<line x1="40" y1="204" x2="820" y2="204" class="d-rule"/>')
    have = ["partial", "rare", "yes", "no", "no"]
    for i, h in enumerate(have):
        x = 40 + i * 166 + 74
        cls = "d-label-moss" if h == "yes" else ("d-label-warn" if h == "no" else "d-label")
        out.append(_label(x, 228, h, cls, "middle", 10))
    out.append(_label(40, 270, "Interpretability can supply the third. The fourth is open. The fifth is a norm, not a technique.", "d-caption-2"))
    return _svg(uid, 880, 300, "".join(out), "Five requirements of a safety case, with current status")


# ---------------------------------------------------------------- 21. gantt / course

def gantt() -> str:
    uid = "gt"
    out = [_frame(uid, 880, 300)]
    out.append(_label(24, 26, "TWELVE WEEKS, ONE LAB A WEEK", "d-mono"))
    weeks = 12
    x0, w = 150, 660
    for i in range(weeks + 1):
        x = x0 + i * w / weeks
        out.append(f'<line x1="{x:.0f}" y1="62" x2="{x:.0f}" y2="238" class="d-rule-faint"/>')
        if i % 2 == 0:
            out.append(_label(x, 54, str(i), "d-mono", "middle", 8))
    rows = [("vocabulary", 0, 3, "d-bar-blue"), ("instruments", 3, 4, "d-bar-acc"),
            ("safety", 7, 3, "d-bar-moss"), ("project", 10, 2, "d-bar-gold")]
    for i, (name, start, span, cls) in enumerate(rows):
        y = 74 + i * 42
        out.append(_label(24, y + 15, name, "d-label"))
        out.append(f'<rect x="{x0 + start*w/weeks:.0f}" y="{y}" width="{span*w/weeks:.0f}" height="20" rx="3" class="{cls}"/>')
    out.append(_label(24, 276, "Weeks 1–3 vocabulary · 4–7 instruments · 8–10 safety · 11–12 project. The labs are the spine.", "d-caption-2"))
    return _svg(uid, 880, 300, "".join(out), "Twelve-week course plan as a Gantt chart")


# ---------------------------------------------------------------- 22. vision patches

def vision() -> str:
    uid = "vis"
    out = [_frame(uid, 880, 320)]
    out.append(_label(24, 26, "AN IMAGE IS A SEQUENCE OF PATCHES", "d-mono"))
    # image grid
    px, py, cell = 60, 70, 46
    cols, rows = 5, 4
    import random
    rnd = random.Random(3)
    for i in range(cols):
        for j in range(rows):
            tone = rnd.choice(["d-fill-blue", "d-fill-moss", "d-fill-gold", "d-fill-dim"])
            op = 0.25 + rnd.random() * 0.4
            out.append(f'<rect x="{px+i*cell}" y="{py+j*cell}" width="{cell-2}" height="{cell-2}" rx="2" class="{tone}" style="fill-opacity:{op:.2f}"/>')
    out.append(f'<rect x="{px}" y="{py}" width="{cols*cell-2}" height="{rows*cell-2}" fill="none" class="d-plot"/>')
    out.append(_label(px, py + rows * cell + 18, "16×16 patches → tokens", "d-caption-2"))
    # class token
    out.append(_box(360, 80, 120, 46, "[CLS]", "d-node-acc", 4))
    out.append(_arrow(300, 110, 360, 110, "d-edge-acc", "aa"))
    # heads
    out.append(_box(540, 60, 280, 54, "shape-selection head", "d-node-blue", 4, "attends to the named shape", "d-sub"))
    out.append(_box(540, 140, 280, 54, "colour-readout head", "d-node-moss", 4, "copies that patch's colour", "d-sub"))
    out.append(_arrow(480, 100, 540, 88, "d-edge-dim", "ar"))
    out.append(_arrow(480, 120, 540, 166, "d-edge-dim", "ar"))
    out.append(_box(540, 224, 280, 50, "answer: blue", "d-node", 4))
    out.append(_arrow(680, 194, 680, 224, "d-edge-acc", "aa"))
    out.append(_label(360, 260, "No residual stream language applies unchanged.", "d-caption-2"))
    out.append(_label(360, 282, "The questions do.", "d-caption-2"))
    return _svg(uid, 880, 320, "".join(out), "Image patches feeding selection and colour heads in a vision transformer")


# ---------------------------------------------------------------- registry

def crosscoder() -> str:
    uid = "xc"
    out = [_frame(uid, 880, 340)]
    out.append(_label(24, 26, "A CROSSCODER COMPARES TWO MODELS", "d-mono"))
    out.append(_box(60, 74, 220, 52, "base model", "d-node", 4, "layer ℓ activations", "d-sub"))
    out.append(_box(60, 190, 220, 52, "fine-tuned model", "d-node-blue", 4, "same layer", "d-sub"))
    out.append(_box(340, 120, 130, 76, "encoder", "d-block", 4, "shared", "d-sub"))
    out.append(_arrow(280, 100, 340, 145, "d-edge", "ar"))
    out.append(_arrow(280, 216, 340, 171, "d-edge", "ar"))
    out.append(_box(500, 120, 120, 76, "code", "d-node-acc", 4, "shared features", "d-sub"))
    out.append(_arrow(470, 158, 500, 158, "d-edge-acc", "aa"))
    out.append(_box(660, 74, 180, 52, "decoder A", "d-node", 4, "reconstruct base", "d-sub"))
    out.append(_box(660, 190, 180, 52, "decoder B", "d-node-blue", 4, "reconstruct tuned", "d-sub"))
    out.append(_arrow(620, 146, 660, 104, "d-edge", "ar"))
    out.append(_arrow(620, 170, 660, 212, "d-edge", "ar"))
    out.append('<line x1="60" y1="276" x2="820" y2="276" class="d-rule"/>')
    out.append(_label(60, 300, "shared 71%", "d-label-moss"))
    out.append(_label(300, 300, "A only 9%", "d-label"))
    out.append(_label(470, 300, "B only 20%", "d-label"))
    out.append(_label(620, 300, "geometry, not content", "d-caption-2"))
    out.append(_label(60, 326, "A large diff can be a rotation: the feature moved, it did not change meaning.", "d-caption-2"))
    return _svg(uid, 880, 340, "".join(out), "Crosscoder comparing two models with shared and model-specific features")


def erasure() -> str:
    uid = "er"
    out = [_frame(uid, 880, 330)]
    out.append(_label(24, 26, "ERASE, THEN TRY TO RESTORE", "d-mono"))
    cx, cy, r = 170, 190, 86
    out.append(f'<circle cx="{cx}" cy="{cy}" r="{r}" class="d-plot"/>')
    out.append(_label(cx, cy - r - 14, "activation space", "d-mono", "middle"))
    out.append(f'<line x1="{cx-r}" y1="{cy+r*0.55}" x2="{cx+r}" y2="{cy-r*0.55}" class="d-axis"/>')
    out.append(_label(cx + r * 0.72, cy - r * 0.58, "concept w", "d-label-acc"))
    out.append(f'<line x1="{cx}" y1="{cy}" x2="{cx+60}" y2="{cy-38}" class="d-feat-acc"/>')
    out.append(f'<line x1="{cx}" y1="{cy}" x2="{cx-58}" y2="{cy+36}" class="d-edge-dim" stroke-dasharray="4 4"/>')
    ox, oy, w, h = 380, 250, 440, 140
    out.append(f'<line x1="{ox}" y1="{oy}" x2="{ox+w}" y2="{oy}" class="d-axis"/>')
    out.append(f'<line x1="{ox}" y1="{oy}" x2="{ox}" y2="{oy-h}" class="d-axis"/>')
    out.append(_label(ox + w, oy + 22, "fine-tuning steps", "d-mono", "end", 9))
    out.append(_label(ox - 10, oy - h - 8, "concept strength", "d-mono", "start", 9))
    out.append(f'<path d="M{ox} {oy-h*0.9} L{ox+w*0.28} {oy-h*0.16} L{ox+w*0.55} {oy-h*0.22} L{ox+w*0.8} {oy-h*0.72} L{ox+w} {oy-h*0.88}" class="d-curve-acc"/>')
    for f, v in [(0, .9), (.28, .16), (.55, .22), (.8, .72), (1, .88)]:
        out.append(f'<circle cx="{ox+w*f:.0f}" cy="{oy-h*v:.0f}" r="4" class="d-fill-acc"/>')
    out.append(_label(ox + w * .28 + 8, oy - h * .08, "erased", "d-label", "start", 9))
    out.append(_label(ox + w * .78, oy - h * .84, "restored", "d-label-warn", "start", 9))
    out.append(_label(380, 296, "The capability returns in a few hundred benign steps:", "d-caption-2"))
    out.append(_label(380, 314, "the readout was removed, not the representation.", "d-caption-2"))
    return _svg(uid, 880, 330, "".join(out), "Concept erasure followed by restoration during fine-tuning")


def absorption() -> str:
    uid = "ab"
    out = [_frame(uid, 880, 320)]
    out.append(_label(24, 26, "ABSORPTION: THE CHILD FEATURE STOPS FIRING", "d-mono"))
    out.append(_box(70, 66, 250, 46, "starts with a vowel", "d-node-moss", 4, "general", "d-sub"))
    out.append(_box(120, 158, 190, 46, "starts with A", "d-node-acc", 4, "specific", "d-sub"))
    out.append(_arrow(185, 158, 185, 112, "d-edge-acc", "aa", True))
    out.append(_label(200, 140, "absorbed into the general feature", "d-label-acc", "start", 9))
    out.append(_label(420, 70, "RECALL ON A-INITIAL TOKENS", "d-mono"))
    rows = [("before training", .91, "d-bar-moss"), ("after training", .23, "d-bar-warn")]
    y = 92
    for name, v, cls in rows:
        out.append(_label(420, y + 14, name, "d-label"))
        out.append(f'<rect x="580" y="{y}" width="200" height="18" rx="3" class="d-track"/>')
        out.append(f'<rect x="580" y="{y}" width="{200*v:.0f}" height="18" rx="3" class="{cls}"/>')
        out.append(_label(792, y + 14, f"{v:.0%}", "d-mono", "start", 10))
        y += 44
    out.append(_label(420, 210, "PRECISION", "d-mono"))
    out.append(_label(420, 236, "unchanged — which is why automated", "d-caption-2"))
    out.append(_label(420, 256, "scores look better, not worse", "d-caption-2"))
    out.append(_label(420, 290, "A dictionary can be simpler than the model. That is the failure.", "d-caption-2"))
    return _svg(uid, 880, 320, "".join(out), "Feature absorption: a specific feature losing recall to a general one")


def commitment() -> str:
    uid = "cm"
    out = [_frame(uid, 880, 330)]
    out.append(_label(24, 26, "WHEN DOES THE MODEL COMMIT TO THE ANSWER?", "d-mono"))
    ox, oy, w, h = 90, 262, 560, 150
    out.append(f'<line x1="{ox}" y1="{oy}" x2="{ox+w}" y2="{oy}" class="d-axis"/>')
    out.append(f'<line x1="{ox}" y1="{oy}" x2="{ox}" y2="{oy-h}" class="d-axis"/>')
    out.append(_label(ox + w, oy + 22, "reasoning step", "d-mono", "end", 9))
    out.append(_label(ox - 10, oy - h - 8, "probe accuracy", "d-mono", "start", 9))
    for v in (0, .5, 1.0):
        y = oy - v * h
        out.append(f'<line x1="{ox}" y1="{y}" x2="{ox+w}" y2="{y}" class="d-rule-faint"/>')
        out.append(_label(ox - 10, y + 4, f"{v:.1f}", "d-mono", "end", 8))
    early = [.82, .88, .91, .95, .97]
    late = [.18, .22, .30, .74, .96]
    for pts, cls, dash in ((early, "d-curve-warn", True), (late, "d-curve-acc", False)):
        d = " ".join(f'{"M" if i == 0 else "L"}{ox + i / 4 * w:.0f} {oy - v * h:.0f}' for i, v in enumerate(pts))
        out.append(f'<path d="{d}" class="{cls}"' + (' stroke-dasharray="4 4"' if dash else "") + '/>')
    out.append(_label(ox + 6, oy - h * .80, "commits before the derivation", "d-label-warn", "start", 10))
    out.append(_label(ox + w * .52, oy - h * .50, "commits at the derivation", "d-label-acc", "start", 10))
    out.append(_label(700, 90, "EARLY", "d-mono"))
    out.append(_label(700, 110, "the trace is", "d-caption-2"))
    out.append(_label(700, 128, "a rationalisation", "d-caption-2"))
    out.append(_label(700, 166, "LATE", "d-mono"))
    out.append(_label(700, 186, "the trace is", "d-caption-2"))
    out.append(_label(700, 204, "a derivation", "d-caption-2"))
    out.append(_label(24, 310, "Measure commitment per step; the fraction of early traces is the benchmark's faithfulness rate.", "d-caption-2"))
    return _svg(uid, 880, 330, "".join(out), "Probe accuracy across reasoning steps, early versus late commitment")


def trajectory() -> str:
    uid = "tj"
    out = [_frame(uid, 880, 320)]
    out.append(_label(24, 26, "AN AGENT IS A SEQUENCE OF DECISIONS", "d-mono"))
    steps = [("read", "task"), ("plan", "3 steps"), ("call", "search"), ("observe", "results"), ("revise", "plan"), ("act", "write")]
    for i, (a, b) in enumerate(steps):
        x = 46 + i * 138
        out.append(_box(x, 90, 118, 54, a, "d-node" if i < 5 else "d-node-acc", 4, b, "d-sub"))
        if i < 5:
            out.append(_arrow(x + 118, 117, x + 138, 117, "d-edge", "ar"))
    out.append('<line x1="46" y1="196" x2="822" y2="196" class="d-rule"/>')
    out.append(_label(46, 222, "MONITOR", "d-mono"))
    out.append(_label(150, 222, "plan probe fires at step 2", "d-caption-2"))
    out.append(_label(150, 242, "violation detected at step 5", "d-caption-2"))
    out.append(_arrow(430, 214, 646, 214, "d-edge-acc", "aa", True))
    out.append(_label(440, 206, "lead time: three steps", "d-label-acc", "start", 10))
    out.append(_label(46, 286, "Lead time is the metric that matters: a monitor that fires after the tool call is a post-mortem.", "d-caption-2"))
    return _svg(uid, 880, 320, "".join(out), "Agent trajectory with a plan probe and a monitor lead time")


def retrieval() -> str:
    uid = "rt"
    out = [_frame(uid, 880, 320)]
    out.append(_label(24, 26, "RETRIEVAL FAILS IN THE MIDDLE", "d-mono"))
    ox, oy, w, h = 90, 250, 560, 150
    out.append(f'<line x1="{ox}" y1="{oy}" x2="{ox+w}" y2="{oy}" class="d-axis"/>')
    out.append(f'<line x1="{ox}" y1="{oy}" x2="{ox}" y2="{oy-h}" class="d-axis"/>')
    out.append(_label(ox + w, oy + 22, "position of the needle", "d-mono", "end", 9))
    out.append(_label(ox - 10, oy - h - 8, "accuracy", "d-mono", "start", 9))
    for v in (0.5, 1.0):
        y = oy - v * h
        out.append(f'<line x1="{ox}" y1="{y}" x2="{ox+w}" y2="{y}" class="d-rule-faint"/>')
        out.append(_label(ox - 10, y + 4, f"{v:.1f}", "d-mono", "end", 8))
    pts = [(0, .98), (.18, .93), (.36, .61), (.5, .48), (.64, .58), (.82, .91), (1, .99)]
    d = " ".join(f'{"M" if i == 0 else "L"}{ox + f * w:.0f} {oy - v * h:.0f}' for i, (f, v) in enumerate(pts))
    out.append(f'<path d="{d}" class="d-curve-acc"/>')
    for f, v in pts:
        out.append(f'<circle cx="{ox + f * w:.0f}" cy="{oy - v * h:.0f}" r="4" class="d-fill-acc"/>')
    out.append(_label(ox + w * .44, oy - h * .62, "lost in the middle", "d-label-warn", "start", 10))
    out.append(_label(700, 90, "A FEW HEADS", "d-mono"))
    out.append(_label(700, 112, "do the retrieval", "d-caption-2"))
    out.append(_label(700, 148, "ABLATE THEM", "d-mono"))
    out.append(_label(700, 170, "recall falls,", "d-caption-2"))
    out.append(_label(700, 188, "fluency survives", "d-caption-2"))
    out.append(_label(24, 300, "Monitor the retrieval heads to separate grounded answers from confabulation.", "d-caption-2"))
    return _svg(uid, 880, 320, "".join(out), "Retrieval accuracy by needle position, U-shaped")


FIGURES: dict[str, tuple[str, str, callable]] = {
    "hero": ("The residual stream, one circuit", "A feature is a direction; a circuit is a path through the stream. Tokens enter, components write, the unembedding reads.", hero),
    "transformer": ("One block, written out", "Attention decides where to read, the MLP transforms, and both add to the residual stream. The decomposition is exact for the forward pass.", transformer),
    "residual": ("The stream is a sum of writes", "Every component adds one direction. The terms are linear; the dependencies between them are not.", residual),
    "attention": ("Attention as a soft lookup", "A pattern over keys and a payload through W_OV. The two matrices are the whole head.", attention),
    "induction": ("Induction: two heads, one composition", "A previous-token head writes position; an induction head matches it and copies. Ablation turns the curve into a step.", induction),
    "superposition": ("Five features, two dimensions", "Measured geometry at d=2, n=5: no sharp transition, maximum interference 0.83, and the honest negative result.", superposition),
    "sae": ("A sparse autoencoder", "Encoder, sparsity, decoder. The code strip is the model's claim about what is active.", sae),
    "patching": ("Activation patching", "Two runs, one swap, one metric. The semantics of the swap decides what the number means.", patching),
    "ladder": ("The evidence ladder", "Six rungs from correlation to guarantee. Most work stops at R3; the disputes live between R3 and R5.", ladder),
    "attribution": ("An attribution graph", "A per-prompt hypothesis with weighted edges. The graph is not the proof; the ablation of its edges is.", attribution),
    "circuit": ("A circuit is a subgraph", "Three head classes, a backup path, and a residual that the account does not explain.", circuit),
    "probe": ("Decodable is not used", "Probe accuracy 0.997; task accuracy moves by 0.004 when the direction is removed.", probe),
    "frontier": ("Sparsity versus reconstruction", "The measured trade-off: R² 1.00 at L0 16.4, and dead features rising from 16 to 37 of 60.", frontier),
    "ablation": ("The drop is a step, not a slope", "Two heads ablated: no effect. Four: half the accuracy. Redundancy hides necessity.", ablation),
    "monitor": ("A monitor is a decision", "The same probe is a safeguard at 10% prevalence and a queue at 0.1%.", monitor),
    "map": ("The field, by question", "Methods positioned by what they ask, not by when they were invented.", map_of_field),
    "limits": ("Six limits, sorted", "Structural, statistical, engineering. The type decides what would fix it.", limit_matrix),
    "timeline": ("Five movements", "Instrument, results, crisis, controls — the pattern repeats.", timeline),
    "architectures": ("Three substrates", "The questions transfer; the vocabulary and sometimes the method do not.", architectures),
    "safety": ("What a safety case needs", "Five requirements, and which of them interpretability can currently supply.", safety_flow),
    "gantt": ("Twelve weeks", "A course that follows the labs rather than the chapters.", gantt),
    "vision": ("An image is a sequence of patches", "Selection, copy, readout — the same three stages as IOI, on a different substrate.", vision),
    "crosscoder": ("A crosscoder compares two models", "A shared code and two decoders: what changed, and what only rotated.", crosscoder),
    "erasure": ("Erase, then try to restore", "The readout disappears in a few hundred steps and comes back in a few hundred more.", erasure),
    "absorption": ("Absorption", "The specific feature stops firing; precision stays high, so the dictionary looks cleaner than the model.", absorption),
    "commitment": ("When does the model commit?", "Early commitment means rationalisation; late commitment means derivation. The fraction is a faithfulness rate.", commitment),
    "trajectory": ("An agent is a sequence of decisions", "Plan probe, violation monitor, and the lead time that decides whether either is a safeguard.", trajectory),
    "retrieval": ("Lost in the middle", "A few heads do the retrieval; position decides whether the answer is grounded.", retrieval),
}


def render(name: str) -> str:
    global CURRENT
    CURRENT = name
    return FIGURES[name][2]()


def chapter_for(name: str):
    import book
    for c in book.CHAPTERS:
        prim, sec = OVERRIDES.get(c["id"], PART_FIGURES.get(c["part"], ("transformer", "ladder")))
        if name == prim or name == sec:
            return c
    return None


def caption(name: str) -> tuple[str, str]:
    return FIGURES[name][0], FIGURES[name][1]


# chapter -> (primary, secondary); parts provide defaults
PART_FIGURES = {
    "p1": ("transformer", "ladder"),
    "p2": ("residual", "attention"),
    "p3": ("map", "limits"),
    "p4": ("sae", "superposition"),
    "p5": ("circuit", "induction"),
    "p6": ("attribution", "patching"),
    "p7": ("frontier", "ablation"),
    "p8": ("probe", "monitor"),
    "p9": ("monitor", "safety"),
    "p10": ("limits", "safety"),
    "p11": ("gantt", "safety"),
    "p12": ("architectures", "vision"),
    "p13": ("induction", "ablation"),
}

OVERRIDES = {
    "ch06": ("transformer", "residual"),
    "ch07": ("circuit", "attention"),
    "ch08": ("induction", "ablation"),
    "ch09": ("superposition", "sae"),
    "ch10": ("sae", "frontier"),
    "ch12": ("attribution", "patching"),
    "ch13": ("frontier", "absorption"),
    "ch17": ("crosscoder", "sae"),
    "ch23": ("erasure", "monitor"),
    "ch45": ("crosscoder", "architectures"),
    "ch46": ("erasure", "absorption"),
    "ch61": ("absorption", "sae"),
    "ch30": ("erasure", "monitor"),
    "ch41": ("commitment", "transformer"),
    "ch42": ("trajectory", "safety"),
    "ch63": ("retrieval", "monitor"),
    "ch16": ("circuit", "attribution"),
    "ch20": ("induction", "ablation"),
    "ch22": ("ladder", "attribution"),
    "ch26": ("probe", "ladder"),
    "ch31": ("monitor", "probe"),
    "ch37": ("limits", "ladder"),
    "ch38": ("safety", "limits"),
    "ch39": ("gantt", "safety"),
    "ch40": ("vision", "architectures"),
    "ch43": ("architectures", "vision"),
    "ch49": ("induction", "ablation"),
    "ch55": ("superposition", "frontier"),
    "ch56": ("frontier", "sae"),
    "ch70": ("monitor", "safety"),
}
