# Experiments — the register

Generated from `experiments/*.json` by `experiments/build.py`. Do not edit by hand; edit the registry and rebuild.

**Program.** Neuron Function Atlas · target `Qwen/Qwen2.5-3B` (36 layers, 11,008 neurons/layer, 396,288 neurons) · pair `Qwen/Qwen2.5-3B-Instruct (refusal rows and model diffing only)` · pilot `Qwen/Qwen2.5-0.5B on CPU` · protocol v2, preregistered.

Each entry states the question, the design, the sample size, the metric, the preregistered decision rule, the degrees of freedom it touches, and the artifact it must leave behind. `status` is one of designed / pilot / running / done.

## Degrees of freedom, pinned

| id | degree of freedom | pinned value | sensitivity check |
|---|---|---|---|
| fire | Firing threshold | Per-neuron p99 of the 2M-token calibration pass, signed. | p90 and p99.9 reported alongside every firing-derived score. |
| sink | Sink and outlier exclusion | Drop the first 4 tokens of every document, not only position 0. Flag tokens whose activation exceeds 10x the neuron's p99.9; never clip. | Report the count of flagged tokens per layer; a run with more than 1% flagged is re-examined. |
| dedup | Example de-duplication | 8-gram hash, keep first occurrence, at most 3 examples per source document. | Report the pre-dedup top-20 next to the deduped card in the audit sample. |
| pos | Patching position | The token with the maximum |d metric / d activation| from the gradient probe pass. Recorded per task before patching. | Final token, and the task-anchor token, reported as a sensitivity column. |
| attr | Attribution estimator | Average of the at-clean and at-corrupted attribution-patching estimates. | Each variant reported separately on the shortlist. |
| noise | Task noise floor | Permuted-activation control: 100 permutations of the pair labels per task and layer; the 95th percentile is the floor. | Size-matched random-neuron patching as a second floor. |
| shortlist | Shortlist sizes | Attribution shortlist 200 per task; confirmatory real patching on the top 150; group ablations on the top 30. | Power analysis in the ledger fixes these before the run; they do not move afterwards. |
| ablate | Ablation mode | Mean ablation is primary; zero and resample are robustness checks. | Each mode reported; no mode is silently dropped. |
| group | Group ablation | 2-way and 5-way mean ablation over the top 30 per task, with size-matched random groups. | Co-activation teams from E1.6 are ablated as found groups. |
| norm | Fingerprint normalization | Per-task z-score across neurons, then L2 per neuron row. | Raw attribution and rank-normalized rows in the sensitivity table. |
| grades | Grade cut-offs | verified: detection AUC >= 0.85 AND simulation rho >= 0.5 AND causal sign confirmed on >= 2 independent tests. supported: AUC >= 0.7 AND one causal confirmation. weak: above chance but below both. unexplained: the rest. | A looser grid (+/- 0.05) reported as a sensitivity column. |
| clamp | Clamp grid | p90 / p99 / p99.9 / 1.5x p99.9 on 20 generated positives and 20 matched negatives. | Single clamp at p99.9 reported as the naive comparison. |
| fdr | Multiple comparisons | Benjamini-Hochberg at q = 0.05 within each layer x label family; the family is stated with every count. | Bonferroni reported as a conservative column. |
| seed | Seed | 20261123 for corpus, splits, permutations and reservoir sampling. | A second seed for the smoke test only; not for the main run. |

## S0 · Frame

*Question.* Is the instrument, the corpus and every hidden degree of freedom fixed before any neuron is looked at?

*Gate.* Smoke test recovers a known circuit (patching identity < 1e-3, layer wipe KL > 1e-3, induction effect present) or nothing downstream runs.

### E0.1 — Checkpoint pinning and tied-embedding audit

**Track** A · **status** pilot · **cost** Minutes.

*Question.* Is this the model the protocol was written against, and is the readout really tied?

**Design**

- Load the checkpoint and assert layers, d_model, d_mlp, vocab against the spec table; fail closed.
- Assert tie_word_embeddings and that lm_head has no bias; record the norm weight used by the lens.
- Hash the config, tokenizer and weight index; write the three hashes into the run manifest.

**n.** 1 checkpoint (base) + 1 (instruct), 3 hashes each.

**Metric.** Assertion pass/fail; hash equality across runs.

**Decision rule.** Any mismatch stops the run. A later model revision is a new protocol version, not a re-run.

**DOF.** seed  
**Artifacts.** `manifest.json`, `model_facts.json`

### E0.2 — Corpus construction, balancing and hash

**Track** A · **status** designed · **cost** Hours of CPU, no GPU.

*Question.* Is the discovery corpus fixed, domain-balanced, de-duplicated and reproducible?

**Design**

- Mix web 55% (FineWeb-Edu), code 15% (Stack v2: python/ts/go), multilingual 15% (mC4: fr/es/de/zh/ar/hi), math 10%, structured/JSON 5%.
- Deduplicate by 8-gram hash across the whole mix; cap 3 documents per source host or file.
- Freeze the snapshot, hash the token stream, and split into discovery, calibration and held-out carriers before any model runs.

**n.** 3M tokens discovery; 2M-token calibration pass; held-out carriers disjoint.

**Metric.** Domain shares, duplicate rate, token hash.

**Decision rule.** Any domain outside +/-1 percentage point of target is corrected before cards. Duplicate rate above 2% blocks the run.

**Pathway.** The shipped nq/corpus.py builds a portable 12-domain bank for the pilot. It is a stand-in: the 3B run must use the specified real snapshot, and any result must name which corpus produced it.

**DOF.** dedup, sink  
**Artifacts.** `corpus/index.json`, `corpus/sha256`

### E0.3 — Calibration pass and firing quantiles

**Track** A · **status** designed · **cost** About one sixth of the card pass.

*Question.* Where is 'fires' for every one of the 396,288 neurons?

**Design**

- Stream 2M calibration tokens; retain per-neuron p50, p90, p99, p99.9 and max, signed.
- Define firing as exceeding the neuron's own p99; keep p90 and p99.9 as the sensitivity thresholds.
- Report the distribution of thresholds per layer to expose scale drift.

**n.** 2M tokens x 396,288 neurons, one pass.

**Metric.** Quantile table; per-layer threshold spread.

**Decision rule.** Firing is bank-relative by construction. If a layer's p99 is within 5% of another layer's median, the threshold is flagged as not separating layers.

**DOF.** fire, sink  
**Artifacts.** `calibration/quantiles.npz`

### E0.4 — Degree-of-freedom pinning and sensitivity grid

**Track** A · **status** designed · **cost** Reuses saved activations; no extra forward passes where possible.

*Question.* Which conclusions move when a hidden fork moves?

