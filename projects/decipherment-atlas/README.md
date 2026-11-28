# The Decipherment Atlas

A first-principles survey, laboratory, and research program for reading
languages and scripts that no one can read — from a ninth-century frequency
table to Aeneas's retrieval of parallels across 176,000 Latin inscriptions.

The project has four parts, designed to be used together:

1. **The Atlas** — 32 techniques across six eras. Every entry records what the
   method assumes, the failure it removed, and the residual it left behind.
2. **The Book** — 11 chapters that build the methods in order, starting from
   what it means for a text to be unreadable and ending at the isolate
   frontier. Each chapter pairs with a lab.
3. **The Laboratory** — 10 browser labs that implement the actual algorithms:
   entropy, substitution hill-climbing, Kasiski, alignment, segmentation,
   attention, restoration, retrieval, in-context decipherment, and anchored
   lexicon induction with a self-learning loop, a five-corpus sweep, three
   source families with skew-only, oracle-lemma, and raw-surface controls, and
   token noise.
4. **The Experiment Program** — 6 pre-registered protocols for testing the
   claims of Ithaca (2022) and Aeneas (2025), plus a runnable Kaggle harness.

## Read it

```bash
cd decipherment-atlas
python3 -m http.server 8792
# open http://127.0.0.1:8792/
```

No build step, no dependencies, no API keys. The labs are ES modules and run
offline. A static server is needed because the modules import one another;
`file://` will not work.

Start at `index.html`, or go directly to:

- `atlas.html` — the survey ledger
- `book/01-the-problem.html` — the argument
- `labs/lab-01-redundancy.html` — the first measurement
- `papers/aeneas.html` — the paper deep dive
- `experiments/PROTOCOL.html` — the six protocols

## The argument in one paragraph

Decipherment is not one problem but a stack: script, language, and meaning can
each be unknown, and the resources that resolve one do not necessarily resolve
the others. Every historical technique is best read as a response to a specific
failure of its predecessor — frequency analysis removed the crib, the index of
coincidence removed periodicity, Bayesian search removed hand-built keys,
attention removed the fixed-length bottleneck, unsupervised NMT removed the
parallel corpus, and Aeneas removed the manual search for parallels. Each
removal created a new residual. The residuals are the field's actual research
program, and the isolates — Voynich, Indus, Linear A, Rongorongo — are where
they all remain open.

## What is implemented, and what is designed

| Part | Status |
|---|---|
| Atlas (32 entries) | Written and interactive |
| Book (11 chapters) | Written |
| Labs (10) | Implemented and runnable |
| Ithaca / Aeneas deep dives | Written from the published papers |
| Experiment protocols (6) | Designed in detail |
| Kaggle harness | Runnable: n-gram restoration, tiny transformer, retrieval, evaluation |
| Human study (E5) | Protocol only; requires ethics approval and participants |
| Full LED / I.PHI experiments | Not run; the corpora are licensed and large |

## The labs

| Lab | What it demonstrates |
|---|---|
| 1 | Entropy, redundancy, the 26! key budget, and model mismatch |
| 2 | Hill-climbing a substitution key; the short-text cliff |
| 3 | Vigenère period detection and column-wise frequency analysis |
| 4 | Syllabic alignment and Ventris-style constraint propagation |
| 5 | Word discovery in scriptio continua with unigram EM |
| 6 | IBM Model 1 vs attention; temperature and head specialization |
| 7 | Beam-search restoration; unknown length; retrieval augmentation |
| 8 | TF-IDF/PPMI retrieval of parallels; provenance evaluation |
| 9 | In-context decipherment: crib induction, pattern transfer, coverage, and an LM prior |
| 10 | Anchored lexicon induction: comparable monolingual corpora, shared anchors, self-learning, replicate sweep, three source families, skew/oracle/raw controls, token noise, and identifiability |

Every number is computed in the browser from a teaching corpus of a few
thousand characters. The labs are pedagogical, not research-grade.

## The Kaggle harness

```bash
cd experiments/kaggle
pip install -r requirements.txt
python3 01_prepare_corpus.py --input data/teaching_corpus.json --out work
python3 02_ngram_restoration.py --work work --order 5 --gap 6 --trials 20
python3 05_evaluate.py --results work/ngram_results_known5.json
```

See `experiments/kaggle/README.md` for the GPU restorer, the retrieval
baseline, and the Kaggle workflow.

## Data provenance and scope

The inscription corpus used by the labs and the harness is **composed from
standard epigraphic formulae for teaching**. It is not the Latin Epigraphic
Dataset (LED), not I.PHI, and not suitable for historical claims. The reported
figures for Ithaca and Aeneas are the authors' published numbers and are cited
on the paper pages; this project does not reproduce them.

No claim of a new decipherment is made anywhere in this project. The point is
to understand how one would know.

## Structure

```
decipherment-atlas/
├── index.html               home
├── atlas.html               32-technique ledger
├── book.html                book contents
├── book/                    11 chapters
├── labs/                    10 runnable labs
├── papers/                  Ithaca and Aeneas deep dives
├── experiments/
│   ├── PROTOCOL.html        six protocols
│   └── kaggle/              runnable harness + teaching corpus
├── assets/
│   ├── css/site.css
│   └── js/                  site behaviour, corpora, lab algorithms
└── README.md
```

## Licence and attribution

Text and code by the project author. Ithaca: Assael et al., *Nature* 603
(2022). Aeneas: Assael et al., *Nature* 645 (2025). The teaching corpus is
original and released with the project.
