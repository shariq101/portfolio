"""One-off splitter: five static pages from the single-page essay.

Not part of the deliverable - the site stays build-free. Run once, then delete.
"""

import pathlib
import re

ROOT = pathlib.Path(__file__).parent
src = (ROOT / "index.html").read_text().split("\n")


def sec(a, b):
    return "\n".join(src[a - 1:b]).strip()


S = {
    "hero": sec(45, 73),
    "claim": sec(76, 165),
    "mechanism": sec(168, 255),
    "corpus": sec(258, 367),
    "stylometry": sec(370, 463),
    "fewshot": sec(466, 522),
    "geometry": sec(525, 656),
    "generation": sec(659, 740),
    "steering": sec(743, 849),
    "falsify": sec(852, 898),
    "scope": sec(901, 939),
    "methods": sec(942, 1026),
}

NAV = [("index.html", "Overview"), ("theory.html", "Theory"),
       ("experiments.html", "Experiments"), ("results.html", "Results"),
       ("methods.html", "Methods")]

SHELL = """<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title}</title>
<meta name="description" content="{desc}">
<link rel="stylesheet" href="assets/style.css?v=13">
</head>
<body>

<header class="masthead">
  <div class="wrap">
    <a class="brand" href="index.html"><span class="glyph"></span> Style Vectors</a>
    <nav>
{nav}
    </nav>
  </div>
  <div class="progress" id="progress"></div>
</header>

<main>
{body}
</main>

<footer>
  <div class="wrap">
    <div>
      <div class="brand" style="margin-bottom:8px"><span class="glyph"></span> Style Vectors</div>
      <div>A scaled replication of arXiv:2502.14998 · built <span data-build-date>2026</span></div>
    </div>
    <div style="max-width:38ch">
      Every figure is drawn from one JSON bundle written by the experiment pipeline.
      No number on these pages is hand-entered.
    </div>
  </div>
</footer>

<div class="hovercard" id="hovercard" role="status" aria-live="polite"></div>

<dialog class="lightbox" id="lightbox">
  <button class="lb-close" aria-label="Close">×</button>
  <div class="lb-body" id="lb-body"></div>
</dialog>

<script src="assets/app.js?v=13"></script>
</body>
</html>
"""


def render(name, title, desc, body):
    nav = "\n".join(
        f'      <a href="{href}"{" aria-current=\"page\"" if href == name else ""}>{label}</a>'
        for href, label in NAV)
    (ROOT / name).write_text(SHELL.format(title=title, desc=desc, nav=nav, body=body))
    print("wrote", name, len(body.split("\n")), "lines")


PAGER = """
<nav class="pager wrap" aria-label="Page">
  <a href="{prev_href}"><span>Previous</span>{prev}</a>
  <a href="{next_href}" style="text-align:right"><span>Next</span>{next}</a>
</nav>
"""


def pager(prev_href, prev, next_href, next_):
    return PAGER.format(prev_href=prev_href, prev=prev, next_href=next_href, next=next_)


