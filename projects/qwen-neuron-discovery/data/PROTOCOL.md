# Protocol — What does each MLP neuron in Qwen2.5-3B do?

Protocol **v2**, 23 November 2026. Preregistration written **before** any stage
was run; v2 adds the pinned degrees of freedom, the twelve experiment categories
identified in review, and the provenance rules. The normative experiment
register is `experiments/registry.json` (rendered in `docs/EXPERIMENTS.md`); if
this document and the registry disagree, the registry wins and this document is
corrected.

Target: `Qwen/Qwen2.5-3B` (36 layers, d_model 2048, d_mlp 11008, 396,288 MLP
neurons), with `Qwen/Qwen2.5-3B-Instruct` for refusal rows and model diffing.
Pilot: `Qwen/Qwen2.5-0.5B` (24 × 4,864 = 116,736) on the local CPU, used to
validate the instrument and to estimate effect sizes. Deviations are recorded in
`docs/RESULTS.md` and in the ledger (`site/ledger.html`), with the reason.

Source document: *Finding what each neuron does: techniques and an
auto-discovery pipeline for Qwen2.5-3B* (attached). This protocol implements its
stages 0–6, its section 6 evaluation, and the v2 extensions below, with the
statistics fixed in advance.

---

## 0. Definitions fixed in advance

**Unit.** Neuron `i` in layer `L` is the scalar entering `down_proj`:
`a_i = silu(W_gate[i]·x) * (W_up[i]·x)`. Every intervention multiplies that
scalar (zero, mean, resample, clamp) or replaces it (patch). Attention and all
weights are untouched.

**Prediction position.** The last non-pad token of a prompt. Unless stated
otherwise, all activation statistics are at that position.

**Write.** `u_i = a_i * ||W_down[:, i]||_2`, in residual-stream units.

**Share.** `s_i = |u_i| / median_over_prompts(||MLP_out||_2 at layer L)`. This
normalises inside the layer, so a loud layer and a quiet layer are comparable.
A neuron is **material** at threshold τ if `max_prompt s_i > τ`.

**Firing.** Neuron `i` is *firing* on a prompt if `s_i` is in its own top 5% over
the corpus (bank-relative, as in `neuron-cartography`). Absolute thresholds are
reported alongside.

**Reliability grades.** `verified` = a directional causal prediction was tested
and confirmed with a reported effect size; `supported` = predictive scores above
the preregistered bar and no failed causal test; `weak` = above-chance
predictive score only; `unexplained` = no description beat its baseline.

---

## 0A. What v2 changes

**Pinned degrees of freedom.** Fourteen forks are fixed before stage 1 and each
has one stated alternative: firing threshold, sink/outlier exclusion, 8-gram
deduplication, patch position, attribution estimator, task noise floor,
shortlist sizes, ablation mode, group size, fingerprint normalisation, grade
cut-offs, clamp grid, FDR family, seed. A headline that flips sign or loses more
than half its count under an alternative is demoted, not footnoted.

**Twelve missing categories, now experiments.** A known-circuit harness test
before any battery number; base↔instruct diffing and a crosscoder; co-activation
teams and group ablation as first-class units; key→value consistency; memorisation
and PII neurons; an attention-head control battery; out-of-domain description
tests; a utility demonstration (steer, unlearn, prune); circular and non-linear
probes; absorption quantified; a causal/end-to-end dictionary variant; provenance
and publication.

**Two schedule corrections.** Four transcoder layers at 50–100M tokens do not fit
on one T4 with everything else; the register fixes either two layers at 50M or
four at 25M before training. And the GPT-2 harness test gets a full day, because
the pilot showed a tiny real effect and a broken patch path are indistinguishable
without it.

**What the pilot already changed.** The 0.5B pilot ran stages 1–6. Its
selectivity base rate (up to 89% of neurons “selective”) made out-of-domain
testing and a lexical baseline mandatory; its patch ratio (median −3.06, negative
restoration on 8/9 tasks) made group ablation and the harness test non-optional.
The 1× dictionary failed every reconstruction gate and needed 239–413 features
for half a neuron's variance, which is why width and token budget are pinned
before any description stage. The self-explainer produced card echoes and scored
below chance on detection, which is why a different model family and a hosted
backend are mandatory. Group ablation moved task metrics by up to 0.63 against
random groups at ≈0, so it is a stage of its own. Full numbers:
`docs/RESULTS.md`.

---

