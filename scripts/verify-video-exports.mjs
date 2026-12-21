import { execFileSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const evidenceRoot = path.join(root, "test-evidence", "creative-lab");
const frameRoot = path.join(evidenceRoot, "frames");
await mkdir(frameRoot, { recursive: true });
const browserResults = JSON.parse(await readFile(path.join(evidenceRoot, "browser-export-results.json"), "utf8"));
const snapshots = [0.1, 7, 14, 21, 27.9];
const verified = [];

for (const result of browserResults) {
  if (!result.file) continue;
  const probe = JSON.parse(execFileSync("ffprobe", [
    "-v", "error", "-count_frames", "-show_entries",
    "format=format_name,duration,size:stream=index,codec_name,codec_type,width,height,r_frame_rate,avg_frame_rate,nb_frames,nb_read_frames,duration",
    "-of", "json", result.file,
  ], { encoding: "utf8" }));
  const packets = JSON.parse(execFileSync("ffprobe", [
    "-v", "error", "-select_streams", "v:0", "-show_entries", "packet=pts_time,duration_time", "-of", "json", result.file,
  ], { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 })).packets || [];
  const video = probe.streams.find((stream) => stream.codec_type === "video");
  const audio = probe.streams.find((stream) => stream.codec_type === "audio") || null;
  const actual = {
    ...result,
    actualContainer: probe.format.format_name,
    actualCodec: video?.codec_name || null,
    actualAudioCodec: audio?.codec_name || null,
    actualWidth: video?.width || null,
    actualHeight: video?.height || null,
    actualFrameRate: video?.avg_frame_rate || video?.r_frame_rate || null,
    actualFrameCount: Number(video?.nb_frames || video?.nb_read_frames || 0),
    actualVideoDuration: Number(video?.duration || (packets.length
      ? Number(packets.at(-1).pts_time) + Number(packets.at(-1).duration_time || (1 / 30))
      : probe.format.duration) || 0),
    actualAudioDuration: audio?.duration ? Number(audio.duration) : null,
    actualContainerDuration: Number(probe.format.duration || 0),
    actualFileSize: Number(probe.format.size || 0),
  };
  const expectedCodec = result.container === "mp4" ? "h264" : result.fallback === "vp8" ? "vp8" : "vp9";
  actual.passed = actual.actualCodec === expectedCodec
    && actual.actualWidth === result.width
    && actual.actualHeight === result.height
    && actual.actualFrameRate === "30/1"
    && actual.actualFrameCount === 840
    && Math.abs(actual.actualVideoDuration - 28) <= (1 / 30)
    && Math.abs(actual.actualContainerDuration - 28) <= (1 / 30)
    && actual.actualAudioCodec === null;
  verified.push(actual);

  const basename = path.basename(result.file, path.extname(result.file));
  const targetDir = path.join(frameRoot, basename);
  await mkdir(targetDir, { recursive: true });
  for (const timestamp of snapshots) {
    const output = path.join(targetDir, `${String(timestamp).replace(".", "-")}s.jpg`);
    execFileSync("ffmpeg", ["-loglevel", "error", "-ss", String(timestamp), "-i", result.file, "-frames:v", "1", "-q:v", "3", "-y", output]);
  }
}

await writeFile(path.join(evidenceRoot, "ffprobe-results.json"), JSON.stringify(verified, null, 2));
const csvHeader = "format,quality,container,fallback,encodingPath,codec,audio,width,height,fps,frames,videoDuration,containerDuration,fileSize,processingTimeMs,passed";
const csvRows = verified.map((item) => [
  item.format, item.quality, item.container, item.fallback || "", item.encodingPath,
  item.actualCodec, item.actualAudioCodec || "none", item.actualWidth, item.actualHeight,
  item.actualFrameRate, item.actualFrameCount, item.actualVideoDuration,
  item.actualContainerDuration, item.actualFileSize, item.processingTimeMs, item.passed,
].join(","));
await writeFile(path.join(evidenceRoot, "video-verification.csv"), `${csvHeader}\n${csvRows.join("\n")}\n`);

const failures = verified.filter((item) => !item.passed);
process.stdout.write(`ffprobe verified ${verified.length} files; ${failures.length} failed.\n`);
if (failures.length) {
  process.stdout.write(`${JSON.stringify(failures, null, 2)}\n`);
  process.exitCode = 1;
}