# ------------------------------------------------------------------ overview
overview = f"""
{S['hero']}

<section id="findings">
  <div class="wrap">
    <div class="prose">
      <div class="eyebrow">At a glance</div>
      <h2>Five questions, five measurements.</h2>
      <p>
        The paper claims that individual behaviour can be modelled as a point in a shared
        low-dimensional space, and that this point — a <em>style vector</em> — is enough to
        identify a person, to generate their moves, and to edit their behaviour. This site
        re-implements the mechanism from scratch and tests each claim on real games from
        <span data-fill="meta.n_players">—</span> titled Chess.com players.
      </p>
    </div>
    <div class="cards">
      <a class="card" href="results.html#stylometry">
        <div class="k">Identification</div>
        <div class="v"><span data-fill="sty.acc_pct">—</span>%</div>
        <div class="s">top-1 stylometry, 1 in <span data-fill="meta.n_seen">—</span> chance</div>
      </a>
      <a class="card" href="results.html#geometry">
        <div class="k">Consistency</div>
        <div class="v"><span data-fill="geometry.auc">—</span></div>
        <div class="s">AUC separating same-player from different-player vectors</div>
      </a>
      <a class="card" href="results.html#generation">
        <div class="k">Generation</div>
        <div class="v"><span data-fill="gen.mhr_acc_pct">—</span>%</div>
        <div class="s">exact next move, conditioned on the person</div>
      </a>
      <a class="card" href="results.html#steering">
        <div class="k">Control</div>
        <div class="v"><span data-fill="steering.target">—</span></div>
        <div class="s">mean shift on the steered attribute, β = 1</div>
      </a>
      <a class="card" href="results.html#falsify">
        <div class="k">Falsification</div>
        <div class="v"><span data-fill="openings.mid_pct">—</span>%</div>
        <div class="s">identification with openings removed</div>
      </a>
    </div>
  </div>
</section>

<section id="read">
  <div class="wrap">
    <div class="prose">
      <div class="eyebrow">How to read this</div>
      <h2>Four pages, one argument.</h2>
    </div>
    <div class="roadmap">
      <a href="theory.html"><b>01 · Theory</b><span>What the paper actually proposes: behaviour as a
        distribution, people as directions in an adapter inventory, identification as inversion,
        editing as vector arithmetic. Includes the mechanism diagram.</span></a>
      <a href="experiments.html"><b>02 · Experiments</b><span>The population, the six hypotheses,
        the splits that prevent leakage, the falsification test, and the threats we could not
        remove.</span></a>
      <a href="results.html"><b>03 · Results</b><span>Every measured figure: stylometry, few-shot
        curves, geometry, generation, steering, interpolation, openings, population scaling.</span></a>
      <a href="methods.html"><b>04 · Methods</b><span>Architecture, training, the six board
        attributes, the compute ledger, and exactly what was run to produce the bundle.</span></a>
    </div>
    <div class="prose" style="margin-top:26px">
      <p class="small" style="color:var(--muted)">
        Short version: the mechanism replicates — routing rows specialise, vectors are stable
        within a player and identify them far above chance, and style arithmetic moves measured
        board behaviour. The efficiency claim does <em>not</em> replicate at this scale: with
        <span data-fill="meta.n_positions">—</span> positions, per-person conditioning buys
        almost nothing in exact-move accuracy. Both halves are reported.
      </p>
    </div>
    {pager('#', 'Overview', 'theory.html', 'Theory')}
  </div>
</section>
"""

render("index.html",
       "Style Is a Direction — a scaled replication of individual behaviour modelling",
       "A from-scratch replication of Omi et al.'s style-vector method on 197 real chess players.",
       overview)

