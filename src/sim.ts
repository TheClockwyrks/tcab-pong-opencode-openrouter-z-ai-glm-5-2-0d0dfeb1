// Carom — deterministic, steppable, render-free simulation core.
// All units in logical pixels on a fixed 1280x720 field. Fixed timestep 120 Hz.

export const W = 1280;
export const H = 720;
export const DT = 1 / 120;

// Palette
export const C = {
  bg: "#0b0e14",
  p1: "#3ae7c4",
  p2: "#ff5c8a",
  ball: "#f2f5f7",
  obs: "#ffb454",
  net: "#243044",
  fg: "#e6edf3",
  dim: "#8a94a6",
};

// Paddles
export const PADDLE_W = 16;
export const PADDLE_H = 110;
export const PADDLE_HALF = 55;
export const LEFT_X0 = 48;
export const LEFT_X1 = 64;
export const RIGHT_X0 = 1216;
export const RIGHT_X1 = 1232;
export const LEFT_CX = 56;
export const RIGHT_CX = 1224;
export const PADDLE_Y_MIN = 55;
export const PADDLE_Y_MAX = 665;
export const PADDLE_SPEED = 720;
export const AI_SPEED = 560;
export const AI_DELAY = 0.12;
export const AI_DEAD = 10;

// Ball
export const BALL_R = 11;
export const SERVE_SPEED = 520;
export const SPEED_CAP = 980;
export const SPEED_MULT = 1.04;
export const SPIN_MAX = 900;
export const SPIN_PADDLE = 0.85;
export const SPIN_HALFLIFE = 0.8;
export const REFLECT_DEG = 55;

// Obstacles
export const OBS_HW = 10;
export const OBS_HH = 70;
export const OBS_AMP = 80;
export const OBS_PERIOD = 3.6;
export const OBS_ROT_DEG = 60; // deg/s
export const OBS_A_BASE = { x: 490, y: 220 };
export const OBS_B_BASE = { x: 790, y: 500 };

// Match
export const WIN_SCORE = 11;
export const WIN_MARGIN = 2;
export const COUNTDOWN = 1.0;

export type Screen = "title" | "howto" | "countdown" | "playing" | "paused" | "matchover";
export type Mode = "solo" | "versus";
export type Side = "left" | "right";

export interface Paddle {
  cy: number;
  vy: number;
}
export interface Ball {
  x: number;
  y: number;
  vx: number;
  vy: number;
  spin: number;
  held: boolean;
}
export interface ObstaclePose {
  cx: number;
  cy: number;
  theta: number;
}

export type Control = "human" | "driver" | "ai";

export interface State {
  screen: Screen;
  mode: Mode;
  score: { p1: number; p2: number };
  winner: Side | null;
  muted: boolean;
  paddles: { left: Paddle; right: Paddle };
  ball: Ball;
  obstacleClock: number;
  obstacleHold: boolean;
  simTime: number;
  countdown: number;
  serveDir: number; // -1 toward left(p1), +1 toward right(p2)
  leftMode: Control;
  rightMode: Control;
  aiHistory: number[];
  keys: Set<string>;
  menuIndex: number;
  pauseIndex: number;
  overIndex: number;
  prevScreen: Screen;
  seed: number;
  rng: () => number;
  autoStep: boolean;
  debug: boolean;
  trail: { x: number; y: number; t: number }[];
}

// ---- Seeded RNG (mulberry32) ----
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function obstaclePose(clock: number, i: number): ObstaclePose {
  const s = Math.sin((2 * Math.PI * clock) / OBS_PERIOD);
  if (i === 0) {
    return {
      cx: OBS_A_BASE.x,
      cy: OBS_A_BASE.y + OBS_AMP * s,
      theta: ((OBS_ROT_DEG * clock) % 360) * (Math.PI / 180),
    };
  }
  return {
    cx: OBS_B_BASE.x,
    cy: OBS_B_BASE.y - OBS_AMP * s,
    theta: ((OBS_ROT_DEG * clock) % 360) * (Math.PI / 180),
  };
}

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

export function initialState(seed: number): State {
  return {
    screen: "title",
    mode: "versus",
    score: { p1: 0, p2: 0 },
    winner: null,
    muted: false,
    paddles: { left: { cy: 360, vy: 0 }, right: { cy: 360, vy: 0 } },
    ball: { x: 640, y: 360, vx: 0, vy: 0, spin: 0, held: true },
    obstacleClock: 0,
    obstacleHold: false,
    simTime: 0,
    countdown: COUNTDOWN,
    serveDir: -1,
    leftMode: "human",
    rightMode: "human",
    aiHistory: [],
    keys: new Set(),
    menuIndex: 0,
    pauseIndex: 0,
    overIndex: 0,
    prevScreen: "title",
    seed,
    rng: mulberry32(seed),
    autoStep: true,
    debug: false,
    trail: [],
  };
}

