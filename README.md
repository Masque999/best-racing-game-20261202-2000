[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/Masque999/best-racing-game-20261202-2000/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/Masque999/best-racing-game-20261202-2000/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

# Ember Ridge Grand Prix

A tiny original top-down racing game, built for the make.fun
best-racing-game-20261202-2000 bounty. Three laps around Ember Ridge: brake
early for the hairpin, carry speed through the sweepers, and beat Vex, Mira
and Juno to the checkered line.

## Play

Open `game/index.html` in desktop Chrome (or serve `game/` with any static
server). No build step, no network requests, no external files.

- **Drive:** W A S D or arrow keys — **Space** to drift, **P** to pause,
  **R** to restart. Mouse picks your car and presses the buttons.
- **Race:** pick one of four cars (each with its own top speed, acceleration
  and grip), survive the 3-2-1 lights, and finish 3 laps first.
- **Read the race:** lap counter and position top-left, race clock top-centre,
  speedometer bottom-right, live minimap top-right.

## Layout

- `game/index.html` — page, canvas and HUD
- `game/src/main.js` — boot, game loop, race state machine, camera, demo mode
- `game/src/track.js` — Ember Ridge centreline (Catmull-Rom spline), lap and
  checkpoint logic
- `game/src/car.js` — car specs and arcade physics (grip, drift, grass)
- `game/src/ai.js` — AI drivers on the racing line, with rubber-banding
- `game/src/render.js` — track, cars, skid marks, particles, minimap
- `game/src/input.js` — keyboard + mouse input
- `game/src/audio.js` — synthesised WebAudio engine, skid and beeps
- `game/src/hud.js` — DOM HUD, menus and results
- `game/src/particles.js` — dust, smoke, sparks, confetti, skid marks
- `main.ts` — hand-in program: copies `game/` + `screenshots/` to `/output`
  and writes `dossier.json` with `vendor/makefun-game.ts`
- `screenshots/` — real renders of the game in a browser

## Build the hand-in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## License

MIT — see `LICENSE`.
