# Kaggle pack — restoration, retrieval, evaluation

A small, honest harness for the experiment program. It implements the parts
that can be run without the licensed corpora and without a GPU:

- corpus normalization and deterministic splits by inscription
- a character n-gram restoration baseline with beam search
- a small character transformer restorer (GPU optional)
- a TF-IDF parallel-retrieval baseline with metadata evaluation
- bootstrap intervals, MRR, stratification, and a paired permutation test

It is **not** a reproduction of Ithaca or Aeneas. The teaching corpus is 42
formulaic inscriptions. It is enough to exercise the harness and see the shape
of the effects, not to estimate the papers' numbers.

## Local run

```bash
cd experiments/kaggle
python3 -m venv .venv && source .venv/bin/activate   # optional
pip install -r requirements.txt

python3 01_prepare_corpus.py --input data/teaching_corpus.json --out work

python3 02_ngram_restoration.py --work work --order 5 --gap 6 --trials 20
python3 02_ngram_restoration.py --work work --order 5 --gap 6 --trials 20 --unknown

python3 04_retrieval.py --input data/teaching_corpus.json --damage 0.4

python3 05_evaluate.py \
  --results work/ngram_results_known5.json \
  --baseline work/ngram_results_unknown5.json
```

The n-gram and retrieval scripts run on CPU in seconds. The neural script is
CPU-friendly at the default size but faster on a GPU:

```bash
python3 03_neural_restoration.py --work work --epochs 8
python3 03_neural_restoration.py --work work --smoke   # 2 epochs, 4 trials
```

## On Kaggle

1. Create a **dataset** containing this folder (or upload it as a Kaggle
   dataset and add it to a notebook). Do not upload the LED or I.PHI unless
   their licences permit redistribution; upload derived splits instead.
2. Create a notebook with a **T4 GPU** for `03_neural_restoration.py`; CPU is
   sufficient for the rest.
3. Copy the pack into `/kaggle/working` and run the commands above.
4. Download `work/*.json` as the notebook output. `05_evaluate.py` reads those
   files and writes a report with confidence intervals.

If you point `01_prepare_corpus.py` at the LED, use `--holdout-province` for the
generalization split in E3, and keep the split file with the results. A result
without its split is not reproducible.

## What each score means

- **Top-k**: the gold fill is among the k highest-scoring candidates. Top-1 is
  the model's single answer; Top-20 is the historian's shortlist.
- **MRR**: mean reciprocal rank of the gold fill within the top 20.
- **char@1 / char@5**: per-character accuracy of the model's top fill, with
  the gold prefix supplied (teacher forcing). It is a graded diagnostic for
  small corpora where exact-span Top-k is near zero; it is not a substitute
  for the paper's exact-gap metric.
- **length accuracy**: the top-ranked fill has the same character count as the
  gold. In unknown-length mode this is a separate skill from content accuracy.
- **formulaic**: the gold fill occurs somewhere in the training corpus. This is
  a crude proxy for memorization; E1 needs a better formula detector.
- **bootstrap CI**: 1,000 resamples over items, not over characters.
- **paired permutation**: sign-flip test on matched items. It answers whether
  system A beats system B on the same gaps, not whether either is good.

## Deliberate limitations

- The corpus is tiny and formulaic. Do not quote its scores as evidence about
  Latin epigraphy.
- The n-gram model is an in-sample scorer: it is trained on the same
  inscriptions used to build its counts (the held-out split is by inscription,
  so evaluation is still out of sample at the item level).
- The neural model is a teaching-scale encoder, not Ithaca. It has no
  provenance or dating heads and no retrieval.
- The retrieval baseline is TF-IDF, not an embedding model. It is the
  transparent baseline Aeneas's retrieval should beat.
- Unknown-length search is a beam over lengths with a heuristic prior, not a
  trained length predictor.

## Files

| File | Purpose |
|---|---|
| `common.py` | splits, n-gram LM, beam restoration, metrics, bootstrap |
| `01_prepare_corpus.py` | normalize and split a corpus |
| `02_ngram_restoration.py` | known/unknown-length restoration baseline |
| `03_neural_restoration.py` | tiny transformer restorer |
| `04_retrieval.py` | TF-IDF parallel retrieval + metadata evaluation |
| `05_evaluate.py` | intervals, strata, paired permutation test |
| `data/teaching_corpus.json` | 42 formulaic teaching inscriptions |

## Provenance

The teaching corpus is composed from standard epigraphic formulae for teaching.
It is not the LED, not I.PHI, and not suitable for historical claims. The
Ithaca and Aeneas figures quoted in the book and paper pages are the authors'
reported numbers, cited there, and are not reproduced by this pack.
