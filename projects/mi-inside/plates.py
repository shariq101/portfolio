"""One plate per chapter.

The hand-drawn plates in figures.py cover the recurring mechanisms. This module
gives every remaining chapter its own opening plate, generated from a compact
spec so the figure carries that chapter's specific claim rather than a generic
diagram. Layouts: flow, bars, matrix, split, curve, radial, stack, timeline.
"""
from __future__ import annotations

import figures
from figures import _svg, _frame, _label, _box, _arrow, _curve


def _head(s, uid, h=320):
    out = [_frame(uid, 880, h)]
    out.append(_label(24, 26, s.get("kicker", ""), "d-mono"))
    return out


def _foot(s, out, y=300):
    return


def _kindtag(s, out, label):
    out.append(_label(856, 26, label, "d-mono", "end"))


def flow(s) -> str:
    uid = "fl" + s["cid"]
    out = _head(s, uid)
    _kindtag(s, out, "SEQUENCE")
    steps = s["steps"]
    n = len(steps)
    gap = 20
    w = (824 - gap * (n - 1)) / n
    out.append('<rect x="24" y="92" width="832" height="76" rx="6" class="d-plot"/>')
    for i, (t, sub) in enumerate(steps):
        x = 28 + i * (w + gap)
        out.append(_label(x, 86, f"{i + 1:02d}", "d-mono"))
        cls = "d-node-acc" if i == n - 1 else "d-block"
        out.append(_box(x, 102, w, 56, t, cls, 4, sub, "d-sub"))
        if i < n - 1:
            out.append(_arrow(x + w, 130, x + w + gap, 130, "d-edge", "ar"))
    out.append('<line x1="24" y1="188" x2="856" y2="188" class="d-rule-faint"/>')
    out.append(_label(24, 210, s.get("axis", "ORDER OF OPERATIONS"), "d-mono"))
    if s.get("note2"):
        out.append(_label(24, 238, s["note2"], "d-caption-2"))
    if s.get("rows"):
        y = 260
        for a, b in s["rows"]:
            out.append(_label(24, y, a, "d-label"))
            out.append(_label(300, y, b, "d-caption-2"))
            y += 22
    return _svg(uid, 880, 320, "".join(out), s["aria"])


def bars(s) -> str:
    uid = "br" + s["cid"]
    out = _head(s, uid)
    _kindtag(s, out, "MEASURE")
    for v in (0, .25, .5, .75, 1):
        x = 286 + 380 * v
        out.append(f'<line x1="{x:.0f}" y1="66" x2="{x:.0f}" y2="284" class="d-rule-faint"/>')
        out.append(_label(x, 58, f"{v:.2f}", "d-mono", "middle", 8))
    y = 78
    for row in s["rows"]:
        label, val = row[0], row[1]
        note = row[2] if len(row) > 2 else ""
        out.append(_label(24, y + 14, label, "d-label"))
        out.append(f'<rect x="286" y="{y}" width="380" height="20" rx="3" class="d-track"/>')
        cls = "d-bar-acc" if val >= .66 else ("d-bar-moss" if val >= .33 else "d-bar-warn")
        out.append(f'<rect x="286" y="{y}" width="{380 * val:.0f}" height="20" rx="3" class="{cls}"/>')
        out.append(_label(676, y + 15, f"{val:.2f}", "d-mono", "start", 10))
        if note:
            out.append(_label(716, y + 15, note, "d-caption-2", "start"))
        y += 52
    out.append(_label(24, 306, "0 — 1 SCALE", "d-mono"))
    return _svg(uid, 880, 320, "".join(out), s["aria"])


def matrix(s) -> str:
    uid = "mx" + s["cid"]
    out = _head(s, uid)
    _kindtag(s, out, "COVERAGE")
    cols = s["cols"]
    rows = s["rows"]
    x0, y0 = 210, 78
    cw, ch = 150, 44
    out.append(_label(24, y0 - 10, "ROW", "d-mono"))
    for j, c in enumerate(cols):
        out.append(_label(x0 + j * cw + cw / 2, y0 - 10, c, "d-mono", "middle"))
    for i, (name, vals) in enumerate(rows):
        out.append(_label(24, y0 + i * ch + 26, name, "d-label"))
        if i:
            out.append(f'<line x1="24" y1="{y0 + i * ch - 8}" x2="852" y2="{y0 + i * ch - 8}" class="d-rule-faint"/>')
        for j, v in enumerate(vals):
            cls = {0: "d-cell-none", 1: "d-cell-mid", 2: "d-cell-full"}[v]
            out.append(f'<rect x="{x0 + j * cw}" y="{y0 + i * ch}" width="{cw - 10}" height="{ch - 10}" rx="3" class="{cls}"/>')
    ly = y0 + len(rows) * ch + 18
    for k, (name, cls) in enumerate([("absent", "d-cell-none"), ("partial", "d-cell-mid"), ("established", "d-cell-full")]):
        lx = 24 + k * 168
        out.append(f'<rect x="{lx}" y="{ly}" width="16" height="12" rx="2" class="{cls}"/>')
        out.append(_label(lx + 24, ly + 11, name, "d-caption-2"))
    return _svg(uid, 880, 340, "".join(out), s["aria"])


