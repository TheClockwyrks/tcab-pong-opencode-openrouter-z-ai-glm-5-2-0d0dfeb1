# Carom

A neon, top-down paddle duel that runs entirely in the browser. Two paddles
face each other across a dark field while a ball ricochets between them, off the
top and bottom walls, and off a pair of fixed obstacles in the middle of the
field. A player scores when the ball passes the far edge behind their
opponent's paddle.

Carom is a duel of angles. Its defining mechanic is **spin**: the motion of a
paddle at the moment it strikes the ball curves the ball's flight afterward, so
skilled play is about shaping the ball's path rather than simply blocking it.
The two mid-field obstacles sway up and down and spin in place, turning the open
field into a bank-shot puzzle.

## How to play

- **SOLO** — you control the left paddle against an AI on the right.
  Move with `W`/`S` or `↑`/`Down`.
- **VERSUS** — two local players share the keyboard. Player one (left) uses
  `W`/`S`, player two (right) uses `↑`/`Down`.
- Paddles move at a constant speed while a movement key is held and are
  otherwise stationary; swiping a paddle as it strikes the ball imparts spin
  that curves the ball's flight.
- The two mid-field obstacles sway and spin — read their tilted faces to bank
  shots.
- First to 11 points wins, and the winner must lead by at least 2.
- `Esc` or `P` pauses; `M` toggles mute; the backtick `` ` `` toggles the read-only
  debug overlay.

Menus are keyboard only: `↑`/`↓` (or `W`/`S`) move the selection, `Enter` or
`Space` confirms, and `Esc` goes back.

## Install

```sh
npm install
```

## Develop

The project is plain TypeScript rendered with Canvas 2D and bundled with
esbuild — no framework, no backend, no runtime network calls.

```sh
npm run dev      # builds, then serves the production build at http://localhost:5173
```

For a live edit loop, run `npm run build` (it is near-instant) and reload.

## Production build

```sh
npm ci
npm run build
```

This produces a complete static site in `dist/` with `index.html` at its root.
Serve that directory as-is at the root of any static file server and the game
runs:

```sh
npx serve dist   # or any static file server
```

No environment variables, credentials, or server are required.

## Project layout

```
src/
  sim.ts     — deterministic, render-free, steppable simulation core
  render.ts  — Canvas 2D neon renderer (field, ball, trail, menus, HUD, debug)
  audio.ts   — synthesized Web Audio blips (no audio files)
  main.ts    — canvas/scale/loop/input and the window.__carom API
build.mjs    — esbuild bundler entry (bundles src/main.ts -> dist/main.js)
serve.mjs    — tiny static dev server for dist/
dist/        — build output (git-ignored)
proof/       — proof-of-implementation captures (committed)
```

## Debug and automation API

The game exposes `window.__carom` (a single object, `version: 1`) for driving
and inspecting the game from code. The simulation runs on a fixed 120 Hz
timestep, is render-free, and uses a seeded RNG, so the same seed and sequence of
calls reproduce the same state exactly.

- `reset({ seed })` — return to the title state (seeded), switch to manual
  stepping.
- `step(ticks)` — advance the simulation by exactly `ticks` whole fixed steps
  (a non-negative integer; `step(120)` is one second of game time). Throws on
  fractional or negative input. Switches to manual stepping.
- `setAutoStep(enabled)` — hand the clock back to (`true`) or away from
  (`false`) the real-time animation loop.
- `snapshot()` — a plain JSON object of the full live state (screen, mode,
  score, paddles, ball, obstacles, simTime, etc.).
- `startMatch("solo" | "versus")`, `serve()`, `setScore(p1, p2)`,
  `setPaddle("left"|"right", { cy?, vy? })`, `setBall(0, { x?, y?, vx?, vy?, spin? })`,
  `setAiControl(boolean)` (Solo only), `setObstacleClock(t)` — pose the world.
- `keyDown(code)`, `keyUp(code)`, `press(code)` — inject `KeyboardEvent.code`
  values through the real input path.

A read-only on-screen debug overlay is toggled with the backtick key; it shows
the live screen, mode, scores, ball state, paddle state, and sim time.