// ---- Match setup ----
export function startMatch(s: State, mode: Mode, driverControl: boolean) {
  s.mode = mode;
  s.score = { p1: 0, p2: 0 };
  s.winner = null;
  s.paddles.left = { cy: 360, vy: 0 };
  s.paddles.right = { cy: 360, vy: 0 };
  s.obstacleClock = 0;
  s.aiHistory = [];
  s.trail = [];
  s.leftMode = driverControl ? "driver" : "human";
  s.rightMode = driverControl ? "driver" : mode === "solo" ? "ai" : "human";
  s.serveDir = -1; // first serve toward p1
  startCountdown(s, -1);
}

function startCountdown(s: State, dir: number) {
  s.ball = { x: 640, y: 360, vx: 0, vy: 0, spin: 0, held: true };
  s.trail = [];
  s.countdown = COUNTDOWN;
  s.serveDir = dir;
  s.screen = "countdown";
}

function doServe(s: State) {
  const speed = SERVE_SPEED;
  const dir = s.serveDir;
  const ang = (s.rng() < 0.5 ? -1 : 1) * (8 + s.rng() * 22) * (Math.PI / 180);
  s.ball.vx = dir * speed * Math.cos(ang);
  s.ball.vy = speed * Math.sin(ang);
  s.ball.spin = 0;
  s.ball.held = false;
  s.screen = "playing";
  s.trail = [];
}

function scorePoint(s: State, scorer: Side, audio: Audio) {
  if (scorer === "left") s.score.p1++;
  else s.score.p2++;
  audio.point();
  const winner = checkWin(s);
  if (winner) {
    s.screen = "matchover";
    s.winner = winner;
    s.overIndex = 0;
    return;
  }
  // serve toward receiver (player scored on)
  const dir = scorer === "left" ? +1 : -1;
  startCountdown(s, dir);
}

function checkWin(s: State): Side | null {
  const { p1, p2 } = s.score;
  if ((p1 >= WIN_SCORE || p2 >= WIN_SCORE) && Math.abs(p1 - p2) >= WIN_MARGIN) {
    return p1 > p2 ? "left" : "right";
  }
  return null;
}

// ---- Audio hook (passed in so sim stays render-free but can signal SFX) ----
export interface Audio {
  paddle: () => void;
  wall: () => void;
  obstacle: () => void;
  point: () => void;
  setMuted: (m: boolean) => void;
}
const NO_AUDIO: Audio = {
  paddle: () => {},
  wall: () => {},
  obstacle: () => {},
  point: () => {},
  setMuted: () => {},
};

// ---- Paddle movement ----
function paddleVyFromKeys(s: State, side: Side): number {
  let up = false;
  let down = false;
  const k = s.keys;
  if (side === "left") {
    if (s.mode === "versus") {
      up = k.has("KeyW");
      down = k.has("KeyS");
    } else {
      up = k.has("KeyW") || k.has("ArrowUp");
      down = k.has("KeyS") || k.has("ArrowDown");
    }
  } else {
    up = k.has("ArrowUp");
    down = k.has("ArrowDown");
  }
  const dir = (down ? 1 : 0) - (up ? 1 : 0);
  return dir * PADDLE_SPEED;
}

function movePaddle(p: Paddle, vy: number, dt: number, zeroOnClamp: boolean) {
  p.vy = vy;
  p.cy += vy * dt;
  if (p.cy < PADDLE_Y_MIN) {
    p.cy = PADDLE_Y_MIN;
    if (zeroOnClamp && vy < 0) p.vy = 0;
  } else if (p.cy > PADDLE_Y_MAX) {
    p.cy = PADDLE_Y_MAX;
    if (zeroOnClamp && vy > 0) p.vy = 0;
  }
}

function aiUpdate(s: State, _dt: number): number {
  const b = s.ball;
  let target: number;
  if (b.vx > 0) {
    // delayed ball y
    const idx = Math.max(0, s.aiHistory.length - 1 - Math.round(AI_DELAY / DT));
    target = s.aiHistory[idx] ?? 360;
  } else {
    target = 360;
  }
  const diff = target - s.paddles.right.cy;
  if (Math.abs(diff) < AI_DEAD) return 0;
  return clamp(diff / DT, -AI_SPEED, AI_SPEED);
}