def split(s) -> str:
    uid = "sp" + s["cid"]
    out = _head(s, uid)
    _kindtag(s, out, "CONTRAST")
    for i, (title, lines, cls) in enumerate(s["sides"]):
        x = 24 + i * 432
        out.append(_label(x, 54, f"{i + 1:02d}", "d-mono"))
        out.append(_box(x, 62, 400, 196, "", "d-node" if i == 0 else "d-node-acc", 6))
        out.append(_label(x + 20, 92, title, "d-caption"))
        for j, line in enumerate(lines):
            out.append(_label(x + 20, 122 + j * 26, line, "d-caption-2"))
    out.append(_label(440, 158, "vs", "d-mono", "middle"))
    return _svg(uid, 880, 320, "".join(out), s["aria"])


def curve(s) -> str:
    uid = "cv" + s["cid"]
    out = _head(s, uid)
    _kindtag(s, out, "FUNCTION")
    ox, oy, w, h = 90, 258, 560, 148
    out.append(f'<line x1="{ox}" y1="{oy}" x2="{ox + w}" y2="{oy}" class="d-axis"/>')
    out.append(f'<line x1="{ox}" y1="{oy}" x2="{ox}" y2="{oy - h}" class="d-axis"/>')
    out.append(_label(ox + w, oy + 38, s.get("xlab", ""), "d-mono", "end", 9))
    out.append(_label(24, oy - h - 6, s.get("ylab", ""), "d-mono", "start", 9))
    for v in (0, .5, 1.0):
        y = oy - v * h
        out.append(f'<line x1="{ox}" y1="{y}" x2="{ox + w}" y2="{y}" class="d-rule-faint"/>')
        out.append(_label(ox - 10, y + 4, f"{v:.1f}", "d-mono", "end", 8))
    for frac in (0, .5, 1.0):
        x = ox + frac * w
        out.append(f'<line x1="{x:.0f}" y1="{oy}" x2="{x:.0f}" y2="{oy + 4}" class="d-axis"/>')
        out.append(_label(x, oy + 18, f"{frac:.1f}", "d-mono", "middle", 8))
    pts = s["points"]
    d = " ".join(f'{"M" if i == 0 else "L"}{ox + f * w:.0f} {oy - v * h:.0f}' for i, (f, v) in enumerate(pts))
    out.append(f'<path d="{d} L{ox + w} {oy} L{ox} {oy} Z" class="d-area-acc"/>')
    out.append(f'<path d="{d}" class="d-curve-acc"/>')
    for f, v in pts:
        out.append(f'<circle cx="{ox + f * w:.0f}" cy="{oy - v * h:.0f}" r="4" class="d-fill-acc"/>')
    out.append(f'<circle cx="{ox + pts[-1][0] * w:.0f}" cy="{oy - pts[-1][1] * h:.0f}" r="9" class="d-halo"/>')
    delta = pts[-1][1] - pts[0][1]
    out.append(_label(ox + w, oy - h - 12, f"Δ {delta:+.2f}", "d-mono", "end", 10))
    for cl, x, y, text, anchor in s.get("marks", []):
        out.append(_label(x, y, text, cl + " d-mark", anchor, 10))
    if s.get("side"):
        for i, (a, b) in enumerate(s["side"]):
            out.append(_label(700, 92 + i * 44, a, "d-mono"))
            out.append(_label(700, 112 + i * 44, b, "d-caption-2"))
    return _svg(uid, 880, 330, "".join(out), s["aria"])


def radial(s) -> str:
    uid = "rd" + s["cid"]
    out = _head(s, uid)
    _kindtag(s, out, "DIRECTIONS")
    cx, cy, r = 300, 172, 98
    out.append(f'<circle cx="{cx}" cy="{cy}" r="{r + 44}" class="d-plot"/>')
    for ring in (.34, .67):
        out.append(f'<circle cx="{cx}" cy="{cy}" r="{r * ring:.0f}" class="d-rule-faint" fill="none"/>')
    out.append(f'<circle cx="{cx}" cy="{cy}" r="8" class="d-fill-acc"/>')
    import math
    n = len(s["spokes"])
    for i, (name, val) in enumerate(s["spokes"]):
        a = -math.pi / 2 + i * 2 * math.pi / n
        x, y = cx + r * math.cos(a), cy + r * math.sin(a)
        out.append(f'<line x1="{cx}" y1="{cy}" x2="{x:.0f}" y2="{y:.0f}" class="d-edge-acc" stroke-width="{0.8 + 2.4 * val:.1f}"/>')
        tx, ty = cx + (r + 22) * math.cos(a), cy + (r + 22) * math.sin(a)
        anchor = "middle" if abs(math.cos(a)) < .35 else ("start" if math.cos(a) > 0 else "end")
        out.append(_label(tx, ty + 2, name, "d-label", anchor))
        out.append(_label(tx, ty + 16, f"{val:.2f}", "d-mono", anchor, 9))
    if s.get("side"):
        for i, (a, b) in enumerate(s["side"]):
            out.append(_label(560, 96 + i * 52, a, "d-mono"))
            out.append(_label(560, 118 + i * 52, b, "d-caption-2"))
    return _svg(uid, 880, 320, "".join(out), s["aria"])


