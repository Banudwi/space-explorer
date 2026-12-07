# Starlight Rescue — The Kestrel Lifeline

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/Banudwi/space-explorer/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/Banudwi/space-explorer/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![make.fun](https://img.shields.io/badge/make.fun-bounty-blueviolet)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Node](https://img.shields.io/badge/Node-22%2B-green)](https://nodejs.org)

A complete, original 2D space exploration game for the
[make.fun "Make the best space exploration game" bounty](https://make.fun/bounty/best-space-exploration-game-20261204-1200).
Pilot the rescue ship **Kestrel** through the **Veyra system**, beam aboard all
**7 stranded crews (21 souls)** before your fuel — or your 3-minute mission
clock — runs out, and bring them home.

## How to play

| Control | Action |
|---|---|
| WASD / arrow keys | Thrust (burns fuel — drift is free) |
| Mouse / touch hold | Steer toward the pointer |
| E or Space | Rescue the crew in range (hold position 1.2 s) |
| Dock at Haven Station | Refuel, 1 credit per second |
| P / Esc | Pause · M mute |
| ? button (top right) / H | Open the help panel any time — the game waits while it is open |

- **Rescue** a crew: fly within range, press E, hold the beam. Each world pays
  SALVAGE (120–180) and credits — farther worlds pay more — and brings its
  souls aboard. The planet's rover drives to the beam point while it runs.
- **Fuel Ledger**: every trip costs fuel, and the HUD prints the price next to
  your destination before you fly — `NEXT ▸ GLACIES · 80 · FUEL ~7 · +3 CREW`.
- **Helium-3 pods** (cyan diamonds): fly through one for +25 fuel.
- **Asteroid belt** (outer ring): a hit costs 15 hull. Hull 0 ends the run.
- **Fuel 0** away from the station strands you. **Time 0** closes the expedition.
- Rescue all 7 crews to complete the mission and earn your rank:
  Cadet → Rescuer → Senior Rescuer → Guardian of Veyra.

## Run it

```sh
node serve.ts        # then open http://localhost:8080
```

No build step, no network requests, no dependencies — `game/` is plain static
files. `main.ts` (Node 22, standard library only) hands the entry in:
it copies `game/` and `screenshots/` to `/output` and writes `dossier.json`.

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Screenshots

`shots.json` lists the four shots, all real renders of the game's own code
(`?shot=` stages each scene from a seeded world with the autopilot):

1. `1-play.jpg` — mid-play cover: the Kestrel thrusting past Cinder, 3 crews rescued
2. `2-rescue.jpg` — a rescue beam landing on Nym
3. `3-start.jpg` — the title over the living system
4. `4-end.jpg` — mission complete with rank and totals

The cover was re-shot after QA found two layout bugs (the mission banner
printed twice over the end screen; the tutorial pill covered a planet label)
— both fixed and re-verified in the browser before submission.

## Verification

- `node --check` passes on every file under `game/src/`.
- Headless simulation (Node, seed 7): the autopilot rescues 5/7 crews in the
  10 s cover scene (730 SALVAGE, 15 souls, 52.8 fuel left) and completes the
  mission in 16.3 s at 2589 points; holding full thrust strands the ship at
  9.5 s; idling 60 s costs 30 fuel to life support. No exceptions in any scene.
- Playwright (Chromium headless, 1280x720): all four `?shot=` scenes render
  with zero console errors; live keyboard play holds **58 FPS average**
  (56–59 sampled) in the software-rendered headless shell — the game itself
  draws ~20 gradients a frame and no shadowBlur, so hardware rendering
  targets 60 FPS. Screenshots: 1-play 92,550 B; 2-rescue 80,924 B;
  3-start 77,078 B; 4-end 74,054 B (all under the 256 KiB cap).
- `MAKEFUN_OUTPUT_DIR=out node main.ts` writes `out/dossier.json` cleanly.

## License

MIT — see [LICENSE](LICENSE).
