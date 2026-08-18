// Carom — Canvas 2D neon renderer. Pure draw of a State; no mutation.
import {
  W,
  H,
  C,
  BALL_R,
  LEFT_CX,
  RIGHT_CX,
  PADDLE_W,
  PADDLE_HALF,
  OBS_HW,
  OBS_HH,
  obstaclePose,
  type State,
  type Screen,
} from "./sim";

const FONT = '14px ui-monospace, "SF Mono", "Cascadia Mono", Menlo, Consolas, "Liberation Mono", monospace';

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

export function resize(canvas: HTMLCanvasElement) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
}

export function render(s: State, ctx: CanvasRenderingContext2D, canvasW: number, canvasH: number) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  // letterbox background
  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, canvasW / dpr, canvasH / dpr);

  const scale = Math.min(canvasW / dpr / W, canvasH / dpr / H);
  const ox = (canvasW / dpr - W * scale) / 2;
  const oy = (canvasH / dpr - H * scale) / 2;
  ctx.translate(ox, oy);
  ctx.scale(scale, scale);

  // clip to playfield
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, W, H);
  ctx.clip();

  drawField(s, ctx);
  drawObstacles(s, ctx);
  drawNet(ctx);
  drawTrail(s, ctx);
  drawBall(s, ctx);
  drawPaddles(s, ctx);
  drawHud(s, ctx);

  ctx.restore();

  drawOverlays(s, ctx);
  if (s.debug) drawDebug(s, ctx);
}

function drawField(s: State, ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, W, H);
  // subtle inner border glow
  ctx.save();
  ctx.shadowBlur = 24;
  ctx.shadowColor = "#10141d";
  ctx.strokeStyle = "#161b26";
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, W - 2, H - 2);
  ctx.restore();
  void s;
}