**Design**

- Freeze all fourteen entries of the DOF table before stage 1.
- Recompute the four headline quantities (material share, domain-associated count, task shortlist overlap, grade distribution) under the stated alternative for each DOF.
- Publish the grid as a table, not as a caveat sentence.

**n.** 14 DOFs x 4 headline quantities.

**Metric.** Rank stability (Kendall tau) and count deltas.

**Decision rule.** A headline claim that flips sign or loses more than half its count under an alternative is reported as fragile and demoted.

**DOF.** fire, pos, attr, norm, grades, noise, ablate, group, clamp, fdr  
**Artifacts.** `dof/sensitivity.json`

### E0.5 — Harness smoke test on a known circuit (GPT-2 small)

**Track** A · **status** designed · **cost** One afternoon on a T4.

*Question.* Does the patching code recover something the literature already knows?

**Design**

- Load GPT-2 small and run the same capture, patch and logit-diff code paths.
- Reproduce an induction-head patching result and an IOI logit-difference recovery; compare sign, position and magnitude with the published account.
- Only after this passes, run the Qwen battery.

**n.** 1 known circuit x 2 tasks; 100 pairs each.

**Metric.** Recovered fraction of the published effect; patch-identity error.

**Decision rule.** If the known circuit is not recovered, the battery numbers are not evidence and are not reported. This is a blocker, not a caveat.

**Pathway.** Added after review: v1 validated only identities and a layer wipe, which cannot catch a sign error or a wrong position policy in the patching path.

**DOF.** pos, noise  
**Artifacts.** `selftest/gpt2_induction.json`, `selftest/gpt2_ioi.json`

## S1 · Cards

*Question.* What makes this neuron fire?

*Gate.* Card completeness >= 99% of the 396,288 neurons; de-duplication report attached.

### E1.1 — Neuron cards from a streamed pass

**Track** A · **status** pilot · **cost** About 1.8e16 FLOPs; a few T4 hours including hooks and top-k updates.

*Question.* What makes this neuron fire?

**Design**

- Stream the corpus in 32 x 512 batches; per chunk keep top-20 per neuron by magnitude plus 3 samples from each of the p90 / p99 / p99.9 bands and 3 from the negative tail.
- Merge per chunk with a heap of fixed size; store (doc_id, position) and a 48-token context for each kept example.
- Accumulate mean, std, min, max, active fraction, sign balance, a signed 32-bin log histogram, per-domain firing density over 12 domains and a position-bucket profile.

**n.** 3M tokens; 396,288 neurons; 20 + 9 + 3 examples retained per neuron.

**Metric.** Coverage, example density, runtime.

**Decision rule.** Cards are complete when 99% of neurons have >= 5 de-duplicated examples. Sparse neurons are reported as sparse, not padded.

**DOF.** fire, sink, dedup  
**Artifacts.** `cards/L*/stats.npz`, `cards/L*/examples.parquet`, `cards/index.json`

### E1.2 — 8-gram de-duplication of retained examples

**Track** A · **status** designed · **cost** Negligible.

*Question.* Is the card showing twenty different contexts or one repeated string?

**Design**

- Hash every retained 8-gram window and drop an example whose window collides with one already kept.
- Cap at 3 examples per source document.
- Report pre- and post-dedup examples in the audit sample so the effect is visible.

**n.** Per neuron top-20 + bands.

**Metric.** Unique-window fraction per card.

**Decision rule.** A card with fewer than 5 unique windows is marked thin and cannot be used as an explainer input without review.

**Pathway.** Added after review: top-k without dedup is the interpretability illusion in its cheapest form.

**DOF.** dedup  
**Artifacts.** `cards/dedup_report.json`

### E1.3 — Logit lens in fp32 chunks

**Track** A · **status** pilot · **cost** Seconds to minutes on GPU.

*Question.* What does this neuron's write direction say directly in the output vocabulary?

**Design**

- Compute dir_i = W_down[:, i] * norm_weight; project onto the unembedding in chunks of 512 neurons, accumulate in fp32.
- Keep the top and bottom 8 tokens and their scores per neuron.
- Flag layers where the lens is known to be unreliable and never use the lens as sole evidence.

**n.** 396,288 x 151,936 scores, about 1e11 FLOPs.

**Metric.** Top/bottom token lists; agreement with causal clamp effect on a sample.

**Decision rule.** Lens shortlists; it does not verify. Agreement below chance on the audit sample disables it for that layer.

**DOF.** sink  
**Artifacts.** `cards/lens_L*.npz`

### E1.4 — Weight-side links and attention read directions

**Track** A · **status** designed · **cost** Matrix products; hours.

*Question.* Which later components could read this neuron's write?

**Design**

- Project W_down[:, i] onto later layers' gate and up rows (offsets 2 and 4) for candidate neuron-to-neuron edges.
- Project onto later heads' query, key and value read directions for candidate attention interactions.
- Compare early-layer gate/up rows with token embeddings, exploiting tied embeddings.

**n.** 396,288 neurons x 2 offsets x top-8; all heads of 36 layers.

**Metric.** Cosine, top-k link lists.

**Decision rule.** Links are hypotheses. A link enters the circuit discussion only if the downstream unit also passes a causal test.

**DOF.** pos  
**Artifacts.** `cards/links_L*.npz`, `heads/read_dirs.npz`

### E1.5 — Co-activation teams

**Track** A · **status** designed · **cost** Streaming count sketch, one pass plus clustering.

*Question.* Are the effective units single neurons or groups?

**Design**

- Build a neuron co-activation matrix over the 3M-token stream using firing indicators, not raw values.
- Cluster with a sparse community method; keep teams at >= 8 neurons with a stability check across two corpus halves.
- Store team membership, size, summed firing mass and a representative card list.

**n.** 396,288 neurons; 3M token firing matrix (sparse).

**Metric.** Modularity, split-half stability (Jaccard), team size distribution.

**Decision rule.** A team is reportable only if Jaccard >= 0.5 across halves; otherwise it is a clustering artifact.

**Pathway.** Added after review: group ablatio were a pitfall note in v1; here they get a first-class discovery step and their own records.

**DOF.** fire, group  
**Artifacts.** `teams/teams.json`, `teams/coact_summary.npz`

## S2 · Selectivity

*Question.* Which inputs does it prefer, and does the preference survive a change of carrier?

*Gate.* Label-permutation null <= 0.55 and replication ratio > 1.0, otherwise domain claims are withdrawn.

### E2.1 — Twenty probe sets

**Track** A · **status** pilot · **cost** Hours on a T4.

*Question.* Which broad properties does each neuron respond to?

**Design**