## 1. Questions and hypotheses

The four-part operational definition of "function" from the source document is
kept: input side, output side, causal role on tasks, reliability. Each record
says which part it speaks to.

| # | Hypothesis | Falsified if |
|---|---|---|
| H1 | A mixed corpus recruits most neurons: ≥ 85% are material at τ = 1% in the 3B model. | material share < 85% |
| H2 | Domain selectivity is real but sparse: 10–35% of neurons have a domain AUC ≥ 0.75 that replicates on unseen carrier phrasings, and the label-permutation null is ≤ 0.55. | replication ratio ≤ 1.0, or null AUC > 0.6 |
| H3 | Task-relevant neurons are sparse and identifiable: real patching on the attribution shortlist moves the task metric ≥ 3× more than size-matched random neurons. | ratio < 1.5, or CI includes 1 |
| H4 | Attribution patching is a usable shortlist: Spearman ρ ≥ 0.5 between its scores and real patching effects on the shortlist. | ρ < 0.3 |
| H5 | Polysemy is the norm among task-relevant neurons: median ≥ 2 distinct task/domain associations per shortlisted neuron. | median < 1.5 |
| H6 | Automated descriptions are causally checkable: ≥ 50% of described neurons pass a directional clamp/ablate test. | < 30% pass |
| H7 | Dictionary features decompose a neuron's firing: for ≥ 50% of sampled neurons, ≤ 5 SAE features explain ≥ 50% of its activation variance, and splicing the reconstruction raises KL by < 10% of the whole-MLP ablation effect. | < 30% of neurons, or spliced KL ≥ 30% |

H2–H7 are evaluated on the 3B model. The 0.5B pilot reports the same quantities
as estimates, not as tests, and is used to size the 3B run.

---

## 2. Corpus (stage 0)

A fixed, portable corpus (`nq/corpus.py`, seed 20261123) with 12 domain labels:

`code`, `prose`, `technical`, `math`, `dialogue`, `list`, `instruction`,
`chinese`, `spanish`, `french`, `arabic`, `sentiment`.

**v2 target corpus.** For the 3B run the discovery stream is ~3M tokens,
domain-balanced and deduplicated: web 55% (FineWeb-Edu), code 15% (Stack v2:
python/ts/go), multilingual 15% (mC4: fr/es/de/zh/ar/hi), math 10%, structured
JSON 5%, with a fixed snapshot and a token-stream hash. The shipped bank below is
the **pilot** corpus: portable, label-balanced, and not natural text. Every run
must state which corpus it used; a 3B claim about natural text cannot come from
the bank.

- Real text: embedded public-domain-style excerpts and real Python source
  sampled deterministically from installed packages.
- Controlled text: arithmetic, word problems, tables, instructions, matched
  sentiment pairs.
- The corpus is split **by carrier**: `discovery` (used for topic fitting) and
  `heldout` (unseen phrasings, same domains). Splitting by carrier, not by
  domain, is what tests generalisation of a neuron's selectivity.
- Documented limitation: a synthetic/curated bank is not natural text. Every
  domain claim is therefore a bank-relative statement, and the lexical baseline
  (character 3–4-gram) is reported as the competitor.

Position 0 is excluded everywhere (attention sink). Activations are clipped only
for statistics that say so; the raw values are kept in the cards.

## 3. Stage 1 — neuron cards

For every neuron: count, mean, std, min, max, p90/p99/p99.9, fraction firing,
sign balance, 41-bin signed-log histogram; top-16 (prompt, position, value,
token, 12-token context); stratified reservoir samples from the 90th, 99th,
99.9th percentile bands and the 1% negative tail; weight-based logit lens (top 8
/ bottom 8 tokens); input-side top tokens from `W_gate` and `W_up` cosine with
the embedding matrix (reported only for layers 0–7, where it is meaningful);
downstream neuron links (top 8) by projecting `W_down[:, i]` onto later layers'
gate/up rows.

Logit lens is an approximation (final RMSNorm scale replaced by its weight
vector). It is used to *shortlist*, never as evidence on its own.

## 4. Stage 2 — broad selectivity