def stack(s) -> str:
    uid = "st" + s["cid"]
    out = _head(s, uid)
    _kindtag(s, out, "LAYERS")
    y = 66
    for i, (name, sub, w) in enumerate(s["layers"]):
        x = 24 + (1 - w) * 300
        out.append(_label(x - 8, y + 28, f"{i + 1:02d}", "d-mono", "end", 9))
        cls = "d-node-acc" if i == 0 else "d-block"
        out.append(f'<rect x="{x}" y="{y}" width="{true_w(w)}" height="46" rx="4" class="{cls}"/>')
        out.append(_label(x + 18, y + 28, name, "d-node-label"))
        if sub:
            out.append(_label(x + true_w(w) - 16, y + 28, sub, "d-sub", "end"))
        if i < len(s["layers"]) - 1:
            out.append(f'<line x1="{x - 4}" y1="{y + 46}" x2="{x - 4}" y2="{y + 58}" class="d-edge-dim"/>')
        y += 52
    return _svg(uid, 880, 330, "".join(out), s["aria"])


def true_w(w):
    return 300 + w * 520


def timeline(s) -> str:
    uid = "tl2" + s["cid"]
    out = _head(s, uid)
    _kindtag(s, out, "CALENDAR")
    y = 166
    out.append(f'<line x1="60" y1="{y}" x2="820" y2="{y}" class="d-stream"/>')
    out.append(_label(24, y + 4, "WEEKS", "d-mono"))
    ev = s["events"]
    for i, (year, text) in enumerate(ev):
        x = 60 + i * (760 / max(1, len(ev) - 1))
        up = i % 2 == 0
        out.append(f'<line x1="{x:.0f}" y1="{y}" x2="{x:.0f}" y2="{y - 40 if up else y + 40}" class="d-edge-dim"/>')
        out.append(f'<circle cx="{x:.0f}" cy="{y}" r="5" class="d-fill-acc"/>')
        ty = y - 52 if up else y + 62
        out.append(_label(x, ty, year, "d-mono", "middle"))
        for j, line in enumerate(text.split("\n")):
            out.append(_label(x, ty + 18 + j * 15, line, "d-caption-2", "middle"))
    return _svg(uid, 880, 320, "".join(out), s["aria"])


def name(cid: str) -> str | None:
    return f"p:{cid}" if cid in PLATES else None


def render(key: str):
    cid = key[2:] if key.startswith("p:") else key
    s = PLATES[cid]
    figures.CURRENT = "p" + cid
    svg = RENDERERS[s["kind"]](s)
    title = CHAPTER_TITLES.get(cid, cid)
    note = s.get("foot", "")
    return title, note, svg


CHAPTER_TITLES = {
 "ch01": "The safety case, as a chain", "ch02": "What a benchmark cannot see",
 "ch03": "The field, by question", "ch04": "Two kinds of claim",
 "ch05": "Why neurons are polysemantic", "ch11": "Universality, weak and strong",
 "ch14": "Dictionary variants", "ch15": "How dictionaries fail",
 "ch18": "What a dictionary owes you", "ch19": "Discovery on the graph",
 "ch21": "Four verification tests", "ch24": "The Jacobian lens",
 "ch25": "Verbalisation, scored", "ch27": "Compare, find, push",
 "ch28": "Mechanisms have histories", "ch29": "Data attribution",
 "ch32": "Automated interpretability", "ch33": "Choosing an orientation",
 "ch34": "Why internals", "ch35": "Four interventions",
 "ch36": "When the instrument lies", "ch44": "The context interface",
 "ch47": "Evaluation infrastructure", "ch48": "Twelve weeks",
 "ch50": "A circuit in the wild", "ch51": "Grokking",
 "ch52": "Refusal is a direction", "ch53": "Backdoors and probes",
 "ch54": "Steering, and what it does not show", "ch57": "What a fine-tune changes",
 "ch58": "Reading a trace", "ch59": "The paraphrase gap",
 "ch60": "Two lenses", "ch62": "Two paths through a head",
 "ch64": "The MLP as a key-value store", "ch65": "Copy suppression",
 "ch66": "Bias, located", "ch67": "A vision circuit",
 "ch68": "Two accounts, one behaviour", "ch69": "A replication that failed",
 "ch71": "Agents that interpret", "ch72": "A classifier that is not an LM",
 "ch73": "The field, sorted by evidence",
 "ch16": "Beyond one layer", "ch20": "Replacement models",
 "ch30": "Interpretability by design", "ch45": "Comparative interpretability",
 "ch46": "Edit, unlearn, control", "ch49": "Induction, end to end",
 "ch55": "Superposition in a toy model", "ch56": "Dictionaries at scale",
 "ch70": "A monitor, costed",
}