- Build 20 balanced probe sets of 2,000 examples: code vs prose, six languages, math vs text, sentiment +/-, entity types, verbatim quotes, JSON, dialogue, lists, dates, modular arithmetic, PII, instruction vs raw text.
- Match carriers across labels: same template families, comparable lengths, no label leak in surface tokens.
- Hold out carrier phrasings, not just examples.

**n.** 20 x 2,000 = 40,000 prompts.

**Metric.** Per-neuron per-label AUC (Mann-Whitney), 396k x 20.

**Decision rule.** AUC >= 0.75 with BH q < 0.05 in discovery and >= 0.65 in held-out is a domain association. Everything else is not.

**DOF.** fire, fdr  
**Artifacts.** `probes/auc.npz`, `probes/index.json`

### E2.2 — Permutation null for the AUC matrix

**Track** A · **status** designed · **cost** Cheap, matmul-free.

*Question.* What does a selective-looking AUC look like when the label is noise?

**Design**

- Permute labels 1,000 times on a neuron subsample, recompute AUC, and keep the null distribution per label.
- Report the null mean and 95th percentile next to the observed AUC distribution.
- Use the null, not 0.5, as the comparison point in every figure.

**n.** 1,000 permutations x 400 neurons x 20 labels.

**Metric.** Null AUC mean, p95, false-positive rate at the 0.75 bar.

**Decision rule.** If the null p95 exceeds 0.6, the AUC bar is raised for that label or the label is dropped.

**DOF.** fdr  
**Artifacts.** `probes/permutation.json`

### E2.3 — Mutual information with bias correction

**Track** A · **status** pilot · **cost** CPU after one token capture.

*Question.* Does the neuron key on a token identity, the previous token, or position?

**Design**

- Compute MI between firing and token id, previous token id and position decile on the token-level sample.
- Correct for finite-sample bias with Miller-Madow and cross-check with a shuffle estimator that permutes tokens within prompts.
- Report bits and the corrected value side by side.

**n.** 3M token positions; 1,500 neurons per layer sample.

**Metric.** Corrected MI in bits; shuffle null median and p95.

**Decision rule.** Raw MI with a 151k vocabulary is inflated by several bits; only corrected MI above the shuffle null counts.

**DOF.** fire, sink  
**Artifacts.** `probes/token_mi.json`

### E2.4 — Out-of-domain generalization of descriptions

**Track** A · **status** designed · **cost** One capture pass.

*Question.* Does the label predict activations on text the discovery corpus never contained?

**Design**

- Score each accepted label on three held-out domains not present in the discovery mix: legal text, chat logs, scientific abstracts.
- Recompute AUC and firing density without refitting anything.
- Report in-domain and out-of-domain columns side by side.

**n.** 3 domains x 2,000 examples.

**Metric.** AUC drop; calibration slope of predicted vs observed firing.

**Decision rule.** A label that loses more than 0.15 AUC out of domain is labelled corpus-specific and cannot be used in a general description.

**Pathway.** Added after review: v1 held out carriers but not domains, so a template detector could pass.

**DOF.** fire  
**Artifacts.** `probes/ood.json`

### E2.5 — Memorization and PII probes

**Track** A · **status** designed · **cost** Modest.

*Question.* Which neurons carry verbatim strings and personal data?

**Design**

- Build probe sets of verbatim quotes, emails, phone numbers, IDs and addresses, each with matched paraphrases and shuffled-digit negatives.
- Measure AUC and top-example purity; then clamp the top candidates and check whether the model emits the string.
- Keep this sub-population separate in the atlas.

**n.** 5 categories x 500 examples x 2 conditions.

**Metric.** AUC, exact-match emission rate under clamp.

**Decision rule.** A memorization neuron is confirmed only if clamping raises exact emission and ablating lowers it, both with CIs excluding zero.

**Pathway.** Added after review: a distinct sub-population and the cleanest place to show a dramatic, verifiable clamp effect.

**DOF.** clamp, ablate  
**Artifacts.** `probes/pii.json`, `causal/pii_clamp.json`

### E2.6 — Circular and non-linear feature probes

**Track** A · **status** designed · **cost** Cheap.

*Question.* Are days, months and modular numbers better represented by neurons than by a linear dictionary?

**Design**

- Build probes for weekday, month, clock time and modular arithmetic (a + b mod m).
- Measure neuron AUC and fit a circular regression on the top neurons' activations; compare with a linear probe and a dictionary feature.
- Report the circularity test (periodogram peak) per candidate neuron.

**n.** 4 domains x 2,000 examples; m in {5, 7, 12}.

**Metric.** AUC, circular fit R^2, periodogram peak.

**Decision rule.** Claim a neuron-level advantage only if the circular fit beats the best linear probe by >= 0.1 R^2 with a bootstrap CI excluding zero.

**Pathway.** Added after review: superposed circular features are exactly where neurons may beat an SAE, so the pipeline should be able to show it or fail to.

**DOF.** fire  
**Artifacts.** `probes/circular.json`

### E2.7 — Counterfactual edits

**Track** A · **status** designed · **cost** Forward passes only.

*Question.* What does the neuron actually key on inside a top example?

**Design**

- Take the top example and change one thing at a time: swap the token, delete the context, translate it, change case, change the number.
- Measure the activation change and the rank of the original example after each edit.
- Repeat for 10 examples per shortlisted neuron.

**n.** 5,000 triaged neurons x 10 examples x 5 edits.

**Metric.** Relative activation drop; rank displacement.

**Decision rule.** A neuron whose activation does not move under any edit is position- or sink-driven and is excluded from description.

**DOF.** pos  
**Artifacts.** `probes/counterfactual.json`

## S3 · Attribution

*Question.* How much does the model's behaviour change when this neuron changes?

*Gate.* Spearman rho >= 0.5 between attribution and real patching on the shortlist, and real patching >= 3x random control.

### E3.1 — Task battery with explicit n and a clean-run filter

**Track** A · **status** pilot · **cost** Prompt construction plus one clean forward.

*Question.* Is there a well-defined behavioural change to attribute?

**Design**

- IOI 500, subject-verb agreement 500, factual recall 1,000 filtered to facts the model answers correctly on the clean run, arithmetic 300, bracket/indent 500, language ID 300, sentiment 300, refusal 200 on Instruct only, plus a general-loss column.
- Filter every task to pairs where the clean metric beats the corrupt metric; record kept and dropped counts.
- Freeze the battery, its hash and its n before attribution.

**n.** 3,600 pairs total before filtering.

**Metric.** Clean-corrupt gap; fraction of pairs with the intended sign.

**Decision rule.** A task with gap <= 0 or fewer than 70% correctly signed pairs is invalid and its attribution is not reported.

**Pathway.** The factual filter is the most common patching mistake: attributing failure on a fact the model never knew.

