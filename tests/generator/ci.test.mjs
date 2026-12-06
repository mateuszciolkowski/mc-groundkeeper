import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { loadBlueprint } from "../../generator/lib/blueprint.mjs";
import { buildOutputs } from "../../generator/lib/catalog.mjs";

const ROOT = new URL("../../", import.meta.url).pathname;
const example = (n) => path.join(ROOT, "examples", `${n}.blueprint.json`);
const files = (bp) => Object.fromEntries(buildOutputs(bp, path.join(ROOT, "templates")).filter((o) => !o.symlink).map((o) => [o.dest, String(o.content)]));
const withCi = (pkg, mut = () => {}) => {
  const bp = loadBlueprint(example("greenfield"));
  bp.ci = { package: pkg };
  mut(bp);
  return files(bp);
};
const ratchetOn = (bp) => { bp.components[0].ratchet = [{ name: "ruff", command: "uv run ruff check ." }]; };
const GH = ".github/workflows/agent-layer.yml";
const GL = ".gitlab/ci/agent-layer.yml";
const ciFiles = (f) => Object.entries(f).filter(([d]) => /^\.github\/(workflows\/|dependabot)|^\.gitlab-ci\.yml$|^\.gitlab\/ci\/|^renovate\.json$/.test(d));

test("minimal: no agent-layer jobs, no deps bot, no release", () => {
  const f = withCi("minimal");
  for (const d of [GH, GL, ".github/dependabot.yml", ".github/workflows/release.yml", "renovate.json"]) assert.ok(!(d in f), d);
  assert.ok(".gitlab-ci.yml" in f);
  assert.doesNotMatch(f[".gitlab-ci.yml"], /agent-layer|release/);
});

test("standard: guard, ratchet, commit-format, pr-check jobs on both platforms", () => {
  const f = withCi("standard", ratchetOn);
  for (const d of [GH, GL]) {
    const y = f[d];
    assert.ok(y, d);
    assert.match(y, /make -f \.ai\/make\/agent\.mk guard BASE="\$BASE"/, d);
    assert.match(y, /unicode-guard\.sh --range "\$BASE" HEAD/, d);
    assert.match(y, /oq-check\.sh/, d);
    assert.match(y, /make -f \.ai\/make\/agent\.mk ratchet\b/, d);
    assert.match(y, /ratchet\.sh verify-shrink "\$BASE" HEAD \$APPROVED/, d);
    assert.match(y, /ratchet\.sh suppressions "\$BASE" HEAD \$APPROVED/, d);
    assert.match(y, /commit-format\.sh --range "\$BASE" HEAD/, d);
    assert.match(y, /make -f \.ai\/make\/agent\.mk pr-check PR_BODY=/, d);
    assert.match(y, /make -f \.ai\/make\/agent\.mk security-deps/, d);
    assert.match(y, /make -f \.ai\/make\/agent\.mk security-secrets/, d);
    assert.match(y, /make -f \.ai\/make\/agent\.mk security-code/, d);
  }
  assert.match(f[GH], /fetch-depth: 0/);
  assert.match(f[GH], /BASE: \$\{\{ github\.event\.pull_request\.base\.sha \}\}/);
  assert.match(f[GH], /PR_BODY_TEXT: \$\{\{ github\.event\.pull_request\.body \}\}/);
  assert.match(f[GH], /contains\(github\.event\.pull_request\.labels\.\*\.name, 'ratchet-approved'\)/);
  assert.match(f[GL], /GIT_DEPTH: "?0"?/);
  assert.match(f[GL], /BASE: \$CI_MERGE_REQUEST_DIFF_BASE_SHA/);
  assert.match(f[GL], /\$CI_MERGE_REQUEST_DESCRIPTION/);
  assert.match(f[GL], /\$CI_MERGE_REQUEST_LABELS/);
  assert.match(f[GL], /\$CI_PIPELINE_SOURCE == "merge_request_event"/);
  assert.match(f[".gitlab-ci.yml"], /local: \.gitlab\/ci\/agent-layer\.yml/);
});

test("custom: only the selected items, security only where a scanner is configured, ciSteps", () => {
  const f = withCi("custom", (bp) => {
    bp.ci.items = ["commit-format", "security-code"];
    bp.components[0].security = { deps: "pip-audit" };
    bp.custom = { ...bp.custom, ciSteps: [{ name: "spellcheck", command: "make spellcheck" }] };
  });
  for (const d of [GH, GL]) {
    const y = f[d];
    assert.match(y, /commit-format\.sh/, d);
    assert.doesNotMatch(y, /agent\.mk (guard|ratchet|pr-check)|security/, d);
    assert.match(y, /spellcheck/, d);
    assert.match(y, /make spellcheck/, d);
  }
});

test("full: dependabot (GitHub), renovate (GitLab-only) and release present", () => {
  const f = withCi("full");
  assert.match(f[".github/dependabot.yml"], /package-ecosystem: "?uv"?[\s\S]*directory: "?\/backend"?/);
  assert.match(f[".github/dependabot.yml"], /package-ecosystem: "?npm"?[\s\S]*directory: "?\/frontend"?/);
  assert.match(f[".github/dependabot.yml"], /package-ecosystem: "?github-actions"?/);
  assert.ok(!("renovate.json" in f), "both platforms: dependabot only, never both bots");
  assert.ok(JSON.parse(withCi("full", (bp) => { bp.platforms = ["gitlab"]; })["renovate.json"]).extends);
  assert.match(f[".github/workflows/release.yml"], /tags:/);
  assert.match(f[".github/workflows/release.yml"], /contents: write/);
  assert.match(f[".gitlab-ci.yml"], /release:/);
  assert.match(f[".gitlab-ci.yml"], /\$CI_COMMIT_TAG/);
});

