# Pilot results — Qwen2.5-0.5B on CPU

Generated from the artifacts of `results/pilot2` by `experiments/build.py`. Every number here is read from a file, not transcribed. These are **pilot** estimates: one model, one seed, five of twenty-four layers, 64 prompts per capture pass. They are used to size the 3B run, never pooled with it.

## What ran

| item | value |
|---|---|
| model | `Qwen/Qwen2.5-0.5B` on cpu (float32) |
| layers | 0, 6, 12, 18, 23 |
| capture prompts | 1152 |
| probe examples | 40 per label per split |
| battery pairs | 64 |
| corpus hash | `082be41d82d6d671` |
| wall time | _load 8.0s, cards 190.8s, probes 95.1s, attrib 315.4s, evaluate 0.0s, sae 225.3s, causal 84.3s, explain 128.3s |

## Instrument validation

| check | value |
|---|---|
| identity max |diff| | 0.0 |
| layer-wipe KL | 0.114 |
| patch identity max |diff| | 0.0 |
| single-neuron KL | 1.6262190911220387e-05 |
| passed | True |

The earlier pilot run (`results/pilot`) is the source of the self-test: the same instrument on the same checkpoint. A layer wipe costs KL 0.114; one neuron costs 1.6e-5. That ratio is the reason single-neuron ablations are not a test of importance here.

## Coverage (H1)

| layer | material fraction | share p50 | share p99 |
|---|---|---|---|
| 0 | 0.9593 | 0.0218 | 0.2273 |
| 6 | 1.0 | 0.033 | 0.2203 |
| 12 | 0.9994 | 0.0354 | 0.1783 |
| 18 | 0.9992 | 0.0287 | 0.2059 |
| 23 | 0.3137 | 0.0061 | 0.1158 |

Mean material fraction **0.854** against the preregistered 0.85 bar. The bar is met on average and missed at the last layer (0.31), so H1 is *layer-dependent*: 'most neurons are material' is true through the middle of the network and false at its output. Reported that way rather than as a pass.

## Selectivity (H2)

| layer | assoc pairs | replicated | replication ratio | neurons w/ replicated assoc |
|---|---|---|---|---|
| 0 | 6117 | 5696 | 0.931 | 0.78 |
| 6 | 5377 | 4379 | 0.814 | 0.677 |
| 12 | 4468 | 3538 | 0.792 | 0.572 |
| 18 | 6457 | 5578 | 0.864 | 0.768 |
| 23 | 7712 | 7041 | 0.913 | 0.887 |

Per label, summed over the five layers:

| label | assoc pairs | replicated | max AUC |
|---|---|---|---|
| instruction | 4322 | 2848 | 1.0 |
| arabic | 3378 | 3124 | 1.0 |
| chinese | 3328 | 3047 | 1.0 |
| math | 3137 | 2892 | 0.9936 |
| list | 3020 | 2987 | 1.0 |
| french | 2633 | 2368 | 1.0 |
| spanish | 2616 | 2377 | 1.0 |
| dialogue | 2441 | 1913 | 0.993 |
| sentiment | 1530 | 1431 | 0.9791 |
| technical | 1495 | 1384 | 0.9876 |
| code | 1160 | 1092 | 0.9579 |
| prose | 1071 | 769 | 0.9566 |

Replication is high (mean 0.86), but so is the base rate: up to 89% of neurons carry at least one replicated domain association. H2 predicted 10–35%. On a labelled bank whose labels differ in script and formatting, *nearly every neuron looks selective*. This is a corpus finding, not a model finding, and it is why v2 adds out-of-domain probes, a lexical baseline and carrier matching.

## Token statistics

| layer | MI token | MI prev | MI position | shuffle null | excess bits |
|---|---|---|---|---|---|
| 6 | 0.2076 | 0.2068 | 0.008 | 0.1602 | 0.047 |
| 18 | 0.1898 | 0.1887 | 0.0088 | 0.161 | 0.029 |

MI(token) exceeds its shuffle null by about 0.04 bits and MI(position) is near zero. At this sample size raw MI is inflated by roughly 0.16 bits, which is larger than the effect. The v2 protocol's bias correction is therefore not a formality.

## Task battery (H3, H4)

| task | valid | clean-corrupt gap | rho(attr, patch) | patch ratio | restore top | restore random |
|---|---|---|---|---|---|---|
| ioi | yes | 12.023 | 0.405 | -8.58 | -0.00152 | 0.00018 |
| sva | yes | 9.3 | 0.889 | 4.17 | -0.00183 | -0.00044 |
| capital | yes | 20.867 | -0.228 | -3.06 | -0.00038 | 0.00012 |
| arith | yes | 2.12 | 0.233 | 72.1 | -0.00148 | -2e-05 |
| compare | yes | 0.179 | 0.45 | 605.51 | -0.01043 | -2e-05 |
| code_indent | yes | 2.592 | 0.63 | -9.87 | -0.00555 | 0.00056 |
| bracket | yes | 16.158 | 0.788 | -34.89 | -0.00095 | 3e-05 |
| langid | yes | 8.727 | -0.05 | -8.78 | -0.00538 | 0.00061 |
| sentiment | yes | 4.599 | 0.879 | 589.27 | 0.0085 | 1e-05 |
| antonym | no | -0.109 | 0.683 | 129.97 | 0.04217 | 0.00032 |