**DOF.** noise  
**Artifacts.** `battery/pairs.json`, `battery/report.json`

### E3.2 — Attribution patching with a permuted-activation noise floor

**Track** A · **status** pilot · **cost** About 1 forward + 1 backward per pair: 1-2 T4 hours.

*Question.* Which neurons are candidates on each task?

**Design**

- For each clean/corrupt pair compute the at-clean and at-corrupted attribution estimates; average them.
- Normalize per task to the fraction of total attributed effect; compute each neuron's z-score against the permuted-activation control.
- Keep the top 200 per task as the shortlist.

**n.** 3,600 pairs; 396,288 neurons; 100 permutations per task.

**Metric.** Attribution score, z-score, per-task noise floor.

**Decision rule.** A neuron enters the shortlist only above the 95th percentile of its task's permuted control.

**DOF.** attr, noise, shortlist, pos  
**Artifacts.** `attrib/attr_*.npz`, `attrib/noise_floor.json`

### E3.3 — Position policy probe

**Track** A · **status** designed · **cost** One backward per pair, shared with E3.2.

*Question.* At which token should a patch be applied?

**Design**

- Run a gradient pass per task and take, per pair, the token with the maximum |d metric / d activation|.
- Record the distribution of chosen positions and compare with the final-token policy.
- Use the recorded policy for every confirmatory patch; never improvise per neuron.

**n.** All pairs; 2 policies compared.

**Metric.** Position histogram; effect difference between policies on 50 neurons.

**Decision rule.** If the two policies disagree on the sign for more than 20% of the sample, both are reported and the task is marked position-sensitive.

**DOF.** pos  
**Artifacts.** `attrib/position_policy.json`

### E3.4 — Confirmatory real patching

**Track** A · **status** pilot · **cost** A few hundred forwards per task; under an hour each.

*Question.* Does the shortlist survive exact patching?

**Design**

- For the top 150 per task, patch the clean activation of one neuron into the corrupt run, batched one forward per batch of pairs.
- Include a size-matched random control from the same layers and a patch-identity check.
- Report restoration fraction with a prompt-level bootstrap CI.

**n.** 150 neurons x 8 tasks x 100 pairs.

**Metric.** Restoration fraction; ratio to random control; Spearman rho vs attribution.

**Decision rule.** H3 passes if the ratio is >= 3 with a CI excluding 1; H4 passes if rho >= 0.5. Otherwise the shortlist is not evidence.

**DOF.** pos, ablate, noise, shortlist  
**Artifacts.** `attrib/patching_*.json`

### E3.5 — Group ablations for the top 30

**Track** A · **status** designed · **cost** Modest.

*Question.* Do single neurons matter, or does the layer repair them?

**Design**

- For the top 30 per task run 2-way and 5-way mean ablations of the ranked list, with size-matched random groups.
- Repeat with the co-activation teams from E1.5 where a team overlaps the shortlist.
- Compare mean ablation, zero ablation and resample ablation.

**n.** 30 neurons x 8 tasks x 3 group sizes x 3 modes.

**Metric.** Metric change over the group; superadditivity ratio (group effect / sum of singles).

**Decision rule.** A task is called group-dependent if the 5-way effect exceeds 2x the sum of singles; singles are then demoted in the atlas.

**Pathway.** Added after review: single-neuron SwiGLU effects are often tiny and self-repair is the default, not the exception.

**DOF.** group, ablate  
**Artifacts.** `attrib/groups_*.json`

### E3.6 — Task fingerprints and polysemy counts

**Track** A · **status** designed · **cost** Post-processing.

*Question.* How many unrelated jobs does one neuron do?

**Design**

- Z-score attribution per task, then L2-normalize each neuron's row.
- Count distinct associations per neuron at a fixed threshold, and cross them with domain associations from S2.
- Report the median and the distribution by layer.

**n.** 396,288 rows x 9 columns.

**Metric.** Associations per neuron; sub-function count.

**Decision rule.** H5 passes if the median is >= 2. A neuron with one strong association is reported as such, not forced into polysemy.

**DOF.** norm, attr  
**Artifacts.** `attrib/fingerprints.npz`, `attrib/polysemy.json`

### E3.7 — Key-value consistency check

**Track** A · **status** designed · **cost** Cheap compute, real reading time.

*Question.* Does the concept a neuron detects match the concept it writes?

**Design**

- Take the gate/up input-side tokens (the key) and the logit-lens output tokens (the value) for each shortlisted neuron.
- Score semantic agreement with a fixed rubric and a blind human check on 100 neurons.
- Record the mismatch rate as a result in its own right.

**n.** 1,000 shortlisted neurons; 100 hand-checked.

**Metric.** Agreement rate; mismatch categories.

**Decision rule.** A description that claims a concept must name both sides. Mismatched neurons are a separate atlas category, not errors.

**Pathway.** Added after review: the FFN key-value framing was used for interpretation but never tested for consistency.

**DOF.** dedup  
**Artifacts.** `cards/key_value.json`, `docs/AUDIT.md`

### E3.8 — Attention-head control battery

**Track** A · **status** designed · **cost** Cheap relative to neurons: 576 units vs 396,288.

*Question.* Is 'neuron X scores zero' really 'the head does it'?

**Design**

- Run the same attribution and confirmatory patching over 36 x 16 heads, not just neurons.
- For each task, compare the share of attributed effect in heads, in neurons and in the residual stream.
- Report tasks whose effect lives mostly in heads as head-dominated.

**n.** 576 heads x 8 tasks.

**Metric.** Share of task effect by component type.

**Decision rule.** A neuron is called task-irrelevant only if the head battery also shows no head effect; otherwise the claim is 'not the main path'.

**Pathway.** Added after review: with 36x16 heads the control is cheap and without it a null neuron result is uninterpretable.

**DOF.** pos, noise  
**Artifacts.** `heads/attrib_*.npz`

## S4 · Dictionary

*Question.* Can a sparse dictionary split a polysemantic neuron into parts the model actually uses?

*Gate.* FVE >= 85%, L0 20-40, spliced KL <= 10% of whole-MLP ablation, dead features < 5%.

### E4.1 — Transcoders on four depths

**Track** B · **status** designed · **cost** 1-2 days per layer on a T4 at 32k width.

*Question.* What input-to-output features does the MLP implement, at a width we can afford?

**Design**

- Train BatchTopK transcoders on the down_proj input, layers 4, 12, 20, 28; width 32k; k = 32.
- Stream 50-100M tokens per layer in 1M chunks with a fixed token hash.
- Keep two configurations: 4 layers x 25M tokens, or 2 layers x 100M tokens. The choice is made at stage 0 and written in the ledger.

