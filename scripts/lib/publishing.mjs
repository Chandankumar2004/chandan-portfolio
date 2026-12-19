import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve, sep } from "node:path";

import { validatePrivateMap, MAX_ZIP_BYTES, ALLOWED_ZIP_CATEGORIES } from "../../api/_lib/githubStorage.js";
import { validateCatalogue } from "../../src/lab/lib/validateCatalogue.js";
import { buildStoredZip, readStoredZipEntries } from "./zipStore.mjs";

export class PublishingError extends Error {
  constructor(message, code = "VALIDATION") {
    super(message);
    this.name = "PublishingError";
    this.code = code;
  }
}

const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]*$/;
export const VERSION_PATTERN = /^\d+\.\d+\.\d+$/;

export const today = (now = new Date()) => now.toISOString().slice(0, 10);

export const slugify = (value) =>
  String(value || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");

export const uniqueSlug = (base, taken) => {
  let candidate = base;
  let counter = 2;
  while (taken.has(candidate)) {
    candidate = `${base}-${counter}`;
    counter += 1;
  }
  return candidate;
};

export const inrToPaise = (value) => {
  if (value === null || value === undefined || value === "") {
    throw new PublishingError("Price is required (INR, e.g. 49 or 49.50).");
  }
  const text = String(value).trim().replace(/^[₹\s]+/, "").replace(/,\s?/g, "");
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(text);
  if (!match) {
    throw new PublishingError(`Invalid INR price "${value}". Use a non-negative amount with at most 2 decimals.`);
  }
  const rupees = Number.parseInt(match[1], 10);
  const paise = Number.parseInt((match[2] || "0").padEnd(2, "0"), 10);
  return rupees * 100 + paise;
};

export const parseArgs = (argv) => {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith("--")) continue;
    const eq = token.indexOf("=");
    if (eq !== -1) {
      args[token.slice(2, eq)] = token.slice(eq + 1);
    } else if (i + 1 < argv.length && !argv[i + 1].startsWith("--")) {
      args[token.slice(2)] = argv[i + 1];
      i += 1;
    } else {
      args[token.slice(2)] = true;
    }
  }
  return args;
};

export const readJsonFile = (path) => JSON.parse(readFileSync(path, "utf8"));

export const atomicWriteText = (path, content) => {
  mkdirSync(dirname(path), { recursive: true });
  const tmpPath = `${path}.tmp-${process.pid}-${Date.now()}`;
  writeFileSync(tmpPath, content, "utf8");
  renameSync(tmpPath, path);
};

export const atomicWriteJson = (path, value) => atomicWriteText(path, `${JSON.stringify(value, null, 2)}\n`);

export const snapshotFiles = (paths) =>
  paths.map((path) => {
    if (!existsSync(path)) return { path, existed: false, content: null };
    return { path, existed: true, content: readFileSync(path) };
  });

export const withRollback = async (paths, fn) => {
  const snapshot = snapshotFiles(paths);
  try {
    return await fn();
  } catch (error) {
    for (const entry of snapshot) {
      try {
        if (entry.existed) {
          atomicWriteText(entry.path, entry.content);
        }
      } catch {
        // best effort restore
      }
    }
    throw error;
  }
};

export const sha256Hex = (buffer) => createHash("sha256").update(buffer).digest("hex");

const EXCLUDED_DIRS = new Set(["node_modules", ".git", "dist", "build", "coverage", ".next", ".cache", "__pycache__", ".turbo", ".vercel"]);
const EXCLUDED_FILE_PATTERNS = [
  /^\.env($|\.)/,
  /^credentials($|\.)/i,
  /\.(pem|key|p12|pfx|keystore|jks)$/i,
  /\.log$/i,
  /^npm-debug\.log/,
  /^yarn-error\.log/,
  /^\.DS_Store$/,
  /\.tsbuildinfo$/i,
  /^\.npmrc$/,
];

const isInside = (root, candidate) => {
  const rel = relative(root, candidate);
  return rel === "" || (!rel.startsWith(`..${sep}`) && rel !== "..");
};

