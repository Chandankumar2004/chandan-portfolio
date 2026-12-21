import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { expect, test } from "@playwright/test";
import react from "@vitejs/plugin-react";
import { createServer } from "vite";

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
let server;
let harnessUrl;

const harnessPlugin = {
  name: "notification-render-harness",
  configureServer(viteServer) {
    viteServer.middlewares.use("/notification-render-harness", (_request, response) => {
      response.statusCode = 200;
      response.setHeader("Content-Type", "text/html; charset=utf-8");
      response.end(`<!doctype html><html><body><div id="root"></div><script type="module">import RefreshRuntime from '/@react-refresh'; RefreshRuntime.injectIntoGlobalHook(window); window.$RefreshReg$ = () => {}; window.$RefreshSig$ = () => (type) => type; window.__vite_plugin_react_preamble_installed__ = true;</script><script type="module" src="/scripts/fixtures/notification-render-harness.jsx"></script></body></html>`);
    });
  },
};

test.beforeAll(async () => {
  server = await createServer({
    appType: "custom",
    configFile: false,
    logLevel: "silent",
    plugins: [react({ fastRefresh: false }), harnessPlugin],
    root: rootDir,
    server: { host: "127.0.0.1", port: 0, strictPort: false },
  });
  await server.listen();
  const address = server.httpServer.address();
  harnessUrl = `http://127.0.0.1:${address.port}/notification-render-harness`;
});

test.afterAll(async () => {
  await server?.close();
});

test.beforeEach(async ({ page }) => {
  const browserErrors = [];
  page.on("console", (message) => {
    if (message.type() === "error") browserErrors.push(message.text());
  });
  page.on("pageerror", (error) => browserErrors.push(error.stack || error.message));
  const response = await page.goto(harnessUrl);
  try {
    await page.waitForFunction(() => window.notificationTestReady === true, null, { timeout: 5000 });
  } catch (error) {
    throw new Error(`Notification harness failed to initialize (${response?.status()}): ${browserErrors.join(" | ") || "no browser error captured"}`, { cause: error });
  }
});

const invoke = (page, method, ...args) =>
  page.evaluate(({ methodName, parameters }) => window.notificationTestApi[methodName](...parameters), {
    methodName: method,
    parameters: args,
  });

for (const [method, expectedClass] of [
  ["success", "bg-emerald-500/10"],
  ["error", "bg-red-500/10"],
  ["warning", "bg-amber-500/10"],
  ["info", "bg-blue-500/10"],
  ["loading", "bg-violet-500/10"],
  ["progress", "bg-cyan-500/10"],
]) {
  test(`renders ${method} notification`, async ({ page }) => {
    const title = `${method} notification`;
    await invoke(page, method, title, `${method} body`, { duration: 60000 });
    const item = page.getByRole("status").filter({ hasText: title });
    await expect(item).toBeVisible();
    await expect(item).toHaveClass(new RegExp(expectedClass.replace("/", "\\/")));
  });
}

for (const [label, type] of [
  ["undefined", undefined],
  ["null", null],
  ["unsupported", "not-a-notification-type"],
]) {
  test(`normalizes ${label} notification type`, async ({ page }) => {
    const title = `${label} type`;
    await invoke(page, "add", { type, title, body: "Uses the safe information style", duration: 60000 });
    const item = page.getByRole("status").filter({ hasText: title });
    await expect(item).toBeVisible();
    await expect(item).toHaveClass(/bg-blue-500\/10/);
  });
}

test("uses the safe default when a style configuration is missing", async ({ page }) => {
  await invoke(page, "renderMissingStyle");
  const item = page.getByRole("status").filter({ hasText: "Missing style fallback" });
  await expect(item).toBeVisible();
  await expect(item).toHaveClass(/bg-blue-500\/10/);
});

test("updates loading notification to success without losing its id", async ({ page }) => {
  const id = await invoke(page, "loading", "Loading transition", "Please wait");
  await invoke(page, "update", id, { type: "success", title: "Loading completed", body: "Done" });
  const item = page.getByRole("status").filter({ hasText: "Loading completed" });
  await expect(item).toHaveClass(/bg-emerald-500\/10/);
  const snapshot = await invoke(page, "snapshot");
  expect(snapshot).toHaveLength(1);
  expect(snapshot[0]).toMatchObject({ id, type: "success", permanent: false, duration: 4000 });
});

test("updates loading notification to error without losing its id", async ({ page }) => {
  const id = await invoke(page, "loading", "Loading transition", "Please wait");
  await invoke(page, "update", id, { type: "error", title: "Loading failed", body: "Try again" });
  const item = page.getByRole("status").filter({ hasText: "Loading failed" });
  await expect(item).toHaveClass(/bg-red-500\/10/);
  const snapshot = await invoke(page, "snapshot");
  expect(snapshot).toHaveLength(1);
  expect(snapshot[0]).toMatchObject({ id, type: "error", permanent: false, duration: 8000 });
});

test("dismisses a notification and clears it from state", async ({ page }) => {
  await invoke(page, "success", "Dismiss me", "Dismissal test", { duration: 60000 });
  const item = page.getByRole("status").filter({ hasText: "Dismiss me" });
  await item.getByRole("button", { name: "Dismiss notification" }).click();
  await expect(item).toHaveCount(0);
  expect(await invoke(page, "snapshot")).toHaveLength(0);
});

test("deduplicates identical notifications", async ({ page }) => {
  const firstId = await invoke(page, "success", "Only once", "Duplicate body", { duration: 60000 });
  const secondId = await invoke(page, "success", "Only once", "Duplicate body", { duration: 60000 });
  expect(secondId).toBe(firstId);
  expect(await invoke(page, "snapshot")).toHaveLength(1);
});

test("isolates a notification rendering error from the Creative Lab root", async ({ page }) => {
  await invoke(page, "success", "Still rendered", "Healthy sibling", { duration: 60000 });
  await invoke(page, "add", { type: "error", title: { invalid: true }, body: "Malformed title", duration: 60000 });
  await expect(page.getByTestId("harness-alive")).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "Still rendered" })).toBeVisible();
  await expect(page.getByRole("alert").filter({ hasText: "Notification unavailable" })).toBeVisible();
});
