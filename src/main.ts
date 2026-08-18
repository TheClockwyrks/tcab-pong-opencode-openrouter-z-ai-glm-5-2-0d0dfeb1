// Carom — entry: canvas, scaling, loop, input, and the window.__carom API.
import {
  initialState,
  stepSim,
  obstaclePose,
  enableDriverControl,
  apiServe,
  restartMatch,
  startMatch,
  keyDown,
  keyUp,
  mulberry32,
  PADDLE_Y_MIN,
  PADDLE_Y_MAX,
  type State,
  type Mode,
  type Side,
  type Audio as SimAudio,
} from "./sim";
import { render, resize } from "./render";
import { CaromAudio } from "./audio";

const canvas = document.getElementById("game") as HTMLCanvasElement;
const ctx = canvas.getContext("2d")!;

const audio = new CaromAudio();
const simAudio: SimAudio = {
  paddle: () => audio.paddle(),
  wall: () => audio.wall(),
  obstacle: () => audio.obstacle(),
  point: () => audio.point(),
  setMuted: (m: boolean) => audio.setMuted(m),
};

const state: State = initialState((Math.random() * 0xffffffff) >>> 0);

// ---- sizing ----
function fit() {
  resize(canvas);
}
window.addEventListener("resize", fit);
fit();

// ---- input ----
const PREVENT = new Set([
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "Space",
  "Backquote",
  "Quote",
]);
window.addEventListener("keydown", (e) => {
  audio.resume();
  if (PREVENT.has(e.code)) e.preventDefault();
  keyDown(state, e.code, simAudio);
});
window.addEventListener("keyup", (e) => {
  keyUp(state, e.code);
});
// release all on blur to avoid stuck keys
window.addEventListener("blur", () => state.keys.clear());

// ---- loop ----
let acc = 0;
let last = performance.now();
function frame(now: number) {
  const real = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (state.autoStep) {
    acc += real;
    let guard = 0;
    while (acc >= 1 / 120 && guard < 1000) {
      stepSim(state, simAudio);
      acc -= 1 / 120;
      guard++;
    }
  }
  render(state, ctx, canvas.width, canvas.height);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ---- window.__carom API ----
function snapshot() {
  const s = state;
  const b = s.ball;
  return {
    version: 1,
    screen: s.screen,
    mode: s.mode,
    score: { p1: s.score.p1, p2: s.score.p2 },
    winner: s.winner,
    muted: s.muted,
    paddles: {
      left: { cy: s.paddles.left.cy, vy: s.paddles.left.vy },
      right: { cy: s.paddles.right.cy, vy: s.paddles.right.vy },
    },
    ball: {
      x: b.x,
      y: b.y,
      vx: b.vx,
      vy: b.vy,
      speed: Math.hypot(b.vx, b.vy),
      spin: b.spin,
      held: b.held,
    },
    obstacles: [obstaclePose(s.obstacleClock, 0), obstaclePose(s.obstacleClock, 1)],
    simTime: s.simTime,
  };
}

function reset(options?: { seed?: number }) {
  const seed =
    options && typeof options.seed === "number"
      ? options.seed >>> 0
      : (Math.random() * 0xffffffff) >>> 0;
  const muted = state.muted;
  const debug = state.debug;
  Object.assign(state, initialState(seed));
  state.muted = muted;
  state.debug = debug;
  state.autoStep = false;
  audio.setMuted(muted);
  return snapshot();
}

function step(ticks: number) {
  if (!Number.isInteger(ticks) || ticks < 0) {
    throw new Error("step(ticks) requires a non-negative integer");
  }
  state.autoStep = false;
  for (let i = 0; i < ticks; i++) stepSim(state); // silent: no SFX during driven steps
  return snapshot();
}

function setAutoStep(enabled: boolean) {
  state.autoStep = !!enabled;
}

function startMatchApi(mode: Mode) {
  startMatch(state, mode, true); // driver control
  return snapshot();
}

function serveApi() {
  apiServe(state);
  return snapshot();
}

function setScore(p1: number, p2: number) {
  enableDriverControl(state);
  state.score.p1 = p1 | 0;
  state.score.p2 = p2 | 0;
  return snapshot();
}

function setPaddle(side: Side, st: { cy?: number; vy?: number }) {
  enableDriverControl(state);
  const p = side === "left" ? state.paddles.left : state.paddles.right;
  if (typeof st.cy === "number") p.cy = Math.max(PADDLE_Y_MIN, Math.min(PADDLE_Y_MAX, st.cy));
  if (typeof st.vy === "number") p.vy = st.vy;
  return snapshot();
}

function setBall(index: number, st: { x?: number; y?: number; vx?: number; vy?: number; spin?: number }) {
  if (index !== 0) throw new Error("setBall: index must be 0");
  enableDriverControl(state);
  const b = state.ball;
  if (typeof st.x === "number") b.x = st.x;
  if (typeof st.y === "number") b.y = st.y;
  if (typeof st.vx === "number") b.vx = st.vx;
  if (typeof st.vy === "number") b.vy = st.vy;
  if (typeof st.spin === "number") b.spin = st.spin;
  if (typeof st.vx === "number" || typeof st.vy === "number") b.held = false;
  return snapshot();
}

function setAiControl(enabled: boolean) {
  if (state.mode !== "solo") return; // only solo has AI
  enableDriverControl(state);
  state.rightMode = enabled ? "ai" : "driver";
  return snapshot();
}

function setObstacleClock(t: number) {
  enableDriverControl(state);
  state.obstacleClock = t;
  return snapshot();
}

function keyDownApi(code: string) {
  keyDown(state, code, simAudio);
  return snapshot();
}
function keyUpApi(code: string) {
  keyUp(state, code);
  return snapshot();
}
function press(code: string) {
  keyDown(state, code, simAudio);
  keyUp(state, code);
  return snapshot();
}

const carom = {
  version: 1,
  reset,
  step,
  setAutoStep,
  snapshot,
  startMatch: startMatchApi,
  serve: serveApi,
  setScore,
  setPaddle,
  setBall,
  setAiControl,
  setObstacleClock,
  keyDown: keyDownApi,
  keyUp: keyUpApi,
  press,
};

(window as unknown as { __carom: typeof carom }).__carom = carom;

// expose rng factory for completeness (not required)
void mulberry32;