**n.** 32,768 features per layer; 4 layers.

**Metric.** FVE, L0, dead features, spliced KL.

**Decision rule.** Prefer transcoders over plain SAEs because the unit modelled is exactly the neuron tensor and the input side is readable. Scale tokens down before width.

**Pathway.** Program B: proposal engine, not evidence. Every feature used downstream is causally checked.

**DOF.** seed, fire  
**Artifacts.** `sae/L*/model.pt`, `sae/L*/metrics.json`

### E4.2 — Reconstruction gates and spliced loss

**Track** B · **status** designed · **cost** Hours.

*Question.* Does the dictionary reproduce the MLP's actual contribution?

**Design**

- Measure FVE and L0 on held-out activations; count dead features.
- Splice the reconstruction back in place of a before down_proj and measure KL to the clean next-token distribution on 1,000 prompts.
- Compare against zeroing the whole MLP and against a random projection of the same rank.

**n.** 1,000 prompts; 32k features.

**Metric.** FVE >= 85%, L0 20-40, dead < 5%, spliced KL <= 10% of whole-MLP ablation.

**Decision rule.** A layer whose spliced KL exceeds 30% of the whole-MLP effect fails, whatever its FVE. Reconstruction alone is not validation.

**DOF.** seed  
**Artifacts.** `sae/L*/gates.json`

### E4.3 — Absorption quantification (Kansas trick)

**Track** B · **status** designed · **cost** Forward passes only.

*Question.* Does a general feature stop firing when a more specific feature covers the same case?

**Design**

- For 200 sampled feature pairs where a general and a specific feature co-occur, measure the general feature's activation with and without the specific one present.
- Construct minimal pairs that differ only in the specific property.
- Report the absorption rate and the distribution of suppression magnitudes.

**n.** 200 pairs; 5 minimal pairs each.

**Metric.** Suppression fraction; absorption rate.

**Decision rule.** Absorption is reported as a measured property of this dictionary, not as a footnote. A rate above 20% blocks feature-level polysemy claims.

**Pathway.** Added after review: absorption is common enough that ignoring it would make the feature-neuron map look cleaner than it is.

**DOF.** fire  
**Artifacts.** `sae/absorption.json`

### E4.4 — Feature-to-neuron linking

**Track** B · **status** designed · **cost** Matmuls.

*Question.* Which dictionary features explain which neurons?

**Design**

- Cosine between W_dec[f] and W_down[:, i], plus activation correlation over 1M tokens.
- Keep a link only if it passes either a cosine threshold or a correlation threshold, and report which.
- For each neuron report the top features and the share of activation variance they explain; count features needed for 50%.

**n.** 32k features x 44k neurons per layer panel.

**Metric.** Variance share; features-to-50%; link precision on 100 hand-checked cases.

**Decision rule.** H7 passes if >= 50% of sampled neurons need <= 5 features for 50% variance and the spliced KL gate holds. Decoder cosine alone is not enough.

**DOF.** fire  
**Artifacts.** `sae/links_L*.npz`

### E4.5 — Causal / end-to-end dictionary variant (optional)

**Track** B · **status** designed · **cost** One extra layer-day.

*Question.* Does training the dictionary through the model's loss change what it finds?

**Design**

- Train one transcoder layer with the spliced reconstruction in the forward pass and the language-modelling loss as an auxiliary term.
- Compare feature-neuron agreement and spliced KL with the reconstruction-only run at matched width and tokens.
- Report cost and any instability.

**n.** 1 layer, 2 arms, matched budget.

**Metric.** Spliced KL, downstream task attribution agreement.

**Decision rule.** Adopt only if it improves spliced KL by >= 25% at equal cost; otherwise record the negative result.

**Pathway.** Optional by design: the review flags end-to-end SAE training as worth citing, not as settled.

**DOF.** seed  
**Artifacts.** `sae/causal_variant.json`

## S5 · Description

*Question.* Can a model from another family write a checkable description from the card?

*Gate.* Beats random, shuffled-neuron, top-3-only and lexical baselines on the same prompts.

### E5.1 — Explainer harness

**Track** A · **status** designed · **cost** Hosted API calls, no GPU.

*Question.* Can an outside model write a description that is precise enough to falsify?

**Design**

- Input the card: top-20 plus bands with per-token activations, histogram, domain profile, logit-lens extremes, task fingerprint row, top dictionary features.
- Use a strong hosted model from a different family than Qwen, temperature 0, JSON output with a required predicted direction.
- Blind the explainer to the held-out simulation examples.

**n.** 2,000 triaged neurons; cheap one-shot for the rest.

**Metric.** Description completeness; presence of a directional prediction.

**Decision rule.** A description without a testable direction is rejected before scoring; it cannot be graded later.

**DOF.** dedup, grades  
**Artifacts.** `explain/descriptions.jsonl`

### E5.2 — Simulation score

**Track** A · **status** designed · **cost** API calls.

*Question.* Does the description predict activations it has never seen?

**Design**

- A second call sees only the description and 30 held-out sequences with tokens, and predicts a 0-10 firing score per token.
- Score with Spearman rho against the real activation on those sequences.
- Use the same 30 sequences for every neuron so the comparison is paired.

**n.** 2,000 neurons x 30 sequences x 2 models.

**Metric.** Spearman rho (median, IQR, by layer).

**Decision rule.** Prediction requires rho >= 0.5 for the verified grade. The simulator never sees the examples the description was written from.

**DOF.** fire, grades  
**Artifacts.** `explain/simulation.json`

### E5.3 — Detection and fuzzing with matched negatives

**Track** A · **status** designed · **cost** API calls.

*Question.* Does the description discriminate, or does it just recognise language model text?

**Design**

- Build a balanced set: real firing snippets, random snippets, and snippets with the highlighted token swapped.
- Match negatives on token frequency, length and case so the score cannot come from a language-model prior.
- Ask the judge only whether the neuron fires; report AUC and the swapped-token accuracy separately.

**n.** 2,000 neurons x 40 snippets.

**Metric.** Detection AUC; fuzzing accuracy.

**Decision rule.** Verified requires AUC >= 0.85. A fuzzing score below 0.6 means the description keys on surface form, not the claimed property.

**DOF.** dedup, grades  
**Artifacts.** `explain/detection.json`

### E5.4 — Agentic revision loop with budget and stop rule

**Track** A · **status** designed · **cost** Dominated by API calls, not GPU.

*Question.* Does revision improve a description, or just make it longer?

**Design**

- Budget 40 tool calls per neuron, each returning activations for <= 16 short prompts.
- Propose, predict, measure, revise; stop when detection AUC improves by < 0.02 for two rounds.
- Record every call, its prompt, the returned activations and the resulting revision.