**9 of 10** tasks passed the clean/corrupt validity filter; the antonym task did not (gap <= 0) and is not reported. Median rho over the valid tasks is **0.45**, so H4's 0.5 bar is **missed** on this pilot. Median patch ratio is **-3.06**, and the top-neuron restoration is negative on **8 of 9** tasks, so H3 (>= 3x a random control) fails. The layer ceiling explains why: restoring a whole layer at L12 moves the IOI metric by +2.02, while the best single neuron moves it by 0.007. A systematically negative sign is either a patch-path defect or a real off-distribution effect; the GPT-2 harness test is the way to tell them apart.

## Polysemy (H5)

- neurons above the z > 2 peak: **1326**
- median distinct task loadings: **1.0**
- share with more than one loading: **0.106**
- share with more than two: **0.032**

H5 predicted a median >= 2. The pilot's median is 1.0. With 40 neurons per task and one seed this is weak evidence either way, but it is the number the 3B run has to beat, and the v2 protocol now computes polysemy over both task and domain associations rather than tasks alone.

## Dictionary (H7)

| layer | FVE | L0 | dead | spliced KL | KL ratio | features for 50% | top-5 share |
|---|---|---|---|---|---|---|---|
| 12 | 0.775 | 32.0 | 0.181 | 0.0109 | 0.185 | 413 | 0.032 |
| 18 | 0.849 | 32.0 | 0.197 | 0.0068 | 0.051 | 239 | 0.084 |

Gates: FVE >= 0.85, L0 in 20-40, dead features < 5%, spliced KL <= 10% of the whole-MLP ablation. Layers failing at least one: **[12, 18]**. Median features needed for half a neuron's variance: **326.0** against the H7 bar of 5, so H7 fails at this width and token budget. That is the expected outcome of a 1x dictionary trained for 180 steps; it is reported as a gate failure, not tuned until it passes.

## Descriptions (H6)

| quantity | value |
|---|---|
| backend | local |
| neurons | 12 |
| median simulation rho | 0.117 |
| median detection AUC | 0.188 |
| median fuzzing accuracy | 1.0 |

The local backend means the checkpoint explains itself, which is a caveat on every description, not a detail. The simulator never sees the examples the description was written from, and the detection negatives are drawn from other corpus items rather than matched on token frequency and length, so the AUC is an upper bound on a real matched comparison.

## Causal verification (S6)

| quantity | value |
|---|---|
| neurons tested | 20 |
| verified | 9 (0.45) |
| ablation sign passed | 8 |
| clamp sign passed | 2 |
| zero/mean sign stable | 20 |

A pass needs the paired bootstrap 95% CI to exclude zero *and* the sign to match the preregistered prediction. Failures are reported, not dropped; the candidate set is small and selected on attribution, so the rate is not an estimate of the whole population.

## Group ablation (E3.5)

| task | 5-way effect | sum of singles | superadditivity | random group | vs random |
|---|---|---|---|---|---|
| ioi | 0.6261 | 0.6242 | 1.0 | 0.0006 | 0.6255 |
| sva | 0.0362 | 0.0362 | 1.0 | 0.0 | 0.0361 |
| capital | 0.2826 | 0.281 | 1.01 | -0.0032 | 0.2858 |
| arith | -0.243 | -0.1624 | 1.5 | -0.0044 | -0.2385 |
| compare | 0.0052 | 0.0022 | 2.34 | 0.0006 | 0.0047 |
| code_indent | 0.3092 | 0.0781 | 3.96 | -0.0012 | 0.3104 |
| bracket | 0.3242 | 0.3229 | 1.0 | 0.0013 | 0.3229 |
| langid | 0.3681 | 0.3683 | 1.0 | 0.0023 | 0.3658 |
| sentiment | 0.118 | 0.12 | 0.98 | -0.0001 | 0.118 |
| antonym | -0.0161 | -0.0114 | 1.41 | 0.0018 | -0.0179 |

Mean ablation of the top five attributed neurons, with the task mean as the ablation value, against five size-matched random groups from the same layers. Superadditivity above 1 means the group does more than the sum of its parts — the self-repair signature the single-neuron patching could not detect.

Superadditivity >= 1.3 on tasks with a non-trivial effect: **arith, code_indent**; elsewhere the group is close to the sum of its parts, so repair is not the general story. The largest group effect is **ioi at +0.6261**, and the random groups sit within ±0.005 of zero. Group ablation separates signal from randomness where single-neuron patching could not.

## What this pilot does not show