function updatePaddles(s: State, dt: number) {
  // left
  if (s.leftMode === "human") movePaddle(s.paddles.left, paddleVyFromKeys(s, "left"), dt, true);
  else movePaddle(s.paddles.left, s.paddles.left.vy, dt, false); // driver
  // right
  if (s.rightMode === "human") movePaddle(s.paddles.right, paddleVyFromKeys(s, "right"), dt, true);
  else if (s.rightMode === "ai") movePaddle(s.paddles.right, aiUpdate(s, dt), dt, true);
  else movePaddle(s.paddles.right, s.paddles.right.vy, dt, false);
}

// ---- Ball physics ----
function resolveWalls(b: Ball) {
  if (b.y - BALL_R < 0) {
    b.y = BALL_R;
    b.vy = -b.vy;
  } else if (b.y + BALL_R > H) {
    b.y = H - BALL_R;
    b.vy = -b.vy;
  }
}

function resolveObstacle(b: Ball, cx: number, cy: number, th: number) {
  const dx = b.x - cx;
  const dy = b.y - cy;
  const cos = Math.cos(th);
  const sin = Math.sin(th);
  const lx = dx * cos + dy * sin;
  const ly = -dx * sin + dy * cos;
  const qx = clamp(lx, -OBS_HW, OBS_HW);
  const qy = clamp(ly, -OBS_HH, OBS_HH);
  const ox = lx - qx;
  const oy = ly - qy;
  const d2 = ox * ox + oy * oy;
  if (d2 >= BALL_R * BALL_R) return false;
  let nlx: number;
  let nly: number;
  const d = Math.sqrt(d2);
  if (d > 1e-6) {
    nlx = ox / d;
    nly = oy / d;
  } else {
    // inside: least penetration
    const penX = OBS_HW - Math.abs(lx);
    const penY = OBS_HH - Math.abs(ly);
    if (penX < penY) {
      nlx = lx >= 0 ? 1 : -1;
      nly = 0;
    } else {
      nlx = 0;
      nly = ly >= 0 ? 1 : -1;
    }
  }
  // world normal
  const nx = nlx * cos - nly * sin;
  const ny = nlx * sin + nly * cos;
  const vn = b.vx * nx + b.vy * ny;
  if (vn < 0) {
    b.vx -= 2 * vn * nx;
    b.vy -= 2 * vn * ny;
  }
  // push out: place center one radius off the contact face along n
  const wqx = cx + qx * cos - qy * sin;
  const wqy = cy + qx * sin + qy * cos;
  b.x = wqx + nx * BALL_R;
  b.y = wqy + ny * BALL_R;
  return true;
}

function applyPaddleBounce(s: State, p: Paddle, side: Side) {
  const b = s.ball;
  const offset = clamp((b.y - p.cy) / PADDLE_HALF, -1, 1);
  const theta = offset * (REFLECT_DEG * Math.PI / 180);
  const curSpeed = Math.hypot(b.vx, b.vy);
  const speed = Math.min(curSpeed * SPEED_MULT, SPEED_CAP);
  const dir = side === "left" ? 1 : -1;
  b.vx = dir * speed * Math.cos(theta);
  b.vy = speed * Math.sin(theta);
  b.spin = clamp(b.spin + p.vy * SPIN_PADDLE, -SPIN_MAX, SPIN_MAX);
  if (side === "left") b.x = LEFT_X1 + BALL_R + 0.01;
  else b.x = RIGHT_X0 - BALL_R - 0.01;
}

function resolvePaddle(s: State, p: Paddle, x0: number, x1: number, side: Side, audio: Audio) {
  const b = s.ball;
  const top = p.cy - PADDLE_HALF;
  const bot = p.cy + PADDLE_HALF;
  const cx = clamp(b.x, x0, x1);
  const cy = clamp(b.y, top, bot);
  const dx = b.x - cx;
  const dy = b.y - cy;
  if (dx * dx + dy * dy >= BALL_R * BALL_R) return;
  const toward = side === "left" ? b.vx < 0 : b.vx > 0;
  if (!toward) return;
  applyPaddleBounce(s, p, side);
  audio.paddle();
}

