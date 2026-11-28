# Harness-Zero — a course on distilling agent harnesses into weights

A fourteen-week course built around *Harness-Zero: Harness Distillation via Agent-as-Harness*
(Ye, Lu, Dong, Su, Song — [arXiv:2609.24974](https://arxiv.org/abs/2609.24974v1), September 2026).

Six weeks of foundations, four weeks reading the paper paragraph by paragraph, four weeks on
what the field did next, plus a lab, a problem set, an interactive demo and a capstone.

No build step, no dependencies, no framework. It is plain HTML, one stylesheet and three
small scripts.

---

## Publish on GitHub Pages

### Option A — deploy from a branch (simplest)

1. Create a repository and push the **contents of this folder** as the repository root, so that
   `index.html` sits at the top level:

   ```bash
   git init
   git add .
   git commit -m "Harness-Zero course"
   git branch -M main
   git remote add origin https://github.com/<you>/<repo>.git
   git push -u origin main
   ```

2. On GitHub: **Settings → Pages → Build and deployment**.
   - Source: **Deploy from a branch**
   - Branch: **main**, folder: **/ (root)**
3. Wait for the green check, then open `https://<you>.github.io/<repo>/`.

Everything is relative-path linked, so it also works from a project subpath
(`https://<you>.github.io/repo/`) with no changes.

### Option B — GitHub Actions

This repository includes `.github/workflows/pages.yml`, which publishes the site on every push
to `main`. Enable it once under **Settings → Pages → Source: GitHub Actions**, then push.

### Local preview

```bash
python3 -m http.server 8907
# open http://localhost:8907/
```

Any static file server works. Opening `index.html` directly from disk also works in most
browsers, though `file://` blocks a few things, so a server is recommended.

---

## What is here

| Path | What it is |
|---|---|
| `index.html` | Landing page and course argument |
| `syllabus.html` | Fourteen weeks, readings, assessment, rubric |
| `w01`–`w06` | Part I — foundations, each with a worked trace, a knife-edge panel and a lab |
| `paper-framing.html` | Part II — abstract and introduction, paragraph by paragraph |
| `paper-method.html` | Part II — Eq. 2 and Eq. 3, the constraints, the review protocol |
| `paper-inference.html` | Part II — Table 1 cell by cell, plus the capability frontier |
| `paper-distill.html` | Part II — Tables 2–4, the recovery audit, the limitations |
| `w11`–`w14` | Part III — lineage, shortcomings, applying it to a new model, capstone |
| `demo.html` | Five interactive instruments built from the paper's tables |
| `labs.html`, `problems.html` | Fourteen labs; thirteen problem sets with released answers |
| `glossary.html`, `references.html` | Thirty-six terms; reading order with rationale |
| `assets/data.js` | Every reported number in one place; aggregates are computed, not typed |

## A note on numbers

Every experimental figure is transcribed from arXiv:2609.24974v1, and derived aggregates
(e.g. 82.3% mean-of-rates vs 80.4% pooled) are computed in `assets/data.js` so they can be
checked. Turn-level example text is a reconstruction of the behaviour patterns in Appendix G,
not the authors' logs, and is labelled as such in the UI. Statistics in the interactive
instruments replay the paper's aggregates; the raw trajectories are not public.

## Licence

Course text: CC BY 4.0. The paper it discusses belongs to its authors; quotations are short and
attributed. Code (CSS/JS): MIT.
