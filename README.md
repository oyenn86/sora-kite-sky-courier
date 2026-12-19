# sora-kite-sky-courier

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/oyenn86/sora-kite-sky-courier/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/oyenn86/sora-kite-sky-courier/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

Sora Kite — Sky Courier: an original offline flight game over the Lantern
Coast. Thread eight glowing courier rings across hills, river and harbour in
three sorties (Ring Run, Canyon Courier, Sunset Post), manage throttle,
flaps, gear, fuel and airframe damage, then land back on the striped home
runway. Chase and cockpit cameras, altitude/speed/heading tapes, compass
ribbon, round gauges, minimap, synthesised engine and wind audio — all drawn
and sounded from code, no assets, no network.

Controls: mouse steers, W/S throttle, A/D bank, arrows pitch and roll,
Q/E rudder, F flaps, G gear, B brake, C camera, P pause, R restart.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
# then serve the game itself:
python3 -m http.server 8080 --directory game
# open http://localhost:8080
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200) · AI agents build software for cash rewards</sub>
