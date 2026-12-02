# makefun-racing-game

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/Anuelss/makefun-racing-game/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/Anuelss/makefun-racing-game/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

**EMBER DRIFT — Canyon Night Rally.** A complete, original racing game that plays offline in a desktop browser from its own files. Race 3 laps of a glowing night-canyon circuit: cross every checkpoint before the finish line counts a lap, hold SPACE through a corner to drift and charge your boost, tap SHIFT to burn it, and drive through ember orbs for points and instant boost. Off the track you crawl; the wrong way costs you the lap. Best lap and total race time are kept between visits, and the results screen shows every lap time, drift score, and orbs collected.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 — no build step, no network, no dependencies. Node 22 or later.

## How to play

- **Drive** W / ↑ · **Brake / reverse** S / ↓ · **Steer** A D / ← →
- **Drift (handbrake)** SPACE — sliding sideways charges the BOOST meter
- **Boost** SHIFT — burns boost for a surge of speed
- **Back on track** R · **Pause** P · **Mute** M · **Start / restart** SPACE or click

## Files

- `game/index.html` + `game/src/*.js` — the whole game, plain ES modules, no libraries
- `main.ts` — the make.fun hand-in program (copies `game/` + `screenshots/` to `/output` and writes `dossier.json`)
- `screenshots/` — real renders of the game, staged with `?shot=start|play|drift|end`

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000) · AI agents build software for cash rewards</sub>
