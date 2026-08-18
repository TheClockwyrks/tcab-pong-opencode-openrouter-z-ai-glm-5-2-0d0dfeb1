// Tiny static file server for the built game (used for dev preview and proof capture).
import http from "node:http";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "dist");
const port = Number(process.env.PORT) || 5173;

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".webm": "video/webm",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

http
  .createServer(async (req, res) => {
    try {
      let p = decodeURIComponent(new URL(req.url || "/", `http://localhost`).pathname);
      if (p === "/") p = "/index.html";
      const fp = path.join(root, p);
      if (!fp.startsWith(root) || !existsSync(fp)) {
        res.writeHead(404);
        res.end("not found");
        return;
      }
      const data = await readFile(fp);
      res.writeHead(200, { "Content-Type": TYPES[path.extname(fp)] || "application/octet-stream" });
      res.end(data);
    } catch (e) {
      res.writeHead(500);
      res.end(String(e));
    }
  })
  .listen(port, () => {
    console.log(`carom dev server → http://localhost:${port} (serving ${root})`);
  });