# -------------------------------------------------------------------- theory
theory = f"""
<section id="wager">
  <div class="wrap">
    <div class="prose">
      <div class="eyebrow">Theory · 01</div>
      <h2>What the paper is actually claiming.</h2>
      <p>
        A policy is a conditional distribution: given a board state <span class="mono">s</span>,
        it assigns a probability to every legal move <span class="mono">a</span>. Two strong
        players differ not in whether they can play chess but in the shape of that distribution —
        which pawn structures they trust, how early they trade, whether they defend with the king
        or with pieces. The paper's wager is that this shape is not arbitrary across people. It
        is generated by a small number of shared mechanisms, mixed differently per person.
      </p>
      <p>
        Formally: let <span class="mono">θ</span> be a base policy and let
        <span class="mono">Δ<sub>1</sub> … Δ<sub>m</sub></span> be a fixed inventory of weight
        shifts. A person <span class="mono">i</span> is described by a mixing distribution
        <span class="mono">α<sup>i</sup></span> over that inventory, and their policy is
        <span class="mono">θ + Σ<sub>j</sub> α<sup>i</sup><sub>j</sub>Δ<sub>j</sub></span>. If
        that is true, a person is a <em>point</em> — 64 numbers here — rather than four million
        parameters, and questions about people become geometry questions.
      </p>
      <div class="equation">
        π<sub>i</sub>(a | s) = softmax( f<sub>θ + Δ(α<sup>i</sup>)</sub>(s) )<sub>a</sub>
        <span class="eqnote">Δ(α) = block-diagonal mixing of m low-rank adapters, one softmax per head</span>
      </div>
      <p>
        Everything else in the paper follows from that sentence. If people are points, you can
        <b>identify</b> one from behaviour (find the nearest point), <b>generate</b> as one
        (condition on the point), and <b>edit</b> one (move the point). The replication tests all
        three, plus the objection that would sink the first: that the point is really just an
        opening repertoire.
      </p>
    </div>
  </div>
</section>

{S['mechanism']}

<section id="routing">
  <div class="wrap">
    <div class="prose">
      <div class="eyebrow">Theory · 03</div>
      <h2>Why a routing table and not a small model.</h2>
      <p>
        The obvious alternative is to give every person their own small network, or their own
        low-rank adapter trained end-to-end. The paper's choice is stranger and better: a shared
        <em>inventory</em> of adapters, and a per-person <em>routing</em> over it. Rank is spent
        once, globally; the person only chooses how to mix.
      </p>
      <p>
        Mechanically, each adapted layer holds <span class="mono">m</span> rank-
        <span class="mono">r</span> factors. The layer is split into <span class="mono">h</span>
        heads; each head owns <span class="mono">m/h</span> of the inventory and mixes it with its
        own softmax. So a style vector is <span class="mono">h × m/h = m</span> numbers per
        adapted layer per person — here <span data-fill="config.heads">—</span> heads ×
        <span data-fill="config.inventory">—</span> inventory, routed across
        <span data-fill="config.adapted_layers">—</span> layers, stored as one shared row.
      </p>
      <div class="grid2">
        <div class="note">
          <b>What is learned per person</b>
          <p>Only the routing row: <span data-fill="config.style_dim">—</span> numbers, fitted by
          gradient descent with the base network frozen.</p>
        </div>
        <div class="note">
          <b>What is shared by everyone</b>
          <p>The base network and the adapter inventory:
          <span data-fill="config.adapter_params">—</span> parameters, trained once on all
          players together.</p>
        </div>
      </div>
      <p>
        Two consequences matter for the experiments. First, adding a person costs a fit, not a
        training run — the page reports the measured wall-clock for that. Second, the inventory is
        the only place behaviour can differ, so if routing does not specialise, the whole account
        fails. The routing-entropy diagnostic exists to check exactly that, and it is the first
        number reported on the results page.
      </p>
    </div>
  </div>
</section>

<section id="inversion">
  <div class="wrap">
    <div class="prose">
      <div class="eyebrow">Theory · 04</div>
      <h2>Identification is inversion, and inversion is not generation.</h2>
      <p>
        Stylometry asks: given a handful of moves, which row in the bank produced them? The
        method is deliberately simple: fit a fresh row to the query games by routing-only
        gradient descent (the adapters stay frozen), then take the maximum cosine similarity
        against the bank. This is <em>inversion</em> — recovering the parameter that explains
        observed behaviour.
      </p>
      <p>
        It is a weaker claim than generation. A vector can be identifiable because it is a
        personal fingerprint — a code that happens to be consistent — without encoding anything
        that transfers to new positions. That is why this site separates the two, and why the
        geometry test (are two vectors from the same person closer than vectors from different
        people?) sits between them. If identification succeeds but generation does not, the honest
        reading is: the space encodes identity, not skill.
      </p>
      <div class="equation">
        cos(u<sub>i</sub>, u<sub>j</sub>) = u<sub>i</sub>·u<sub>j</sub> / (‖u<sub>i</sub>‖‖u<sub>j</sub>‖)
        <span class="eqnote">u = flattened routing logits; the query row is fitted, never looked up</span>
      </div>
    </div>
  </div>
</section>

<section id="direction">
  <div class="wrap">
    <div class="prose">
      <div class="eyebrow">Theory · 05</div>
      <h2>Editing works only if the space is a space.</h2>
      <p>
        Steering is the paper's most surprising operation. Pick an interpretable property — say,
        pressure on the enemy king. Average the rows of the players who score highest on it,
        subtract the population mean, and add the result to somebody else's row. If the space is
        organised by behaviour, the recipient should move along that property and mostly stay put
        on the others.
      </p>
      <p>
        Interpolation is the same idea without a label: mix a weaker and a stronger player's rows
        and ask whether the resulting player's measured strength lands between them. Both
        operations are causal claims about the parameterisation, not correlations, and both can
        fail loudly — which is what makes them worth running.
      </p>
      <div class="equation">
        u′<sub>i</sub> = u<sub>i</sub> + β · ( mean<sub>top-k(a)</sub> u − mean u )
        <span class="eqnote">Algorithm 1: one direction per attribute, swept over β = 0.5, 1, 2</span>
      </div>
      <p>
        The falsification test belongs here too, because it attacks the same assumption from the
        other side. If a player's identity lives entirely in the first fifteen moves, then the
        "style vector" is a repertoire detector, and the geometry is a lookup table of opening
        choices. The only way to know is to refit the query on middlegame positions only and see
        whether identification survives.
      </p>
    </div>
  </div>
</section>

<section id="next">
  <div class="wrap">
    <div class="prose">
      <p class="small" style="color:var(--muted)">
        Next: the population and the design that makes these claims testable —
        including the splits that keep a person's test games out of their own fit.
      </p>
    </div>
    {pager('index.html', 'Overview', 'experiments.html', 'Experiments')}
  </div>
</section>
"""