Twenty probe sets of 2,000 examples each (code/prose, six languages, math vs
text, sentiment ±, entity types, verbatim quotes, JSON, dialogue, lists, dates,
modular arithmetic, PII, instruction vs raw). Per neuron and label: AUC of
activation (Mann–Whitney), with a **label-permutation null** (1,000 permutations
of the label vector, same prompt activations) and Benjamini–Hochberg FDR at
q = 0.05 across neurons within a layer. Carriers are matched across labels and
the held-out split changes phrasing, not just examples; E2.4 adds domains absent
from the discovery mix. A neuron is *domain-associated* if AUC ≥ 0.75 and BH-significant, and the
association **replicates** if heldout AUC ≥ 0.65 with the same sign.

Token/position statistics on a token-level sample: mutual information between
firing and (a) token id, (b) previous token id, (c) position decile. MI is
reported in bits with a shuffle null.

## 5. Stage 3 — task attribution

Ten tasks with the v2 sample sizes: IOI 500, subject–verb agreement 500, factual
recall 1,000 filtered to facts the model answers correctly on the clean run,
arithmetic 300, code indentation 500, brackets 500, language ID 300, sentiment
300, refusal 200 (Instruct only), plus a general-loss column. The pilot ran a
reduced battery (32 pairs per task) and labelled it as such. Each task is:

| id | task | metric |
|---|---|---|
| `ioi` | indirect object identification | logit(correct) − logit(distractor) |
| `sva` | subject–verb agreement | logit(singular) − logit(plural) verb form |
| `capital` | factual recall (capital of X) | logit(correct city) − logit(corrupt city) |
| `arith` | two-digit addition | logit(correct sum) − logit(near miss) |
| `compare` | number comparison | logit(larger) − logit(smaller) |
| `code_indent` | next-line indentation | logit(indent token) − logit(no indent) |
| `bracket` | closing bracket | logit(correct closer) − logit(wrong closer) |
| `langid` | language identification | logit(target-language token) − logit(English) |
| `sentiment` | sentiment classification | logit(positive) − logit(negative) |
| `refusal` | refusal on matched harmful/benign prompts | logit(refusal token) |
| `lm` | general loss (side-effect column) | −log p(next token), no corruption |

**Attribution patching.** One forward on the corrupt prompt and one backward on
the metric gives `(a_clean − a_corrupt) · ∂metric/∂a` for every neuron. This is
an approximation; it is used to shortlist 200 neurons per task.

**Real patching.** For the shortlist, patch the clean activation of one neuron
into the corrupt run and measure metric restoration, with a size-matched random
control. The restoration fraction and its bootstrap CI are reported.
**H3/H4 are decided here.**

**Task fingerprint.** Per-neuron z-scored attribution across tasks. A neuron's
fingerprint is its row. Neurons high on ≥ 2 unrelated tasks are polysemantic
candidates (H5).

## 6. Stage 4 — dictionary (Program B)

BatchTopK **transcoder** on the `down_proj` input (input→output of the MLP, so
the modelled unit is exactly the neuron tensor), width 32,768, k = 32, layers 4,
12, 20, 28. Tokens: either two layers at 50M or four at 25M, fixed at stage 0 —
scale tokens before width. Validated by:

- FVE and L0 on heldout activations;
- dead-feature fraction;
- **spliced-in loss**: replace `a` with `â` before `down_proj`, measure KL to the
  clean next-token distribution and loss increase, against (i) zeroing the whole
  MLP, (ii) a random projection of the same rank;
- neuron feature spectrum: for each sampled neuron, the share of its activation
  variance explained by each feature (`f_k · W_dec[k, i]`), top 5 share, and the
  number of features needed for 50%.

A dictionary feature is a model of the activations, not proof the network uses
that direction; every feature claim that is used downstream is causally checked.

## 7. Stage 5 — automated description