- Nothing causal about 3B: its session 1 measured cards and selectivity only.
- Nothing about natural text: the corpus is a labelled bank, and the selectivity base rate says the labels are doing too much work.
- Nothing conclusive about dictionaries: the SAE is width 1x, 180 steps, two layers.
- Nothing conclusive about description quality: the model explains itself, and the detection negatives are not matched on frequency or length.
- Nothing about base-to-instruct diffing or utility: stages 7 and 8 were not run.
- No confidence intervals on the headline counts: single seed, and the bootstrap is prompt-level only.
- The local disk (2.1 GB free of 228 GB) is the reason card bands and input-side/link artifacts were disabled with --save-optional 0. That is a documented deviation, not a design choice.

## 3B session 1 · cards and probes (Kaggle T4)

Model **Qwen/Qwen2.5-3B**, profile `first`, 66.2 min on one T4, failed stage: **None**. Cards: 400 prompts across 36 layers, k = 16, tau = 0.01. Probes: 12 labels at 40 examples each.

| layer | neurons with a replicated association | associated pairs | replicated pairs |
|---|---|---|---|
| 0 | 0.661 | 11455 | 9879 |
| 1 | 0.98 | 21938 | 21274 |
| 2 | 0.97 | 20310 | 19354 |
| 3 | 0.921 | 20949 | 19912 |
| 4 | 0.867 | 18812 | 16888 |
| 5 | 0.85 | 18160 | 15992 |
| 6 | 0.833 | 18748 | 16100 |
| 7 | 0.824 | 17277 | 15045 |
| 8 | 0.759 | 14995 | 12333 |
| 9 | 0.742 | 14797 | 12043 |
| 10 | 0.675 | 13011 | 10286 |
| 11 | 0.604 | 10750 | 8664 |
| 12 | 0.615 | 10781 | 8634 |
| 13 | 0.553 | 9705 | 7602 |
| 14 | 0.577 | 10398 | 7902 |
| 15 | 0.544 | 9347 | 7342 |
| 16 | 0.506 | 8486 | 6695 |
| 17 | 0.522 | 8896 | 6939 |
| 18 | 0.493 | 8581 | 6524 |
| 19 | 0.449 | 7849 | 5871 |
| 20 | 0.493 | 8612 | 6493 |
| 21 | 0.48 | 8230 | 6247 |
| 22 | 0.485 | 8576 | 6389 |
| 23 | 0.508 | 9266 | 6847 |
| 24 | 0.567 | 10461 | 7890 |
| 25 | 0.597 | 11079 | 8546 |
| 26 | 0.609 | 11240 | 8829 |
| 27 | 0.651 | 11878 | 9853 |
| 28 | 0.683 | 12105 | 10475 |
| 29 | 0.706 | 12720 | 11121 |
| 30 | 0.746 | 13701 | 12087 |
| 31 | 0.779 | 14518 | 13012 |
| 32 | 0.773 | 14112 | 12862 |
| 33 | 0.781 | 13940 | 12731 |
| 34 | 0.82 | 15061 | 13749 |
| 35 | 0.878 | 17136 | 15787 |

A neuron counts as selective here if any label survives out-of-sample replication, so the number is an upper bound on selectivity. Median across layers **66.8%** of 11,008 neurons, maximum **98.0%**. That is the 0.5B pilot's corpus effect reproduced at 3B: on a labelled bank, most neurons look selective. It does not license a selectivity claim until the real corpus and the null model run.

## 3B session 1 · the domain census (Kaggle T4)

Session 1 captured 400 prompts and probed all 36 layers x 11,008 neurons against 12 labels on a discovery and a held-out split. The arrays were on disk but only one summary curve had been reported; the census below is the rest, computed by `experiments/build.py` straight from `probes_L*.npz` and `stats_L*.npz`.

**H1, materiality.** At tau = 1% the share of material neurons has median **0.979** across layers, range 0.103-1.000. The preregistered bar is 85%; it is cleared on **23 of 36** layers. The layers below it are L1, L2, L3, L4, L5, L6, L7, L30, L31, L32, L33, L34, L35, so H1 holds as a median claim and not as an every-layer claim. The materiality share is computed with the protocol's own definition (`max |a_i| / median ||MLP_out||`), on the pilot bank.

**H2 inputs.** Median association share per cell is 0.086; median replicated share is 0.071; median replication rate (replicated / associated) is 0.898. Associations therefore replicate on unseen phrasings almost whenever they appear, but the association base rate is far above the 10-35% H2 predicts, which is the corpus effect the pilot already flagged. The 36 x 12 map is on `site/census.html`.

**Shortlists against the probes.** Of the 50 strongest attributed neurons per task (500 neurons, 6,000 label cells), 0.103 of label cells replicate — slightly above the 0.071 bank median and far from a shared substrate. Task relevance and domain selectivity are therefore largely different axes in this model, which is a descriptive reading, not a test of H5.

`site/census.html` carries the interactive version: metric switcher over the 36 x 12 heatmap, per-layer inspector, the materiality bars at four thresholds, labels-per-neuron histograms, and the task x label matrix. Data: `site/data/census.json`.

