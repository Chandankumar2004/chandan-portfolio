import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { buildStoredZip } from "./lib/zipStore.mjs";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const packages = [
  {
    path: "release/love-letters/animated-love-letter-v1.zip",
    title: "Animated Love Letter",
    marker: "creative-lab-sample:animated-love-letter:v1",
  },
  {
    path: "release/greeting-cards/birthday-greeting-card-v1.zip",
    title: "Birthday Greeting Card",
    marker: "creative-lab-sample:birthday-greeting-card:v1",
  },
  {
    path: "release/ui-designs/glassmorphism-dashboard-ui-v1.zip",
    title: "Glassmorphism Dashboard UI",
    marker: "creative-lab-sample:glassmorphism-dashboard-ui:v1",
  },
];

for (const pkg of packages) {
  const zip = buildStoredZip([
    {
      name: "README.txt",
      content: `${pkg.title} — local Creative Lab sample package.\nMarker: ${pkg.marker}\nThis dummy ZIP exists only for local Phase 08 download testing.\n`,
    },
    {
      name: "index.html",
      content: `<!doctype html><html><head><title>${pkg.title}</title></head><body><h1>${pkg.title}</h1><p>${pkg.marker}</p></body></html>\n`,
    },
    {
      name: "package.json",
      content: `${JSON.stringify({ name: "creative-lab-sample", private: true, marker: pkg.marker }, null, 2)}\n`,
    },
  ]);
  const target = resolve(repoRoot, pkg.path);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, zip);
  console.log(`wrote ${pkg.path} (${zip.length} bytes)`);
}
