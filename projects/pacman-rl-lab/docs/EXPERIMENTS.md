# Experiment protocol

## Controls

- Every run has a seed and a manifest with the full train/env/agent config.
- Held-out evaluation is deterministic (`explore=False`) on a fresh board at each
  requested level.
- The evaluated agent is the current online network; no evaluation-time learning.
- Reward mode is recorded. Do not compare `shaped` returns with `score` returns.

## Level curriculum

The arcade ladder is not just a difficulty label; it changes ghost speed, fright
duration, scatter windows, fruit value and release pressure. Two protocols are
supported:

1. **Single board** — `--levels 1` for an ablation or debugging.
2. **Full ladder (default)** — `--levels 1-20 --eval-levels 1-20`. Every board is
   in both the reset pool and the held-out sweep. Ranges are expanded, so
   `1,3,5-8` is also valid. Episodes rotate starting levels; the in-game board
   still advances on a clear.

Report the per-level sweep from `levels.json`, not only the aggregate training
mean. A run that improves on L1 while collapsing on L20 has not learned a
level-robust policy.

## Speed

`--speed 200` is a ceiling, not a promise. Compare `speed_target` with
`speed_achieved` and samples/s. For throughput claims, run the same config with
`--speed 0` and report decisions/s; for dashboard readability use `--speed 200`.
The pacer sleeps at most 50 ms per tick, so a slow learner is never slowed
further.

## Continue

`--checkpoint-interval` is measured in absolute decisions. A resumed run:

- restores weights/table, optimizer, episode count and RNG state;
- starts at the checkpoint step, not zero;
- treats `--steps` as additional decisions;
- appends to the JSONL streams and preserves `resume_count` in the manifest.

For a fair comparison, keep the level pool and evaluation sweep identical across
the original and continued segments. The generated command in the dashboard
already carries the run's level string.

## Kaggle CPU

The kernel is CPU-only and has no internet. Attach the private
`pacman-rl-lab-src` dataset, push `kaggle/`, then download `runs/` from the kernel
output. For multi-session continuation, upload the run directory as a Kaggle
dataset and mount it at the same `--run-dir`.

The campaign kernel runs every algorithm on `1-20`, not a hand-picked subset:

| Run | Algorithm | Step ceiling | Levels |
|---|---|---:|---|
| control | tabular_q | 250k | 1-20 |
| on-policy control | tabular_expected_sarsa | 250k | 1-20 |
| value baseline | dqn | 100k | 1-20 |
| value baseline | double_dqn | 100k | 1-20 |
| value baseline | dueling_dqn | 100k | 1-20 |
| distributional | rainbow | 80k | 1-20 |
| frontier | bbf | 80k | 1-20 |
| policy contrast | ppo | 150k | 1-20 |

These are budgets, not results. Report the actual final eval and per-level sweep
from each run.

## Known failure modes

- **Truncation looks like death.** `max_decisions > 0` ends the episode early;
  inspect `terminated` vs `truncated` and the death count. The campaign leaves
  `max_decisions=0` and asserts `full_game=true` in every replay summary.
- **Sparse reward never starts.** `epsilon` decays by environment steps, but a
  replay buffer below `min_replay` produces no updates.
- **Q scales are not scores.** `q_max` is in reward units; use the score curve for
  game performance.
- **Level leakage.** Evaluating only on levels in the training pool is not a
  held-out level test. Add an unseen level such as 21.
- **Speed target overclaim.** At 200× the learner may only achieve a small
  fraction; quote `speed_achieved`.
