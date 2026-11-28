# PAC//LAB — reinforcement learning on an independent 1980 Pac-Man

A self-contained Pac-Man arcade-rules simulator and reinforcement-learning
observatory. No ROM, no emulator package, no code imported from another project.
The maze, ghost AI, mode scheduler, rewards and training loops are implemented in
this directory and tested here.

The agent ladder is cumulative:

```
tabular Q / Expected SARSA  →  DQN  →  Dueling  →  Rainbow  →  BBF
                                      ↘  PPO (policy-gradient contrast)
```

Every training run writes the data the static dashboard reads: reward curves,
Q/V statistics, TD error, counterfactual Q/V maps, eligibility-trace credit maps,
evaluation replays, per-level sweeps, and atomic checkpoints.

## Quick start

```bash
cd pacman-rl-lab
python3 -m venv --system-site-packages .venv   # torch/numpy must already exist
.venv/bin/pip install -e .
.venv/bin/pacman-rl doctor

# a short run on the arcade ladder
.venv/bin/pacman-rl train --algo dqn --steps 2000 --minutes 4 \
  --levels 1,2,3 --eval-levels 1,2,3 --speed 200

# dashboard
.venv/bin/pacman-rl serve --port 8787
# open http://127.0.0.1:8787/web/
```

`--levels` is the pool of fresh starting levels used between training episodes.
`--eval-levels` is the held-out sweep. The game itself still advances to the next
level when a board is cleared; the pool controls which boards the learner sees.

### Ladder training

`--progression ladder` turns the pool into a board ladder instead of a rotation:
every episode starts on **level 1**, and the only way up is to clear a board —
clear level 1 and the same game continues on level 2, then 3, and so on, exactly
like a player working through the arcade. The run ends on the top level of
`--levels` (`--levels 1-20` gives a 20-board ladder), and a lost game restarts
back at level 1 with the learner keeping everything it has learned.

```bash
# walk the ladder: clear L1 to reach L2, L2 to reach L3
.venv/bin/pacman-rl train --algo rainbow --steps 200000 --progression ladder \
  --levels 1-5 --eval-levels 1-20

# pin a ladder of exactly three boards (game ends after L3 is cleared)
.venv/bin/pacman-rl train --algo dqn --steps 50000 --progression ladder --levels 1-3
```

`--progression cycle` (the default) keeps the earlier behaviour of spreading
episodes across the pool so every board gets trained. Progress is reported per
episode as `level=… cleared=… next=L…`, and `levels_cleared` is logged every
metric interval, so the ladder's depth is visible while the run is going.

## Level ladder

The simulator implements the arcade level-dependent rules rather than only level 1:

| System | Level-dependent behaviour |
|---|---|
| Pac-Man speed | 80% (L1), 90% (L2–4), 100% (L5+) of the base tile rate; 90–100% while frightened |
| Ghost speed | 75% (L1) rising toward 95% (L5+); tunnel cap 40%; frightened 50%; eyes 150% |
| Cruise Elroy | Blinky gains speed when few pellets remain |
| Scatter/chase | 7/20 s windows at L1–4, compressed from L5; frightened pauses the scheduler |
| Frightened time | 6 s (L1) down to 0 s by L18, with the original combo scoring |
| Fruit | 100 → 300 → 500 → 700 → 1000 → 2000 → 3000 → 5000 by level |
| Release rules | Blinky, Pinky, Inky and Clyde use their own dot counters and timers |
| Board | Same 28×31 maze, 244 collectibles, four energizers, tunnel wrap |

Levels 1–255 are valid. Use `--levels "" --start-level 7` to pin a single board
anywhere on the ladder. The default CLI and Kaggle campaign cover **all 20
levels**: `--levels 1-20 --eval-levels 1-20`. Ranges (`1-20`, `5-8`) are accepted,
so a targeted curriculum is still one flag away.

The dashboard's **Arcade level ladder** is generated from `levels.json`, which is
written at every evaluation sweep. It shows the best score, pellets eaten, deaths
and cleared status on each evaluated board, plus the maximum level reached in
training.

## Full-game episodes (no 140-step cap)

