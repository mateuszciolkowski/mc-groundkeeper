#!/usr/bin/env node
import { parseArgs } from "node:util";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadBlueprint, BlueprintError } from "./lib/blueprint.mjs";
import { buildOutputs } from "./lib/catalog.mjs";
import { readManifest, writeManifest } from "./lib/manifest.mjs";
import { planFiles, applyPlan } from "./lib/apply.mjs";

const TEMPLATES = fileURLToPath(new URL("../templates", import.meta.url));

function main(argv) {
  const [cmd, ...rest] = argv;
  const { values } = parseArgs({
    args: rest,
    options: { blueprint: { type: "string" }, target: { type: "string" }, "dry-run": { type: "boolean" } },
  });
  if (!["validate", "generate"].includes(cmd) || !values.blueprint) {
    console.error("usage: cli.mjs validate --blueprint <f> | generate --blueprint <f> --target <dir> [--dry-run]");
    return 2;
  }
  const bp = loadBlueprint(values.blueprint);
  if (cmd === "validate") return 0;
  if (!values.target) {
    console.error("generate requires --target <dir>");
    return 2;
  }
  const target = path.resolve(values.target);
  const outputs = buildOutputs(bp, TEMPLATES);
  const manifest = readManifest(target);
  const plan = planFiles(target, outputs, manifest);
  const res = applyPlan(target, outputs, plan, manifest, { dryRun: !!values["dry-run"] });
  if (!values["dry-run"]) writeManifest(target, res.manifest);
  for (const p of plan) console.log(`${p.action} ${p.dest}${p.note ? ` (${p.note})` : ""}`);
  // A database nobody documents is easy to miss when only some pieces are picked: the plan says so (ADR 0015).
  if (!bp.pieces.includes("entity-docs")) {
    for (const c of bp.components.filter((c) => c.db?.orm)) {
      console.log(`note ${c.name}: database (${c.db.engine} via ${c.db.orm}) without the entity-docs piece, so nothing checks its tables and columns against docs/database`);
    }
  }
  return res.conflicts.length ? 3 : 0;
}

try {
  process.exitCode = main(process.argv.slice(2));
} catch (e) {
  if (e instanceof BlueprintError) console.error(e.message);
  else console.error(`error: ${e.message}`);
  process.exitCode = 1;
}
