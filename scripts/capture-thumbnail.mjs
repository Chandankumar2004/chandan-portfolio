import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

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
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
  "/usr/bin/google-chrome",
  "/usr/bin/google-chrome-stable",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].filter(Boolean);

export const findChrome = (candidates = CHROME_CANDIDATES) => candidates.find((c) => existsSync(c)) || null;

const serveDir = (dir) =>
  new Promise((resolveServe) => {
    const root = resolve(dir);
    const server = createServer((req, res) => {
      try {
        const url = new URL(req.url, "http://127.0.0.1");
        let pathname = decodeURIComponent(url.pathname);
        if (pathname === "/") pathname = "/index.html";
        const filePath = resolve(root, `.${pathname}`);
        if (filePath !== root && !filePath.startsWith(`${root}${sep}`)) {
          res.writeHead(403).end("forbidden");
          return;
        }
        if (!existsSync(filePath) || !statSync(filePath).isFile()) {
          res.writeHead(404).end("not found");
          return;
        }
        res.writeHead(200, { "Content-Type": MIME[extname(filePath).toLowerCase()] || "application/octet-stream" });
        res.end(readFileSync(filePath));
      } catch {
        res.writeHead(500).end("error");
      }
    });
    server.listen(0, "127.0.0.1", () => resolveServe({ server, port: server.address().port }));
  });

export const captureThumbnail = async ({ sourceDir, outputPath, width = 960, height = 640, virtualTimeMs = 8000, chromePath = findChrome() }) => {
  if (!chromePath) {
    throw new Error("No Chrome/Chromium/Edge binary found. Set CHROME_PATH or install Chrome; catalogue thumbnails remain optional (gradient fallback).");
  }
  const { server, port } = await serveDir(sourceDir);
  try {
    mkdirSync(dirname(resolve(outputPath)), { recursive: true });
    // Async exec is required: the static server above lives in this process.
    await execFileAsync(
      chromePath,
      [
        "--headless=new",
        "--disable-gpu",
        "--no-sandbox",
        "--enable-unsafe-swiftshader",
        `--window-size=${width},${height}`,
        `--virtual-time-budget=${virtualTimeMs}`,
        `--screenshot=${resolve(outputPath)}`,
        `http://127.0.0.1:${port}/index.html`,
      ],
      { stdio: "pipe", timeout: 120000 }
    );
  } finally {
    server.close();
  }
  const bytes = readFileSync(outputPath);
  const isPng = bytes.length > 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  if (!isPng) throw new Error(`Screenshot did not produce a valid PNG at ${outputPath}`);
  return { outputPath: resolve(outputPath), bytes: bytes.length };
};

const main = async () => {
  const args = parseArgs(process.argv.slice(2));
  if (!args.source || !args.slug) {
    console.error("Usage: node scripts/capture-thumbnail.mjs --source=<design-dir> --slug=<product-slug> [--out=public/lab-thumbs/<slug>.png] [--width=960] [--height=640]");
    process.exitCode = 1;
    return;
  }
  const sourceDir = resolve(rootDir, String(args.source));
  const outputPath = resolve(rootDir, String(args.out || `public/lab-thumbs/${args.slug}.png`));
  const result = await captureThumbnail({
    sourceDir,
    outputPath,
    width: Number(args.width || 960),
    height: Number(args.height || 640),
  });
  console.log(`Thumbnail written: ${result.outputPath} (${result.bytes} bytes)`);
  console.log(`Register it with: npm run update:design -- --product=<id> --thumbnail=/lab-thumbs/${args.slug}.png`);
};

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(`FAILED: ${error.message}`);
    process.exitCode = 1;
  });
}
