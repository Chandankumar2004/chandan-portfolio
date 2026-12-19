import { existsSync, readFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  PublishingError,
  atomicWriteJson,
  atomicWriteText,
  buildManifest,
  buildNewProduct,
  buildPrivateMap,
  findProduct,
  inrToPaise,
  insertRegistryHtmlEntry,
  packageSource,
  parseArgs,
  planPreviewPublish,
  previewDirSrc,
  previewPlansEqual,
  readJsonFile,
  registryHasSlug,
  replaceRegistryHtmlSrc,
  restoreDirSnapshot,
  snapshotDirFiles,
  today,
  validateAll,
  verifyZipAgainstManifest,
  withRollback,
  writePreviewPlan,
  writeReleasePackage,
} from "./lib/publishing.mjs";
const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const cataloguePath = join(rootDir, "src/lab/data/products.json");
const privateMapPath = join(rootDir, "api/_lib/private-product-map.json");
const registryPath = join(rootDir, "src/components/lab/previews/registry.js");
const releaseDir = join(rootDir, "release");
const publicDir = join(rootDir, "public");

const command = process.argv[2];
const args = parseArgs(process.argv.slice(3));
const dryRun = args["dry-run"] === true || args.dryRun === true;

const promptMissing = async (fields) => {
  const missing = fields.filter(([key]) => args[key] === undefined || args[key] === "");
  if (missing.length === 0) return;
  if (!process.stdin.isTTY) {
    const names = missing.map(([key]) => `--${key}`).join(", ");
    throw new PublishingError(`Missing required arguments: ${names}. Pass them as flags or run interactively in a terminal.`);
  }
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    for (const [key, label, fallback] of missing) {
      const suffix = fallback ? ` [${fallback}]` : "";
      const answer = (await rl.question(`${label}${suffix}: `)).trim();
      args[key] = answer || fallback || "";
    }
  } finally {
    rl.close();
  }
};

const loadCatalogue = () => readJsonFile(cataloguePath);
const loadPrivateMap = () => (existsSync(privateMapPath) ? readJsonFile(privateMapPath) : {});

const checkZipConsistency = (entry) => checkZipConsistencyFor(loadCatalogue(), entry);

const checkZipConsistencyFor = (catalogue, entry) => {
  const zipAbs = join(releaseDir, entry.zipPath);
  const product = catalogue.products.find((p) => p.id === entry.productId);
  if (!existsSync(zipAbs)) {
    return product?.status === "published" ? `Published product ${entry.productId} map entry ZIP is missing locally: ${entry.zipPath}` : null;
  }
  const manifestPath = join(releaseDir, "manifests", `${entry.productId}@${entry.version}.json`);
  if (existsSync(manifestPath)) {
    return verifyZipAgainstManifest(zipAbs, readJsonFile(manifestPath));
  }
  return null;
};

const runValidation = (catalogue, privateMap) => validateAll({ catalogue, privateMap, checkZipFile: checkZipConsistency });

const printValidation = (result) => {
  if (!result.valid) {
    console.error("Validation FAILED:");
    result.errors.forEach((e) => console.error(`  - ${e}`));
  }
};

