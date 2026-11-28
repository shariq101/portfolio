# Many as One

A first-principles book and interactive laboratory about swarms, selves, and
cooperative multi-agent reinforcement learning. It begins with a single agent in
a dark room and builds, chapter by chapter, to the paper **s³: Simple Scaling of
Swarms via Cooperative Multi-agent RL** (arXiv:2611.08615).

- **Read it:** open `index.html` in a browser. No server, account, build step, or
  network connection is required.
- **Print it:** `python3 make_pdf.py` produces `many-as-one.pdf`, an A5 edition in
  which every laboratory becomes a pencil-and-paper protocol.
- **Eighteen chapters, four parts, eighteen laboratories, five appendices** —
  about 42,000 words, with dialogues, derivations, failure taxonomies, a
  statistics desk, and a twelve-week instructor's companion.

## The shape of the book

| Part | Chapters | What it builds |
| --- | --- | --- |
| I · The One | 1–4 | policy, regret, private information, credit |
| II · The Many | 5–9 | signalling, common knowledge, combinatorial walls, roles |
| III · The Machine | 10–14 | policy gradients, shared policies, asynchrony, s³, the two tasks |
| IV · The Evidence | 15–18 | budgets, numbers, emergent protocols, limitations |

The appendices contain the derivations (A), a glossary (B), an annotated reading
list (C), the laboratory manual with 36 exercises and answers (D), and a
twelve-week instructor's companion (E).

## Build

The prose lives in `src/`; the laboratories are plain JavaScript modules in
`assets/labs/`. `build.py` concatenates the numbered sources and validates the
result before writing anything:

```sh
cd many-as-one
python3 build.py          # writes index.html and build.json
python3 build.py --check  # validate only
```

The build fails on duplicate ids, broken internal links, a promised laboratory
with no implementation, an implemented laboratory that is never used, fewer
than eighteen chapters, a chapter missing from the table of contents, or an
unresolved placeholder.

## Print

The PDF is rendered by ReportLab, which is already installed and needs no
system libraries or network. It reads the same `index.html` and sets an A5
edition with a cover, running heads, page numbers, a linked table of contents,
and the paper protocols in place of the interactive laboratories.

```sh
cd many-as-one
python3 build.py
python3 make_pdf.py       # writes many-as-one.pdf
```

The print stylesheet sets A5 pages, running chapter heads, page numbers, a
cover, and a table of contents with real page numbers via CSS
`target-counter`. Laboratories are hidden on screen-print and replaced by their
`.lab-print` protocols.

## Teaching

Appendix E is a twelve-week seminar plan: one or two chapters and their
laboratories per week, discussion questions, problem sets, assessment weights,
and a capstone rubric. It also includes a six-week compression, a three-hour
workshop plan, and a no-laptop route through Appendix D.

## Laboratory inventory

1. The Dark Room — tabular Q-learning
2. The Two-Armed World — bandits and regret
3. The Value of a Message — Bayesian signalling
4. The Credit Blender — credit assignment
5. The Two-Number Puzzle — pooling private information
6. The Wall — the joint-action explosion
7. The Signal Game — learned codes
8. The Island — common knowledge
9. The Ant's Trail — stigmergy
10. The Three-Armed Student — policy gradients
11. The Shared Prize — shared versus individual reward
12. The Async Orchestra — policy lag
13. The s³ Machine — one update, four stages
14. The Sorting Swarm — aggregation protocols
15. The Budget Matcher — swarm versus best-of-N at matched cost
16. The Replication Desk — ratio uncertainty
17. The Protocol Observatory — failure taxonomy
18. Build Your Own Swarm — a capstone toy search

## A note on evidence

Numbers attributed to the paper are the paper's own and are cited to its
sections and tables. Numbers produced by laboratories are simulations and are
labelled as such; where a simulation is calibrated to reported rates, the
calibration is stated. The book reports both absolute differences and ratios,
and it reports the paper's limitations — two tasks, small models, one training
run per condition, and comparisons that do not all survive correction.
