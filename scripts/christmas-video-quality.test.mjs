import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const bundlePath = fs.readdirSync("public/lab-previews/christmas-magic-3d/assets")
  .find((name) => name.startsWith("VideoExportModal-") && name.endsWith(".js"));
const bundle = fs.readFileSync(`public/lab-previews/christmas-magic-3d/assets/${bundlePath}`, "utf8");
const allBundles = fs.readdirSync("public/lab-previews/christmas-magic-3d/assets")
  .filter((name) => name.endsWith(".js"))
  .map((name) => fs.readFileSync(`public/lab-previews/christmas-magic-3d/assets/${name}`, "utf8"))
  .join("\n");

test("Christmas export retains the MediaRecorder compatibility fallback", () => {
  assert.match(bundle, /captureStream\(/);
  assert.match(bundle, /new MediaRecorder\(/);
});

test("Christmas export uses lazy deterministic Mediabunny encoding", () => {
  assert.match(allBundles, /mediabunny/);
  assert.match(allBundles, /CanvasSource/);
  assert.match(allBundles, /AudioBufferSource/);
});

test("Christmas export reports rendered-frame progress and retains authorization", () => {
  assert.match(bundle, /framesRendered/);
  assert.match(bundle, /targetFps/);
  assert.match(bundle, /CHRISTMAS_EXPORT_AUTHORIZED/);
  assert.match(bundle, /CHRISTMAS_GIFT_REQUEST_READY/);
});