const resolvePreview = ({ product, input }) => {
  if (input.previewDir && input.previewFile) {
    throw new PublishingError("Pass only one of --preview-dir or --preview-file.");
  }
  if (input.previewDir) {
    const srcAbs = resolve(rootDir, input.previewDir);
    if (!existsSync(srcAbs)) throw new PublishingError(`Preview directory does not exist: ${input.previewDir}`, "NOT_FOUND");
    const destDir = join(publicDir, "lab-previews", product.slug);
    const plan = planPreviewPublish({ sourceDir: srcAbs, destDir });
    const registryText = readFileSync(registryPath, "utf8");
    const src = previewDirSrc(product.slug);
    const updatedRegistry = registryHasSlug(registryText, product.slug)
      ? replaceRegistryHtmlSrc(registryText, product.slug, src)
      : insertRegistryHtmlEntry(registryText, product.slug, src);
    return {
      isDir: true,
      destDir,
      files: plan.files,
      totalBytes: plan.totalBytes,
      registryText: updatedRegistry,
      previewUrl: `/lab/preview/${product.slug}`,
    };
  }
  if (!input.previewFile) return { catalogue: null, registryText: null, previewDest: null };
  const srcAbs = resolve(rootDir, input.previewFile);
  if (!existsSync(srcAbs)) throw new PublishingError(`Preview file does not exist: ${input.previewFile}`, "NOT_FOUND");
  const fileName = `${product.slug}.html`;
  const previewDest = join(publicDir, "lab-previews", fileName);
  const registryText = readFileSync(registryPath, "utf8");
  const updatedRegistry = insertRegistryHtmlEntry(registryText, product.slug, `/lab-previews/${fileName}`);
  return {
    previewDest,
    previewContent: readFileSync(srcAbs),
    registryText: updatedRegistry,
    previewUrl: `/lab/preview/${product.slug}`,
  };
};

const writeResolvedPreview = (preview) => {
  if (preview.isDir) {
    writePreviewPlan({ destDir: preview.destDir, files: preview.files });
  } else if (preview.previewDest) {
    atomicWriteText(preview.previewDest, preview.previewContent.toString("utf8"));
  }
  if (preview.registryText) atomicWriteText(registryPath, preview.registryText);
};

const cmdAdd = async () => {
  await promptMissing([
    ["title", "Product title"],
    ["category", "Category (e.g. animations)"],
    ["descriptionShort", "Short description"],
    ["descriptionFull", "Full description"],
    ["price", "Price in INR (0 = free)"],
    ["technologies", "Technologies (comma-separated)"],
    ["license", "License text"],
  ]);
  const catalogue = loadCatalogue();
  const input = {
    title: args.title,
    slug: args.slug,
    id: args.id,
    category: args.category,
    descriptionShort: args.descriptionShort,
    descriptionFull: args.descriptionFull,
    tags: args.tags,
    technologies: args.technologies,
    priceInr: args.price ?? args.priceInr,
    pricePaise: args.pricePaise,
    version: args.version || "1.0.0",
    thumbnail: args.thumbnail || null,
    gallery: args.gallery ? String(args.gallery).split(",").map((s) => s.trim()).filter(Boolean) : [],
    featured: args.featured === true || args.featured === "true",
    demo: !(args.demo === "false"),
    license: args.license,
  };
  const product = buildNewProduct({ catalogue, input });
  const preview = resolvePreview({ product, input: { previewFile: args["preview-file"], previewDir: args["preview-dir"] } });
  if (preview.previewUrl) product.previewUrl = preview.previewUrl;
  if (preview.previewDest && existsSync(preview.previewDest)) {
    const existing = readFileSync(preview.previewDest);
    if (!existing.equals(preview.previewContent)) {
      throw new PublishingError(`Preview file already exists with different content: ${preview.previewDest}`, "RELEASE_EXISTS");
    }
  }
  const previewSnapshot = preview.isDir ? snapshotDirFiles(preview.destDir) : null;
  if (preview.isDir && previewSnapshot.length > 0 && !previewPlansEqual(previewSnapshot, preview.files)) {
    throw new PublishingError(`Preview directory already exists with different content: ${preview.destDir}`, "RELEASE_EXISTS");
  }
  const nextCatalogue = { ...catalogue, products: [...catalogue.products, product] };
  const validation = runValidation(nextCatalogue, loadPrivateMap());
  printValidation(validation);
  if (!validation.valid) throw new PublishingError("Catalogue validation failed; nothing was written.", "VALIDATION_FAILED");
  if (dryRun) {
    console.log(`[dry-run] Would add draft product ${product.id} (${product.slug}) v${product.version} at ₹${(product.pricePaise / 100).toFixed(2)}.`);
    if (preview.previewDest) console.log(`[dry-run] Would copy preview to ${preview.previewDest} and register it.`);
    if (preview.isDir) console.log(`[dry-run] Would publish ${preview.files.length} preview file(s) (${preview.totalBytes} bytes) to ${preview.destDir} and register it.`);
    if (!product.demo) console.log("Real product draft: keep status=draft until validation and owner approval, then publish via update:design --status=published (requires a packaged release).");
    return;
  }
  const files = [cataloguePath, registryPath, ...(preview.previewDest ? [preview.previewDest] : [])];
  try {
    await withRollback(files, async () => {
      writeResolvedPreview(preview);
      atomicWriteJson(cataloguePath, nextCatalogue);
    });
  } catch (error) {
    if (preview.isDir) restoreDirSnapshot(preview.destDir, previewSnapshot);
    throw error;
  }
  console.log(`Added DRAFT product ${product.id} (${product.slug}) v${product.version}.`);
  console.log("Next: npm run package:design -- " + `--source=<project-dir> --product=${product.id}`);
  if (product.demo) {
    console.log("Demo product: add its id to LAB_LOCAL_TEST_PRODUCTS / VITE_LAB_LOCAL_TEST_PRODUCTS in .env.local for local mock checkout.");
  } else {
    console.log("Real product draft: keep status=draft until validation and owner approval, then publish via update:design --status=published (requires a packaged release).");
  }
};

