import { createServer, request as httpRequest } from "node:http";
import { readFileSync, existsSync, statSync, createReadStream } from "node:fs";
import { join, extname } from "node:path";

const root = join(import.meta.dirname, "..");
const dist = join(root, "dist");
const PORT = 5433;

const GIFT_IMAGE = join(dist, "og-gift-preview.png");

// Mimic vercel.json rewrite rules (in order):
// 1. Catch-all SPA rewrite excludes: lab-previews/, lab-thumbs/, lab-gallery/, api/, assets/, lab/gift/
// 2. /lab/gift/:token → /gift.html
function rewritePath(pathname) {
  const giftRegex = /^\/lab\/gift\/[^/]+$/;
  if (giftRegex.test(pathname)) return "/gift.html";

  const spaExcludes = /^\/(lab-previews|lab-thumbs|lab-gallery|api|assets|lab\/gift)\//;
  const isAppRoute =
    pathname === "/" ||
    pathname === "/lab" ||
    pathname.startsWith("/lab/") ||
    pathname.startsWith("/legal/");
  if (isAppRoute && !spaExcludes.test(pathname)) return "/index.html";

  return null;
}

function mimeType(ext) {
  const map = {
    ".html": "text/html; charset=utf-8",
    ".js": "application/javascript",
    ".css": "text/css",
    ".png": "image/png",
    ".svg": "image/svg+xml",
    ".jpg": "image/jpeg",
    ".webp": "image/webp",
    ".ico": "image/x-icon",
    ".json": "application/json",
    ".txt": "text/plain",
    ".woff2": "font/woff2",
    ".woff": "font/woff",
  };
  return map[ext] || "application/octet-stream";
}

function serveFile(filePath, res) {
  if (!existsSync(filePath)) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not found");
    return;
  }
  const stat = statSync(filePath);
  if (!stat.isFile()) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not found");
    return;
  }
  const ext = extname(filePath).toLowerCase();
  res.writeHead(200, { "Content-Type": mimeType(ext), "Content-Length": String(stat.size) });
  const stream = createReadStream(filePath);
  stream.pipe(res);
}

const server = createServer((req, res) => {
  const url = new URL(req.url || "/", "http://localhost");
  const pathname = url.pathname;
  const ua = String(req.headers["user-agent"] || "");

  // Rewrite
  const rewritten = rewritePath(pathname);

  // Direct file request for assets
  const assetMatch = pathname.match(/^\/assets\/(.+)$/);
  if (assetMatch) {
    serveFile(join(dist, "assets", assetMatch[1]), res);
    return;
  }

  // Gift image direct request
  if (pathname === "/og-gift-preview.png") {
    serveFile(GIFT_IMAGE, res);
    return;
  }

  if (rewritten) {
    const filePath = join(dist, rewritten.slice(1));
    const html = readFileSync(filePath, "utf8");
    res.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8",
      "X-Rewritten-From": pathname,
      "X-Rewritten-To": rewritten,
    });
    res.end(html);
    return;
  }

  // Fallback: serve index.html
  const html = readFileSync(join(dist, "index.html"), "utf8");
  res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
  res.end(html);
});

server.listen(PORT, () => {
  console.log(`Local verification server on http://localhost:${PORT}`);
});

// User agents to test
const userAgents = {
  whatsapp: "WhatsApp/2.23.75.77",
  facebook: "facebookexternalhit/1.1",
  twitterbot: "Twitterbot/1.0",
  telegram: "TelegramBot (like TwitterBot)",
  googlebot: "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
  browser: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
};

function fetchHtml(pathname, ua) {
  return new Promise((resolve, reject) => {
    const opts = {
      hostname: "localhost",
      port: PORT,
      path: pathname,
      method: "GET",
      headers: { "User-Agent": ua },
    };
    const req = httpRequest(opts, (res) => {
      let data = "";
      res.on("data", (c) => (data += c));
      res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, body: data }));
    });
    req.on("error", reject);
    req.end();
  });
}

function assert(condition, msg) {
  if (!condition) {
    console.error("FAIL:", msg);
    process.exitCode = 1;
  } else {
    console.log("PASS:", msg);
  }
}