## 3B session 2 · attribution, patching, groups (Kaggle T4)

Model **Qwen/Qwen2.5-3B**, profile `attrib`, 11.0 min on one T4, failed stage: **None**. Battery: 500 pairs built per task, 150 used for attribution and patching, 12 pairs per group-ablation cell. Kept pairs after validity filtering: ioi 481, sva 500, capital 120, arith 500, compare 500, code_indent 323, bracket 89, langid 96, sentiment 500, antonym 99.

| task | gap | clean | corrupt | rho | top restore | random restore | signed ratio |
|---|---|---|---|---|---|---|---|
| ioi | 14.01 | 7.7 | -6.31 | 0.677 | -0.00147 | +0.00011 | -13.3 |
| sva | 10.36 | 6.93 | -3.43 | 0.922 | +0.00256 | -0.00000 | -834.3 |
| capital | 21.5 | 10.64 | -10.86 | 0.337 | +0.00154 | -0.00000 | -1779.7 |
| arith | 3.11 | 3.33 | 0.22 | 0.321 | +0.00325 | +0.00011 | 29.0 |
| compare | 3.55 | 1.61 | -1.94 | 0.925 | +0.00387 | +0.00002 | 210.5 |
| code_indent | 3.31 | 10.92 | 7.61 | 0.734 | +0.00292 | +0.00000 | 669.5 |
| bracket | 17.66 | 9.3 | -8.36 | 0.747 | +0.00315 | -0.00003 | -100.4 |
| langid | 9.45 | 4.74 | -4.71 | 0.646 | +0.00182 | -0.00005 | -37.5 |
| sentiment | 3.69 | -0.43 | -4.13 | 0.913 | +0.00299 | +0.00026 | 11.4 |
| antonym | 7.49 | 3.7 | -3.79 | 0.268 | +0.00144 | -0.00019 | -7.7 |

**H4 is met for the first time.** Median Spearman rho **0.705** against the 0.5 bar, with **7 of 10** tasks at or above it. The failures do not line up with gap size: capital has the largest clean/corrupt gap (21.50) yet rho 0.34, while compare has one of the smallest gaps (3.55) and rho 0.93. Antonym is the only task below the 0.3 floor (0.27). A usable shortlist is therefore a property of the task, not of effect size alone.

**H3 is supported on magnitude, not on the preregistered signed statistic.** Top-neuron restoration is positive on **9 of 10** tasks, and |top|/|random| is >= 3 on **10 of 10** (median 68.9x). The signed ratio's median is -10.5 only because the random control's mean is a signed quantity scattered around zero, so the denominator flips the sign. The pilot's systematically negative restoration did **not** reproduce, which is the result the GPT-2 harness blocker was added to obtain.

### Group ablation, 5-way (E3.5)

| task | 5-way effect | 95% CI | sum of singles | superadditivity | random group | CI excludes 0 |
|---|---|---|---|---|---|---|
| ioi | +0.5072 | [-0.143, +1.526] | +0.5111 | 0.99 | +0.00000 | no |
| sva | +0.1504 | [-0.132, +0.459] | +0.1523 | 0.99 | -0.00156 | no |
| capital | -0.1099 | [-0.343, +0.101] | -0.0210 | 5.23 | +0.00075 | no |
| arith | -0.3952 | [-0.800, -0.062] | -0.3841 | 1.03 | -0.01289 | yes |
| compare | -0.5977 | [-0.738, -0.378] | +0.2311 | -2.59 | -0.00221 | yes |
| code_indent | +1.2240 | [+0.433, +2.011] | +1.1185 | 1.09 | +0.00342 | yes |
| bracket | -2.8548 | [-3.570, -2.178] | -3.1256 | 0.91 | -0.00013 | yes |
| langid | -0.0957 | [-0.396, +0.104] | +0.3333 | -0.29 | +0.00189 | no |
| sentiment | -0.0951 | [-0.186, -0.005] | -0.0911 | 1.04 | -0.00104 | yes |
| antonym | -0.2461 | [-0.378, -0.126] | -0.2546 | 0.97 | -0.00000 | yes |

Five-neuron mean ablation moves the metric far more than single-neuron patching: bracket -2.85, code_indent +1.22, compare -0.60, ioi +0.51. The group CI excludes zero on **6 of 10** tasks, and the group beats its size-matched random control by >= 10x on **10 of 10**. The group sign agrees with the sum of its singles on 8 of 10 — compare and langid flip, so the top-5 set is not simply additive there. Superadditivity stays near 1 except capital (5.23) and compare (-2.59), so the pilot's 'repair is not the general story' holds at 3B.

An interactive explorer for these arrays is at `site/atlas.html` (task chips, layer x neuron-bin heatmap, per-layer neuron bars, rho/effect scatter, group-ablation intervals, top-neuron overlap matrix). It is built from `site/data/atlas.json`, which `experiments/build.py` derives from the `attr_*.npz` matrices.