export const collectSourceFiles = (sourceDir) => {
  const root = resolve(sourceDir);
  if (!existsSync(root) || !statSync(root).isDirectory()) {
    throw new PublishingError(`Source directory does not exist or is not a directory: ${sourceDir}`, "NOT_FOUND");
  }
  const rootReal = realpathSync(root);
  const files = [];

  const walk = (dir) => {
    const entries = readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      if (entry.name.startsWith(".") && entry.name !== ".env.example") {
        // skip hidden files/dirs (except explicit .env.example handling below)
        if (entry.isDirectory()) continue;
      }
      if (entry.isDirectory()) {
        if (EXCLUDED_DIRS.has(entry.name)) continue;
        const full = join(dir, entry.name);
        const real = realpathSync(full);
        if (!isInside(rootReal, real)) {
          throw new PublishingError(`Symbolic link escapes the source directory: ${relative(root, full)}`, "UNSAFE_PATH");
        }
        walk(full);
        continue;
      }
      if (entry.isSymbolicLink() || entry.isFile()) {
        const full = join(dir, entry.name);
        if (EXCLUDED_FILE_PATTERNS.some((pattern) => pattern.test(entry.name))) continue;
        if (entry.name === ".env.example") continue;
        const real = realpathSync(full);
        if (!isInside(rootReal, real)) {
          throw new PublishingError(`Symbolic link escapes the source directory: ${relative(root, full)}`, "UNSAFE_PATH");
        }
        const rel = relative(root, full).split(sep).join("/");
        if (rel.startsWith("../") || rel === ".." || rel.includes("\\")) {
          throw new PublishingError(`Unsafe archive path: ${rel}`, "UNSAFE_PATH");
        }
        files.push({ absPath: full, relPath: rel });
      }
    }
  };

  walk(root);
  return files.sort((a, b) => a.relPath.localeCompare(b.relPath));
};