**n.** Top 2,000 neurons by attribution or method disagreement.

**Metric.** AUC trajectory; calls used; improvement per call.

**Decision rule.** A neuron enters the loop only from the triage list. The rest get a cheap one-shot description and stay marked unverified.

**DOF.** grades  
**Artifacts.** `explain/traces/*.jsonl`

### E5.5 — Polysemy clustering with mass shares

**Track** A · **status** designed · **cost** Cheap embedding and clustering, no network.

*Question.* What are the distinct sub-functions, and how much firing does each carry?

**Design**

- Embed the de-duplicated contexts, cluster with HDBSCAN, and describe each cluster separately.
- Continue until >= 80% of the neuron's summed firing mass is covered or four clusters are reached.
- Sub-function share = cluster share of summed activation, not of example count.

**n.** 2,000 neurons; up to 4 clusters each.

**Metric.** Mass covered; cluster stability (bootstrap ARI).

**Decision rule.** A neuron is reported as polysemantic only if the second cluster carries >= 20% of mass and is stable across a bootstrap resample.

**Pathway.** The honest output for a polysemantic neuron is a small set of weighted sub-functions, not one label.

**DOF.** dedup, fire  
**Artifacts.** `explain/clusters.json`

## S6 · Verification

*Question.* Does the description make a directional prediction that survives a dose-response test?

*Gate.* Only sign-confirmed descriptions are called verified; the rest stay supported or weak.

### E6.1 — Clamp dose-response sweep

**Track** A · **status** designed · **cost** Many short forwards; the main GPU cost after stage 4.

*Question.* Does the described behaviour respond monotonically to the neuron, and does it saturate?

**Design**

- Clamp to p90, p99, p99.9 and 1.5x p99.9 on 20 generated positives and 20 matched negatives.
- Measure the task metric and the claimed behaviour at each dose; fit a monotone curve and a saturation point.
- Also ablate at the mean and by resampling as robustness.

**n.** 2,000 neurons x 40 prompts x 4 doses x 3 modes.

**Metric.** Dose-response slope; sign consistency; saturation dose.

**Decision rule.** The causal sign must match the description's predicted direction on >= 2 independent tests with a paired bootstrap CI excluding zero.

**DOF.** clamp, ablate, grades  
**Artifacts.** `causal/dose_response.json`

### E6.2 — Numeric grade assignment

**Track** A · **status** designed · **cost** Post-processing.

*Question.* How many descriptions survive the preregistered bar?

**Design**

- Apply the fixed cut-offs to every described neuron and assign verified / supported / weak / unexplained.
- Report the per-layer distribution and the Wilson interval at each grade.
- Report the grade sensitivity grid at +/- 0.05.

**n.** 2,000 described neurons.

**Metric.** Grade shares; per-layer counts.

**Decision rule.** Headline is the fraction verified with its CI, never a single average across layers.

**DOF.** grades  
**Artifacts.** `evaluate/grades.json`

### E6.3 — Blind audit sample

**Track** A · **status** designed · **cost** Reading time.

*Question.* Do the automated scores agree with a human reading the same card?

**Design**

- Sample 20 neurons, stratified by grade, and have a reader judge the card and the description without seeing the score.
- Record agreement, disagreements and the reason in docs/AUDIT.md.
- Publish the audit as-is, including cases where the automated score looks wrong.

**n.** 20 neurons x 1 reader.

**Metric.** Agreement rate; disagreement categories.

**Decision rule.** If agreement is below 70%, the automated grade is not a finding and the atlas says so.

**DOF.** grades  
**Artifacts.** `docs/AUDIT.md`

## S7 · Diffing

*Question.* What does fine-tuning add, neuron by neuron?

*Gate.* Diff features must not be explainable by a layer-norm gain change alone.

### E7.1 — Base-instruct activation difference

**Track** pair · **status** run: 96,405 diff neurons, gate weak — 27% of the shifts are not a gain change; 37k tokens against a 3M design · **cost** One extra card pass on the same corpus.

*Question.* What does fine-tuning add, neuron by neuron, at near-zero extra cost?

**Design**

- Run the same corpus through base and Instruct with identical hooks and compare per-neuron firing density, top examples and task attribution.
- Rank neurons by the largest distribution shift with a two-sample statistic and a label-permutation null.
- Include the refusal rows from the battery, which exist only for Instruct.

**n.** 3M tokens x 2 checkpoints; 8 shared tasks + refusal.

**Metric.** Firing-density shift; attribution shift; refusal-specific neurons.

**Decision rule.** A diff neuron is reported only if the shift is stable across corpus halves and survives the permutation null.

**Pathway.** Added after review: the base-instruct pair was already in the plan and is a free model-diffing setup.

**DOF.** fire, norm  
**Artifacts.** `diff/activation_diff.json`

### E7.2 — Base-instruct crosscoder

**Track** pair · **status** designed · not run (needs 25M paired tokens and both checkpoints resident) · **cost** One layer-day per layer.

*Question.* Which features are shared, which are new, and which were repurposed?

**Design**

- Train a crosscoder on paired activations at layers 12 and 24, width 16k.
- Label each feature shared / base-only / instruct-only, with the norm of its decoder per model.
- Validate a sample by steering the instruct model along instruct-only features.

**n.** 2 layers x 16k features; 25M paired tokens.

**Metric.** Shared fraction; decoder norm ratio; steering success.

**Decision rule.** A repurposed feature must change its top examples, not only its norm, to be reported as repurposed.

**DOF.** seed  
**Artifacts.** `diff/crosscoder_L*.pt`

## S8 · Utility

*Question.* Do the records capture function rather than correlation?

*Gate.* A utility result without a matched random-direction control is not reported.

### E8.1 — Steering from a verified card

**Track** utility · **status** run: 4/5 verified neurons beat the norm-matched random clamp; 1/5 beat the lens-matched neuron · **cost** Short forwards.

*Question.* Can a stored description be used to change behaviour on demand?

**Design**

- Pick 5 verified neurons with a clear claimed direction; clamp up and down on prompts that should and should not express the behaviour.
- Compare with a random direction of matched norm and with the logit-lens token direction.
- Measure the claimed behaviour with a held-out judge and a deterministic metric where possible.

**n.** 5 neurons x 40 prompts x 4 doses x 3 controls.

**Metric.** Behaviour change; specificity (off-target tasks unchanged).

**Decision rule.** The demonstration counts only if it beats the norm-matched random direction with a CI excluding zero.

**DOF.** clamp  
**Artifacts.** `utility/steering.json`

### E8.2 — Minimal-side-effect unlearning of one fact

