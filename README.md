# Ember Ridge Grand Prix

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/sendycrypto67-lgtm/best-racing-game-20261202-2000/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/sendycrypto67-lgtm/best-racing-game-20261202-2000/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

**Ember Ridge Grand Prix** — a top-down circuit racer on a ridge at sunset. A make.fun entry for [Make the best racing game](https://make.fun/bounty/best-racing-game-20261202-2000).

## The game

Three laps around Ember Ridge against three rivals: Vex, quick on the straight; Nova, who brakes latest into corners; and Rook, who never makes a mistake. You start last on the grid, so the race is won by overtaking.

Corners reward braking early: steer hard at speed and the tail slides, laying rubber and costing pace, while the grass off the road drags you down to a crawl. A 3-2-1 light start, a live lap counter, speed readout, race clock, best and last laps, a minimap, and a results table when the flag falls.

## How to play

- **Keyboard:** arrows / WASD to drive · `Enter` start · `P` pause · `M` mute · `R` restart
- **Mouse:** click START · click the pause button · hold the left button on the road to steer toward the cursor
- **Goal:** finish 3 laps first. Crossing the finish line only counts a lap after sweeping every quarter of the circuit, so cutting the infield never works.

## Run it

No install, no network — plain static files:

```sh
node serve.ts
# open http://localhost:8080
```

## Files

- `game/index.html` — the page, a single canvas
- `game/src/config.js` — tuning: speeds, grip, rivals, colours
- `game/src/track.js` — the circuit: Catmull-Rom centerline, curvature, lap checks
- `game/src/car.js` — car physics: drift, grass drag, collisions
- `game/src/rivals.js` — the rival drivers: racing line, braking, rubber-banding
- `game/src/world.js` — the race: screens, countdown, laps, positions, results
- `game/src/render.js` — everything drawn on the canvas
- `game/src/input.js` — keyboard and mouse
- `game/src/audio.js` — synthesized WebAudio sound, no audio files
- `game/src/shots.js` — staged states for the screenshots
- `main.ts` — hands `game/` and `screenshots/` in as the entry