const cmdPackage = async () => {
  await promptMissing([
    ["source", "Source project directory"],
    ["product", "Product id or slug"],
  ]);
  const catalogue = loadCatalogue();
  const product = findProduct(catalogue, String(args.product));
  if (!product) throw new PublishingError(`Product not found: ${args.product}`, "NOT_FOUND");
  const version = String(args.version || product.version);
  const packaged = packageSource({
    sourceDir: resolve(rootDir, String(args.source)),
    slug: product.slug,
    version,
    category: product.category,
    releaseDir,
    includePatterns: [
      /^app\.js$/,
      /^config\.js$/,
      /^index\.html$/,
      /^LICENSE\.txt$/,
      /^README\.md$/,
      /^style\.css$/,
      /^THIRD-PARTY-NOTICES\.md$/,
      /^three\.core\.js$/,
      /^three\.module\.js$/,
      /^fonts\/OFL\.txt$/,
      /^fonts\/playfair-display-500-italic\.woff2$/,
      /^fonts\/playfair-display-500\.woff2$/,
      /^fonts\/playfair-display-600\.woff2$/,
    ],
  });
  const manifest = buildManifest({
    productId: product.id,
    slug: product.slug,
    version,
    category: product.category,
    zipPath: packaged.zipPath,
    fileName: packaged.fileName,
    zipBuffer: packaged.zipBuffer,
    fileEntries: packaged.fileEntries,
  });
  const nextMap = buildPrivateMap(loadPrivateMap(), [
    { productId: product.id, version, zipPath: packaged.zipPath, fileName: packaged.fileName },
  ]);
  const mapValidation = validateAll({
    catalogue,
    privateMap: nextMap,
    checkZipFile: (entry) => (entry.zipPath === packaged.zipPath ? null : checkZipConsistency(entry)),
  });
  printValidation(mapValidation);
  if (!mapValidation.valid) throw new PublishingError("Validation failed; nothing was written.", "VALIDATION_FAILED");
  const written = writeReleasePackage({ releaseDir, packaged, manifest, dryRun });
  if (!dryRun) {
    atomicWriteJson(privateMapPath, nextMap);
  }
  console.log(`${dryRun ? "[dry-run] Would package" : "Packaged"} ${written.zipPath} (${written.size} bytes, sha256 ${written.sha256.slice(0, 16)}…)`);
  console.log(`${dryRun ? "[dry-run] Would update" : "Updated"} private map entry ${product.id}@${version}.`);
};

