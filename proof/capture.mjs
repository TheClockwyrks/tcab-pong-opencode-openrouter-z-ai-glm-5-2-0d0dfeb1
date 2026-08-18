// Capture proof artifacts (title, gameplay, game-over, rally clip) from the built game.
import { chromium } from "playwright";
import http from "node:http";
import { readFile } from "node:fs/promises";
import { existsSync, mkdirSync, renameSync, readdirSync } from "node:fs";
import path from "node:path";

const root = path.resolve("dist");
const proofDir = path.resolve("proof");
mkdirSync(proofDir, { recursive: true });

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".png": "image/png",
  ".webm": "video/webm",
};
const server = http.createServer(async (req, res) => {
  let p = decodeURIComponent(new URL(req.url || "/", "http://x").pathname);
  if (p === "/") p = "/index.html";
  const fp = path.join(root, p);
  if (!fp.startsWith(root) || !existsSync(fp)) {
    res.writeHead(404);
    res.end("nf");
    return;
  }
  res.writeHead(200, { "Content-Type": TYPES[path.extname(fp)] || "application/octet-stream" });
  res.end(await readFile(fp));
});
await new Promise((r) => server.listen(5184, r));
const url = "http://localhost:5184/";

// ---- title ----
{
  const browser = await chromium.launch({ args: ["--no-sandbox"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.goto(url, { waitUntil: "load" });
  await page.waitForFunction(() => window.__carom, null, { timeout: 5000 });
  await page.evaluate(() => window.__carom.reset({ seed: 1234 }));
  await page.screenshot({ path: path.join(proofDir, "title.png") });
  await browser.close();
  console.log("title.png captured");
}

// ---- gameplay (posed mid-rally via the API; real systems captured) ----
{
  const browser = await chromium.launch({ args: ["--no-sandbox"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.goto(url, { waitUntil: "load" });
  await page.waitForFunction(() => window.__carom, null, { timeout: 5000 });
  await page.evaluate(() => window.__carom.reset({ seed: 2024 }));
  await page.evaluate(() => window.__carom.startMatch("versus"));
  // pose obstacles at a tilted, swayed orientation for visual interest
  await page.evaluate(() => window.__carom.setObstacleClock(0.9));
  // a score so the HUD reads as a live match
  await page.evaluate(() => window.__carom.setScore(4, 3));
  // paddles at distinct heights so both are clearly visible
  await page.evaluate(() => window.__carom.setPaddle("left", { cy: 300 }));
  await page.evaluate(() => window.__carom.setPaddle("right", { cy: 430 }));
  // ball mid-field, moving left with spin so the trail curves
  await page.evaluate(() =>
    window.__carom.setBall(0, { x: 820, y: 360, vx: -560, vy: 140, spin: 520 })
  );
  // build a real trail by stepping the real physics ~0.16s
  await page.evaluate(() => window.__carom.step(20));
  await page.screenshot({ path: path.join(proofDir, "gameplay.png") });
  await browser.close();
  console.log("gameplay.png captured");
}

// ---- game over (drive a real point to finish a match) ----
{
  const browser = await chromium.launch({ args: ["--no-sandbox"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.goto(url, { waitUntil: "load" });
  await page.waitForFunction(() => window.__carom, null, { timeout: 5000 });
  await page.evaluate(() => window.__carom.reset({ seed: 99 }));
  await page.evaluate(() => window.__carom.startMatch("versus"));
  await page.evaluate(() => window.__carom.setScore(10, 9));
  await page.evaluate(() => window.__carom.serve());
  await page.evaluate(() => window.__carom.setBall(0, { x: 1200, y: 360, vx: 600, vy: 0, spin: 0 }));
  await page.evaluate(() => window.__carom.setPaddle("right", { cy: 100 }));
  await page.evaluate(() => window.__carom.setPaddle("left", { cy: 100 }));
  await page.evaluate(() => window.__carom.step(40));
  await page.screenshot({ path: path.join(proofDir, "game-over.png") });
  await browser.close();
  console.log("game-over.png captured");
}

// ---- rally clip ----
{
  const browser = await chromium.launch({ args: ["--no-sandbox"] });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    recordVideo: { dir: proofDir, size: { width: 1280, height: 720 } },
  });
  const page = await context.newPage();
  await page.goto(url, { waitUntil: "load" });
  await page.waitForFunction(() => window.__carom, null, { timeout: 5000 });
  await page.evaluate(() => window.__carom.reset({ seed: 7 }));
  await page.evaluate(() => window.__carom.press("Enter")); // start SOLO
  await page.evaluate(() => window.__carom.setAutoStep(true));
  // wiggle the left paddle to keep rallies going and show spin/curving trails
  const video = page.video();
  for (let i = 0; i < 6; i++) {
    await page.evaluate((k) => window.__carom.keyDown(k), i % 2 ? "KeyW" : "KeyS");
    await page.waitForTimeout(450);
    await page.evaluate((k) => window.__carom.keyUp(k), i % 2 ? "KeyW" : "KeyS");
  }
  await page.evaluate(() => window.__carom.setAutoStep(false));
  await context.close();
  const vidPath = await video.path();
  renameSync(vidPath, path.join(proofDir, "rally.webm"));
  console.log("rally.webm captured", vidPath);
  await browser.close();
}

server.close();
console.log("proof complete");
