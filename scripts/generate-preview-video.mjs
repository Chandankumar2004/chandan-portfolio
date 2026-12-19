import { execFile, spawn } from "node:child_process";
import { createServer } from "node:http";
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer as createNetServer } from "node:net";
import { dirname, extname, join, resolve, sep } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

import { findChrome } from "./capture-thumbnail.mjs";
import { parseArgs } from "./lib/publishing.mjs";

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const execFileAsync = promisify(execFile);

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
};

const servePublic = () =>
  new Promise((resolveServe) => {
    const publicRoot = resolve(rootDir, "public");
    const server = createServer((req, res) => {
      try {
        const url = new URL(req.url, "http://127.0.0.1");
        let pathname = decodeURIComponent(url.pathname);
        if (pathname === "/") pathname = "/index.html";
        const filePath = resolve(publicRoot, `.${pathname}`);
        if (filePath !== publicRoot && !filePath.startsWith(`${publicRoot}${sep}`)) {
          res.writeHead(403).end("forbidden");
          return;
        }
        if (!existsSync(filePath) || !statSync(filePath).isFile()) {
          res.writeHead(404).end("not found");
          return;
        }
        res.writeHead(200, {
          "Content-Type": MIME[extname(filePath).toLowerCase()] || "application/octet-stream",
          "Access-Control-Allow-Origin": "*",
        });
        res.end(readFileSync(filePath));
      } catch {
        res.writeHead(500).end("error");
      }
    });
    server.listen(0, "127.0.0.1", () => resolveServe({ server, port: server.address().port }));
  });

const freePort = () =>
  new Promise((resolvePort, reject) => {
    const probe = createNetServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const { port } = probe.address();
      probe.close(() => resolvePort(port));
    });
  });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class CdpClient {
  constructor(ws) {
    this.ws = ws;
    this.nextId = 1;
    this.pending = new Map();
    ws.addEventListener("message", (event) => {
      const msg = JSON.parse(String(event.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve: res, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(`${msg.error.message} (${msg.error.code || ""})`));
        else res(msg.result || {});
      }
    });
  }

  send(method, params = {}, sessionId) {
    const id = this.nextId++;
    const payload = { id, method, params };
    if (sessionId) payload.sessionId = sessionId;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify(payload));
      setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          reject(new Error(`CDP timeout: ${method}`));
        }
      }, 60000).unref?.();
    });
  }
}

const captureFrames = async ({ baseUrl, slug, start, end, fps, width, height, posterAt, framesDir, posterPath, chromePath }) => {
  const debugPort = await freePort();
  const profileDir = mkdtempSync(join(tmpdir(), "lab-preview-video-chrome-"));
  const chrome = spawn(
    chromePath,
    [
      "--headless=new",
      "--no-sandbox",
      "--disable-gpu",
      "--enable-unsafe-swiftshader",
      `--remote-debugging-port=${debugPort}`,
      `--user-data-dir=${profileDir}`,
      `--window-size=${width},${height}`,
      "about:blank",
    ],
    { stdio: "ignore" }
  );
  try {
    let version = null;
    for (let attempt = 0; attempt < 60 && !version; attempt += 1) {
      try {
        const res = await fetch(`http://127.0.0.1:${debugPort}/json/version`);
        if (res.ok) version = await res.json();
      } catch {
        await sleep(250);
      }
    }
    if (!version?.webSocketDebuggerUrl) throw new Error("Chrome DevTools endpoint did not start.");

    const ws = new WebSocket(version.webSocketDebuggerUrl);
    await new Promise((resolveOpen, rejectOpen) => {
      ws.addEventListener("open", resolveOpen, { once: true });
      ws.addEventListener("error", rejectOpen, { once: true });
    });
    const cdp = new CdpClient(ws);
    const { targetId } = await cdp.send("Target.createTarget", { url: "about:blank" });
    const { sessionId } = await cdp.send("Target.attachToTarget", { targetId, flatten: true });
    const send = (method, params) => cdp.send(method, params, sessionId);
    await send("Page.enable", {});
    await send("Runtime.enable", {});
    await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });

    const evaluate = async (expression, awaitPromise = false) => {
      const result = await send("Runtime.evaluate", { expression, awaitPromise, returnByValue: true });
      if (result.exceptionDetails) {
        throw new Error(`page evaluation failed: ${result.exceptionDetails.text || "unknown error"}`);
      }
      return result.result?.value;
    };

    const previewUrl = `${baseUrl}/lab-previews/${slug}/index.html?paused=1&t=${start}&chrome=0&watermark=0`;
    await send("Page.navigate", { url: previewUrl });

    let ready = false;
    for (let attempt = 0; attempt < 120 && !ready; attempt += 1) {
      try {
        ready = (await evaluate("Boolean(window.__ER__ && document.querySelector('#scene'))")) === true;
      } catch {
        ready = false;
      }
      if (!ready) await sleep(250);
    }
    if (!ready) throw new Error("Preview did not expose window.__ER__ in time.");

    const frameCount = Math.max(1, Math.round((end - start) * fps));
    for (let i = 0; i < frameCount; i += 1) {
      const t = start + i / fps;
      await evaluate(`window.__ER__.seek(${t.toFixed(4)})`);
      await evaluate("new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))", true);
      const shot = await send("Page.captureScreenshot", { format: "png", fromSurface: true });
      writeFileSync(join(framesDir, `frame-${String(i).padStart(5, "0")}.png`), Buffer.from(shot.data, "base64"));
      if (i % 48 === 0) console.log(`captured frame ${i}/${frameCount} (t=${t.toFixed(2)}s)`);
    }

    if (posterAt != null) {
      await evaluate(`window.__ER__.seek(${Number(posterAt).toFixed(4)})`);
      await evaluate("new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))", true);
      const poster = await send("Page.captureScreenshot", { format: "jpeg", quality: 88, fromSurface: true });
      writeFileSync(posterPath, Buffer.from(poster.data, "base64"));
    }

    await cdp.send("Browser.close", {});
    ws.close();
    return frameCount;
  } finally {
    try {
      chrome.kill();
    } catch {
      // already exited
    }
    await sleep(600);
    try {
      rmSync(profileDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
    } catch {
      // temp profile leftovers are harmless
    }
  }
};

