# Lumen Labyrinth

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/zero6557-prog/maze-game/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/zero6557-prog/maze-game/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

Eight lantern-lit depths, each a fresh seeded maze. You are the lantern
keeper: find each coloured key hidden in a dead end, open its gate, dodge
the one-eyed sentries that hunt you by corridor, and reach the golden
exit. Your lantern fills the minimap as you explore; unexplored stone is
only a faint blueprint. Every run is timed against par and counted in
steps, with star shards, hourglasses, lantern oil and hearts scattered
off the true route for players who dare the detours.

## Play

Serve the game folder and open it in a desktop browser:

```sh
node serve.ts
# http://localhost:8080
```

No build step, no network, no libraries: plain HTML, CSS and ES modules
under `game/`, with synthesised WebAudio sound.

## Controls

- Arrows / WASD — move (turns are buffered, corners answer instantly)
- Shift — dash, while the stamina meter lasts
- Space — echo pulse: reveals nearby corridors and glimmers the way on,
  for 25 points and a 12-second cooldown
- Mouse — buttons, level select, click the maze or minimap for a waypoint
- P pause · R restart depth · M sound on/off

A sentry catch costs a heart and 5 seconds and sends you back to the
entrance. Beat par, gather shards and map the maze to raise the score;
clearing a depth banks a bonus for time and remaining hearts.

## Depths

The Verdigris Gate, the Ember Archive, the Violet Conservatory, the
Frost Reliquary, the Sunken Observatory, the Crimson Vaults, the
Abyssal Library and the Heart of the Labyrinth — each bigger, darker
and better guarded than the last, with up to three key-and-gate pairs.
Gates sit on bridge corridors and keys on the reachable side, so every
generated maze is provably solvable in key order.

## Proving it

- `?demo=1` — the autopilot plays by the same rules; any arrow key
  takes the lantern back.
- `?test=1` — solvability self-test for every depth across several
  seeds, reported in the page.
- `?shot=cover|title|deep|win` — the deterministic states behind the
  screenshots, each earned by simulating the real game, then frozen.

## Layout

- `main.ts` — hand-in program: copies `game/` and `screenshots/` to
  `/output` and writes `dossier.json` (never deletes `/output`).
- `game/src/maze-gen.js` — seeded generation, braid loops, bridge-edge
  gates, BFS routes, solvability proof.
- `game/src/game.js` — state and rules: movement, sentries, scoring,
  autopilot.
- `game/src/render.js` — the lantern-lit maze, keeper, sentries, gates.
- `game/src/hud.js` — HUD, filling minimap, checklist, screens.
- `game/src/levels.js`, `random.js`, `audio.js` — depths, seeded RNG,
  synthesised sound.
- `vendor/makefun-game.ts` — the kit library, unchanged.