## 3B session 3 · dictionary, descriptions, causal verification (Kaggle T4)

Session 3 took three pushes, and the split is part of the record: **3a** trained the dictionary (profile `dict`), **3b** ran descriptions, causal verification and the evaluate gate (`dict2`) but died inside `explain` after 21 neurons — a neuron with no positive heldout activation fell into a `cards/topk_L31.npz` branch that session 1 never exported — and **3c** (`dict3`) reran descriptions and the evaluate gate. Causal numbers are 3b's; description numbers are 3c's.

Last push: `explain` 409s exit 0, `evaluate` 4s exit 0.

### Stage 4 · sparse dictionary on the `down_proj` input (H7)

| layer | FVE | L0 | dead | KL spliced | KL zero-MLP | ratio | top-5 share | features for half |
|---|---|---|---|---|---|---|---|---|
| 4 | 0.951171 | 32.0 | 0.493732 | 0.00936368 | 0.0319732 | 0.292861 | 0.547061 | 7.0 |
| 12 | 0.82122 | 28.5339 | 0.228924 | 0.0706631 | 0.133487 | 0.529363 | 0.11994 | 242.0 |

Width **1× d_mlp** (11,008 features), k = 32, 1200 steps, 4,733 heldout tokens. The protocol asks for 8×; 8× does not fit beside a 3B model in fp32 with Adam on a 16 GB T4, and the run records the width it used rather than pretending otherwise.

FVE is high at both layers (0.951 and 0.821), but the dead-feature fraction is **49.4%** at L4 and 22.9% at L12: at 1× width half of L4's dictionary never fires, so 'the dictionary reconstructs the activations' is true while 'every feature is used' is false. Spliced-in KL is the gate that matters: replacing the activation with its reconstruction costs 0.29× (L4) and 0.53× (L12) of the KL that zeroing the whole MLP costs. The dictionary is a partial model of what the network uses, not a substitute for it. **H7 is missed on both clauses**: the protocol wants ≤5 features to explain half of the variance for ≥50% of neurons, and these layers deliver 46.8% at L4 and 0.03% at L12, and it wants spliced KL under 10% of the MLP-ablation KL where this dictionary costs 29% and 53%.

The neuron feature spectrum separates the two layers sharply: a median of **7** features carries half of an L4 neuron's write variance (top-5 share 0.55, 47% of neurons need ≤5 features), against **242** features at L12 (top-5 share 0.12). Early-layer neurons are close to monosemantic under this dictionary; middle-layer neurons are not, and calling one neuron one feature there would be wrong.

### Stage 5 · automated descriptions

| task | neurons | median simulation ρ | median detection AUC | median fuzz accuracy |
|---|---|---|---|---|
| ioi | 10 | 0.048 | 0.203 | 1.0 |
| sva | 10 | 0.015 | 0.25 | 1.0 |
| capital | 12 | 0.098 | 0.406 | 1.0 |
| arith | 10 | -0.184 | 0.094 | 1.0 |
| compare | 10 | -0.081 | 0.281 | 1.0 |
| code_indent | 10 | -0.098 | 0.344 | 1.0 |
| bracket | 10 | -0.054 | 0.172 | 1.0 |
| langid | 8 | -0.047 | 0.25 | 1.0 |
| sentiment | 12 | -0.108 | 0.344 | 1.0 |
| antonym | 8 | -0.049 | 0.281 | 1.0 |

Backend `local` (the checkpoint explaining itself; a hosted explainer was unavailable, as in the pilot), cards rebuilt from the logit lens plus a live heldout capture, because session 1 did not export its top-activation examples. Across 100 neurons: median ρ **-0.050**, median detection AUC **0.250**, median fuzz accuracy 1.00. **The description gate is not met.** A detection AUC near 0.5 means the description does not separate firing from non-firing snippets, and fuzz accuracy near 1.0 with AUC near 0.5 is the signature of an explainer that answers 'no' to every probe rather than one that locates the token. The descriptions are also one or two tokens long ('err', '#', ' the'), the same degeneracy the 0.5B pilot produced. The honest reading is that this backend cannot write usable neuron descriptions at 3B, not that the neurons are indescribable.

### Stage 6 · causal verification (H6)

| check | value |
|---|---|
| neurons tested | 110 |
| verified (ablate or clamp) | 60 (54.5%, 95% CI 45.24%–63.54%) |
| ablate pass | 51 (46.4%) |
| clamp pass | 23 (20.9%) |
| mean/zero sign agreement | 109 / 110 |

**H6 is met on the point estimate and not on its interval.** The bar is 50% of described neurons passing a directional test; 60/110 = 54.5% clears it, but the Wilson interval [45.2%, 63.5%] straddles 50%, so the result is 'at the bar' rather than 'above it'. Necessity holds for 51 of 110 neurons: mean-ablating the neuron moves the task metric by about the attributed amount, with the opposite sign, and the bootstrap 95% CI excludes zero. Clamping to ±3 sd is much weaker (23 of 110), so the shortlist is better read as 'these neurons are used' than as 'these neurons are sufficient'. Sign agreement between mean and zero ablation is 109/110, which is the robustness check the protocol asks for: the effects are not off-distribution artifacts.

