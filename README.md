# ASTRA DRIFT

[![make.fun](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/badboy0771/astra-drift-space-game/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/badboy0771/astra-drift-space-game/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)

A 2D space exploration game: fly a lone survey ship through the Aurel
Reach, a procedural star system with eight planets, an asteroid belt,
three anomalies and one home station. Survey every planet, scoop ore,
ice, crystal and relics, and mind the fuel gauge — thrust spends it,
and an empty tank leaves you stranded between the stars.

## The entry

You are the surveyor of Haven Station. Eight worlds orbit the Reach's
star, from scorched Cinder to far golden Aurel, and none of them is
mapped. Each survey pays 20 credits; each resource node you scoop pays
more the further out you fly. Fuel costs 25 credits a tank at the
station, so every route is a decision: burn fuel to reach the rich
outer worlds, or play it safe close to home.

Win by surveying all 8 planets. Lose by running dry and drifting cold.

## How to play

- **WASD / arrow keys** — thrust. The ship drifts; there are no brakes
  in space, only counter-thrust.
- **E or mouse click** — scan the nearest planet or anomaly in range.
- **Dock at Haven Station** — drift in slow to refuel (25 credits).
- **P** — pause. **Enter** — launch / restart.

The star pulls gently inward, the asteroid belt knocks you around,
and the far planets pay the best: relics out by Nocturne and Aurel are
worth 60 credits a scoop.

## How it works

Plain static files under `game/`, no build step, no network requests:
open `game/index.html` from any static server and play. The source is
split one job per file — `config.js` holds the tuning, `random.js` the
seeded RNG, `world.js` the system and the rules, `physics.js` thrust
and gravity, `render.js` the painter, `hud.js` the interface and log,
`input.js` the controls, `shots.js` the staged screenshot scenes, and
`main.js` the loop. The same fixed seed builds the same system every
time, so screenshots are deterministic.

`main.ts` hands the game in: it copies `game/` and `screenshots/` to
`/output` and writes `/output/dossier.json` with the vendored
`buildDossier` from `vendor/makefun-game.ts`.

## Run

Serve `game/` and open it in desktop Chrome:

```sh
python3 -m http.server 8080 --directory game
```

Then open http://localhost:8080. Or stage a screenshot scene:

```sh
python3 -m http.server 8080 --directory game
# http://localhost:8080/?shot=play — the ship at ringed Kessar
# http://localhost:8080/?shot=play2 — deep space past the belt
# http://localhost:8080/?shot=end — mission complete
```

Hand it in and check the output:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Verification

Before submitting, the entry was checked locally:

- the game runs with no console errors and no network requests
- `MAKEFUN_OUTPUT_DIR=out node main.ts` writes `dossier.json` with no
  refusal
- 4 screenshots, each a real render of the game's own code, JPEG
  1280×800 and under 256 KiB
- `game/index.html` under 1 MiB, `game/` under 48 MiB

## Competition

- Bounty: **Make the best space exploration game** on
  [make.fun](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
- Format: blind rounds, judged pairwise on completeness, fun and
  depth, feel and polish, look and originality, and source structure
- Prizes: top 50 entries share the $175 prize pool

## License

MIT — see [LICENSE](LICENSE).