async function run() {
  const giftPath = "/lab/gift/test-token-abc123";

  console.log("\n=== Gift HTML HTTP Verification ===\n");

  // 1. HTTP 200 for generic gift shell (browser UA)
  const browserResp = await fetchHtml(giftPath, userAgents.browser);
  assert(browserResp.status === 200, `Gift shell HTTP 200 (browser): got ${browserResp.status}`);
  assert(
    browserResp.headers["x-rewritten-from"] === giftPath,
    `Original URL preserved in X-Rewritten-From: ${browserResp.headers["x-rewritten-from"]}`,
  );
  assert(
    browserResp.headers["x-rewritten-to"] === "/gift.html",
    `Rewritten to gift.html: ${browserResp.headers["x-rewritten-to"]}`,
  );

  // 2. Correct OG metadata in raw HTML (no JS execution)
  const html = browserResp.body;
  assert(/<title>A Special Gift Just For You ❤️<\/title>/.test(html), "Generic gift title present");
  assert(
    /<meta property="og:title" content="A Special Gift Just For You ❤️"[^>]*>/.test(html),
    "og:title present",
  );
  assert(
    /<meta property="og:description" content="Someone has created a beautiful personalized surprise for you\./.test(html),
    "og:description present",
  );
  assert(
    /<meta property="og:image" content="https:\/\/chandan-portfolio-tau\.vercel\.app\/og-gift-preview\.png"[^>]*>/.test(html),
    "og:image present",
  );
  assert(
    /<meta property="og:image:secure_url" content="https:\/\/chandan-portfolio-tau\.vercel\.app\/og-gift-preview\.png"[^>]*>/.test(html),
    "og:image:secure_url present",
  );
  assert(/<meta property="og:image:width" content="1200"[^>]*>/.test(html), "og:image:width present");
  assert(/<meta property="og:image:height" content="630"[^>]*>/.test(html), "og:image:height present");
  assert(/<meta property="og:image:alt"[^>]*>/.test(html), "og:image:alt present");
  assert(/<meta property="og:type" content="website"[^>]*>/.test(html), "og:type present");
  assert(/<meta property="og:site_name" content="Creative Lab"[^>]*>/.test(html), "og:site_name present");
  assert(/<meta name="twitter:card" content="summary_large_image"[^>]*>/.test(html), "twitter:card present");
  assert(/<meta name="robots" content="noindex, nofollow"[^>]*>/.test(html), "robots noindex nofollow present");

  // 3. No duplicate OG tags
  const ogTitleCount = (html.match(/<meta property="og:title"[^>]*>/g) || []).length;
  assert(ogTitleCount === 1, `og:title appears once (count: ${ogTitleCount})`);
  const ogDescCount = (html.match(/<meta property="og:description"[^>]*>/g) || []).length;
  assert(ogDescCount === 1, `og:description appears once (count: ${ogDescCount})`);
  const ogImageCount = (html.match(/<meta property="og:image"[^>]*>/g) || []).length;
  assert(ogImageCount === 1, `og:image appears once (count: ${ogImageCount})`);

  // 4. No og:url
  assert(!/<meta property="og:url"[^>]*>/.test(html), "og:url omitted");
  // 5. No canonical
  assert(!/<link rel="canonical"[^>]*>/.test(html), "canonical omitted");
  // 6. No structured data
  assert(!/<script type="application\/ld\+json"/.test(html), "structured data omitted");
  // 7. No private personalization
  assert(!html.includes("recipientName"), "No recipientName in HTML");
  assert(!html.includes("senderName"), "No senderName in HTML");
  assert(!html.includes("orderId"), "No orderId in HTML");
  assert(!html.includes("token"), "No token in HTML");

  // 8. React root element
  assert(/<div id="root"><\/div>/.test(html), "React root element present");
  // 9. Hashed asset references
  assert(/<script type="module" crossorigin src="\/assets\/index-[a-f0-9]+\.js"><\/script>/.test(html), "Hashed JS asset referenced");
  assert(/<link rel="stylesheet" href="\/assets\/index-[a-f0-9]+\.css">/.test(html), "Hashed CSS asset referenced");

  console.log("\n=== Crawler User Agent Verification ===\n");
  for (const [name, ua] of Object.entries(userAgents)) {
    const resp = await fetchHtml(giftPath, ua);
    assert(resp.status === 200, `${name} gets HTTP 200 for gift shell`);
    assert(
      /<meta property="og:title" content="A Special Gift Just For You ❤️"[^>]*>/.test(resp.body),
      `${name} sees og:title in raw HTML`,
    );
  }

  console.log("\n=== Preview Image Verification ===\n");
  const imageResp = await new Promise((resolve, reject) => {
    const req = httpRequest(
      { hostname: "localhost", port: PORT, path: "/og-gift-preview.png", method: "GET", headers: { "User-Agent": userAgents.whatsapp } },
      (res) => {
        let data = [];
        res.on("data", (c) => data.push(c));
        res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(data) }));
      },
    );
    req.on("error", reject);
    req.end();
  });
  assert(imageResp.status === 200, `Preview image HTTP 200: got ${imageResp.status}`);
  assert(
    imageResp.headers["content-type"] === "image/png",
    `Preview image MIME type image/png: got ${imageResp.headers["content-type"]}`,
  );
  const buf = imageResp.body;
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  assert(width === 1200, `Preview image width 1200: got ${width}`);
  assert(height === 630, `Preview image height 630: got ${height}`);
  assert(buf.length < 300 * 1024, `Preview image below 300 KB: ${(buf.length / 1024).toFixed(1)} KB`);

  console.log("\n=== Asset Loading Verification ===\n");
  const jsMatch = html.match(/src="(\/assets\/[^"]+\.js)"/);
  const cssMatch = html.match(/href="(\/assets\/[^"]+\.css)"/);
  if (jsMatch) {
    const jsResp = await new Promise((resolve, reject) => {
      const req = httpRequest(
        { hostname: "localhost", port: PORT, path: jsMatch[1], method: "GET" },
        (res) => {
          let data = [];
          res.on("data", (c) => data.push(c));
          res.on("end", () => resolve({ status: res.statusCode, body: Buffer.concat(data) }));
        },
      );
      req.on("error", reject);
      req.end();
    });
    assert(jsResp.status === 200, `Compiled JS asset loads: ${jsMatch[1]} → HTTP ${jsResp.status}`);
    assert(jsResp.body.length > 0, `JS asset has content`);
  }
  if (cssMatch) {
    const cssResp = await new Promise((resolve, reject) => {
      const req = httpRequest(
        { hostname: "localhost", port: PORT, path: cssMatch[1], method: "GET" },
        (res) => {
          let data = [];
          res.on("data", (c) => data.push(c));
          res.on("end", () => resolve({ status: res.statusCode, body: Buffer.concat(data) }));
        },
      );
      req.on("error", reject);
      req.end();
    });
    assert(cssResp.status === 200, `Compiled CSS asset loads: ${cssMatch[1]} → HTTP ${cssResp.status}`);
    assert(cssResp.body.length > 0, `CSS asset has content`);
  }

  console.log("\n=== Homepage Metadata Unchanged ===\n");
  const homeResp = await fetchHtml("/", userAgents.googlebot);
  assert(homeResp.status === 200, "Homepage HTTP 200");
  assert(/<title>Chandan Kumar \| Full-Stack Developer<\/title>/.test(homeResp.body), "Homepage title unchanged");
  assert(/<meta property="og:url" content="https:\/\/chandan-portfolio-tau\.vercel\.app\/"[^>]*>/.test(homeResp.body), "Homepage og:url preserved");

  server.close();
  console.log("\n=== Verification Complete ===\n");
  if (process.exitCode === 1) {
    console.error("SOME CHECKS FAILED");
  } else {
    console.log("ALL CHECKS PASSED");
  }
}

run().catch((err) => {
  console.error("Verification error:", err);
  process.exitCode = 1;
  server.close();
});