### Stage 7 · the evaluate gate

| gate | value |
|---|---|
| H1 coverage at τ=1% | 0.8489 |
| H6 causal pass | 60/110 = 0.545 [0.452, 0.635] |
| H5 polysemy, median loadings | 1.0 (share >1: 0.084) |
| H7 neurons with ≤5 features for half | 0.234 (median over layers) |
| H7 spliced KL ratio, median | 0.411 |
| description ρ, median | -0.050 |
| description AUC, median | 0.250 |
| neurons in the census | 396,288 |

**H1 misses by 0.001.** Coverage is 0.8489 against the 0.85 bar — the closest miss in the programme, and it is a miss: the 3B census puts 84.9% of 396,288 neurons above the 1% materiality threshold, so 'most neurons are material' holds in the loose sense and fails the preregistered threshold. The per-layer spread behind that number is on the census page, and it is wide: the bar is met in 23 of 36 layers.

**H5 is missed.** The protocol predicted a median of ≥2 task loadings per shortlisted neuron and set <1.5 as failure; the measured median is 1.0, with only 8.4% of 9,705 shortlisted neurons loading on more than one task. At the shortlist level these neurons are specialists, not polysemantic hubs, which is the opposite of what the protocol expected.

Two checks in this gate are **not run**, and are reported as absent rather than as passes: the lexical competitor needs a `lexical.json` that no session produced (`lexical` is empty), and the token-level MI analysis has no artifact (`token_mi` is empty). The probe permutation nulls are present (36 label shuffles, mean AUC 0.500), and they confirm the probe AUCs are not a permutation artifact.

## 3B session 4 · base vs Instruct, neuron by neuron (Kaggle T4)