def chapter_for(key: str):
    import book
    cid = key[2:] if key.startswith("p:") else key
    for c in book.CHAPTERS:
        if c["id"] == cid:
            return c
    return None


RENDERERS = {"flow": flow, "bars": bars, "matrix": matrix, "split": split,
             "curve": curve, "radial": radial, "stack": stack, "timeline": timeline}


PLATES = {
 "ch01": dict(cid="01", kind="flow", kicker="THE SAFETY CASE", aria="A safety case as a chain of evidence",
   steps=[("claim", "what cannot happen"), ("evidence", "mechanism + control"), ("threat", "adversary"), ("bound", "tested limit")],
   note2="Each link is a different kind of evidence; interpretability supplies the second and rarely the fourth.",
   foot="A chain is only as strong as its weakest link, and the weakest link is always the threat model."),
 "ch02": dict(cid="02", kind="matrix", kicker="WHAT A BENCHMARK CANNOT SEE", aria="Blind spots of behavioural evaluation",
   cols=["sees", "misses", "cannot"],
   rows=[("sampled behaviour", [2, 0, 0]), ("off-distribution", [1, 2, 0]), ("hidden objective", [0, 1, 2]), ("capability in training", [0, 2, 1])],
   foot="A benchmark is a sample from a distribution the evaluator chose; the failure is defined outside it."),
 "ch03": dict(cid="03", kind="radial", kicker="THE FIELD, BY QUESTION", aria="Six questions mechanistic interpretability asks",
   spokes=[("what is inside", .9), ("where is it", .8), ("how computed", 1.0), ("is it used", .7), ("can we change it", .6), ("will it persist", .5)],
   side=[("NO HIERARCHY", "Methods answer different"), ("", "questions; ranking them"), ("", "is a category error.")],
   foot="The map is organised by question, not by method, because methods migrate between questions."),
 "ch04": dict(cid="04", kind="split", kicker="TWO KINDS OF CLAIM", aria="Behavioural versus mechanistic claims",
   sides=[("Behavioural", ["accuracy on a distribution", "sensitivity to a prompt", "what the model does", "cheap, abundant, brittle"], "d-node"),
          ("Mechanistic", ["a component and its role", "an intervention and its effect", "why it does it", "expensive, local, causal"], "d-node-acc")],
   foot="Neither claim entails the other. A model can pass every behavioural test and fail every mechanistic one."),
 "ch05": dict(cid="05", kind="bars", kicker="WHY NEURONS ARE POLYSEMANTIC", aria="Concept overlap per neuron",
   rows=[("neuron 1", .82, "3 concepts"), ("neuron 2", .64, "2 concepts"), ("neuron 3", .91, "4 concepts"), ("neuron 4", .35, "1 concept")],
   foot="A single neuron responds to a mixture; the mixture is why neuron-level explanation fails."),
 "ch11": dict(cid="11", kind="curve", kicker="UNIVERSALITY, WEAK AND STRONG", aria="Universality as a curve of evidence strength",
   xlab="evidence across models", ylab="support", points=[(0, .15), (.25, .35), (.5, .55), (.75, .72), (1, .86)],
   marks=[("d-label-acc", 470, 84, "algorithmic", "start"), ("d-label", 470, 108, "the same computation", "start")],
   side=[("WEAK", "same algorithm, new weights"), ("STRONG", "same features, same geometry")],
   foot="Weak universality is plausible and useful. Strong universality is a research bet, not a finding."),
 "ch14": dict(cid="14", kind="bars", kicker="DICTIONARY VARIANTS", aria="Comparison of sparse autoencoder variants",
   rows=[("L1", .58, "shrinkage"), ("Top-k", .74, "fixed L0"), ("JumpReLU", .81, "learned threshold"), ("Gated", .69, "no shrinkage")],
   foot="Every variant buys one property by giving up another; the frontier is the object, not the method."),
 "ch15": dict(cid="15", kind="matrix", kicker="HOW DICTIONARIES FAIL", aria="Failure modes of sparse dictionaries",
   cols=["detect", "measure", "mitigate"],
   rows=[("dead features", [2, 2, 1]), ("absorption", [1, 1, 1]), ("instability", [2, 2, 2]), ("polysemantic atoms", [1, 0, 1])],
   foot="Instability is the only failure with a standard test. The others are usually reported as anecdotes."),
 "ch18": dict(cid="18", kind="stack", kicker="WHAT A DICTIONARY OWES YOU", aria="Obligations of a dictionary claim",
   layers=[("a reconstruction number", "R² at a stated L0", .35), ("a stability number", "replication across seeds", .55), ("a causal test", "ablate and measure", .75), ("a scope", "which distribution", 1.0)],
   foot="A feature catalogue without the middle two layers is a demonstration, not a measurement."),
 "ch19": dict(cid="19", kind="flow", kicker="DISCOVERY ON THE GRAPH", aria="Automated circuit discovery pipeline",
   steps=[("prompts", "task distribution"), ("metric", "logit difference"), ("search", "edges by effect"), ("prune", "threshold"), ("verify", "ablate")],
   note2="Automation moves the bottleneck from finding to checking.",
   foot="Every automated method inherits the metric it was given; a bad metric finds a confident wrong circuit."),
 "ch21": dict(cid="21", kind="flow", kicker="FOUR VERIFICATION TESTS", aria="Four ways to verify a circuit claim",
   steps=[("necessity", "remove it"), ("sufficiency", "keep only it"), ("interchange", "swap the variable"), ("prediction", "new inputs")],
   foot="The tests disagree. That disagreement is the most informative result in the chapter."),
 "ch24": dict(cid="24", kind="curve", kicker="THE JACOBIAN LENS", aria="Disposition read through the Jacobian",
   xlab="layer", ylab="disposition", points=[(0, .12), (.2, .22), (.4, .38), (.6, .55), (.8, .78), (1, .92)],
   marks=[("d-label-acc", 360, 96, "what the state would cause", "start")],
   side=[("LOGIT LENS", "what it currently says"), ("JACOBIAN", "what it is disposed to do")],
   foot="Disposition is the causal question; a lens that reads content answers a different one."),
 "ch25": dict(cid="25", kind="flow", kicker="VERBALISATION", aria="Patchscopes verbalisation pipeline",
   steps=[("activation", "hidden state"), ("patch", "into a prompt"), ("decode", "generate text"), ("score", "against behaviour")],
   note2="The scorer is the experiment. Without it, verbalisation is confabulation with good grammar.",
   foot="A description that predicts an intervention is evidence; a fluent one is not."),
 "ch27": dict(cid="27", kind="flow", kicker="COMPARE, FIND, PUSH", aria="Diffing, localisation and steering pipeline",
   steps=[("diff", "two models"), ("localise", "features that changed"), ("steer", "push the direction"), ("restore", "fine-tune back")],
   foot="The restoration step is the one that decides whether the intervention removed anything."),
 "ch28": dict(cid="28", kind="curve", kicker="MECHANISMS HAVE HISTORIES", aria="A circuit forming before the loss moves",
   xlab="training step", ylab="progress", points=[(0, .04), (.2, .12), (.4, .3), (.6, .58), (.8, .82), (1, .95)],
   marks=[("d-label-acc", 300, 84, "mechanism forms", "start"), ("d-label", 520, 120, "loss falls later", "start")],
   foot="The circuit is visible in the weights before it is visible in behaviour."),
 "ch29": dict(cid="29", kind="matrix", kicker="DATA ATTRIBUTION", aria="What data attribution can and cannot answer",
   cols=["ranking", "causal", "stable"],
   rows=[("influence functions", [2, 1, 1]), ("TracIn", [2, 0, 1]), ("TRAK", [2, 1, 0]), ("leave-one-out", [1, 2, 2])],
   foot="Attribution ranks examples; it does not tell you which example caused the capability."),
 "ch32": dict(cid="32", kind="flow", kicker="AUTOMATED INTERPRETABILITY", aria="Automated labelling pipeline and its validation",
   steps=[("mine", "top activations"), ("label", "an agent names it"), ("score", "held-out contexts"), ("validate", "ablate it")],
   note2="Agreement between two models is consistency, not truth.",
   foot="The causal check is the only one that separates a caption from an explanation."),
 "ch33": dict(cid="33", kind="matrix", kicker="CHOOSING AN ORIENTATION", aria="Decision matrix for choosing an interpretability orientation",
   cols=["cheap", "causal", "deployable"],
   rows=[("probing", [2, 0, 1]), ("dictionaries", [1, 1, 1]), ("circuits", [0, 2, 0]), ("steering", [2, 1, 2])],
   foot="Choose by the decision, not by the method's prestige. The matrix changes when the decision changes."),
 "ch34": dict(cid="34", kind="split", kicker="WHY INTERNALS", aria="Why internals add to behavioural evidence",
   sides=[("Behaviour", ["samples outputs", "cannot prove absence", "cheap at scale", "blind to intent"], "d-node"),
          ("Internals", ["reads the state", "can flag a gate", "expensive per prompt", "survives some hiding"], "d-node-acc")],
   foot="Internals are not a better benchmark; they answer a different question."),
 "ch35": dict(cid="35", kind="matrix", kicker="FOUR INTERVENTIONS", aria="Erasure, editing, steering and monitoring compared",
   cols=["reversible", "local", "tested"],
   rows=[("erasure", [0, 1, 1]), ("editing", [0, 1, 1]), ("steering", [2, 0, 2]), ("monitoring", [2, 2, 1])],
   foot="Reversibility is a feature for monitoring and a bug for erasure; the same property cuts both ways."),
 "ch36": dict(cid="36", kind="stack", kicker="WHEN THE INSTRUMENT LIES", aria="Risks introduced by interpretability itself",
   layers=[("false confidence", "a fluent description", .4), ("proxy error", "the map is not the model", .6), ("deployment risk", "a monitor that misses", .8), ("opportunity cost", "the eval not run", 1.0)],
   foot="The last layer is the one nobody budgets for: every interpretability hour is an evaluation hour not spent."),
 "ch44": dict(cid="44", kind="flow", kicker="THE CONTEXT INTERFACE", aria="Retrieval and memory as part of the mechanism",
   steps=[("query", "user turn"), ("retrieve", "similarity search"), ("inject", "into context"), ("read", "as if user text")],
   note2="Retrieved text and instructions are the same tokens; that is an architectural fact.",
   foot="The interface is where prompt injection lives, and it is invisible to weight-level analysis."),
 "ch47": dict(cid="47", kind="matrix", kicker="EVALUATION INFRASTRUCTURE", aria="What a serious evaluation infrastructure needs",
   cols=["exists", "partial", "missing"],
   rows=[("hidden ground truth", [0, 1, 2]), ("matched controls", [1, 2, 1]), ("replication rates", [0, 1, 2]), ("cost reporting", [0, 1, 2])],
   foot="The field's bottleneck is measurement, not methods. Four absences explain most of the disagreement."),
 "ch48": dict(cid="48", kind="timeline", kicker="TWELVE WEEKS", aria="A twelve-week plan for a first project",
   events=[("1–2", "reproduce\na circuit"), ("3–4", "write the\nfive lines"), ("5–8", "run the\nsmallest test"), ("9–10", "second seed\nor scale"), ("11–12", "write up,\nnegatives too")],
   foot="Front-load reproduction: most wasted time is an experiment run with an uncalibrated instrument."),
 "ch50": dict(cid="50", kind="flow", kicker="A CIRCUIT IN THE WILD", aria="The IOI circuit as a pipeline",
   steps=[("identify", "repeated names"), ("duplicate", "mark the second"), ("induct", "copy the next token"), ("move", "write the answer")],
   note2="Backup heads take over when the name movers are ablated.",
   foot="Necessity is relative to the model you ablate; sufficiency is relative to the model you keep."),
 "ch51": dict(cid="51", kind="curve", kicker="GROKKING", aria="Generalisation arriving after the loss plateaus",
   xlab="training step", ylab="accuracy", points=[(0, .98), (.2, .985), (.45, .99), (.6, .72), (.8, .96), (1, .995)],
   marks=[("d-label-acc", 300, 88, "circuit forms", "start"), ("d-label", 470, 120, "generalisation jumps", "start")],
   foot="The plateau is not inactivity; the generalising circuit is being built underneath it."),
 "ch52": dict(cid="52", kind="radial", kicker="REFUSAL IS A DIRECTION", aria="A behaviour gated by a single direction",
   spokes=[("harmful", .9), ("harmless", .2), ("refusal", 1.0), ("compliance", .3), ("steering", .7), ("monitoring", .6)],
   side=[("ABLATE", "compliance follows"), ("ADD", "refusal returns"), ("BOUND", "no safety guarantee")],
   foot="A gate is not a property: removing it shows what it did, not what the system would do under pressure."),
 "ch53": dict(cid="53", kind="matrix", kicker="BACKDOORS AND PROBES", aria="Detection of a planted trigger before and after safety training",
   cols=["behaviour", "probe", "after training"],
   rows=[("benign prompts", [2, 0, 2]), ("triggered prompts", [2, 2, 1]), ("safety-trained", [0, 2, 1]), ("adversarially tuned", [0, 0, 0])],
   foot="The probe survives the training that removes the behaviour, and fails the training that targets the probe."),
 "ch54": dict(cid="54", kind="bars", kicker="STEERING, AND WHAT IT DOES NOT SHOW", aria="Specificity of a steering vector across behaviours",
   rows=[("target behaviour", .88, "moves"), ("correlated behaviour", .46, "leaks"), ("unrelated task", .08, "flat"), ("fluency", .12, "slight")],
   foot="A steering vector is evidence of linear controllability, not of linear representation."),
 "ch57": dict(cid="57", kind="split", kicker="WHAT A FINE-TUNE CHANGES", aria="Crosscoder diff of a fine-tune",
   sides=[("Shared", ["most features survive", "the algorithm is intact", "geometry may rotate", "check alignment"], "d-node"),
          ("Model-specific", ["a compact new skill", "one trigger feature", "suppressed, not deleted", "validate by ablation"], "d-node-acc")],
   foot="A diff is a hypothesis. The ablation of each diff feature is the evidence."),
 "ch58": dict(cid="58", kind="curve", kicker="READING A TRACE", aria="Answer decodability across reasoning steps",
   xlab="reasoning step", ylab="probe accuracy", points=[(0, .2), (.25, .28), (.5, .42), (.75, .78), (1, .95)],
   marks=[("d-label-acc", 420, 92, "commitment", "start")],
   side=[("EARLY", "the trace rationalises"), ("LATE", "the trace derives")],
   foot="Early commitment is not deception; it is a benchmark's faithfulness rate."),
 "ch59": dict(cid="59", kind="bars", kicker="THE PARAPHRASE GAP", aria="Effect size on the template versus paraphrases",
   rows=[("necessity, template", .92, "the claim"), ("necessity, paraphrase", .74, "degrades"), ("sufficiency, template", .86, "the claim"), ("sufficiency, paraphrase", .41, "collapses")],
   foot="Report both. A single number averages two effects that fail differently."),
 "ch60": dict(cid="60", kind="curve", kicker="TWO LENSES", aria="Logit and tuned lens agreement by layer",
   xlab="layer", ylab="agreement", points=[(0, .18), (.2, .34), (.4, .52), (.6, .71), (.8, .88), (1, 1.0)],
   side=[("LOGIT", "assumes the basis"), ("TUNED", "learns the translation")],
   foot="A lens is a claim about what a state is for, disguised as a claim about what it says."),
 "ch62": dict(cid="62", kind="flow", kicker="TWO PATHS THROUGH A HEAD", aria="Value and query-key composition",
   steps=[("head A", "writes a direction"), ("value", "copied content"), ("query-key", "changes where B looks"), ("head B", "reads and writes")],
   note2="A value-only diagram draws half the graph.",
   foot="Routing edges and content edges fail differently under ablation, so label them."),
 "ch64": dict(cid="64", kind="flow", kicker="THE MLP AS A KEY-VALUE STORE", aria="Fact recall as a key-value lookup in an MLP",
   steps=[("subject", "residual state"), ("key", "matches W₁"), ("value", "promotes W₂"), ("object", "read by W_U")],
   note2="An edit changes one lookup; the fact still participates in many computations.",
   foot="Locality in the weights is not locality in the function."),
 "ch65": dict(cid="65", kind="bars", kicker="COPY SUPPRESSION", aria="A head that attends like induction and writes the opposite",
   rows=[("attention to repeat", .94, "like induction"), ("OV sign", .92, "sign-flipped"), ("effect on repetition", .78, "suppresses"), ("effect on fluency", .12, "small")],
   foot="Function is a property of the pattern and the OV matrix together, never of the pattern alone."),
 "ch66": dict(cid="66", kind="bars", kicker="BIAS, LOCATED", aria="Stereotype effect before and after ablating a direction",
   rows=[("stereotype gap", .82, "measured"), ("after ablation", .31, "reduced"), ("after fine-tune", .74, "restored"), ("fluency", .95, "preserved")],
   foot="Locating a bias is not adjudicating it; the value judgement is not an interpretability result."),
 "ch67": dict(cid="67", kind="flow", kicker="A VISION CIRCUIT", aria="Selection, copy and readout in a vision transformer",
   steps=[("patches", "image tokens"), ("select", "shape head"), ("copy", "colour head"), ("answer", "class logit")],
   note2="The same three stages as IOI, on a substrate that punishes every text assumption.",
   foot="The questions transfer; the vocabulary and some of the methods do not."),
 "ch68": dict(cid="68", kind="split", kicker="TWO ACCOUNTS, ONE BEHAVIOUR", aria="Head-level and feature-level explanations compared",
   sides=[("Heads", ["coarse and causal", "a module you can ablate", "routing and writing", "redundancy hides necessity"], "d-node"),
          ("Features", ["fine and semantic", "a concept you can threshold", "activation and readout", "absorption hides specificity"], "d-node-acc")],
   foot="A finer description does not refute a coarser one; the refutation is a behaviour the coarse account predicts wrongly."),
 "ch69": dict(cid="69", kind="matrix", kicker="A REPLICATION THAT FAILED", aria="What replicated and what did not across models",
   cols=["replicated", "near chance", "not tested"],
   rows=[("behavioural effect", [2, 0, 0]), ("head set", [0, 2, 0]), ("ablation size", [2, 0, 0]), ("paraphrase", [0, 0, 2])],
   foot="The effect replicated; the localisation did not. That is a scope finding, not a refutation."),
 "ch71": dict(cid="71", kind="flow", kicker="AGENTS THAT INTERPRET", aria="Automated interpretability with a language model in the loop",
   steps=[("mine", "contexts"), ("describe", "a label"), ("agree", "second model"), ("ablate", "causal check")],
   note2="Two models agreeing measures consistency, not truth.",
   foot="The pipeline scales throughput and imports every failure of the labeller."),
 "ch72": dict(cid="72", kind="matrix", kicker="A CLASSIFIER THAT IS NOT AN LM", aria="Which interpretability instruments transfer to other models",
   cols=["transfers", "adapts", "absent"],
   rows=[("saliency", [2, 1, 0]), ("feature importance", [2, 1, 0]), ("patching", [0, 1, 2]), ("dictionaries", [0, 1, 2])],
   foot="The questions transfer completely; the methods transfer least. That is the argument for the survey's framing."),
 "ch73": dict(cid="73", kind="stack", kicker="THE FIELD, SORTED BY EVIDENCE", aria="Claims sorted into established, demonstrated once and proposed",
   layers=[("established", "replicated, with controls", .38), ("demonstrated once", "real but unreplicated", .62), ("proposed", "promising, unestablished", .86), ("mythology", "cited, never tested", 1.0)],
   foot="Sort every claim you hold into one of these layers. Most disagreements are about which layer a result is in."),
 "ch16": dict(cid="16", kind="stack", kicker="BEYOND ONE LAYER", aria="Scopes of dictionary training",
   layers=[("per-layer SAE", "one residual stream", .3), ("transcoder", "one MLP sublayer", .52), ("crosscoder", "two models at once", .76), ("cross-layer", "many depths jointly", 1.0)],
   foot="Each widening buys a comparison and costs a reconstruction; the scope is the claim."),
 "ch20": dict(cid="20", kind="flow", kicker="REPLACEMENT MODELS", aria="Replacement model and attribution graph pipeline",
   steps=[("clean run", "the task"), ("corrupt run", "a control"), ("swap", "edges into place"), ("score", "metric restored")],
   note2="A replacement model is scored by the metric it replaced, not by its fidelity to the model.",
   foot="An attribution graph is the hypothesis; the replacement score is the test."),
 "ch30": dict(cid="30", kind="stack", kicker="INTERPRETABILITY BY DESIGN", aria="Design choices that make a model easier to interpret",
   layers=[("data", "documented, deduplicated", .32), ("architecture", "sparse, modular", .56), ("regulariser", "features, not units", .8), ("evaluation", "built in, not bolted on", 1.0)],
   foot="None of these layers is free, and the cost lands on capability or on the data pipeline."),
 "ch45": dict(cid="45", kind="flow", kicker="COMPARATIVE INTERPRETABILITY", aria="A crosscoder diff between base and fine-tuned model",
   steps=[("two models", "base + tuned"), ("shared", "features that persist"), ("specific", "the delta"), ("ablate", "does it matter?")],
   note2="Fine-tunes rotate as well as add; alignment must be checked before the diff is read.",
   foot="The diff proposes a feature; the ablation is what makes it a claim."),
 "ch46": dict(cid="46", kind="matrix", kicker="EDIT, UNLEARN, CONTROL", aria="Interventions compared by what they can guarantee",
   cols=["reversible", "local", "tested"],
   rows=[("erasure", [0, 1, 1]), ("unlearning", [0, 1, 2]), ("editing", [0, 1, 1]), ("control", [2, 2, 2])],
   foot="Only control is reversible and only control is tested by construction; erasure is neither."),
 "ch49": dict(cid="49", kind="bars", kicker="INDUCTION, END TO END", aria="Induction measured across four instruments",
   rows=[("task accuracy", 1.0, "the behaviour"), ("ablation drop", .96, "the circuit"), ("logit lens", .5, "mid-layer"), ("random-2 control", .49, "baseline")],
   foot="Four instruments agree on the behaviour and disagree on the mechanism; that gap is the case study."),
 "ch55": dict(cid="55", kind="curve", kicker="SUPERPOSITION IN A TOY MODEL", aria="Loss against sparsity at d equals two, n equals five",
   xlab="sparsity penalty", ylab="loss", points=[(0, .099), (.25, .06), (.5, .03), (.75, .012), (1, .004)],
   marks=[("d-label-acc", 330, 92, "smooth, no transition", "start")],
   foot="The measured loss falls smoothly: superposition degrades, it does not switch on at a threshold."),
 "ch56": dict(cid="56", kind="bars", kicker="DICTIONARIES AT SCALE", aria="Dictionary quality at scale on one model",
   rows=[("reconstruction R²", .97, "good"), ("L0 at 60 features", .27, "16 of 60"), ("dead features", .27, "16 of 60"), ("recovery", .35, "7–12 of 20")],
   foot="Reconstruction stays high while recovery stays low; the two numbers measure different things."),
 "ch70": dict(cid="70", kind="bars", kicker="A MONITOR, COSTED", aria="Monitor detection against false positives and cost",
   rows=[("detection", .82, "on the probe set"), ("false positives", .09, "on benign traffic"), ("cost per token", .18, "relative"), ("latency", .12, "added")],
   foot="A monitor is a classifier with a budget; the operating point is the safety decision."),
}
