import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { validateCatalogue } from "../src/lab/lib/validateCatalogue.js";
import { previewRegistry } from "../src/components/lab/previews/registry.js";
import { validatePrivateMap } from "../api/_lib/githubStorage.js";
import { verifyZipAgainstManifest } from "./lib/publishing.mjs";

const rootDir = join(dirname(fileURLToPath(import.meta.url)), "..");
const cataloguePath = join(rootDir, "src/lab/data/products.json");
const publicDir = join(rootDir, "public");

const catalogue = JSON.parse(readFileSync(cataloguePath, "utf8"));
const errors = [...validateCatalogue(catalogue).errors];

catalogue.products.forEach((product) => {
  const images = [product.thumbnail, ...(Array.isArray(product.gallery) ? product.gallery : [])].filter(Boolean);
  images.forEach((image) => {
    if (image.startsWith("/") && !existsSync(join(publicDir, image.slice(1)))) {
      errors.push(`products (${product.slug}) image "${image}" does not exist under public/.`);
    }
  });
});

const registryDir = join(rootDir, "src/components/lab/previews");Object.entries(previewRegistry).forEach(([slug, entry]) => {
  if (!catalogue.products.some((product) => product.slug === slug)) {
    errors.push(`Preview registry entry "${slug}" has no matching catalogue product.`);
  }
  if (entry.type === "html") {
    if (!/^\/lab-previews\/[a-z0-9-]+(\.html|\/index\.html)$/.test(entry.src || "")) {
      errors.push(`Preview "${slug}" html src must be a safe local /lab-previews/<slug>.html or /lab-previews/<slug>/index.html path.`);
    } else if (!existsSync(join(publicDir, entry.src.slice(1)))) {
      errors.push(`Preview "${slug}" html file "${entry.src}" does not exist under public/.`);
    }
  } else if (entry.type === "react") {
    if (!entry.modulePath || !existsSync(resolve(registryDir, entry.modulePath))) {
      errors.push(`Preview "${slug}" react module "${entry.modulePath}" does not exist.`);
    }
  } else {
    errors.push(`Preview "${slug}" has unknown type "${entry.type}".`);
  }
});

const privateMapPath = join(rootDir, "api/_lib/private-product-map.json");
const releaseDir = join(rootDir, "release");
let manifestWarnings = 0;
if (existsSync(privateMapPath)) {
  const privateMap = JSON.parse(readFileSync(privateMapPath, "utf8"));
  validatePrivateMap(privateMap).errors.forEach((e) => errors.push(`private-map: ${e}`));
  Object.values(privateMap).forEach((entry) => {
    const product = catalogue.products.find((p) => p.id === entry.productId);
    if (entry.productId !== "__test__" && !product) {
      errors.push(`private-map entry ${entry.productId}@${entry.version} has no catalogue product.`);
    }
    const zipAbsPath = join(releaseDir, entry.zipPath);
    if (!existsSync(zipAbsPath)) {
      if (product?.status === "published") {
        errors.push(`Published product ${entry.productId} ZIP is missing locally: ${entry.zipPath}`);
      }
      return;
    }
    const manifestPath = join(releaseDir, "manifests", `${entry.productId}@${entry.version}.json`);
    if (existsSync(manifestPath)) {
      const mismatch = verifyZipAgainstManifest(zipAbsPath, JSON.parse(readFileSync(manifestPath, "utf8")));
      if (mismatch) errors.push(mismatch);
    } else {
      manifestWarnings += 1;
    }
  });
}

if (errors.length > 0) {
  console.error(`Catalogue validation FAILED with ${errors.length} error(s):`);
  errors.forEach((error) => console.error(`  - ${error}`));
  process.exitCode = 1;
} else {
  const counts = catalogue.products.reduce((acc, product) => {
    acc[product.status] = (acc[product.status] || 0) + 1;
    return acc;
  }, {});
  console.log(
    `Catalogue valid: ${catalogue.products.length} products (${Object.entries(counts)
      .map(([status, count]) => `${count} ${status}`)
      .join(", ")}), ${catalogue.categories.length} categories, ${Object.keys(previewRegistry).length} preview(s) registered.`
  );
  if (manifestWarnings > 0) {
    console.log(`Note: ${manifestWarnings} release ZIP(s) have no manifest yet (run npm run package:design for new releases).`);
  }
}
