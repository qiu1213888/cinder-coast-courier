# Cinder Coast Courier

[![make.fun competition](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/qiu1213888/cinder-coast-courier/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/qiu1213888/cinder-coast-courier/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)

A dawn mail flight around a volcanic island, built for the
[make.fun "Make the best flight game" competition](https://make.fun/bounty/best-flight-game-20261219-1200).
It plays offline in a desktop browser from static files — no build step, no
network requests, no image or audio assets: the island, the sea, the
village, the little cream-and-rust mail plane and every sound are drawn
and synthesized in code.

![Climbing toward ring 1 over the harbour](screenshots/1-cover.jpg)

## The mail run

Eight villages wait for the morning post. Take off from the home strip,
thread the eight golden rings in order — over the harbour climb, round
the cinder cone's shoulder, down the lighthouse coast and home through
the valley — then land back on the runway.

- **Take off:** hold `W` for full throttle; at about 65 knots ease `↑`
  and she lifts. `S` brings the throttle back.
- **Fly:** `←`/`→` (or `A`/`D`) bank the wings and she turns as she
  banks; `↑` climbs, `↓` descends. Hold the mouse and drag to steer.
- **Mind the gauges:** altitude, airspeed, vertical speed and fuel on
  the lit dashboard, heading on the compass tape, attitude ball beside
  the throttle. Too slow and steep and she stalls; the tank is not
  bottomless.
- **Land:** after ring 8, line up with the strip (the minimap and the
  edge lights help), slow below 80 knots, flare gently and touch down
  on the centreline. `Space` is the wheel brake.
- `H` help · `M` mute · `Esc` pause · `R` restart the run.

Scoring: 1,000 points a ring, a centre bonus for threading the middle,
then smooth-landing, centreline, fuel and time bonuses at touchdown.
Ditching, a heavy arrival off-strip, or slamming the strip ends the run.

## Run it

```sh
node serve.ts        # then open http://localhost:8080
```

Any static file server pointed at `game/` works just as well. Add
`?seed=123` to rebuild the island's trees, village and clouds from a
different seed; the terrain, rings and runway stay put.

## Layout

- `game/` — the playable game (`index.html`, `style.css`, `src/*.js`:
  world height field, chase-view renderer, instruments, synthesized audio)
- `main.ts` — Node 22 entry program; copies the game and screenshots to
  the output directory and writes `dossier.json` via `vendor/makefun-game.ts`
- `screenshots/` — real renders of the game (ring climb, takeoff roll,
  lighthouse coast, final approach)
- `serve.ts` — tiny local static server for play-testing

## License

MIT — see [LICENSE](LICENSE).