const SECRET_ASSIGNMENT = /(?:secret|token|password|passwd|api[_-]?key|access[_-]?key)\s*[:=]\s*["']([^"']{8,})["']/i;
const SECRET_PATTERNS = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /github_pat_[A-Za-z0-9_]{20,}/,
  /gh[pousr]_[A-Za-z0-9]{20,}/,
  /AKIA[0-9A-Z]{16}/,
  /xox[baprs]-[A-Za-z0-9-]{10,}/,
  /cfsk_[A-Za-z0-9_]{10,}/,
  /sk_(live|test)_[A-Za-z0-9]{10,}/,
];
const PLACEHOLDER_HINT = /(example|placeholder|your[-_]|xxxx|\$\{|process\.env|import\.meta\.env|changeme|redacted|todo)/i;
const SCANNABLE_EXTENSIONS = /\.(js|jsx|ts|tsx|mjs|cjs|json|html|css|scss|md|txt|ya?ml|toml|xml|svg)$/i;

export const scanFilesForSecrets = (filesWithContent) => {
  const findings = [];
  for (const file of filesWithContent) {
    if (!SCANNABLE_EXTENSIONS.test(file.relPath)) continue;
    const lines = file.content.toString("utf8").split(/\r?\n/);
    lines.forEach((line, index) => {
      if (SECRET_PATTERNS.some((pattern) => pattern.test(line))) {
        findings.push({ path: file.relPath, line: index + 1, kind: "credential-pattern" });
        return;
      }
      const assignment = SECRET_ASSIGNMENT.exec(line);
      if (assignment && !PLACEHOLDER_HINT.test(assignment[1]) && assignment[1].length >= 12) {
        findings.push({ path: file.relPath, line: index + 1, kind: "assigned-secret" });
      }
    });
  }
  return findings;
};

export const versionedZipFileName = (slug, version) => {
  if (!VERSION_PATTERN.test(version)) {
    throw new PublishingError(`Invalid version "${version}". Expected x.y.z.`);
  }
  return `${slug}-v${version}.zip`;
};

export const buildManifest = ({ productId, slug, version, category, zipPath, fileName, zipBuffer, fileEntries }) => ({
  productId,
  slug,
  version,
  category,
  zipPath,
  fileName,
  size: zipBuffer.length,
  sha256: sha256Hex(zipBuffer),
  createdAt: new Date().toISOString(),
  files: fileEntries.map((entry) => ({
    path: entry.relPath,
    size: entry.content.length,
    sha256: sha256Hex(entry.content),
  })),
});

export const manifestFromStoredZip = ({ productId, slug, version, category, zipPath, fileName, zipBuffer }) => {
  const entries = readStoredZipEntries(zipBuffer);
  return buildManifest({
    productId,
    slug,
    version,
    category,
    zipPath,
    fileName,
    zipBuffer,
    fileEntries: entries.map((entry) => ({ relPath: entry.name, content: entry.content })),
  });
};

export const packageSource = ({ sourceDir, slug, version, category, releaseDir, maxBytes = MAX_ZIP_BYTES, includePatterns = [], excludePatterns = [] }) => {
  const collected = collectSourceFiles(sourceDir);
  if (collected.length === 0) {
    throw new PublishingError("Source directory contains no packageable files.", "VALIDATION");
  }
  // Explicit inclusion allowlist: only files matching an approved pattern are packaged.
  // If no includePatterns are provided, fall back to all collected files (backward compatibility).
  let included = collected;
  if (includePatterns.length > 0) {
    included = collected.filter((file) => includePatterns.some((pattern) => {
      const re = pattern instanceof RegExp ? pattern : new RegExp(pattern);
      return re.test(file.relPath);
    }));
  }
  // Exclusion patterns are applied after inclusion (defense in depth).
  const excluded = included.filter((file) => excludePatterns.some((pattern) => {
    const re = pattern instanceof RegExp ? pattern : new RegExp(pattern);
    return re.test(file.relPath);
  }));
  included = included.filter((file) => !excluded.includes(file));
  if (included.length === 0) {
    throw new PublishingError("Source directory contains no packageable files after allowlist filtering.", "VALIDATION");
  }
  const fileEntries = included.map((file) => ({ ...file, content: readFileSync(file.absPath) }));
  const findings = scanFilesForSecrets(fileEntries);
  if (findings.length > 0) {
    const detail = findings.map((f) => `${f.path}:${f.line} (${f.kind})`).join(", ");
    throw new PublishingError(`Potential secrets detected — packaging aborted: ${detail}`, "SECRET_DETECTED");
  }
  const zipBuffer = buildStoredZip(fileEntries.map((entry) => ({ name: entry.relPath, content: entry.content })));
  if (zipBuffer.length > maxBytes) {
    throw new PublishingError(`Package exceeds the maximum size of ${maxBytes} bytes (${zipBuffer.length} bytes).`, "SIZE_LIMIT");
  }
  const fileName = versionedZipFileName(slug, version);
  const zipPath = `${category}/${fileName}`;
  const zipAbsPath = resolve(releaseDir, zipPath);
  if (!isInside(resolve(releaseDir), zipAbsPath)) {
    throw new PublishingError(`Unsafe release path: ${zipPath}`, "UNSAFE_PATH");
  }
  return { fileEntries, zipBuffer, fileName, zipPath, zipAbsPath };
};

export const writeReleasePackage = ({ releaseDir, packaged, manifest, dryRun = false }) => {
  if (existsSync(packaged.zipAbsPath)) {
    throw new PublishingError(`Release already exists and will not be overwritten: ${packaged.zipPath}`, "RELEASE_EXISTS");
  }
  const manifestPath = join(releaseDir, "manifests", `${manifest.productId}@${manifest.version}.json`);
  if (!dryRun) {
    mkdirSync(dirname(packaged.zipAbsPath), { recursive: true });
    writeFileSync(packaged.zipAbsPath, packaged.zipBuffer);
    try {
      atomicWriteJson(manifestPath, manifest);
    } catch (error) {
      try {
        unlinkSync(packaged.zipAbsPath);
      } catch {}
      throw error;
    }
  }
  return { zipPath: packaged.zipPath, fileName: packaged.fileName, manifestPath, sha256: manifest.sha256, size: manifest.size };
};

export const buildPrivateMap = (existingMap, newEntries) => {
  const merged = { ...(existingMap || {}) };
  for (const entry of newEntries) {
    const key = `${entry.productId}@${entry.version}`;
    const record = {
      productId: entry.productId,
      version: entry.version,
      zipPath: entry.zipPath,
      fileName: entry.fileName,
    };
    if (merged[key]) {
      const existing = merged[key];
      if (existing.zipPath !== record.zipPath || existing.fileName !== record.fileName) {
        throw new PublishingError(`Private map collision for ${key} with a different release path.`, "MAP_COLLISION");
      }
      continue;
    }
    merged[key] = record;
  }
  const sorted = Object.fromEntries(Object.entries(merged).sort(([a], [b]) => a.localeCompare(b)));
  return sorted;
};

export const validateAll = ({ catalogue, privateMap, checkZipFile }) => {
  const errors = [];
  const catalogueResult = validateCatalogue(catalogue);
  errors.push(...catalogueResult.errors);
  const mapResult = validatePrivateMap(privateMap);
  mapResult.errors.forEach((e) => errors.push(`private-map: ${e}`));
  if (checkZipFile) {
    Object.values(privateMap).forEach((entry) => {
      const result = checkZipFile(entry);
      if (result) errors.push(result);
    });
  }
  return { valid: errors.length === 0, errors };
};

export const findProduct = (catalogue, idOrSlug) =>
  catalogue.products.find((p) => p.id === idOrSlug || p.slug === idOrSlug) || null;

export const buildNewProduct = ({ catalogue, input, now = new Date() }) => {
  const categoryIds = new Set(catalogue.categories.map((c) => c.id));
  if (!categoryIds.has(input.category) || input.category === "all") {
    throw new PublishingError(`Unknown category "${input.category}". Valid: ${[...categoryIds].filter((c) => c !== "all").join(", ")}`);
  }
  if (!ALLOWED_ZIP_CATEGORIES.includes(input.category)) {
    throw new PublishingError(`Category "${input.category}" is not a storage category.`);
  }
  const title = String(input.title || "").trim();
  if (!title) throw new PublishingError("Title is required.");
  const slug = uniqueSlug(slugify(input.slug || title) || "design", new Set(catalogue.products.map((p) => p.slug.toLowerCase())));
  const idTaken = new Set(catalogue.products.map((p) => p.id.toLowerCase()));
  const id = uniqueSlug(slugify(input.id || slug) || slug, idTaken);
  const version = String(input.version || "1.0.0").trim();
  if (!VERSION_PATTERN.test(version)) throw new PublishingError(`Invalid version "${version}". Expected x.y.z.`);
  const date = today(now);
  const product = {
    id,
    slug,
    title,
    descriptionShort: String(input.descriptionShort || "").trim(),
    descriptionFull: String(input.descriptionFull || input.descriptionShort || "").trim(),
    category: input.category,
    tags: Array.isArray(input.tags) ? input.tags : String(input.tags || "").split(",").map((t) => t.trim()).filter(Boolean),
    pricePaise: inrToPaise(input.priceInr ?? input.pricePaise),
    thumbnail: input.thumbnail || null,
    gallery: Array.isArray(input.gallery) ? input.gallery : [],
    technologies: Array.isArray(input.technologies) && input.technologies.length ? input.technologies : String(input.technologies || "").split(",").map((t) => t.trim()).filter(Boolean),
    previewUrl: input.previewUrl ?? null,
    version,
    featured: Boolean(input.featured),
    status: "draft",
    demo: input.demo !== false,
    createdAt: date,
    updatedAt: date,
    license: String(input.license || "").trim(),
  };
  if (!product.descriptionShort) throw new PublishingError("descriptionShort is required.");
  if (!product.descriptionFull) throw new PublishingError("descriptionFull is required.");
  if (product.technologies.length === 0) throw new PublishingError("At least one technology is required.");
  if (!product.license) throw new PublishingError("License is required.");
  return product;
};

export const insertRegistryHtmlEntry = (registryText, slug, src) => {
  if (registryText.includes(`"${slug}"`)) {
    throw new PublishingError(`Preview registry already contains "${slug}".`, "DUPLICATE");
  }
  const entryLine = `  "${slug}": {\n    type: "html",\n    src: "${src}",\n  },\n`;
  const closing = registryText.lastIndexOf("};");
  if (closing === -1) throw new PublishingError("Could not locate preview registry closing brace.", "ROLLBACK");
  return `${registryText.slice(0, closing)}${entryLine}${registryText.slice(closing)}`;
};

export const verifyZipAgainstManifest = (zipAbsPath, manifest) => {
  const buffer = readFileSync(zipAbsPath);
  if (sha256Hex(buffer) !== manifest.sha256) {
    return `Checksum mismatch for ${manifest.zipPath} (expected ${manifest.sha256}).`;
  }
  if (buffer.length !== manifest.size) {
    return `Size mismatch for ${manifest.zipPath}.`;
  }
  return null;
};

// --- Multi-file preview publishing -------------------------------------------
// A preview directory (index.html + relative CSS/JS/assets, e.g. a vendored
// three.module.js) is published to public/lab-previews/<slug>/ so relative
// paths keep working inside the sandboxed iframe. Single-file previews keep
// using the flat <slug>.html path for backward compatibility.

export const assertSafePreviewSlug = (slug) => {
  if (!SLUG_PATTERN.test(slug)) {
    throw new PublishingError(`Unsafe preview slug "${slug}".`);
  }
  return slug;
};

export const collectPreviewFiles = (sourceDir, { maxBytes = MAX_ZIP_BYTES } = {}) => {
  const collected = collectSourceFiles(sourceDir);
  if (!collected.some((f) => f.relPath === "index.html")) {
    throw new PublishingError("Preview directory must contain an index.html at its root.", "VALIDATION");
  }
  const files = collected.map((file) => ({ ...file, content: readFileSync(file.absPath) }));
  const findings = scanFilesForSecrets(files);
  if (findings.length > 0) {
    const detail = findings.map((f) => `${f.path}:${f.line} (${f.kind})`).join(", ");
    throw new PublishingError(`Potential secrets detected in preview — publishing aborted: ${detail}`, "SECRET_DETECTED");
  }
  const totalBytes = files.reduce((sum, f) => sum + f.content.length, 0);
  if (totalBytes > maxBytes) {
    throw new PublishingError(`Preview exceeds the maximum size of ${maxBytes} bytes (${totalBytes} bytes).`, "SIZE_LIMIT");
  }
  return { files, totalBytes };
};

export const planPreviewPublish = ({ sourceDir, destDir, maxBytes }) => {
  const { files, totalBytes } = collectPreviewFiles(sourceDir, { maxBytes });
  const destRoot = resolve(destDir);
  const planned = files.map((file) => {
    const destAbsPath = resolve(destRoot, file.relPath);
    if (!isInside(destRoot, destAbsPath)) {
      throw new PublishingError(`Unsafe preview destination: ${file.relPath}`, "UNSAFE_PATH");
    }
    return { relPath: file.relPath, content: file.content, destAbsPath };
  });
  return { files: planned, totalBytes, destDir: destRoot };
};

export const snapshotDirFiles = (dir) => {
  const root = resolve(dir);
  if (!existsSync(root)) return [];
  const snapshot = [];
  const walk = (current) => {
    for (const entry of readdirSync(current, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = join(current, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile()) snapshot.push({ absPath: full, relPath: relative(root, full).split(sep).join("/"), content: readFileSync(full) });
    }
  };
  walk(root);
  return snapshot;
};

export const restoreDirSnapshot = (dir, snapshot) => {
  const root = resolve(dir);
  if (existsSync(root)) rmSync(root, { recursive: true, force: true });
  for (const file of snapshot) {
    const dest = resolve(root, file.relPath);
    if (!isInside(root, dest)) continue;
    mkdirSync(dirname(dest), { recursive: true });
    writeFileSync(dest, file.content);
  }
};

export const writePreviewPlan = ({ destDir, files }) => {
  const root = resolve(destDir);
  if (existsSync(root)) rmSync(root, { recursive: true, force: true });
  mkdirSync(root, { recursive: true });
  for (const file of files) {
    const dest = resolve(root, file.relPath);
    if (!isInside(root, dest)) {
      throw new PublishingError(`Unsafe preview destination: ${file.relPath}`, "UNSAFE_PATH");
    }
    mkdirSync(dirname(dest), { recursive: true });
    writeFileSync(dest, file.content);
  }
};

export const previewDirSrc = (slug) => `/lab-previews/${assertSafePreviewSlug(slug)}/index.html`;

export const registryHasSlug = (registryText, slug) => registryText.includes(`"${slug}"`);

export const replaceRegistryHtmlSrc = (registryText, slug, newSrc) => {
  const pattern = new RegExp(`("${slug}"\\s*:\\s*\\{[^}]*?src:\\s*")[^"]*(")`);
  if (!pattern.test(registryText)) {
    throw new PublishingError(`Could not locate an html preview entry for "${slug}" in the registry.`, "VALIDATION");
  }
  return registryText.replace(pattern, `$1${newSrc}$2`);
};

export const previewPlansEqual = (snapshot, plannedFiles) => {
  if (snapshot.length !== plannedFiles.length) return false;
  const byRel = new Map(plannedFiles.map((f) => [f.relPath, f.content]));
  return snapshot.every((entry) => byRel.has(entry.relPath) && Buffer.from(byRel.get(entry.relPath)).equals(entry.content));
};