`--max-decisions 0` is the default and means **play until Game Over**: all lives
lost, or the board sequence is exhausted. Episodes are not cut after 140 or 700
decisions; those were early smoke-test caps and no longer exist in any default,
documented command, exported manifest or Kaggle setting. Evaluation replays also
capture every decision by default (`max_replay_frames = 0`), so the replay slider
spans the whole episode.

The manifest and every evaluation row record the cap explicitly:

```json
{ "max_decisions": 0, "full_game": true, "truncated": false }
```

A positive `--max-decisions` is opt-in only, and any resulting truncation is
visible as `truncated: true` / `GAME END: CAPPED` in the dashboard. The regression
test `tests/test_full_game.py` enforces the default and checks that replay frames
cover the entire episode.

## Training speed: `0` = unthrottled, `200` = 200× target

`--speed` is a wall-clock target as a multiple of real time. `--speed 200` asks
for 200 seconds of simulation per second, i.e. 12,000 game frames/s. If the
learner is slower than that, the pacer does not fabricate progress and does not
sleep; it reports the **achieved** multiplier. Both `speed_target` and
`speed_achieved` are written to `live.json` and `metrics.jsonl`, and the dashboard
shows them next to samples/s.

```bash
# maximize throughput: leave the pacer off
.venv/bin/pacman-rl train --algo rainbow --steps 200000 --levels 1,2,3,5,8 --speed 0

# a watchable live stream with a 200x ceiling
.venv/bin/pacman-rl train --algo rainbow --steps 200000 --levels 1,2,3,5,8 --speed 200
```

The replay player has independent 0.5×–200× playback controls. At 200× it skips
intermediate replay frames instead of dropping board updates, so a long evaluation
can be reviewed without changing the stored trajectory.

## Continue / resume

Checkpoints are written atomically every `--checkpoint-interval` steps. A v2
checkpoint contains the agent weights/table, optimizer, progress counters, step
and Torch/NumPy RNG state. Resume is exact enough to continue the same run:

```bash
# --steps is the number of ADDITIONAL decisions when resuming
.venv/bin/pacman-rl continue \
  --run-id dqn-20261025-143000-s7 \
  --steps 50000 \
  --levels 1-20 \
  --eval-levels 1-20 \
  --speed 200 \
  --minutes 480
```

`continue` is `train --resume` plus a required run id. It opens the existing run
directory, restores the latest checkpoint, appends to `metrics.jsonl` and
`episodes.jsonl`, updates the absolute target (`resumed_from_step + steps`), and
keeps the manifest's `resume_count`. Older raw checkpoints are accepted and start
their step count at the manifest's summary step.

To continue a run on Kaggle after a session ends, upload the run directory back
as a dataset and mount it at the same `--run-dir`; the script kernel's default
`PACMAN_RESUME=1` then picks up `checkpoints/latest.pt`.

## What the dashboard shows

| Surface | Meaning |
|---|---|
| Score / reward | training mean, held-out evaluation, baseline delta |
| Critic / Q | Q max, V mean, TD magnitude; PPO shows critic V and entropy |
| Loss / ε | Huber or C51 loss, policy/value loss, KL, exploration |
| Pellets & survival | pellets, ghosts eaten, episode length, deaths |
| Board | live simulator state or evaluation replay, with ghost targets |
| Q map | counterfactual max-action value at every reachable tile |
| V map | counterfactual state value at every reachable tile |
| Credit | backward eligibility-trace attribution along the visited path |
| Visits | how often each tile was visited in the traced episode |
| Policy | action probabilities or argmax policy arrows |
| Level ladder | per-level sweep and level reached in training |
| Run anatomy | manifest config, algorithm mechanisms, continuation command |

The counterfactual maps are real probes, not screenshots: a cloned game state is
frozen, Pac-Man is teleported to each reachable tile, and the agent is queried.
The credit map is explicitly an eligibility-trace view
(`(γλ)^(k−t)`), not a causal claim.

## Artifacts

```
runs/<run-id>/
  manifest.json          provenance, config, status, summary
  metrics.jsonl          training and evaluation rows (absolute step)
  episodes.jsonl         completed training/eval episodes
  live.json              latest pollable state + metrics
  levels.json            per-level evaluation sweep
  maze.json              static 28×31 board
  replay_latest.json     evaluation trajectory
  snapshot_latest.json   Q/V + credit probe
  replays/ snapshots/    step- and level-tagged copies
  checkpoints/latest.pt  resumable v2 checkpoint
```

