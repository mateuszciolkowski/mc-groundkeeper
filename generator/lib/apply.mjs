import fs from "node:fs";
import path from "node:path";
import { hash } from "./manifest.mjs";

// Symlinks are hashed as "symlink:<target>" and never followed.
const outputHash = (o) => hash(o.symlink !== undefined ? `symlink:${o.symlink}` : o.content);

function diskHash(abs) {
  let st;
  try {
    st = fs.lstatSync(abs);
  } catch (e) {
    if (e.code === "ENOENT") return null;
    throw e;
  }
  if (st.isDirectory()) return "directory"; // never matches a hash -> conflict
  if (st.isSymbolicLink()) return hash(`symlink:${fs.readlinkSync(abs)}`);
  return hash(fs.readFileSync(abs));
}

export function planFiles(targetDir, outputs, manifest) {
  const plan = outputs.map((o) => {
    if (o.keep) return { action: "skipped", dest: o.dest, note: "kept: listed in custom.keep" };
    // a file at any yieldTo path the generator did not write takes precedence: skip this output
    const theirs = (o.yieldTo || []).find((p) => !(p in manifest.files) && diskHash(path.join(targetDir, p)) !== null);
    if (theirs) return { action: "skipped", dest: o.dest, note: `existing ${path.posix.basename(theirs)} at ${theirs}` };
    const disk = diskHash(path.join(targetDir, o.dest));
    let action = "conflict";
    if (disk === null) action = "create";
    else if (o.seed && (o.dest in manifest.files || disk === outputHash(o))) action = "unchanged"; // seed-once: never updated
    else if (disk === outputHash(o)) action = "unchanged";
    else if (disk === manifest.files[o.dest]) action = "update";
    return { action, dest: o.dest };
  });
  const dests = new Set(outputs.map((o) => o.dest));
  for (const dest of Object.keys(manifest.files)) {
    // an orphan already deleted from disk is done: applyPlan drops it from the manifest
    if (!dests.has(dest) && diskHash(path.join(targetDir, dest)) !== null) plan.push({ action: "orphan", dest });
  }
  return plan;
}

function write(abs, o, withMode) {
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.rmSync(abs, { force: true });
  if (o.symlink !== undefined) {
    fs.symlinkSync(o.symlink, abs);
    return;
  }
  fs.writeFileSync(abs, o.content);
  if (withMode && o.mode !== undefined) fs.chmodSync(abs, o.mode);
}

export function applyPlan(targetDir, outputs, plan, manifest, { dryRun = false } = {}) {
  const byDest = new Map(outputs.map((o) => [o.dest, o]));
  const files = { ...manifest.files };
  const conflicts = [];
  for (const { action, dest } of plan) {
    const o = byDest.get(dest);
    const abs = path.join(targetDir, dest);
    const recorded = o && o.seed ? "seed" : o && outputHash(o);
    if (action === "create" || action === "update") {
      if (!dryRun) write(abs, o, true);
      files[dest] = recorded;
    } else if (action === "unchanged") {
      files[dest] = recorded;
    } else if (action === "conflict") {
      conflicts.push(dest);
      if (!dryRun) write(abs + ".new", o, false);
      if (o.seed) files[dest] = "seed"; // pre-existing file: proposed once via .new, then left alone
    } else if (action === "skipped" && o.keep) {
      delete files[dest]; // the repo owns it now; the generator no longer tracks it
    }
  }
  for (const dest of Object.keys(files)) {
    if (!byDest.has(dest) && diskHash(path.join(targetDir, dest)) === null) delete files[dest];
  }
  return { manifest: { version: 1, files }, conflicts };
}