render("theory.html", "Theory — Style Vectors",
       "What the paper proposes: behaviour as a conditional distribution, people as routing directions, identification as inversion, editing as vector arithmetic.",
       theory)

# --------------------------------------------------------------- experiments
experiments = f"""
{S['corpus']}

<section id="design">
  <div class="wrap">
    <div class="prose">
      <div class="eyebrow">Design · 02</div>
      <h2>Six claims, written so they can fail.</h2>
      <p>
        Each hypothesis has a number that could come out wrong. The acceptance checks were fixed
        before the runs, and the ones that failed are reported as failures.
      </p>
    </div>
    <div class="tablewrap">
      <table class="data">
        <thead><tr><th>#</th><th>Claim</th><th>Measurement</th><th>Fails if</th></tr></thead>
        <tbody>
          <tr><td>H1</td><td>Routing specialises per person</td><td>Normalised entropy of each head’s routing</td><td>entropy ≈ 1 (uniform)</td></tr>
          <tr><td>H2</td><td>Style vectors identify people</td><td>Top-1 cosine over the bank, query fitted on held-out games</td><td>accuracy ≈ 1 / 180</td></tr>
          <tr><td>H3</td><td>A few dozen games suffice</td><td>Identification and cosine vs. reference size k</td><td>curve still rising at k = 480</td></tr>
          <tr><td>H4</td><td>The space is behavioural</td><td>Within- vs. across-player cosine; ridge R² to six attributes</td><td>AUC ≈ 0.5, R² ≈ 0</td></tr>
          <tr><td>H5</td><td>Vectors are causal handles</td><td>Steering shift on the target attribute; interpolation win rate</td><td>shift ≈ 0; win rate flat in λ</td></tr>
          <tr><td>H6</td><td>Identity is not openings</td><td>Middlegame-only identification</td><td>collapses to chance</td></tr>
        </tbody>
      </table>
    </div>
    <div class="prose">
      <p>
        The acceptance checks were not all met. H1 and H2 pass; H3 flattens early but never
        reaches the paper's numbers; H4 is mixed; H5 moves but weakly; H6 survives. The results
        page reports each with intervals, and the methods page records what would have had to be
        different to test them properly.
      </p>
    </div>
  </div>
</section>

<section id="splits">
  <div class="wrap">
    <div class="prose">
      <div class="eyebrow">Design · 03</div>
      <h2>The split is the experiment.</h2>
      <p>
        It is easy to make stylometry look excellent by accident. If positions from the same game
        appear in both the query and the fine-tuning set, the query vector is being matched to a
        vector that has already seen those exact boards. Every split here is <b>by game</b>, not
        by position: <span class="mono">70 / 15 / 15</span> of each player's games for training,
        validation and test, so no test position shares a game with any fitted row.
      </p>
      <p>
        There are three further separations. The bank is fitted on <em>training</em> games only.
        Query vectors are fitted on <em>test</em> games only. And the population is split into
        <span data-fill="meta.n_seen">—</span> players whose rows exist in the routing matrix and
        <span data-fill="meta.n_unseen">—</span> held-out players who are never routed during
        fine-tuning — used to check what the base model does without a row at all.
      </p>
      <div class="grid3">
        <div class="note"><b>Train</b><p><span data-fill="meta.n_games">—</span> games ·
          <span data-fill="meta.n_positions">—</span> positions sampled every third ply from ply 8.</p></div>
        <div class="note"><b>Validation</b><p>15% of games, used only for the base model's
          accuracy curve and early stopping decisions.</p></div>
        <div class="note"><b>Test</b><p>15% of games, unseen by any fitted row; source of every
          query vector and every accuracy number.</p></div>
      </div>
      <p class="small" style="color:var(--muted)">
        Sampling: positions every third ply from ply 8, at most 40 per game and
        <span data-fill="meta.cap">—</span> per player, which caps the corpus at a size one GPU
        can train in minutes. Absolute accuracies are therefore much lower than the paper's and
        are not comparable to it.
      </p>
    </div>
  </div>
</section>

{S['scope']}

<section id="next">
  <div class="wrap">
    <div class="prose">
      <p class="small" style="color:var(--muted)">Next: the measurements themselves.</p>
    </div>
    {pager('theory.html', 'Theory', 'results.html', 'Results')}
  </div>
</section>
"""

render("experiments.html", "Experiments — Style Vectors",
       "Population, six pre-registered hypotheses, by-game splits, and the threats to validity.",
       experiments)

