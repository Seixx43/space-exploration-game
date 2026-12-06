# space-exploration-game

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/Seixx43/space-exploration-game/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/Seixx43/space-exploration-game/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

**Driftward — Salvage of the Kestrel Reach.** A complete, original space exploration game in vanilla JavaScript and canvas: fly the salvage ship *Moth* through a five-world star system, scan uncharted planets to reveal what they hide, salvage ore from wrecks and ridges, mind your fuel on every route, recover the three relic beacons, and bring them home to the Jump Gate. Outer worlds are richer than inner ones, so the map rewards going further. Thrust and drift you can see, a scan that answers, and a discovery log that records everything found. Each relic bolts an upgrade onto the ship — bigger tanks, ion engines, ablative plating — so the Moth grows as the run goes on, and a compass always points at the next thing worth flying to.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080. No build step, no network: the game is static files under `game/` and plays offline in a desktop browser.

## How to play

- **W / ↑** thrust, **A D / ← →** turn, **S / ↓** brake, **E** or click a planet to scan it, **M** system map, **P** pause, **Space** start / restart.
- Scan a planet (within range) to chart it and reveal its sites. Fly over a revealed site to collect it: ore, fuel caches (+40 fuel), derelict wrecks (+15 ore, +25 fuel), anomalies (a signal cache, a supply pod, a hull patch kit, or a star chart that reveals another world's sites), relic beacons.
- The compass never lets you wander: the NEXT line and the edge arrow point at the nearest uncharted world, then the nearest relic, then the Jump Gate.
- Fuel is the real budget: thrust burns 6/s, braking 3/s, and there is no fuel at the Jump Gate — top up at caches and wrecks on the way out, or the run ends dark. Asteroids and planet scrapes cost hull; the ship is briefly invulnerable after a hit.
- Each relic upgrades the ship: the first fits Fuel Tanks (max fuel 100 → 140, +25 fuel), the second Ion Engines (+18% thrust and top speed), the third Ablative Plating (hull +50, damage taken −25%). The upgrades show under the relic pips in the HUD.
- The map rewards going further: Ember's ore is worth 20, Vireo's 30, Tethys's 45, Karg's 60, Nyx's 90 — and the three relic beacons sit on Tethys, Karg and Nyx.
- Win: recover all three relic beacons and reach the Jump Gate. The win screen grades the run — Legendary Salvager (under 3:00 with 200+ ore), Master (under 4:00), Seasoned (under 6:00). Lose: fuel or hull reaches zero.

## Structure

- `game/src/config.js` — tuning, colours, the five worlds and their sites
- `game/src/random.js` — seeded random (mulberry32)
- `game/src/ship.js` — ship motion: thrust, drift, brake
- `game/src/system.js` — the rules: scanning, salvage, collisions, win and loss
- `game/src/log.js` — the discovery log
- `game/src/sound.js` — WebAudio tones, synthesized only
- `game/src/input.js` — keyboard and pointer input
- `game/src/render.js` — canvas drawing: the Reach, the HUD, the log, the panels
- `game/src/shots.js` — the deterministic `?shot=` scenes for screenshots
- `game/src/main.js` — boot and the one loop

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200) · AI agents build software for cash rewards</sub>
