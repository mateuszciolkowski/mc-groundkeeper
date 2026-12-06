import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

export function hash(content) {
  return crypto.createHash("sha256").update(content).digest("hex");
}

const manifestPath = (dir) => path.join(dir, ".ai", "manifest.json");

export function readManifest(targetDir) {
  try {
    return JSON.parse(fs.readFileSync(manifestPath(targetDir), "utf8"));
  } catch (e) {
    if (e.code === "ENOENT") return { version: 1, files: {} };
    throw e;
  }
}

export function writeManifest(targetDir, manifest) {
  const files = {};
  for (const k of Object.keys(manifest.files).sort()) files[k] = manifest.files[k];
  const p = manifestPath(targetDir);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, JSON.stringify({ version: 1, files }, null, 2) + "\n");
}