const cmdUpdate = async () => {
  await promptMissing([["product", "Product id or slug"]]);
  const catalogue = loadCatalogue();
  const existing = findProduct(catalogue, String(args.product));
  if (!existing) throw new PublishingError(`Product not found: ${args.product}`, "NOT_FOUND");
  const updated = { ...existing, updatedAt: today() };
  if (args.title) updated.title = String(args.title);
  if (args.descriptionShort) updated.descriptionShort = String(args.descriptionShort);
  if (args.descriptionFull) updated.descriptionFull = String(args.descriptionFull);
  if (args.tags !== undefined) updated.tags = String(args.tags).split(",").map((s) => s.trim()).filter(Boolean);
  if (args.technologies !== undefined) updated.technologies = String(args.technologies).split(",").map((s) => s.trim()).filter(Boolean);
  if (args.license) updated.license = String(args.license);
  if (args.thumbnail !== undefined) updated.thumbnail = args.thumbnail === "null" ? null : String(args.thumbnail);
  if (args.featured !== undefined) updated.featured = args.featured === true || args.featured === "true";

  let priceChanged = false;
  if (args.price !== undefined || args.priceInr !== undefined || args.pricePaise !== undefined) {
    updated.pricePaise = args.pricePaise !== undefined ? Number(args.pricePaise) : inrToPaise(args.price ?? args.priceInr);
    priceChanged = updated.pricePaise !== existing.pricePaise;
  }

  const versionChanged = args.version !== undefined && String(args.version) !== existing.version;
  let packagedInfo = null;
  let nextMap = loadPrivateMap();
  if (versionChanged) {
    if (!args.source) throw new PublishingError("A version change requires --source=<project-dir> to package the new release.");
    const packaged = packageSource({
      sourceDir: resolve(rootDir, String(args.source)),
      slug: existing.slug,
      version: String(args.version),
      category: existing.category,
      releaseDir,
      includePatterns: [
        /^app\.js$/,
        /^config\.js$/,
        /^index\.html$/,
        /^LICENSE\.txt$/,
        /^README\.md$/,
        /^style\.css$/,
        /^THIRD-PARTY-NOTICES\.md$/,
        /^three\.core\.js$/,
        /^three\.module\.js$/,
        /^fonts\/OFL\.txt$/,
        /^fonts\/playfair-display-500-italic\.woff2$/,
        /^fonts\/playfair-display-500\.woff2$/,
        /^fonts\/playfair-display-600\.woff2$/,
      ],
    });
    const manifest = buildManifest({
      productId: existing.id,
      slug: existing.slug,
      version: String(args.version),
      category: existing.category,
      zipPath: packaged.zipPath,
      fileName: packaged.fileName,
      zipBuffer: packaged.zipBuffer,
      fileEntries: packaged.fileEntries,
    });
    packagedInfo = { packaged, manifest };
    nextMap = buildPrivateMap(nextMap, [
      { productId: existing.id, version: String(args.version), zipPath: packaged.zipPath, fileName: packaged.fileName },
    ]);
    updated.version = String(args.version);
  }

  let preview = null;
  let previewSnapshot = null;
  if (args["preview-dir"] || args["preview-file"]) {
    preview = resolvePreview({ product: existing, input: { previewFile: args["preview-file"], previewDir: args["preview-dir"] } });
    if (preview.previewUrl) updated.previewUrl = preview.previewUrl;
    if (preview.isDir) previewSnapshot = snapshotDirFiles(preview.destDir);
  }

  let statusChanged = false;
  if (args.status) {
    if (!["draft", "published", "archived"].includes(String(args.status))) {
      throw new PublishingError(`Invalid status "${args.status}".`);
    }
    statusChanged = String(args.status) !== existing.status;
    updated.status = String(args.status);
  }

  if (updated.status === "published" && !nextMap[`${updated.id}@${updated.version}`]) {
    throw new PublishingError(
      `Cannot publish ${updated.id}@${updated.version}: no packaged release is mapped. Run package:design first.`,
      "VALIDATION_FAILED"
    );
  }
  const nextCatalogue = {
    ...catalogue,
    products: catalogue.products.map((p) => (p.id === existing.id ? updated : p)),
  };
  const validation = validateAll({
    catalogue: nextCatalogue,
    privateMap: nextMap,
    checkZipFile: (entry) =>
      packagedInfo && entry.zipPath === packagedInfo.packaged.zipPath ? null : checkZipConsistencyFor(nextCatalogue, entry),
  });
  printValidation(validation);
  if (!validation.valid) throw new PublishingError("Validation failed; nothing was written.", "VALIDATION_FAILED");

  if (dryRun) {
    console.log(`[dry-run] Would update ${existing.id}: ${versionChanged ? `version → ${updated.version} ` : ""}${priceChanged ? `price → ₹${(updated.pricePaise / 100).toFixed(2)} ` : ""}${statusChanged ? `status → ${updated.status}` : ""}`.trim());
    if (preview?.isDir) console.log(`[dry-run] Would publish ${preview.files.length} preview file(s) to ${preview.destDir} and register it.`);
    if (preview?.previewDest) console.log(`[dry-run] Would copy preview to ${preview.previewDest} and register it.`);
    return;
  }

  try {
    await withRollback([cataloguePath, privateMapPath, registryPath, ...(preview?.previewDest ? [preview.previewDest] : [])], async () => {
      if (packagedInfo) {
        writeReleasePackage({ releaseDir, packaged: packagedInfo.packaged, manifest: packagedInfo.manifest });
      }
      if (preview) writeResolvedPreview(preview);
      atomicWriteJson(privateMapPath, nextMap);
      atomicWriteJson(cataloguePath, nextCatalogue);
    });
  } catch (error) {
    if (preview?.isDir) restoreDirSnapshot(preview.destDir, previewSnapshot);
    throw error;
  }
  console.log(`Updated ${updated.id} (${updated.slug})${versionChanged ? ` → v${updated.version}` : ""}${priceChanged ? ` price ₹${(updated.pricePaise / 100).toFixed(2)}` : ""}${statusChanged ? ` status=${updated.status}` : ""}.`);
  console.log("Historical purchased versions and private-map entries are preserved.");
};