Writes that the page polls are atomic (`tmp` + `os.replace`). JSONL tails tolerate
a killed process. The dashboard is static HTML/CSS/JS and has no build step.

## Kaggle CPU

The heavy runs are designed for Kaggle's CPU notebooks.

1. Upload the source dataset:

```bash
cd pacman-rl-lab
python3 scripts/kaggle_push.py --no-kernel
```

2. Push the script kernel:

```bash
kaggle kernels push -p kaggle/
kaggle kernels status shariq101/pac-man-rl-lab-cpu
```

The kernel is `kaggle/train_cpu.py`, CPU-only, no internet. Its default is a
**single all-algorithm campaign**, not one tabular run:

```
--algo all  --levels 1-20  --eval-levels 1-20
--speed 200  --resume  --max-decisions 0
--total-minutes 660
```

The campaign trains, in order:

| Algorithm | Step ceiling | Wall-clock ceiling |
|---|---:|---:|
| tabular Q | 250,000 | 20 min |
| Expected SARSA | 250,000 | 20 min |
| DQN | 100,000 | 60 min |
| Double DQN | 100,000 | 60 min |
| Dueling DQN | 100,000 | 60 min |
| Rainbow | 80,000 | 60 min |
| BBF | 80,000 | 60 min |
| PPO | 150,000 | 45 min |

Each algorithm has its own run id (`kaggle-<algo>-full`) and checkpoint, so a
failed or time-limited agent does not block the rest. Every episode is full
length (`max_decisions=0`), and every run evaluates all 20 levels. The campaign
writes `runs/campaign.json` and exits non-zero only if an algorithm raised.
`--algo dqn` runs just one agent; `--smoke` validates all eight quickly.

Download the artifacts and serve them locally:

```bash
kaggle kernels output shariq101/pac-man-rl-lab-cpu -p kaggle/output
cp -R kaggle/output/runs/* ./runs/
.venv/bin/pacman-rl index
.venv/bin/pacman-rl serve
```

`kaggle/train_cpu.py` can also be run directly against the local `src/` tree for
a no-Kaggle smoke test:

```bash
.venv/bin/python kaggle/train_cpu.py --steps 200 --minutes 2 --run-dir /tmp/kaggle-run --speed 200
```

### Verified remote run

The CPU kernel was actually executed on Kaggle (not merely configured). The
verified run is `kaggle-cpu-full`: 20,000 decisions across
`1,2,3,5,8,12,16,20`, evaluated at `1,5,10,15,20`, with **no decision cap**
(`max_decisions: 0`). It completed in 36.46 s at 549 decisions/s and 51 training
episodes. The 200× pace target was not saturated on that CPU (achieved 36.6×,
`pacer_slept_s=0`), so the run was throughput-bound rather than artificially
slowed. Every training episode ended by Game Over rather than truncation. Its
held-out score rose from 40 at the baseline to 380 on levels 5–20 (L1: 290); the
per-level sweep, full replays and Q/V maps are in `runs/kaggle-cpu-full/`. The
production kernel default is Rainbow; the tabular run is the inexpensive
end-to-end proof that the Kaggle path, level pool and artifact contract work.

The kernel log and downloaded `runs/` are under `kaggle/output/` after:

```bash
kaggle kernels output shariq101/pac-man-rl-lab-cpu -p kaggle/output
```

## Kaggle GPU: BBF-XL

`bbf_xl` is the GPU-scale learner: the Rainbow/BBF recipe (double Q, dueling,
C51, noisy nets, prioritised replay, 5-step returns, self-predictive auxiliary
loss, periodic head resets) on a wider residual convolutional encoder.

| | `bbf` (CPU) | `bbf_xl` (GPU) |
|---|---|---|
| encoder | 3-layer conv, width 32 | 2 residual stages, width 96, latent 512 |
| parameters | ~0.8M | ~2.6M |
| batch / replay | 64 / 30k | 128 / 80k |
| updates | 1 per 4 decisions | 2 per 2 decisions |
| returns | 3-step | 5-step |
| precision | fp32 | fp16 autocast + grad scaler on CUDA |

Mixed precision only engages on CUDA; on CPU/MPS the same code runs in fp32
(the gradient scaler is disabled, not bypassed), so the preset is testable
anywhere but is sized for a GPU.

