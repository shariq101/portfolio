# Understanding AI from the Inside — annotated edition

A multi-page, static annotated edition of *Understanding AI from the Inside: The State of Mechanistic Interpretability for AI Safety* (Barez, Wu, Batra et al., arXiv:2611.08438v2, 9 Nov 2026).

The survey's paragraphs are quoted or closely paraphrased; the annotations, labs, case studies, limitations section and research programme are this edition's.

## Structure

```
book.py          spine: parts, chapters, labs, appendices (single source of truth)
figures.py       hand-drawn SVG plates (28), the chapter-to-figure map, the gallery index
plates.py        one spec-driven opening plate per chapter (52), eight layouts
build.py         renders every page from src/*.html + templates/index.html
src/             chapter, lab, appendix and section fragments
templates/       landing page
assets/          style.css, book.js, labs.js, generated search-index.js + metrics.json
interactive/     five interactive plates (attention, superposition, dictionary, circuit, lens)
experiments.py   the four measured experiments
results/         JSON output of those experiments
```

Every chapter opens with its own plate from `plates.py` — no two chapters share an opening figure — and carries a second, hand-drawn plate from `figures.py` where the argument turns. The gallery collects all 80 plates, and the landing page carries three (146 chapter placements in total). Plates are inline SVG, drawn from CSS custom properties, so they follow light and dark mode and need no image assets.

## Build

```bash
cd mi-inside
python3 build.py --stats
```

Output: `index.html`, `book/` (contents, part and chapter pages), `labs/`, `appendix/`, `atlas/`, `limits/`, `research/`, plus the search index and metrics.

## Experiments

```bash
python3 -m venv .venv && .venv/bin/pip install torch numpy scikit-learn
.venv/bin/python experiments.py            # all four, ~7 min on CPU
.venv/bin/python experiments.py induction  # one
```

Measured results (this edition):

| Experiment | Result |
|---|---|
| probe vs use | probe 0.997, task 0.705 → 0.709 after removing the direction |
| SAE | R² 1.00, L0 16.4 → 6.7, dead features 16 → 37 of 60, recovery 7–12 of 20 |
| induction | copy 1.0; top-2 heads ablated 0.999, top-4 0.489, random-2 1.0; logit lens 0.502 → 1.0 |
| superposition | d=2, n=5; loss 0.099 → 0.004; no sharp transition at this ratio |

Literature numbers (transcoder fidelity, sleeper-agent AUROC, Gemma Scope counts) are attributed in the text and were not re-run.

## Notes

- Page counts are word counts divided by 300 (this layout's print density), not pagination.
- Figures are generated, not exported: edit `figures.py`, rebuild, and both the chapter plates and the gallery update.
- No frameworks, no analytics, no runtime network requests.