**Track** utility · **status** run: 5 top-attributed neurons remove 0.6% of the fact margin — rule (>=80%) not met; SAE arm not run · **cost** Hours.

*Question.* Can a card-guided ablation remove one fact without collateral damage?

**Design**

- Choose a fact the model answers reliably; ablate its top 5 attributed neurons.
- Measure the fact's logit difference, general loss on held-out text, and a small capability suite.
- Compare with a size-matched random ablation and with an SAE feature ablation.

**n.** 1 fact x 3 methods x 200 held-out prompts.

**Metric.** Fact suppression; general-loss delta; capability delta.

**Decision rule.** Success requires fact suppression >= 80% with general-loss delta <= 2% and capability delta within noise.

**DOF.** ablate, shortlist  
**Artifacts.** `utility/unlearn.json`

### E8.3 — Prune 30% at <2% loss delta

**Track** utility · **status** run: 30% pruning, score arm +44.6% held-out loss vs random +63.7% and magnitude +302%; recovery not run · **cost** Evaluation passes, one GPU day.

*Question.* Do low-attribution neurons really matter less?

**Design**

- Rank neurons by a combined card/attribution score and prune 30% by structured masking of down_proj columns.
- Measure loss delta on held-out text and the task battery.
- Compare with random pruning at the same rate and with magnitude pruning of W_down.

**n.** 30% of 396,288 neurons; 3 arms.

**Metric.** Loss delta; task deltas; recovery after brief fine-tuning.

**Decision rule.** The claim 'low attribution means low importance' requires the card-ranked arm to beat random pruning at the same rate with a CI excluding zero.

**DOF.** norm, shortlist  
**Artifacts.** `utility/pruning.json`

## S9 · Release

*Question.* Can someone else regenerate, audit or extend this?

*Gate.* Every headline number traces to a run id, a commit, a corpus hash and a sample size.

### E9.1 — Provenance ledger

**Track** infra · **status** run: ledger over 5 sessions, 298 artifacts hashed (245 MB), 41/65 schema fields fully recorded, 15/15 published headline numbers bound to artifact pointers; model_hash missing on every run · **cost** Overhead on every run, repaid at the first audit.

*Question.* Can every headline number be regenerated and audited?

**Design**

- Every record carries: code commit, corpus hash, model hash, dtype, device, seed, DOF values, date, sample size and CI method.
- Every run writes a run id and an immutable artifact list; the ledger is append-only.
- The site and the documents read from the same registry, so a number cannot be typed twice.

**n.** All runs.

**Metric.** Traceability: fraction of headline numbers with a run id.

**Decision rule.** A number without provenance is not published, even if it looks good.

**Pathway.** Added after review: v1 wrote a manifest but no commit, no per-score n and no CI method. The ledger is generated from the run directories by experiments/provenance.py; run ids are digests of each run's own files, and a field the run never wrote is reported missing rather than inherited.

**DOF.** seed  
**Artifacts.** `ledger/*.json`, `experiments/registry.json`

### E9.2 — Publication: cards, atlas, dictionary

**Track** infra · **status** partial: 14-page static atlas and generated results published; dictionary weights and per-neuron card pages not released, licence not chosen · **cost** Writing and hosting.

*Question.* Is this additive, and can someone else use it?

**Design**

- Publish the cards and the atlas as a browsable site with per-neuron pages and the control panels.
- Release the dictionary with its gates, absorption estimate and licence.
- State explicitly that no public Qwen2.5 SAE suite was found, so the suite is itself a contribution.

**n.** 396,288 cards; 4 dictionary layers.

**Metric.** Completeness; reproducibility from the ledger.

**Decision rule.** Publish only what passes its own gate; mark the rest as planned or failed in the same place.

**DOF.** grades  
**Artifacts.** `site/`, `docs/RESULTS.md`

## Schedule

**Day 1 — Corpus and calibration.** No neuron is looked at before the DOF table is frozen. The 2M-token calibration pass runs once.
  E0.1 checkpoint audit · E0.2 corpus mix + hash · E0.3 quantiles · E0.4 freeze the DOF table

**Day 2 — Harness proof.** A blocker. If the known circuit is not recovered, the battery is not run and nothing is reported.
  E0.5 GPT-2 induction + IOI · Patch-identity and layer-wipe checks · Position-policy dry run

**Days 3-5 — Cards.** Layers 0-17 first so stage 2 can start while 18-35 finishes in the background.
  E1.1 streamed cards · E1.2 dedup · E1.3 lens · E1.4 links · E1.5 co-activation teams

**Days 6-7 — Selectivity and triage.** The AUC matrix is the cheapest filter before any causal work.
  E2.1-E2.3 probes, null, MI · E2.4 out-of-domain · E2.5 PII · E2.6 circular · Triage to ~5k neurons

**Week 2 — Causal battery.** H3 and H4 are decided here. Single-neuron effects will be small; the group ablation is not optional.
  E3.1 battery + clean filter · E3.2 attribution + floor · E3.3 position policy · E3.4 confirmatory patching · E3.5 groups · E3.6 fingerprints · E3.7 key-value · E3.8 heads

**Week 3 — Dictionary.** Two layers at 50M tokens rather than four at 12.5M: the review's own rule is to scale tokens down before width, and a thin token budget is the failure mode that produces a pretty dictionary nobody should trust.
  E4.1 transcoders L4, L12 · E4.2 gates · E4.3 absorption · E4.4 linking

**Week 4 — Description and proof.** If anything slips, the utility demonstration is cut before the causal verification. A verified record is the point.
  E5.1-E5.5 descriptions and loops · E6.1-E6.3 clamp sweep, grades, audit · E7.1 base-instruct diff · E8.1-E8.3 utility · E9.1-E9.2 release

### Schedule corrections

- *Problem.* v1 put four transcoder layers over 50-100M tokens each inside two weeks on one T4.
  *Fix.* Two layers at 50M tokens, or four at 25M. The choice is frozen at stage 0 and written in the ledger. Stated explicitly because the original schedule silently assumed more GPU than it had.
- *Problem.* v1 promised 2,000 agentic descriptions and a full clamp sweep in the same week.
  *Fix.* Agentic loop on 500 first, then the rest one-shot. Clamp sweep is batched per dose; if the week overruns, grades are reported on the subset that finished, with the attempted count.
- *Problem.* No time was budgeted for the GPT-2 harness test, which can invalidate every battery number.
  *Fix.* One full day, before any Qwen battery run.

## Failure modes and their controls

