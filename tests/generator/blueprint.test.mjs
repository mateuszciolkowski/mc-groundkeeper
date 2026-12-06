import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { loadBlueprint, BlueprintError } from "../../generator/lib/blueprint.mjs";
import { resolveCiItems, CI_ITEMS } from "../../generator/lib/blueprint.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const greenfield = join(root, "examples", "greenfield.blueprint.json");
const existing = join(root, "examples", "existing.blueprint.json");

function tmpBlueprint(obj) {
  const p = join(mkdtempSync(join(tmpdir(), "bp-")), "bp.json");
  writeFileSync(p, JSON.stringify(obj));
  return p;
}
const valid = () => JSON.parse(readFileSync(greenfield, "utf8"));
function errorsOf(obj) {
  try { loadBlueprint(tmpBlueprint(obj)); } catch (e) {
    assert.ok(e instanceof BlueprintError);
    return e.errors;
  }
  assert.fail("expected BlueprintError");
}

test("loads greenfield example", () => {
  const bp = loadBlueprint(greenfield);
  assert.equal(bp.project.name, "tiny-library");
  assert.equal(bp.knowledge.enabled, true);
  assert.deepEqual(bp.custom.makeTargets, []);
});

test("loads existing example", () => {
  const bp = loadBlueprint(existing);
  assert.equal(bp.taskRunner.delegate, "npm run");
  assert.equal(bp.guards.coChange.length, 1);
  assert.deepEqual(bp.agents.adapters, []);
  assert.equal(bp.knowledge.enabled, true);
});

test("rejects unknown mode", () => {
  assert.ok(errorsOf({ ...valid(), mode: "bogus" }).includes("mode: must be one of new, existing"));
});

test("rejects extra property", () => {
  assert.ok(errorsOf({ ...valid(), foo: 1 }).some((e) => e.includes(": unknown property foo")));
});

test("custom package requires items", () => {
  const bp = valid();
  bp.ci = { package: "custom" };
  assert.ok(errorsOf(bp).some((e) => e.includes("ci.items")));
});

test("items only with the custom package (otherwise they would be ignored)", () => {
  const bp = valid();
  bp.ci = { package: "minimal", items: ["security-secrets"] };
  const errs = errorsOf(bp);
  assert.ok(errs.some((e) => e.startsWith("ci.items:") && e.includes("custom") && e.includes("package")), errs.join("\n"));
});

test("resolveCiItems standard", () => {
  assert.deepEqual(resolveCiItems({ package: "standard" }), [
    "lint", "typecheck", "test", "build", "security-deps", "security-secrets",
    "security-code", "guard", "ratchet", "commit-format", "pr-check",
  ]);
});

test("resolveCiItems full", () => {
  const items = resolveCiItems({ package: "full" });
  for (const i of ["deps-bot", "release", "container-image"]) assert.ok(items.includes(i));
  assert.ok(!items.includes("deploy"));
  assert.equal(CI_ITEMS.length, 14);
});

test("resolveCiItems custom returns items as given", () => {
  assert.deepEqual(resolveCiItems({ package: "custom", items: ["lint"] }), ["lint"]);
});