function drawNet(ctx: CanvasRenderingContext2D) {
  ctx.save();
  ctx.strokeStyle = C.net;
  ctx.lineWidth = 4;
  ctx.setLineDash([10, 14]);
  ctx.beginPath();
  ctx.moveTo(640, 8);
  ctx.lineTo(640, H - 8);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

function drawObstacles(s: State, ctx: CanvasRenderingContext2D) {
  for (let i = 0; i < 2; i++) {
    const p = obstaclePose(s.obstacleClock, i);
    ctx.save();
    ctx.translate(p.cx, p.cy);
    ctx.rotate(p.theta);
    ctx.shadowBlur = 22;
    ctx.shadowColor = C.obs;
    ctx.fillStyle = C.obs;
    roundRect(ctx, -OBS_HW, -OBS_HH, OBS_HW * 2, OBS_HH * 2, 6);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "rgba(255,255,255,0.18)";
    roundRect(ctx, -OBS_HW + 2, -OBS_HH + 2, 4, OBS_HH * 2 - 4, 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawTrail(s: State, ctx: CanvasRenderingContext2D) {
  const pts = s.trail;
  if (pts.length < 2) return;
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = C.ball;
  for (let i = 0; i < pts.length - 1; i++) {
    const age = s.simTime - pts[i].t;
    const frac = Math.max(0, 1 - age / 0.14);
    if (frac <= 0) continue;
    ctx.globalAlpha = frac * 0.55;
    ctx.lineWidth = frac * BALL_R * 1.7;
    ctx.beginPath();
    ctx.moveTo(pts[i].x, pts[i].y);
    ctx.lineTo(pts[i + 1].x, pts[i + 1].y);
    ctx.stroke();
  }
  // final segment to ball
  const last = pts[pts.length - 1];
  ctx.globalAlpha = 0.95;
  ctx.lineWidth = BALL_R * 1.7;
  ctx.beginPath();
  ctx.moveTo(last.x, last.y);
  ctx.lineTo(s.ball.x, s.ball.y);
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.restore();
}

function drawBall(s: State, ctx: CanvasRenderingContext2D) {
  const b = s.ball;
  ctx.save();
  ctx.shadowBlur = 18;
  ctx.shadowColor = C.ball;
  ctx.fillStyle = C.ball;
  ctx.beginPath();
  ctx.arc(b.x, b.y, BALL_R, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawPaddles(s: State, ctx: CanvasRenderingContext2D) {
  drawPaddle(ctx, LEFT_CX, s.paddles.left.cy, C.p1);
  drawPaddle(ctx, RIGHT_CX, s.paddles.right.cy, C.p2);
}

function drawPaddle(ctx: CanvasRenderingContext2D, cx: number, cy: number, color: string) {
  ctx.save();
  ctx.shadowBlur = 22;
  ctx.shadowColor = color;
  ctx.fillStyle = color;
  roundRect(ctx, cx - PADDLE_W / 2, cy - PADDLE_HALF, PADDLE_W, PADDLE_HALF * 2, 8);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = "rgba(255,255,255,0.25)";
  roundRect(ctx, cx - PADDLE_W / 2 + 2, cy - PADDLE_HALF + 3, 3, PADDLE_HALF * 2 - 6, 2);
  ctx.fill();
  ctx.restore();
}

function drawHud(s: State, ctx: CanvasRenderingContext2D) {
  if (s.screen !== "countdown" && s.screen !== "playing" && s.screen !== "paused") {
    // still show nothing on menus
    return;
  }
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.font = '700 76px ui-monospace, "SF Mono", "Cascadia Mono", Menlo, Consolas, monospace';
  ctx.fillStyle = C.p1;
  ctx.shadowBlur = 14;
  ctx.shadowColor = C.p1;
  ctx.fillText(String(s.score.p1), 520, 40);
  ctx.fillStyle = C.p2;
  ctx.shadowColor = C.p2;
  ctx.fillText(String(s.score.p2), 760, 40);
  ctx.shadowBlur = 0;
  // mode label
  ctx.textAlign = "left";
  ctx.font = '600 22px ui-monospace, "SF Mono", "Cascadia Mono", Menlo, Consolas, monospace';
  ctx.fillStyle = C.dim;
  ctx.fillText(s.mode === "solo" ? "SOLO" : "VERSUS", 24, 20);
  ctx.restore();
}

// ---- Overlays ----
function dim(ctx: CanvasRenderingContext2D, alpha: number) {
  ctx.save();
  ctx.fillStyle = `rgba(8,10,16,${alpha})`;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

function drawTitle(s: State, ctx: CanvasRenderingContext2D) {
  // dimmed field furniture already drawn underneath
  dim(ctx, 0.55);
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = C.fg;
  ctx.shadowBlur = 30;
  ctx.shadowColor = C.p1;
  ctx.font = '700 132px ui-monospace, "SF Mono", "Cascadia Mono", Menlo, Consolas, monospace';
  ctx.fillText("CAROM", 640, 240);
  ctx.shadowBlur = 0;
  ctx.fillStyle = C.dim;
  ctx.font = '600 26px ui-monospace, "SF Mono", "Cascadia Mono", Menlo, Consolas, monospace';
  ctx.fillText("NEON PADDLE DUEL", 640, 300);
  // menu
  const items = ["SOLO", "VERSUS", "HOW TO PLAY"];
  const baseY = 420;
  const gap = 64;
  ctx.font = '600 38px ui-monospace, "SF Mono", "Cascadia Mono", Menlo, Consolas, monospace';
  for (let i = 0; i < items.length; i++) {
    const sel = i === s.menuIndex;
    const y = baseY + i * gap;
    if (sel) {
      ctx.fillStyle = C.fg;
      ctx.shadowBlur = 16;
      ctx.shadowColor = C.p1;
      ctx.fillText("› " + items[i], 640, y);
    } else {
      ctx.fillStyle = C.dim;
      ctx.shadowBlur = 0;
      ctx.fillText(items[i], 640, y);
    }
  }
  ctx.shadowBlur = 0;
  ctx.fillStyle = C.dim;
  ctx.font = '500 16px ui-monospace, "SF Mono", "Cascadia Mono", Menlo, Consolas, monospace';
  ctx.fillText("↑/↓ NAVIGATE   ENTER SELECT   M MUTE", 640, H - 36);
  ctx.restore();
}

function drawHowto(ctx: CanvasRenderingContext2D) {
  dim(ctx, 0.78);
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = C.fg;
  ctx.shadowBlur = 16;
  ctx.shadowColor = C.p1;
  ctx.font = '700 60px ui-monospace, "SF Mono", "Cascadia Mono", Menlo, Consolas, monospace';
  ctx.fillText("HOW TO PLAY", 640, 110);
  ctx.shadowBlur = 0;
  const lines = [
    ["SOLO",      "Left paddle (W/S or ↑/↓) vs the AI on the right."],
    ["VERSUS",    "Left paddle W/S · Right paddle ↑/↓ — share the keyboard."],
    ["",          ""],
    ["SPIN",      "Swipe your paddle as you hit: its motion curves the ball's flight."],
    ["OBSTACLES", "The two mid-field pillars sway and spin — bank shots off tilted faces."],
    ["SCORE",     "First to 11, win by 2. A ball past the far edge is a point for that side."],
    ["",          ""],
    ["PAUSE",     "Esc or P.   MUTE: M.   DEBUG: ` (backtick)."],
  ];
  let y = 200;
  ctx.font = '600 22px ui-monospace, "SF Mono", "Cascadia Mono", Menlo, Consolas, monospace';
  for (const [k, v] of lines) {
    if (k) {
      ctx.textAlign = "right";
      ctx.fillStyle = C.p1;
      ctx.fillText(k, 520, y);
    }
    if (v) {
      ctx.textAlign = "left";
      ctx.fillStyle = C.fg;
      ctx.fillText(v, 540, y);
    }
    y += 46;
  }
  ctx.textAlign = "center";
  ctx.fillStyle = C.dim;
  ctx.font = '500 18px ui-monospace, "SF Mono", "Cascadia Mono", Menlo, Consolas, monospace';
  ctx.fillText("ESC / ENTER — BACK", 640, H - 50);
  ctx.restore();
}

function drawCountdown(s: State, ctx: CanvasRenderingContext2D) {
  const n = Math.ceil(s.countdown);
  const frac = s.countdown - Math.floor(s.countdown);
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = C.fg;
  ctx.globalAlpha = 0.35 + 0.45 * frac;
  ctx.shadowBlur = 24;
  ctx.shadowColor = C.p1;
  ctx.font = '700 120px ui-monospace, "SF Mono", "Cascadia Mono", Menlo, Consolas, monospace';
  ctx.fillText(String(n), 640, 360);
  ctx.shadowBlur = 0;
  ctx.globalAlpha = 0.8;
  ctx.font = '600 28px ui-monospace, "SF Mono", "Cascadia Mono", Menlo, Consolas, monospace';
  ctx.fillStyle = C.dim;
  ctx.fillText("READY", 640, 300);
  ctx.restore();
}

function drawPause(s: State, ctx: CanvasRenderingContext2D) {
  dim(ctx, 0.6);
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = C.fg;
  ctx.shadowBlur = 18;
  ctx.shadowColor = C.p1;
  ctx.font = '700 72px ui-monospace, "SF Mono", "Cascadia Mono", Menlo, Consolas, monospace';
  ctx.fillText("PAUSED", 640, 250);
  ctx.shadowBlur = 0;
  const items = ["RESUME", "RESTART", "QUIT TO MENU"];
  const baseY = 360;
  const gap = 56;
  ctx.font = '600 32px ui-monospace, "SF Mono", "Cascadia Mono", Menlo, Consolas, monospace';
  for (let i = 0; i < items.length; i++) {
    const sel = i === s.pauseIndex;
    const y = baseY + i * gap;
    if (sel) {
      ctx.fillStyle = C.fg;
      ctx.shadowBlur = 12;
      ctx.shadowColor = C.p1;
      ctx.fillText("› " + items[i], 640, y);
    } else {
      ctx.fillStyle = C.dim;
      ctx.shadowBlur = 0;
      ctx.fillText(items[i], 640, y);
    }
  }
  ctx.shadowBlur = 0;
  ctx.restore();
}

function drawMatchOver(s: State, ctx: CanvasRenderingContext2D) {
  dim(ctx, 0.68);
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const winnerColor = s.winner === "left" ? C.p1 : C.p2;
  const winLabel =
    s.mode === "solo" ? (s.winner === "left" ? "YOU WIN" : "AI WINS") : s.winner === "left" ? "PLAYER 1 WINS" : "PLAYER 2 WINS";
  ctx.fillStyle = winnerColor;
  ctx.shadowBlur = 24;
  ctx.shadowColor = winnerColor;
  ctx.font = '700 76px ui-monospace, "SF Mono", "Cascadia Mono", Menlo, Consolas, monospace';
  ctx.fillText(winLabel, 640, 230);
  ctx.shadowBlur = 0;
  ctx.fillStyle = C.fg;
  ctx.font = '700 64px ui-monospace, "SF Mono", "Cascadia Mono", Menlo, Consolas, monospace';
  ctx.fillText(`${s.score.p1}  :  ${s.score.p2}`, 640, 330);
  const items = ["PLAY AGAIN", "MENU"];
  const baseY = 430;
  const gap = 56;
  ctx.font = '600 32px ui-monospace, "SF Mono", "Cascadia Mono", Menlo, Consolas, monospace';
  for (let i = 0; i < items.length; i++) {
    const sel = i === s.overIndex;
    const y = baseY + i * gap;
    if (sel) {
      ctx.fillStyle = C.fg;
      ctx.shadowBlur = 12;
      ctx.shadowColor = winnerColor;
      ctx.fillText("› " + items[i], 640, y);
    } else {
      ctx.fillStyle = C.dim;
      ctx.shadowBlur = 0;
      ctx.fillText(items[i], 640, y);
    }
  }
  ctx.restore();
}

function drawOverlays(s: State, ctx: CanvasRenderingContext2D) {
  const screen: Screen = s.screen;
  if (screen === "title") drawTitle(s, ctx);
  else if (screen === "howto") drawHowto(ctx);
  else if (screen === "countdown") drawCountdown(s, ctx);
  else if (screen === "paused") drawPause(s, ctx);
  else if (screen === "matchover") drawMatchOver(s, ctx);
}

function drawDebug(s: State, ctx: CanvasRenderingContext2D) {
  ctx.save();
  ctx.font = FONT;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  const x = 16;
  let y = H - 180;
  const o0 = obstaclePose(s.obstacleClock, 0);
  const o1 = obstaclePose(s.obstacleClock, 1);
  const lines: string[] = [
    `screen=${s.screen} mode=${s.mode} muted=${s.muted} autoStep=${s.autoStep}`,
    `score p1=${s.score.p1} p2=${s.score.p2} winner=${s.winner ?? "-"}`,
    `left  cy=${s.paddles.left.cy.toFixed(1)} vy=${s.paddles.left.vy.toFixed(1)} [${s.leftMode}]`,
    `right cy=${s.paddles.right.cy.toFixed(1)} vy=${s.paddles.right.vy.toFixed(1)} [${s.rightMode}]`,
    `ball  x=${s.ball.x.toFixed(1)} y=${s.ball.y.toFixed(1)} vx=${s.ball.vx.toFixed(1)} vy=${s.ball.vy.toFixed(1)} speed=${Math.hypot(s.ball.vx, s.ball.vy).toFixed(1)} spin=${s.ball.spin.toFixed(1)} held=${s.ball.held}`,
    `obsA  cx=${o0.cx.toFixed(1)} cy=${o0.cy.toFixed(1)} theta=${o0.theta.toFixed(3)}`,
    `obsB  cx=${o1.cx.toFixed(1)} cy=${o1.cy.toFixed(1)} theta=${o1.theta.toFixed(3)}`,
    `obsClock=${s.obstacleClock.toFixed(3)} hold=${s.obstacleHold} simTime=${s.simTime.toFixed(3)}`,
  ];
  ctx.fillStyle = "rgba(0,0,0,0.55)";
  ctx.fillRect(x - 6, y - 6, 820, lines.length * 16 + 12);
  ctx.fillStyle = "#b9f5e6";
  for (const ln of lines) {
    ctx.fillText(ln, x, y);
    y += 16;
  }
  ctx.restore();
}