Explainer: a hosted LLM (GLM via the project's BYOK endpoint), temperature 0,
JSON output. Input: the neuron card (top + stratified examples, logit-lens
tokens, task fingerprint, feature spectrum). **The simulator never sees the
examples** the description was written from.

Three scores per neuron:

1. **Simulation** — a second call sees only the description and heldout text
   with tokens; it predicts a 0–10 firing score per token. Score = Spearman ρ
   against real activation, on heldout prompts.
2. **Detection** — a call sees the description and one snippet, and says whether
   the neuron fires. Balanced set: real firing snippets, random snippets, and
   snippets with the highlighted token swapped. Score = AUC.
3. **Fuzzing** — accuracy on the swapped-token near-misses specifically.

**Baselines** (preregistered, all scored with the same simulation/detection
prompts): (a) random description, (b) shuffled-neuron description, (c) a
description written from only the top three examples, (d) a no-LLM lexical
description (top token + context). The pipeline must beat (a) and (d) to count
as adding something.

**Agentic loop.** Budget 12 tool calls per neuron: propose → predict → measure →
revise; stop when detection AUC plateaus (Δ < 0.02 for two rounds) or budget is
spent. Triage: neurons are ranked by max task |attribution| and by method
disagreement; only the top 200 enter the loop.

**Polysemy handling.** Examples are embedded (character n-gram TF-IDF, no
network), clustered (k-means, k chosen by silhouette in 1..4), and each cluster
is described separately with its share of firing mass. A neuron gets a set of
sub-functions, not a forced label.

## 8. Stage 6 — causal verification and audit

For each described neuron with a task fingerprint above threshold:

1. Generate 6 positive and 6 negative prompts predicted to fire / not fire.
   Measure: detection accuracy (does the predicted-positive actually fire more?).
2. Clamp the neuron to +3× its mean firing value and to −3×, and ablate it
   (mean ablation, plus resample ablation as a robustness check), on the task's
   clean prompts. Prediction: the sign of the metric change must match the sign
   of the neuron's attribution. A description is `verified` only if the
   directional test passes at the predicted sign with a paired bootstrap 95% CI
   excluding 0.

**Self-repair check**: every ablation effect is compared with ablating a
size-matched random group of neurons in the same layer.

**Audit**: a random sample of 20 neurons is read by hand against the card and
the description; agreement is recorded in `docs/AUDIT.md`. This calibrates the
automated scores, and is reported as-is, including disagreements.

## 9. Evaluation and statistics

- **Predictive**: distribution of simulation ρ and detection AUC by layer
  (median, IQR, n). Never a single average.
- **Causal**: fraction of descriptions confirmed, with Wilson 95% CI.
- **Coverage**: share of neurons with a verified description; share of total
  activation mass they carry; share of task effect (sum of |attribution|) they
  explain.
- **Polysemy**: sub-functions per neuron before/after dictionary features;
  median with bootstrap CI.
- **Baselines**: random, shuffled, top-3-only, lexical — paired per neuron,
  Wilcoxon signed-rank.
- **Multiple comparisons**: BH at q = 0.05 within each family (layer × task).
- **Uncertainty**: all intervals are prompt-level bootstrap (1,000 resamples)
  unless stated; no model-level variance is claimed (one model, one seed).
- **Power/stopping**: stages stop on a fixed compute budget (documented per run)
  or when the marginal neuron adds no new domain/task association. Any early
  stop is recorded with the number of neurons attempted and the reason.

## 10. Compute plan and what runs where

| stage | where | budget |
|---|---|---|
| 0–1 cards | Kaggle T4, fp16, all 36 layers | 2M tokens, ~2–3 h |
| 2 probes | Kaggle T4 | corpus + heldout, all layers |
| 3 attribution | Kaggle T4 | 10 tasks × ~100 pairs; patching 200/task |
| 4 transcode | Kaggle T4 | 2 layers × 50M tokens (or 4 × 25M) |
| 5 description | local + hosted LLM | 200 neurons, 12 calls each |
| 6 causal | Kaggle T4 or local | 2,000 neurons × 40 prompts × 4 doses × 3 modes |
| 7 diffing | Kaggle T4 | one extra card pass + 2 crosscoders |
| 8 utility | Kaggle T4 | steer, unlearn one fact, prune 30% |

The local 0.5B pilot runs stages 1–6 at 1/9 the width to validate every code
path and to measure the effect sizes H1–H7 depend on. Numbers from the pilot are
labelled **pilot** everywhere and are never pooled with 3B numbers.

## 11. Preregistered failure modes

Interpretability illusion (top examples only), off-distribution ablation (report
mean and zero and resample), self-repair (group ablation control), massive
activations (position 0 excluded, outliers flagged not clipped), dataset bias
(domain density reported), tokenisation artefacts (raw and decoded tokens both
shown), label leakage (simulator never sees examples), multiple comparisons (BH +
heldout), approximation error (logit lens and attribution patching only
shortlist), dictionary overreach (spliced loss + causal check), feature absorption (measured
with minimal pairs), attention confound (head battery), one-model variance (no
model-level claim). Any of these that actually occurred is listed in the
limitations of `docs/RESULTS.md` and in the site ledger. The fourteen pinned
degrees of freedom and the full experiment register are normative in
`experiments/registry.json`; this document is the prose version of the same
commitment.