const probeMedia = async (filePath) => {
  try {
    const { stdout } = await execFileAsync("ffprobe", ["-v", "error", "-show_entries", "format=duration,size:stream=codec_name,width,height", "-of", "json", filePath]);
    return JSON.parse(stdout);
  } catch {
    return null;
  }
};

const main = async () => {
  const args = parseArgs(process.argv.slice(2));
  const slug = String(args.slug || "eternal-rose");
  if (!/^[a-z0-9][a-z0-9-]*$/.test(slug)) throw new Error(`Invalid slug: ${slug}`);
  const start = Number(args.start ?? 6);
  const end = Number(args.end ?? 20);
  const fps = Number(args.fps ?? 24);
  const width = Number(args.width ?? 960);
  const height = Number(args.height ?? 540);
  const posterAt = args.posterAt === undefined ? Math.min(end - 0.5, start + 13.5) : Number(args.posterAt);
  const chromePath = findChrome();
  if (!chromePath) throw new Error("No Chrome/Chromium/Edge binary found. Set CHROME_PATH.");
  if (!(end > start) || !(fps >= 1)) throw new Error("Require --end > --start and --fps >= 1.");

  const previewDir = resolve(rootDir, "public", "lab-previews", slug);
  if (!existsSync(join(previewDir, "index.html"))) throw new Error(`Preview document not found: ${previewDir}/index.html`);
  const mp4Path = join(previewDir, "preview", "preview.mp4");
  const webmPath = join(previewDir, "preview", "preview.webm");
  const posterPath = join(previewDir, "preview-poster.jpg");
  const framesDir = mkdtempSync(join(tmpdir(), "lab-preview-frames-"));

  const { server, port } = await servePublic();
  try {
    const frameCount = await captureFrames({
      baseUrl: `http://127.0.0.1:${port}`,
      slug,
      start,
      end,
      fps,
      width,
      height,
      posterAt,
      framesDir,
      posterPath,
      chromePath,
    });
    console.log(`Captured ${frameCount} frames (${start}s–${end}s @ ${fps}fps, ${width}x${height})`);

    const inputPattern = join(framesDir, "frame-%05d.png");
    await execFileAsync("ffmpeg", ["-y", "-framerate", String(fps), "-i", inputPattern, "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "26", "-preset", "medium", "-movflags", "+faststart", "-an", mp4Path], { timeout: 600000 });
    await execFileAsync("ffmpeg", ["-y", "-framerate", String(fps), "-i", inputPattern, "-c:v", "libvpx-vp9", "-b:v", "0", "-crf", "32", "-pix_fmt", "yuv420p", "-deadline", "good", "-cpu-used", "5", "-row-mt", "1", "-an", webmPath], { timeout: 900000 });

    const summary = {
      slug,
      segmentSeconds: [start, end],
      fps,
      width,
      height,
      mp4: { path: `/lab-previews/${slug}/preview/preview.mp4`, bytes: statSync(mp4Path).size, probe: await probeMedia(mp4Path) },
      webm: { path: `/lab-previews/${slug}/preview/preview.webm`, bytes: statSync(webmPath).size, probe: await probeMedia(webmPath) },
      poster: { path: `/lab-previews/${slug}/preview-poster.jpg`, bytes: statSync(posterPath).size },
    };
    console.log(`PREVIEW_VIDEO_RESULT ${JSON.stringify(summary)}`);
  } finally {
    server.close();
    if (args["keep-frames"] !== true && args.keepFrames !== true) rmSync(framesDir, { recursive: true, force: true });
  }
};

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(`FAILED: ${error.message}`);
    process.exitCode = 1;
  });
}