```bash
# local smoke (falls back to CPU, ~15 decisions/s at this width)
.venv/bin/python kaggle/gpu_bbf/main.py --steps 300 --minutes 2 \
  --run-dir /tmp/rlcheck --run-id gpu-bbf-smoke --fresh

# or through the CLI
.venv/bin/pacman-rl train --algo bbf_xl --device auto --steps 20000 --minutes 60 \
  --levels 1-20 --eval-levels 1-20
```

The Kaggle kernel is `kaggle/gpu_bbf/` (`enable_gpu: true`, `machine_shape`
`NvidiaTeslaT4`). It trains on the **20-board ladder** (`--progression ladder`,
the kernel default: each game starts on level 1 and climbs only by clearing
boards), evaluates every level with full-length episodes, and writes
`runs/kaggle-gpu-bbf-xl/` plus `runs/gpu_bbf_campaign.json` with the device, GPU
name, progression and wall-clock result. Pass `--progression cycle` to the kernel
for the rotation used by earlier runs.

The kernel probes CUDA with a small matmul before training. Kaggle still hands
out P100s (compute capability 6.0) that current PyTorch wheels no longer build
kernels for, which fails with "no kernel image is available"; the probe turns
that into a CPU fallback and a recorded warning instead of a dead run. Delete
`machine_shape` if your account cannot select T4.

```bash
python3 scripts/kaggle_push.py --no-kernel            # refresh the source dataset
python3 scripts/kaggle_push.py --skip-dataset --kernel-dir kaggle/gpu_bbf
kaggle kernels status shariq101/pacman-rl-bbf-xl-gpu
kaggle kernels output shariq101/pacman-rl-bbf-xl-gpu -p kaggle/output-gpu
```

Budget defaults for the GPU kernel: 400k decisions, 480 minutes, seed 11, no
decision cap. Evaluation is expensive for this encoder (a 20-level sweep at
width 96 runs about 13 s per level on four CPU threads), which is another
reason the kernel is GPU-targeted.

## Algorithm notes and honest scope

- **Tabular Q / Expected SARSA** use a bounded discretisation of the visible game
  state. They are the control experiment, not a competitive Pac-Man agent.
- **DQN, Double DQN, Dueling** share the convolutional grid encoder, replay and
  target network. Double Q is on by default for DQN.
- **Rainbow** combines double Q, dueling, 3-step returns, prioritized replay,
  C51 and noisy layers. The temperature/threshold are CPU-scaled.
- **BBF** adds a self-predictive auxiliary objective and periodic reinitialisation
  at reduced width. It is an explicit small-scale implementation, not a claim of
  paper-scale parity.
- **BBF-XL** is the GPU-scaled variant: residual encoder, 5-step returns, larger
  replay and batch, fp16 autocast. The CUDA path is unit-tested with autocast
  disabled locally; a full GPU campaign still has to run on Kaggle.
- **PPO** is a clipped actor-critic with GAE and 8 synchronous environments. It
  deliberately reports no fabricated Q values.
- Motion is a 60 Hz fixed-timestep continuous approximation with centre snapping,
  not a cycle-exact Z80 port. Cue animations are compressed. The reward contract
  is in `src/pacman_rl/env.py` and is logged per component.
- This is a training/observability lab, not a claim of superhuman Pac-Man play.
  Reported scores are the scores actually produced by the run artifacts.

## Layout

```
src/pacman_rl/
  game/maze.py          static arcade board, ghost specs, tunnel geometry
  game/engine.py        deterministic 60 Hz game, four ghosts, levels
  env.py                Gymnasium-style wrapper, rewards, observations
  features.py           tabular key, action labels
  agents.py             tabular + DQN family (+ Rainbow/BBF/BBF-XL switches)
  agents_ppo.py         clipped PPO / GAE
  probes.py             counterfactual Q/V and credit maps
  training/runner.py    training loops, resume, level curriculum, pacing
  training/evaluator.py held-out episode + evidence bundle
  training/logger.py    atomic artifacts, index, levels
  training/pacing.py    200× speed target
  cli.py                train, continue, serve, benchmark, inspect, export
web/                    dependency-free dashboard
kaggle/                 CPU script kernel and metadata
tests/                  level and engine checks
docs/                   engine notes and experiment protocol
```