E7.1 runs one corpus pass per checkpoint and pairs the two: the same prompt through base and Instruct, so every token position is its own control and no alignment is needed. The unit of measurement is **firing density** (the share of real token positions where a neuron's activation is above zero), per neuron per layer, plus the layer's residual RMS for the gain control.

| item | value |
|---|---|
| base | `Qwen/Qwen2.5-3B` |
| instruct | `Qwen/Qwen2.5-3B-Instruct` |
| prompts (identical set) | 1100 |
| corpus tokens | 36,959 base / 36,959 instruct |
| max length | 128 |
| diff neurons | 96405 (24.327% of 36 x 11,008) |
| wall time | 4.7 min via profile `diff` |

| layer | residual RMS gain | null 99% threshold | diff neurons | median abs delta density | share not gain-explained | strict diff |
|---|---|---|---|---|---|---|
| 0 | 0.998 | 0.0076 | 1172 | 0.0075 | 0.047 | 55 |
| 1 | 0.982 | 0.0567 | 149 | 0.0 | 0.591 | 88 |
| 2 | 0.988 | 0.0225 | 974 | 0.0 | 0.625 | 609 |
| 3 | 1.018 | 0.0172 | 3236 | 0.0058 | 0.467 | 1511 |
| 4 | 1.016 | 0.02 | 4302 | 0.0122 | 0.391 | 1680 |
| 5 | 1.015 | 0.0248 | 3560 | 0.0152 | 0.185 | 657 |
| 6 | 1.014 | 0.01 | 3034 | 0.0106 | 0.298 | 905 |
| 7 | 1.012 | 0.0091 | 3018 | 0.0107 | 0.342 | 1033 |
| 8 | 1.011 | 0.0085 | 3203 | 0.0123 | 0.313 | 1003 |
| 9 | 1.009 | 0.0087 | 3021 | 0.012 | 0.278 | 841 |
| 10 | 1.008 | 0.0092 | 2961 | 0.0121 | 0.147 | 434 |
| 11 | 1.008 | 0.01 | 2166 | 0.01 | 0.083 | 180 |
| 12 | 1.006 | 0.0093 | 2475 | 0.0108 | 0.084 | 209 |
| 13 | 1.004 | 0.0103 | 2014 | 0.0097 | 0.067 | 134 |
| 14 | 1.003 | 0.0102 | 2175 | 0.0104 | 0.076 | 166 |
| 15 | 1.003 | 0.0112 | 2065 | 0.0098 | 0.108 | 223 |
| 16 | 1.003 | 0.01 | 1928 | 0.0097 | 0.106 | 204 |
| 17 | 1.004 | 0.0118 | 2583 | 0.0111 | 0.185 | 478 |
| 18 | 1.005 | 0.0123 | 3090 | 0.0122 | 0.221 | 684 |
| 19 | 1.007 | 0.0111 | 3020 | 0.0117 | 0.236 | 714 |
| 20 | 1.007 | 0.0127 | 3783 | 0.0139 | 0.265 | 1001 |
| 21 | 1.007 | 0.0144 | 3293 | 0.0126 | 0.203 | 669 |
| 22 | 1.006 | 0.0114 | 3005 | 0.0121 | 0.197 | 593 |
| 23 | 1.005 | 0.0134 | 2943 | 0.0116 | 0.229 | 673 |
| 24 | 1.004 | 0.0139 | 2878 | 0.0115 | 0.262 | 753 |
| 25 | 1.004 | 0.0155 | 3190 | 0.0122 | 0.276 | 881 |
| 26 | 1.003 | 0.0122 | 2719 | 0.0112 | 0.297 | 808 |
| 27 | 1.001 | 0.0125 | 2418 | 0.0105 | 0.231 | 558 |
| 28 | 0.994 | 0.0103 | 2033 | 0.0098 | 0.174 | 354 |
| 29 | 0.991 | 0.0099 | 1909 | 0.0093 | 0.134 | 256 |
| 30 | 0.986 | 0.0137 | 2222 | 0.0098 | 0.202 | 449 |
| 31 | 0.972 | 0.0168 | 3505 | 0.0133 | 0.23 | 805 |
| 32 | 0.944 | 0.0123 | 2889 | 0.0118 | 0.376 | 1087 |
| 33 | 0.935 | 0.0122 | 2242 | 0.0101 | 0.511 | 1146 |
| 34 | 0.937 | 0.0119 | 2522 | 0.011 | 0.569 | 1435 |
| 35 | 0.939 | 0.0165 | 4708 | 0.0169 | 0.6 | 2823 |

The largest single shift is layer 1 neuron 4711: firing density moves from 0.0238186 to 0.992994 (Δ 0.969175). The reported set is filtered twice: the paired sign-flip null (99th percentile, per layer) and a split-half stability check, so a neuron that moves in one half of the corpus and not the other is not reported.

The diff is not spread evenly: layer 35 carries 4708 diff neurons against 149 at layer 1.

**The gate.** Instruction tuning also changes the layer-norm gain, so a naive diff would report 'neurons grew' everywhere. The control predicts the magnitude change a pure gain would produce, `(g - 1) * meanabs_base`, and a diff neuron counts as not gain-explained only when its observed growth departs from that prediction by more than 20%. Across the layers that have any diff at all, the share not explained by gain ranges from 0.0469283 to 0.625257, and the stage verdict is **weak**.

**Which behaviour moved.** The eight battery tasks give a per-task density shift, so a diff neuron can be attached to a task rather than to 'the corpus'. Rows below are the tasks whose neurons moved most at the four sampled layers.

| layer 4 task | mean |Δ| | share moved >0.05 | top neuron | its Δ |
|---|---|---|---|---|
| ioi | 0.036894652992486954 | 0.2511809593023256 | 6495 | -0.49447697401046753 |
| sva | 0.03654036298394203 | 0.22638081395348839 | 7888 | 0.5998903512954712 |
| compare | 0.03505215421319008 | 0.22683502906976744 | 7888 | 0.6062049865722656 |
| capital | 0.0332743339240551 | 0.23155886627906977 | 7888 | 0.4849734902381897 |

| layer 12 task | mean |Δ| | share moved >0.05 | top neuron | its Δ |
|---|---|---|---|---|
| compare | 0.03679521754384041 | 0.26208212209302323 | 3640 | 0.34623971581459045 |
| antonym | 0.033066727221012115 | 0.22492732558139536 | 1027 | 0.32147789001464844 |
| sentiment | 0.031016947701573372 | 0.20294331395348839 | 9804 | 0.2459087371826172 |
| capital | 0.028815893456339836 | 0.17005813953488372 | 9224 | -0.2506510019302368 |

| layer 24 task | mean |Δ| | share moved >0.05 | top neuron | its Δ |
|---|---|---|---|---|
| compare | 0.046023741364479065 | 0.3601017441860465 | 10183 | 0.4036915898323059 |
| antonym | 0.04126901552081108 | 0.31695130813953487 | 9283 | -0.32646432518959045 |
| capital | 0.040231283754110336 | 0.2884265988372093 | 8374 | 0.28659653663635254 |
| sentiment | 0.036691442131996155 | 0.2727107558139535 | 8163 | 0.2572581171989441 |

| layer 30 task | mean |Δ| | share moved >0.05 | top neuron | its Δ |
|---|---|---|---|---|
| compare | 0.04485196992754936 | 0.3429324127906977 | 6805 | -0.3443966209888458 |
| antonym | 0.03998754546046257 | 0.307140261627907 | 2586 | 0.4178803861141205 |
| capital | 0.037436701357364655 | 0.25944767441860467 | 3467 | 0.2732679545879364 |
| sentiment | 0.03353864699602127 | 0.23419331395348839 | 2145 | -0.21797499060630798 |

**What is not here.** The refusal rows are not measurable: the base checkpoint was never trained to refuse, so there is no base-side behaviour to subtract. The paired crosscoder (E7.2, layers 12 and 24, width 16k, 25M paired tokens) did not run; with two 3B checkpoints resident it does not fit beside this stage on a 16 GB T4, and the corpus this stage can measure is 36,959 tokens, not 25M. Both are recorded as absent in the summary rather than as null results.

**Scale, stated plainly.** The protocol sizes E7.1 at 3M tokens per checkpoint. The corpus available to the run is 1100 prompts (36,959 tokens at the prediction corpus), so this is a two-orders-of-magnitude smaller sample. The statistics are paired and the nulls are exact for the sample measured, but a neuron that moves only on rare inputs can hide here.

## 3B session 5 · utility — steering, unlearning, pruning (Kaggle T4)

The stage gates on one rule: a utility result without a matched random-direction control is not reported. Each arm below therefore carries its own control, and a win means the arm's effect and the control's effect do not overlap at zero.

### E8.1 Steering from a verified card

| verified neuron | own Δ metric | random-neuron Δ | lens-matched Δ | beats random | beats lens |
|---|---|---|---|---|---|
| code_indent L34·1907 | 0.729 | 0.014 | 0.843 | True | False |
| bracket L32·5364 | 0.351 | -0.0 | -0.192 | True | True |
| sva L30·4685 | 1.055 | -0.018 | 1.109 | True | False |
| sentiment L35·9655 | 1.191 | 0.356 | -1.217 | True | False |
| compare L26·3287 | 0.104 | 0.011 | 0.012 | False | False |

**4 of 5** verified neurons move the task metric further than a norm-matched random neuron in the same layer, and **1 of 5** beat the lens-matched neuron — a different neuron in that layer whose write already points along the answer direction. The gap between those two numbers is the finding: clamping a verified neuron beats a random neuron, but a clamp in the right *direction* does at least as well, so most of the effect is accounted for by where the write points rather than by which neuron was named.

### E8.2 Unlearning one fact

| arm | fact suppression | general loss Δ % | capability Δ (mean abs) |
|---|---|---|---|
| top5_attribution | 0.0061 | 0.01 | 0.028 |
| random5 | -0.0003 | 0.01 | 0.0041 |
| norm_matched5 | -0.0001 | 0.03 | 0.0037 |

Fact: task `capital` over 20 prompts, baseline margin 10.4008. The preregistered rule wants ≥80% suppression with a general-loss change inside 2%: **not met**. The SAE-feature arm is not run because session 3 exported the dictionary's scores rather than its weights, so there is no feature to ablate.

### E8.3 Prune 30%

| arm | held-out loss Δ % | capability Δ (mean abs) |
|---|---|---|
| score | 44.5979 | 0.855903 |
| random | 63.7471 | 1.13086 |
| magnitude | 302.225 | 5.36509 |

Score: mean |attribution| over tasks x write norm. Rate 30% (118872 neurons). Score arm minus random: **-19.1493 pp** of held-out loss; the rule asks the score arm to be better (a negative number), so the claim is **supported** on this single split. a single held-out split; the CI on this gap is not reported because it needs a per-prompt bootstrap this arm did not run Recovery after pruning is not run.

## 3B session 6 · provenance ledger (S9 / E9.1)

Generated by `experiments/provenance.py` from the five run directories. A run id is a digest of that run's status, manifest, timings and artifact hashes, so editing a byte changes the id. Every file under each run is hashed; the field matrix reports what the run wrote down, not what it should have written down.

| run id | session | stages | fields fully recorded | artifacts | MB |
|---|---|---|---|---|---|
| S1-4460aea473 | S1 | Cards + probes | 6/13 | 120 | 113.1 |
| S2-b276abb1eb | S2 | Attribution, patching, groups | 9/13 | 17 | 8.6 |
| S3-e2823a8ac8 | S3 | Dictionary, descriptions, causal, evaluate | 9/13 | 145 | 123.1 |
| S4-7f80209947 | S4 | Base vs Instruct (E7.1) | 8/13 | 9 | 0.4 |
| S5-289a6631d4 | S5 | Utility (E8.1-E8.3) | 9/13 | 7 | 0.1 |

**15 of 15** published headline numbers resolve to a JSON pointer in a run artifact and match at the precision the site prints. **41 of 65** schema field slots are fully recorded across the five runs; the rest are partial or missing, and the missing ones are named:

- `model_hash` is missing for all five runs. The checkpoint id is recorded; no digest of the weights, config or tokenizer is. A reader can trace a number to its artifact, but cannot pin the model that produced the artifact.

- S1 exported no `manifest.json`, so its corpus hash, seed and dtype/device are missing rather than inherited from the other sessions.

- `code_commit` is a digest of the source tree, not a commit: the workspace is not a git repository.

- The DOF table is pinned once in `experiments/frame.json` and referenced by digest; no run artifact copies it.

- Every run's `metrics_ci` is partial: some published numbers are point estimates and are marked as such on their pages.


The ledger's own decision rule is inverted from the usual one: a number without provenance is not published, so the audit lists the unbound rows instead of omitting them. There are none at this build; the caveats above are about reproduction, not traceability.