| failure | control | where |
|---|---|---|
| Interpretability illusion | Stratified bands and 8-gram dedup, not top-k alone. | E1.1, E1.2 |
| Off-distribution ablation | Mean ablation primary; zero and resample reported. | E6.1 |
| Self-repair | 2-way and 5-way group ablations against matched random groups. | E3.5 |
| Massive activations | First 4 tokens excluded; outliers flagged, never clipped. | E0.3, E1.1 |
| Dataset bias | Domain density reported per neuron; corpus hash and mix published. | E0.2, E1.1 |
| Tokenisation artefacts | Raw ids and decoded strings both stored. | E1.1 |
| Label leakage in scoring | The simulator never sees the examples the description was written from. | E5.2 |
| Multiple comparisons | BH at q = 0.05 per family plus held-out replication; Bonferroni column. | E2.2 |
| Approximation error | Logit lens and attribution only shortlist; real patching confirms. | E1.3, E3.4 |
| Dictionary overreach | Spliced KL and causal checks, not FVE alone. | E4.2 |
| Feature absorption | Measured with minimal pairs and reported; blocks feature claims above 20%. | E4.3 |
| Attention confound | Head battery run in parallel so a null neuron result is interpretable. | E3.8 |
| One model, one seed | No model-level variance is claimed; the limitation is printed with every interval. | all |
| Silent compute truncation | Every run records attempted vs completed counts and the reason for stopping. | E9.1 |
| Device-only failure | Every stage runs on CPU before a GPU push; tensor-to-numpy conversions carry .cpu(). | E0.1, all GPU runs |
| Queue race | The kernel is pushed only after its dataset version is ready; a premature push is cancelled at the queue. | E9.1 |

## Provenance schema

| field | type | note |
|---|---|---|
| run_id | string | Immutable id; the site and docs cite it. |
| component | string | layer, neuron, task, feature |
| code_commit | string | git rev-parse HEAD, or 'dirty' with a diff hash |
| corpus_hash | string | Token-stream hash, not a description of the mix |
| model_hash | string | Config + weight index + tokenizer |
| dtype_device | string | fp16 on T4, fp32 on CPU pilot |
| seed | integer | One seed for the main run; named in every record |
| dof | object | The full pinned table, copied not referenced, so an old record keeps its own values |
| n | object | attempted, kept, dropped |
| metrics | object | values with CI method and resamples |
| artifacts | array | Paths plus sizes and hashes |
| timestamp | string | ISO 8601, run start and end |
| status | string | complete, partial, failed, blocked |

## Reading

### Neurons and features

- **Geva, Schuster, Berant, Levy (2021). Transformer Feed-Forward Layers Are Key-Value Memories.** — The framing the review says is missing: gate/up rows are the key, the down column is the value. It motivates E3.7, the key-value consistency check.
- **Dai, Dong, Hao, Sui, Chang, Wei (2022). Knowledge Neurons in Pretrained Transformers.** — The closest prior art for fact-carrying MLP units and the baseline any factual-recall claim has to beat.
- **Olah, Cammarata, Schubert, Goh, Petrov, Carter (2020). Zoom In: An Introduction to Circuits.** — The methodological stance for Program A: features, circuits, and hypotheses that are falsified by intervention.
- **Goh et al. (2021). Multimodal Neurons in Artificial Neural Networks.** — Shows what a strong single-unit description looks like, and how easily it becomes an over-claimed one.
- **Elhage et al. (2022). Toy Models of Superposition.** — Why one label per neuron is the wrong target: features exceed neurons, and polysemy is expected rather than a defect.

### Circuits and causal methods

- **Wang, Variengien, Conmy, Shlegeris, Steinhardt (2022). Interpretability in the Wild: a Circuit for Indirect Object Identification in GPT-2 small.** — The known circuit used in E0.5 and the reference point for a task battery that claims to localise behaviour.
- **Zhang and Nanda (2024). Towards Best Practices of Activation Patching in Language Models.** — Position policy, corruption choice and metric design: the three places this protocol pins a DOF because patching results move with them.
- **Kramar, Lieberum, Shah, Nanda (2024). AtP*: An Efficient and Scalable Method for Localizing LLM Behaviour to Components.** — Why first-order attribution patching needs a confirmatory pass, and where it fails (saturation, non-linearity).

### Dictionaries

- **Marks, Rager, Michaud, Belinkov, Bau, Mueller (2024). Sparse Feature Circuits.** — The bridge this pipeline needs: dictionary features as hypotheses, then causal editing to test whether the model uses them.
- **Bricken et al. (2023). Towards Monosemanticity: Decomposing Language Models With Dictionary Learning.** — The dictionary objective and its reconstruction-first evaluation, which E4.2 is designed to go beyond.
- **Templeton et al. (2024). Scaling Monosemanticity.** — What a large feature suite buys and what it costs; also the source of the absorption and interpretability-illusion worries at scale.
- **Lieberum et al. (2024). Gemma Scope: Open Sparse Autoencoders Everywhere All At Once on Gemma 2.** — The reference suite for comparison. No equivalent exists for Qwen2.5, which is why E4 and E9.2 are additive.
- **Leask, Bussmann, Pearce, Bloom, Tigges, Al Moubayed, Sharkey, Nanda (2025). Sparse Autoencoders Do Not Find Canonical Units of Analysis. ICLR.** — The sharpest published version of the Program-B worry, and the correction to the review's attribution: a dictionary can reconstruct well and still not recover the units the model uses. Meta-SAEs show the same feature described at several widths.
- **Chanin, Garriga-Alonso, et al. (2024). A is for Absorption: Studying Feature Splitting and Absorption in Sparse Autoencoders.** — The Kansas-trick pattern behind E4.3. Absorption is common enough that it has to be measured, not mentioned.
- **Makelov, Lange, Nanda (2024). Towards Principled Evaluations of Sparse Autoencoders for Interpretability and Control.** — Uses supervised dictionaries as ground truth on IOI and shows SAEs are weaker at control; also names feature occlusion. E4.2's spliced-loss gate is the same idea applied to a transcoder.

### Feature geometry

- **Engels, Michaud, Liao, Gurnee, Tegmark (2024/2025). Not All Language Model Features Are One-Dimensionally Linear. ICLR 2025 (arXiv 2405.14860).** — Days, months and modular numbers: the case for neuron-level analysis where the dictionary's linear assumption is weakest (E2.6).
- **Dravid et al. (2024). Universal Neurons in GPT-2.** — Whether Qwen has universal neurons is a cheap, high-value check on the cards; it also gives a cross-model comparison point.

### Evaluation

- **Chan et al. (2022). Causal Scrubbing: A Method for Rigorously Testing Interpretability Hypotheses.** — The standard for turning a description into a testable claim, and the reason E5.1 rejects descriptions without a direction.
- **Mueller et al. (2025). MIB: A Mechanistic Interpretability Benchmark.** — A standard battery to compare this pipeline's numbers against community metrics, instead of grading itself.
