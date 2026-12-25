import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const loadEnvLocal = () => {
  const envPath = resolve(repoRoot, ".env.local");
  if (!existsSync(envPath)) return;
  readFileSync(envPath, "utf8")
    .split(/\r?\n/)
    .forEach((line) => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) return;
      const separator = trimmed.indexOf("=");
      if (separator === -1) return;
      const key = trimmed.slice(0, separator).trim();
      const value = trimmed.slice(separator + 1).trim().replace(/^["']|["']$/g, "");
      if (key && process.env[key] === undefined) {
        process.env[key] = value;
      }
    });
};

loadEnvLocal();

const { createServer } = await import("vite");
const checkout = (await import("../api/lab/checkout.js")).default;
const orderStatus = (await import("../api/lab/order-status.js")).default;
const simulate = (await import("../api/lab/simulate.js")).default;
const verify = (await import("../api/lab/verify.js")).default;
const webhook = (await import("../api/lab/webhook.js")).default;
const downloadToken = (await import("../api/lab/download-token.js")).default;
const download = (await import("../api/lab/download.js")).default;
const recover = (await import("../api/lab/recover.js")).default;

const routes = new Map([
  ["/api/lab/checkout", checkout],
  ["/api/lab/order-status", orderStatus],
  ["/api/lab/simulate", simulate],
  ["/api/lab/verify", verify],
  ["/api/lab/webhook", webhook],
  ["/api/lab/download-token", downloadToken],
  ["/api/lab/download", download],
  ["/api/lab/recover", recover],
  ["/api/lab/preview-config", (await import("../api/lab/preview-config.js")).default],
  ["/api/lab/share/verify", (await import("../api/lab/share/verify.js")).default],
]);

const labApiPlugin = {
  name: "creative-lab-local-api",
  configureServer(server) {
    // No returned hook: this middleware runs before Vite's internal
    // middlewares so /api/lab/* requests reach the Vercel-style handlers.
    server.middlewares.use((req, res, next) => {
      const path = String(req.url || "").split("?")[0];
      // Preview documents run in an opaque-origin sandbox (allow-scripts
      // only), so their ES-module imports arrive with Origin: null and need
      // a CORS header. Preview assets are public static files; mirror the
      // production vercel.json rule for /lab-previews/*.
      if (path.startsWith("/lab-previews/")) {
        res.setHeader("Access-Control-Allow-Origin", "*");
      }
      const handler = routes.get(path);
      if (!handler) {
        next();
        return;
      }
      Promise.resolve(handler(req, res)).catch(() => {
        if (!res.headersSent) {
          res.statusCode = 500;
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify({ error: { code: "INTERNAL", message: "Something went wrong." } }));
        }
      });
    });
  },
};

const server = await createServer({
  root: repoRoot,
  logLevel: "info",
  plugins: [labApiPlugin],
  server: { port: 5173, strictPort: true },
});

await server.listen();
const port = server.httpServer?.address?.()?.port || 5173;
console.log(`Creative Lab local dev running at http://localhost:${port} (payment mode: ${process.env.LAB_PAYMENT_MODE || "mock"})`);
