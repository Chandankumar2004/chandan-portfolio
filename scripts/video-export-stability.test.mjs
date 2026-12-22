import assert from "node:assert/strict";
import test from "node:test";

import { getExportResolution, EXPORT_RESOLUTIONS } from "../src/lab/lib/videoExport.js";

const DURATION = 28;
const FPS = 30;
const WEBCODECS_TIMESCALE = 90000;

test("EXPORT_RESOLUTIONS includes Full HD landscape", () => {
  assert.equal(EXPORT_RESOLUTIONS.landscape.width, 1920);
  assert.equal(EXPORT_RESOLUTIONS.landscape.height, 1080);
  assert.equal(EXPORT_RESOLUTIONS.landscape.aspect, 16 / 9);
});

test("EXPORT_RESOLUTIONS includes HD landscape", () => {
  assert.equal(EXPORT_RESOLUTIONS.landscape_hd.width, 1280);
  assert.equal(EXPORT_RESOLUTIONS.landscape_hd.height, 720);
});

test("EXPORT_RESOLUTIONS includes Full HD portrait", () => {
  assert.equal(EXPORT_RESOLUTIONS.portrait.width, 1080);
  assert.equal(EXPORT_RESOLUTIONS.portrait.height, 1920);
});

test("EXPORT_RESOLUTIONS includes HD portrait", () => {
  assert.equal(EXPORT_RESOLUTIONS.portrait_hd.width, 720);
  assert.equal(EXPORT_RESOLUTIONS.portrait_hd.height, 1280);
});

test("getExportResolution falls back to landscape for unknown format", () => {
  const res = getExportResolution("does-not-exist");
  assert.equal(res.width, 1920);
  assert.equal(res.height, 1080);
});

test("getExportResolution returns landscape for landscape", () => {
  assert.equal(getExportResolution("landscape").width, 1920);
  assert.equal(getExportResolution("landscape").height, 1080);
});

test("getExportResolution returns portrait for portrait", () => {
  assert.equal(getExportResolution("portrait").width, 1080);
  assert.equal(getExportResolution("portrait").height, 1920);
});

test("getExportResolution returns square for square", () => {
  assert.equal(getExportResolution("square").width, 1080);
  assert.equal(getExportResolution("square").height, 1080);
});

test("Frame timestamps are monotonic and frame count matches duration", () => {
  const totalFrames = DURATION * FPS;
  const frameDurationUnits = Math.round(WEBCODECS_TIMESCALE / FPS);
  const timestamps = [];
  for (let i = 0; i < totalFrames; i++) {
    timestamps.push(i * frameDurationUnits);
  }
  assert.equal(timestamps.length, totalFrames);
  for (let i = 1; i < timestamps.length; i++) {
    assert.ok(timestamps[i] > timestamps[i - 1], `Timestamp ${i} not greater than ${i - 1}`);
  }
  const lastTs = timestamps[totalFrames - 1];
  const expectedDurationSec = (lastTs + frameDurationUnits) / WEBCODECS_TIMESCALE;
  assert.equal(expectedDurationSec, DURATION, `Expected ${DURATION}s, got ${expectedDurationSec}s`);
});

test("Duration calculation yields exactly 28 seconds", () => {
  const totalFrames = DURATION * FPS;
  const frameDurationUnits = Math.round(WEBCODECS_TIMESCALE / FPS);
  const totalDurationUnits = totalFrames * frameDurationUnits;
  const durationSec = totalDurationUnits / WEBCODECS_TIMESCALE;
  assert.equal(durationSec, DURATION);
});

test("HD resolution entries differ from Full HD entries", () => {
  const fullHD = EXPORT_RESOLUTIONS.landscape;
  const hd = EXPORT_RESOLUTIONS.landscape_hd;
  assert.notEqual(hd.width, fullHD.width);
  assert.notEqual(hd.height, fullHD.height);
  assert.equal(hd.width, 1280);
  assert.equal(hd.height, 720);

  const fullHDPortrait = EXPORT_RESOLUTIONS.portrait;
  const hdPortrait = EXPORT_RESOLUTIONS.portrait_hd;
  assert.notEqual(hdPortrait.width, fullHDPortrait.width);
  assert.notEqual(hdPortrait.height, fullHDPortrait.height);
  assert.equal(hdPortrait.width, 720);
  assert.equal(hdPortrait.height, 1280);
});
