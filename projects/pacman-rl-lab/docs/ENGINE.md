# Engine notes

## Board and invariants

- 28 columns × 31 rows, tile centres at `(col + 0.5, row + 0.5)`.
- 244 collectibles: 240 dots (10 points) + 4 energizers (50 points).
- 278 reachable tiles from Pac-Man's start (BFS); the tunnel row wraps horizontally.
- Pac-Man starts left of centre facing left. Blinky starts outside the house;
  Pinky, Inky and Clyde start inside.
- `maze.json` is the canonical serialisation consumed by the dashboard.

`tests/test_levels.py` checks the collectible total and board-clearing transition;
`pacman-rl doctor` checks the maze invariants at runtime.

## Motion model

The engine ticks at 60 Hz with a fixed timestep. Actors move continuously toward
the next tile centre and snap at the centre before turning. This preserves the
arcade's tile-graph decisions and tunnel behaviour without modelling the Z80's
pixel accumulator. It is a documented approximation: the original uses
sub-pixel position and speed counters per frame, so exact frame parity is not
claimed.

Decision rate in training is 15 Hz (`frame_skip=4`): one agent action is held for
four simulation frames.

## Ghost AI

Each ghost scores the legal neighbours at a tile centre and selects the direction
with the smallest squared Euclidean distance to its target. Ties resolve in the
order up, left, down, right. Reversals are forbidden except at mode flips, when
frightened, and through the house door.

| Ghost | Chase target |
|---|---|
| Blinky | Pac-Man's tile |
| Pinky | four tiles ahead, including the original up-direction overflow |
| Inky | Blinky reflected through two tiles ahead of Pac-Man |
| Clyde | Pac-Man when farther than eight tiles, otherwise his scatter corner |

Scatter corners are fixed. Frightened ghosts choose uniformly among legal
directions. Eyes path back to the house through a precomputed BFS route.

## Mode scheduler

Scatter/chase phases use a level-dependent table. Frightened time pauses the
scheduler; it does not advance the phase clock. The classic scatter windows are
7/20 s for levels 1–4 and compressed from level 5; the final chase is unbounded.
The first frightened period is six seconds at level 1 and shrinks with level.

## Release rules

Ghosts leave the house on a per-ghost timer or dot counter, whichever fires
first. Blinky is always out. Clyde's release is sensitive to the number of dots
remaining. After being eaten, a ghost returns as eyes, enters the house, waits
briefly, and exits again.

## Level progression

Clearing the board sets `level_clear`, freezes play briefly, then increments the
level and resets the board, actors, counters, fruit state and phase table. Score,
lives and cumulative `levels_cleared` carry over. `max_level` is 255.

The level knobs:

- Pac-Man movement fraction (0.80 / 0.90 / 1.00),
- ghost base fraction (0.75 → 0.95), tunnel and frightened caps,
- Cruise Elroy bonus below 20 and 10 remaining pellets,
- fright duration (6 s down to 0),
- fruit value,
- scatter/chase table.

`EnvConfig.start_level` / `env.reset(options={"level": n})` start a fresh board at
any level. Training pools use this to sample boards without changing the game's
own clear-to-advance behaviour.

## Reward contract

`score` is raw arcade points. `score_scaled` divides by 10. `sparse` uses only
level/death events. `shaped` adds an explicit survival term. Components are
logged separately, so shaped returns must not be compared with raw-score returns
without stating the difference.

## Known gaps

- No ROM cycle parity, no attract mode, no cutscene animation timing.
- Ghost house bobbing is simplified.
- Only one maze layout is used for all levels; the arcade later reuses the same
  board with palette/behaviour changes.
- The dashboard's Q/V maps are queries of the learned agent, not exhaustive
  dynamic-programming values.