function stepBall(s: State, dt: number, audio: Audio) {
  const b = s.ball;
  const speed = Math.hypot(b.vx, b.vy);
  if (speed > 1e-5) {
    // spin: lateral acceleration perpendicular to velocity, magnitude |spin|
    const inv = 1 / speed;
    const perpX = -b.vy * inv;
    const perpY = b.vx * inv;
    b.vx += b.spin * perpX * dt;
    b.vy += b.spin * perpY * dt;
  }
  // spin decay
  b.spin *= Math.pow(0.5, dt / SPIN_HALFLIFE);
  // advance
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  // collisions
  resolveWalls(b);
  let hitObs = false;
  for (let i = 0; i < 2; i++) {
    const pose = obstaclePose(s.obstacleClock, i);
    if (resolveObstacle(b, pose.cx, pose.cy, pose.theta)) hitObs = true;
  }
  if (hitObs) audio.obstacle();
  resolvePaddle(s, s.paddles.left, LEFT_X0, LEFT_X1, "left", audio);
  resolvePaddle(s, s.paddles.right, RIGHT_X0, RIGHT_X1, "right", audio);
  // goals
  if (b.x < 0) {
    scorePoint(s, "right", audio);
  } else if (b.x > W) {
    scorePoint(s, "left", audio);
  }
}

// ---- Main step ----
export function stepSim(s: State, audio: Audio = NO_AUDIO) {
  if (s.screen !== "countdown" && s.screen !== "playing") return;
  s.simTime += DT;
  updatePaddles(s, DT);
  if (s.screen === "countdown") {
    if (!s.obstacleHold) s.obstacleClock += DT;
    s.countdown -= DT;
    if (s.countdown <= 0) doServe(s);
    return;
  }
  // playing
  if (!s.obstacleHold) s.obstacleClock += DT;
  // record ai history (ball y) before move for delay tracking
  s.aiHistory.push(s.ball.y);
  if (s.aiHistory.length > 40) s.aiHistory.shift();
  stepBall(s, DT, audio);
  // trail
  if (!s.ball.held) {
    s.trail.push({ x: s.ball.x, y: s.ball.y, t: s.simTime });
    while (s.trail.length && s.simTime - s.trail[0].t > 0.14) s.trail.shift();
  }
}

// ---- Control operation helpers (driver) ----
export function enableDriverControl(s: State) {
  s.leftMode = "driver";
  s.rightMode = "driver";
  s.obstacleHold = true;
}

export function apiServe(s: State) {
  if (s.screen !== "countdown" && s.screen !== "playing") return;
  enableDriverControl(s);
  doServe(s);
}

export function restartMatch(s: State) {
  startMatch(s, s.mode, false);
}

// ---- Input / menu dispatch ----
const TITLE_ITEMS = 3;

export function keyDown(s: State, code: string, audio: Audio) {
  if (s.keys.has(code)) return; // ignore auto-repeat
  s.keys.add(code);
  dispatchAction(s, code, audio);
}

export function keyUp(s: State, code: string) {
  s.keys.delete(code);
}

function dispatchAction(s: State, code: string, audio: Audio) {
  // global toggles
  if (code === "KeyM") {
    s.muted = !s.muted;
    audio.setMuted(s.muted);
    return;
  }
  if (code === "Backquote") {
    s.debug = !s.debug;
    return;
  }

  const up = code === "ArrowUp" || code === "KeyW";
  const down = code === "ArrowDown" || code === "KeyS";
  const confirm = code === "Enter" || code === "Space";
  const back = code === "Escape";

  switch (s.screen) {
    case "title": {
      if (up) s.menuIndex = (s.menuIndex + TITLE_ITEMS - 1) % TITLE_ITEMS;
      else if (down) s.menuIndex = (s.menuIndex + 1) % TITLE_ITEMS;
      else if (confirm) {
        if (s.menuIndex === 0) startMatch(s, "solo", false);
        else if (s.menuIndex === 1) startMatch(s, "versus", false);
        else s.screen = "howto";
      }
      break;
    }
    case "howto": {
      if (back || confirm) s.screen = "title";
      break;
    }
    case "countdown":
    case "playing": {
      if (code === "Escape" || code === "KeyP") {
        s.prevScreen = s.screen;
        s.screen = "paused";
        s.pauseIndex = 0;
      }
      break;
    }
    case "paused": {
      if (up) s.pauseIndex = (s.pauseIndex + 2) % 3;
      else if (down) s.pauseIndex = (s.pauseIndex + 1) % 3;
      else if (back) s.screen = s.prevScreen;
      else if (confirm) {
        if (s.pauseIndex === 0) s.screen = s.prevScreen;
        else if (s.pauseIndex === 1) restartMatch(s);
        else s.screen = "title";
      }
      break;
    }
    case "matchover": {
      if (up || down) s.overIndex = (s.overIndex + 1) % 2;
      else if (back) s.screen = "title";
      else if (confirm) {
        if (s.overIndex === 0) restartMatch(s);
        else s.screen = "title";
      }
      break;
    }
  }
}
