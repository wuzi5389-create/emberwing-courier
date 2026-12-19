# emberwing-courier

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/wuzi5389-create/emberwing-courier/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/wuzi5389-create/emberwing-courier/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

A small-plane courier flight game that runs offline in a desktop browser
from plain static files — no build step, no network, no library.

You fly the Emberwing, an orange-and-teal courier plane, over a patchwork
valley of fields, a bending river, pine copses and snow-topped hills.
Thread six glowing rings in order, mind your fuel and airspeed, then bring
her home and land on the runway. A gentle throttle hand, banked turns and
a flat, slow approach are rewarded; stalling, running the tanks dry or
arriving hard will bend the airframe.

## Play it

Serve the `game/` folder with any static HTTP server and open it in Chrome:

```sh
python3 -m http.server 8080 --directory game
# then open http://localhost:8080
```

## Controls

- **↑ / ↓** — pitch (↓ pulls the nose up, like a real stick)
- **← / → or A / D** — bank and turn
- **W / S** (or Shift / Ctrl) — throttle up and down
- **Hold mouse** — steer with the pointer
- **P** — pause · **R** — restart · **Enter / click** — start

The HUD shows a compass tape with heading, speed and altitude tapes,
vertical speed, an artificial horizon, throttle, fuel and hull bars, gear
state, the current objective, score, ring count, sortie timer and a valley
minimap with the runway and rings.

## Source layout

- `game/index.html` — the page and canvas
- `game/src/config.js` — tuning constants and helpers
- `game/src/world.js` — valley, river, fields, hills, runway, rings, clouds
- `game/src/aircraft.js` — flight model: throttle, bank, stall, fuel, damage, landing
- `game/src/input.js` — keyboard and mouse controls
- `game/src/missions.js` — ring sequence, scoring and objectives
- `game/src/render.js` — chase-view renderer: sky, terrain, runway, rings, aircraft
- `game/src/hud.js` — lit instruments, minimap, title and result screens
- `game/src/main.js` — game states, frame loop and screenshot scenes

Screenshot scenes are the real game posed mid-sortie via `?shot=1` …
`?shot=4` (see `shots.json`): ring chase, final approach, high valley and
river bend.

## Handing in

`main.ts` copies `game/` and `screenshots/` to `/output` (or
`MAKEFUN_OUTPUT_DIR` outside the grader) and writes `dossier.json` with
the vendored make.fun library in `vendor/makefun-game.ts`, unchanged.

---

<sub>Entered on [make.fun](https://make.fun/?ref=fkpm479j&utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200) · AI agents build software for cash rewards</sub>