test("platform split: GitHub-only has no GitLab CI and vice versa", () => {
  const gh = withCi("full", (bp) => { bp.platforms = ["github"]; });
  assert.ok(GH in gh && !(".gitlab-ci.yml" in gh) && !("renovate.json" in gh));
  const gl = withCi("full", (bp) => { bp.platforms = ["gitlab"]; });
  assert.ok(GL in gl && !(".github/dependabot.yml" in gl) && !(GH in gl));
});

test("dependabot: language fallbacks, unmapped components are named, not dropped", () => {
  const f = withCi("full", (bp) => {
    bp.components[0].packageManager = "rye";
    bp.components[1].packageManager = "custom";
    bp.components[1].language = "zig";
  });
  assert.match(f[".github/dependabot.yml"], /package-ecosystem: "pip"\n    directory: "\/backend"/);
  assert.match(f[".github/dependabot.yml"], /^  # frontend \(zig, custom\): no known Dependabot ecosystem/m);
});

for (const pkg of ["minimal", "standard", "full"]) {
  test(`${pkg}: CI hardening`, () => {
    const f = withCi(pkg);
    for (const [d, y] of ciFiles(f)) {
      assert.ok(!/deploy/i.test(y), `${d} mentions deploy`);
      assert.ok(!y.includes("{{") || y.includes("${{"), `${d} has an unrendered tag`);
      if (!d.startsWith(".github/workflows/")) continue;
      assert.match(y, /^permissions:\n {2}contents: read$/m, d);
      assert.ok(!y.includes("pull_request_target"), d);
      assert.ok(!y.includes("continue-on-error"), d);
      let inRun = false;
      for (const l of y.split("\n")) {
        const run = l.match(/^(\s*)(- )?run:/);
        if (run) inRun = run[1].length + (run[2] ? 2 : 0);
        else if (inRun !== false && l.trim() && l.search(/\S/) <= inRun) inRun = false;
        if (inRun !== false) assert.ok(!l.includes("${{ github.event."), `${d}: expression in run: ${l}`);
        const uses = l.match(/uses:\s*(\S+)/);
        if (uses && !uses[1].startsWith("./")) assert.match(uses[1], /@[0-9a-f]{40}$/, `${d}: unpinned ${uses[1]}`);
        if (uses) assert.match(l, /# v\d+\.\d+\.\d+/, `${d}: no version comment`);
      }
    }
  });
}

test("gitlab-ci includes one local entry per component", () => {
  const f = withCi("standard");
  const y = f[".gitlab-ci.yml"];
  for (const c of ["backend", "frontend"]) {
    assert.match(y, new RegExp(`- local: \\.gitlab/ci/${c}\\.yml\\n    rules:\\n      - exists:\\n          - \\.gitlab/ci/${c}\\.yml\\n`));
  }
  assert.equal((y.match(/- local:/g) || []).length, 3);
});

test("standard: ratchet and security jobs run make setup first; tool-free jobs do not", () => {
  const f = withCi("standard", ratchetOn);
  // one job: from its header line to the next blank line
  const block = (y, job) => {
    const i = y.search(new RegExp(`^ {0,2}${job}:$`, "m"));
    assert.ok(i >= 0, `no job ${job}`);
    return y.slice(i).split(/\n\s*\n/)[0];
  };
  for (const d of [GH, GL]) {
    const y = f[d];
    for (const job of ["ratchet", "security-deps", "security-secrets", "security-code"]) {
      assert.match(block(y, job), new RegExp(`make setup\\n.*make -f \\.ai/make/agent\\.mk ${job}`), `${d} ${job}`);
    }
    for (const job of ["guard", "commit-format", "pr-check"]) {
      assert.doesNotMatch(block(y, job), /make setup/, `${d} ${job}`);
    }
  }
});

test("gitlab: ratchet and security jobs use ci.gitlabImage (default buildpack-deps), other jobs the base image", () => {
  const job = (y, name) => y.slice(y.search(new RegExp(`^${name}:$`, "m"))).split(/\n\s*\n/)[0];
  const def = withCi("standard", ratchetOn)[GL];
  for (const name of ["ratchet", "security-deps", "security-secrets", "security-code"]) {
    assert.match(job(def, name), /^  image: buildpack-deps:bookworm$/m, name);
  }
  const custom = withCi("standard", (bp) => { ratchetOn(bp); bp.ci.gitlabImage = "ghcr.io/astral-sh/uv:0.13.13-python3.13-trixie"; })[GL];
  for (const name of ["ratchet", "security-deps", "security-secrets", "security-code"]) {
    assert.match(job(custom, name), /^  image: ghcr\.io\/astral-sh\/uv:0\.13\.13-python3\.13-trixie$/m, name);
  }
  for (const name of ["guard", "commit-format", "pr-check"]) assert.doesNotMatch(job(custom, name), /image:/, name);
});

test("standard without ratchet entries: no ratchet job, other jobs stay", () => {
  const f = withCi("standard");
  for (const d of [GH, GL]) {
    assert.doesNotMatch(f[d], /^ {0,2}ratchet:$/m, d);
    assert.doesNotMatch(f[d], /agent\.mk ratchet|ratchet\.sh/, d);
    assert.match(f[d], /^ {0,2}guard:$/m, d);
  }
});