const cmdList = async () => {
  const catalogue = loadCatalogue();
  const map = loadPrivateMap();
  const rows = catalogue.products.map((p) => {
    const mapped = Object.keys(map).filter((k) => k.startsWith(`${p.id}@`)).length;
    return `${p.status.padEnd(9)} ${p.id.padEnd(24)} ${p.slug.padEnd(30)} v${p.version.padEnd(8)} ₹${(p.pricePaise / 100).toFixed(2).padEnd(9)} ${p.category} mappedVersions=${mapped}`;
  });
  console.log(rows.join("\n"));
  console.log(`${catalogue.products.length} product(s).`);
};

const cmdArchive = async () => {
  await promptMissing([["product", "Product id or slug"]]);
  const catalogue = loadCatalogue();
  const existing = findProduct(catalogue, String(args.product));
  if (!existing) throw new PublishingError(`Product not found: ${args.product}`, "NOT_FOUND");
  const updated = { ...existing, status: "archived", updatedAt: today() };
  const nextCatalogue = {
    ...catalogue,
    products: catalogue.products.map((p) => (p.id === existing.id ? updated : p)),
  };
  const validation = runValidation(nextCatalogue, loadPrivateMap());
  printValidation(validation);
  if (!validation.valid) throw new PublishingError("Validation failed; nothing was written.", "VALIDATION_FAILED");
  if (dryRun) {
    console.log(`[dry-run] Would archive ${existing.id}. Private-map entries are preserved.`);
    return;
  }
  atomicWriteJson(cataloguePath, nextCatalogue);
  console.log(`Archived ${existing.id} (${existing.slug}). Historical private-map entries preserved; purchased versions remain downloadable by existing buyers.`);
};

const main = async () => {
  switch (command) {
    case "add":
      await cmdAdd();
      break;
    case "package":
      await cmdPackage();
      break;
    case "update":
      await cmdUpdate();
      break;
    case "list":
      await cmdList();
      break;
    case "archive":
      await cmdArchive();
      break;
    default:
      console.error("Usage: node scripts/publish-design.mjs <add|package|update|list|archive> [flags]");
      process.exitCode = 1;
  }
};

main().catch((error) => {
  console.error(`FAILED (${error.code || "ERROR"}): ${error.message}`);
  process.exitCode = 1;
});