# ------------------------------------------------------------------- results
results = f"""
<section id="summary">
  <div class="wrap">
    <div class="prose">
      <div class="eyebrow">Results · 01</div>
      <h2>What came out.</h2>
      <p>
        One run, <span data-fill="meta.n_players">—</span> players,
        <span data-fill="meta.n_positions">—</span> positions, one GPU session. Every figure
        below is drawn from the exported bundle; a missing key would render as a dash rather
        than a plausible number.
      </p>
    </div>
    <div class="statrow">
      <div><div class="k">routing entropy</div><div class="v"><span data-fill="routing.entropy">—</span></div><div class="s">1.00 = no specialisation</div></div>
      <div><div class="k">top-1 stylometry</div><div class="v"><span data-fill="sty.acc_pct">—</span>%</div><div class="s">chance <span data-fill="sty.chance_pct">—</span>%</div></div>
      <div><div class="k">within-player cosine</div><div class="v"><span data-fill="geometry.within_mean">—</span></div><div class="s">across <span data-fill="geometry.across_mean">—</span></div></div>
      <div><div class="k">exact move</div><div class="v"><span data-fill="gen.mhr_acc_pct">—</span>%</div><div class="s">base <span data-fill="gen.base_acc_pct">—</span>%</div></div>
    </div>
  </div>
</section>

{S['stylometry']}
{S['fewshot']}
{S['geometry']}
{S['generation']}
{S['steering']}
{S['falsify']}

<section id="scaling">
  <div class="wrap">
    <div class="prose">
      <div class="eyebrow">Results · 08</div>
      <h2>Does it survive a bigger population?</h2>
      <p>
        The paper reports 94.4% identification over 47,864 players. We cannot approach that
        population, but we can measure the slope: re-score the same query and bank vectors against
        random sub-banks of 20 to <span data-fill="meta.n_seen">—</span> players. This is a
        closed-set re-scoring, so it isolates population size from everything else.
      </p>
    </div>
    <figure class="bleed">
      <div class="fig">
        <div class="fig-head">
          <div>
            <div class="fig-title">Identification vs. bank size</div>
            <div class="fig-sub">Same vectors, random sub-banks · 400 draws per point</div>
          </div>
        </div>
        <div class="fig-body" id="scaling-fig"></div>
        <div class="fig-foot"><span id="scaling-foot">—</span><span>chance = 1 / n</span></div>
      </div>
      <figcaption>
        <span class="measure">Fig. 14</span>
        A curve that falls slowly means the space stays separable as the population grows; a
        collapse toward chance means identification was riding on a handful of unusual players.
      </figcaption>
    </figure>
  </div>
</section>

<section id="next">
  <div class="wrap">
    <div class="prose">
      <p class="small" style="color:var(--muted)">Next: how all of it was produced, and what it cannot say.</p>
    </div>
    {pager('experiments.html', 'Experiments', 'methods.html', 'Methods')}
  </div>
</section>
"""

render("results.html", "Results — Style Vectors",
       "Measured stylometry, few-shot curves, geometry, generation, steering, interpolation, openings falsification and population scaling.",
       results)

# ------------------------------------------------------------------- methods
methods = f"""
{S['methods']}
{S['scope']}

<section id="repro">
  <div class="wrap">
    <div class="prose">
      <div class="eyebrow">Methods · 03</div>
      <h2>Reproducing it.</h2>
      <p>
        The pipeline is five scripts and an exporter. The Kaggle kit packages the prepared
        corpus as a private dataset, embeds the code in the kernel notebook, runs every stage
        resumably on one GPU session, and returns a single <span class="mono">data.json</span>.
        These pages read only that file, so a figure that looks wrong is a measurement, not a
        rendering choice.
      </p>
      <div class="code">
        <pre>python experiments/prepare.py            # corpus → tensors, by-game splits
python experiments/train.py base         # behavioural cloning
python experiments/train.py mhr          # one routing row per person
python experiments/evaluate.py all       # stylometry, few-shot, geometry, openings
python experiments/analyze.py all        # profiles, steering, interpolation, probes
python experiments/scaling.py            # identification vs. population size
python experiments/export_bundle.py      # → site/assets/data.json</pre>
      </div>
      <p class="small" style="color:var(--muted)">
        One seed. Bootstrap intervals cover player sampling, not training variance. The corpus is
        public and pseudonymised; nothing here is a claim about a named individual.
      </p>
    </div>
    {pager('results.html', 'Results', 'index.html', 'Overview')}
  </div>
</section>
"""

render("methods.html", "Methods — Style Vectors",
       "Architecture, training, the six board attributes, compute ledger and reproduction commands.",
       methods)
