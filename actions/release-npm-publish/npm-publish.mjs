#!/usr/bin/env node
/**
 * Idempotent npm publish and dist-tag promotion helper for `actions/release-npm-publish`.
 * Preserves OIDC `job_workflow_ref` when invoked directly inside the caller's `publish:` job.
 *
 * Usage:
 *   node actions/release-npm-publish/npm-publish.mjs --self-test
 *   node actions/release-npm-publish/npm-publish.mjs   (configured via environment variables)
 */

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { appendFileSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { compareSemver, determineReleasePolicy, parseSemver } from "../../scripts/release-semver.mjs";

const REGISTRY_URL = "https://registry.npmjs.org";

function sleepMs(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

/**
 * Validate `npm pack --dry-run --json` output against an optional forbidden path regex.
 */
export function checkTarballEntries(packJson, forbiddenRegexStr = "") {
  const parsed = typeof packJson === "string" ? JSON.parse(packJson) : packJson;
  const first = Array.isArray(parsed) ? parsed[0] : Object.values(parsed || {})[0];
  const files = first && Array.isArray(first.files) ? first.files.map((f) => String(f.path || "")) : [];
  if (files.length === 0) {
    throw new Error("npm pack --dry-run --json produced an empty file list.");
  }
  if (forbiddenRegexStr) {
    const forbiddenRe = new RegExp(forbiddenRegexStr, "i");
    const leaked = files.filter((p) => forbiddenRe.test(p));
    if (leaked.length > 0) {
      throw new Error(`Non-publishable repo path(s) leaked into npm tarball: ${leaked.join(", ")}`);
    }
  }
  return files;
}

/**
 * Determine whether `--provenance` should be passed to `npm publish`.
 */
export function resolveProvenanceFlag(provenanceMode = "auto", isPrivate = false) {
  const mode = String(provenanceMode || "auto").trim().toLowerCase();
  const priv = isPrivate === true || String(isPrivate).trim().toLowerCase() === "true";
  if (mode === "true") return true;
  if (mode === "false") return false;
  if (mode === "auto") return !priv;
  throw new Error(`Invalid PROVENANCE mode '${provenanceMode}'. Expected 'auto', 'true', or 'false'.`);
}

/**
 * Build arguments for `npm pack --dry-run --json`.
 */
export function buildPackArgs(workspace = "") {
  const ws = String(workspace || "").trim();
  return ws ? ["pack", "--dry-run", "--json", "-w", ws] : ["pack", "--dry-run", "--json"];
}

/**
 * Build arguments for `npm publish`.
 */
export function buildPublishArgs({ workspace = "", ignoreScripts = false, npmTag = "latest", useProvenance = true }) {
  const args = ["publish"];
  const ws = String(workspace || "").trim();
  if (ws) args.push("-w", ws);
  if (ignoreScripts) args.push("--ignore-scripts");
  args.push("--access", "public", "--tag", npmTag);
  if (useProvenance) args.push("--provenance");
  return args;
}

/**
 * Decide whether `dist-tags.latest` should be updated to `version` given `currentLatest`.
 */
export function shouldPromoteLatest({ npmTag, currentLatest = "", version }) {
  if (npmTag !== "latest") {
    return { action: "skip", reason: `npm_tag is '${npmTag}', not 'latest'` };
  }
  if (currentLatest === version) {
    return { action: "already", reason: `dist-tags.latest already points to ${version}` };
  }
  if (currentLatest && parseSemver(currentLatest) && compareSemver(version, currentLatest) < 0) {
    return { action: "keep", reason: `keeping newer dist-tags.latest (${currentLatest}) over ${version}` };
  }
  return { action: "promote", reason: "" };
}

function readDistTagLatest(pkgName) {
  try {
    return execFileSync(
      "npm",
      ["view", pkgName, "dist-tags.latest", "--prefer-online", `--registry=${REGISTRY_URL}`],
      { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
    ).trim();
  } catch {
    return "";
  }
}

function pollDistTagLatest(pkgName, version, maxAttempts, waitMs, phase) {
  let latest = "";
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    latest = readDistTagLatest(pkgName);
    if (latest === version) return latest;
    if (attempt < maxAttempts) {
      console.log(
        `Waiting for ${pkgName} dist-tags.latest=${version} (${phase}, attempt ${attempt}/${maxAttempts}, saw ${latest || "<empty>"})...`,
      );
      sleepMs(waitMs);
    }
  }
  return latest;
}

function isVersionAlreadyOnNpm(pkgName, version) {
  try {
    const seen = execFileSync(
      "npm",
      ["view", `${pkgName}@${version}`, "version", "--prefer-online", `--registry=${REGISTRY_URL}`],
      { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
    ).trim();
    return seen === version;
  } catch {
    return false;
  }
}

function writeGithubOutputs(fields) {
  const outPath = process.env.GITHUB_OUTPUT;
  if (!outPath) return;
  const lines = [];
  for (const [k, v] of Object.entries(fields)) {
    const str = String(v ?? "");
    if (/[\r\n]/.test(str)) {
      throw new Error(`Refusing multiline output value for ${k}`);
    }
    lines.push(`${k}=${str}`);
  }
  appendFileSync(outPath, `${lines.join("\n")}\n`, "utf8");
}

function runPublishFromEnv() {
  const packageJsonPath = String(process.env.PACKAGE_JSON || "package.json").trim();
  const workspace = String(process.env.WORKSPACE || "").trim();
  const ignoreScripts = String(process.env.IGNORE_SCRIPTS || "false").trim() === "true";
  const provenanceMode = String(process.env.PROVENANCE || "auto").trim();
  const promoteLatest = String(process.env.PROMOTE_LATEST || "false").trim() === "true";
  const forbiddenRegex = String(process.env.FORBIDDEN_TARBALL_REGEX || "").trim();
  const npmToken = String(process.env.NPM_TOKEN || "").trim();
  const isPrivate = String(process.env.REPO_PRIVATE || "").trim();
  const softPromoteFailure = String(process.env.SOFT_PROMOTE_FAILURE || "false").trim() === "true";

  const pkg = JSON.parse(readFileSync(packageJsonPath, "utf8"));
  const pkgName = String(pkg.name || "").trim();
  const version = String(pkg.version || "").trim();
  if (!pkgName || !version) {
    throw new Error(`${packageJsonPath} must define non-empty 'name' and 'version'.`);
  }

  const allTags = execFileSync("git", ["tag", "-l", "v*"], { encoding: "utf8" })
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);

  const policy = determineReleasePolicy({
    version,
    allTags,
    publishConfigTag: pkg.publishConfig?.tag || "",
    promoteLatest,
  });

  console.log(
    `Release policy for ${pkgName}@${version}: npm_tag=${policy.npmTag} major=${policy.major} is_prerelease=${policy.isPrerelease} should_update_floating=${policy.shouldUpdateFloating}`,
  );

  const packRaw = execFileSync("npm", buildPackArgs(workspace), { encoding: "utf8" });
  const packedFiles = checkTarballEntries(packRaw, forbiddenRegex);
  console.log(`Tarball check passed: ${packedFiles.length} files, 0 forbidden paths.`);

  if (npmToken) {
    execFileSync("npm", ["config", "set", "//registry.npmjs.org/:_authToken", npmToken], {
      stdio: ["ignore", "pipe", "pipe"],
    });
  }

  let alreadyPublished = false;
  if (isVersionAlreadyOnNpm(pkgName, version)) {
    console.log(`::notice::${pkgName}@${version} is already on npm; skipping npm publish.`);
    alreadyPublished = true;
  } else {
    const useProvenance = resolveProvenanceFlag(provenanceMode, isPrivate);
    const pubArgs = buildPublishArgs({
      workspace,
      ignoreScripts,
      npmTag: policy.npmTag,
      useProvenance,
    });
    execFileSync("npm", pubArgs, { stdio: "inherit" });
  }

  if (policy.npmTag === "latest") {
    const initialCurrent = !alreadyPublished
      ? pollDistTagLatest(pkgName, version, 18, 10000, "after publish")
      : pollDistTagLatest(pkgName, version, 4, 5000, "initial check");

    const decision = shouldPromoteLatest({ npmTag: policy.npmTag, currentLatest: initialCurrent, version });
    if (decision.action === "already" || decision.action === "keep") {
      console.log(decision.reason);
    } else if (decision.action === "promote") {
      try {
        if (npmToken) {
          execFileSync("npm", ["dist-tag", "add", `${pkgName}@${version}`, "latest", `--registry=${REGISTRY_URL}`], {
            stdio: "inherit",
          });
        } else {
          const npmVer = execFileSync("npm", ["--version"], { encoding: "utf8" }).trim();
          const parsedNpm = parseSemver(npmVer);
          if (parsedNpm && compareSemver(parsedNpm, "11.21.0") >= 0) {
            execFileSync("npm", ["dist-tag", "add", `${pkgName}@${version}`, "latest", `--registry=${REGISTRY_URL}`], {
              stdio: "inherit",
            });
          } else {
            execFileSync(
              "npx",
              ["--yes", "npm@11.21.0", "dist-tag", "add", `${pkgName}@${version}`, "latest", `--registry=${REGISTRY_URL}`],
              { stdio: "inherit" },
            );
          }
        }
        const after = pollDistTagLatest(pkgName, version, 24, 15000, "after dist-tag add");
        if (after !== version) {
          throw new Error(
            `Expected ${pkgName} dist-tags.latest=${version}, got ${after || "<empty>"} after waiting for npm propagation.`,
          );
        }
        console.log(`Updated ${pkgName} dist-tags.latest -> ${version}.`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (softPromoteFailure) {
          console.log(`::warning::Could not move dist-tags.latest to ${pkgName}@${version}: ${msg}`);
        } else {
          throw err;
        }
      }
    }
  }

  writeGithubOutputs({
    version,
    package_name: pkgName,
    npm_tag: policy.npmTag,
    major: policy.major,
    is_prerelease: policy.isPrerelease ? "true" : "false",
    should_update_floating: policy.shouldUpdateFloating ? "true" : "false",
    already_published: alreadyPublished ? "true" : "false",
    skip_reason: policy.skipReason,
  });
}

function runSelfTest() {
  assert.deepEqual(
    checkTarballEntries(
      JSON.stringify([{ files: [{ path: "bin/cli.mjs" }, { path: "package.json" }] }]),
      "^(?:docs|scripts)(?:/|$)|\\.DS_Store$",
    ),
    ["bin/cli.mjs", "package.json"],
  );
  assert.throws(
    () => checkTarballEntries(JSON.stringify([{ files: [] }]), ""),
    /empty file list/,
  );
  assert.throws(
    () =>
      checkTarballEntries(
        JSON.stringify([{ files: [{ path: "package.json" }, { path: "docs/secret.md" }] }]),
        "^(?:docs|scripts)(?:/|$)",
      ),
    /leaked into npm tarball: docs\/secret\.md/,
  );

  assert.equal(resolveProvenanceFlag("auto", false), true);
  assert.equal(resolveProvenanceFlag("auto", "false"), true);
  assert.equal(resolveProvenanceFlag("auto", true), false);
  assert.equal(resolveProvenanceFlag("auto", "true"), false);
  assert.equal(resolveProvenanceFlag("true", true), true);
  assert.equal(resolveProvenanceFlag("false", false), false);
  assert.throws(() => resolveProvenanceFlag("invalid", false), /Invalid PROVENANCE/);

  assert.deepEqual(buildPackArgs(""), ["pack", "--dry-run", "--json"]);
  assert.deepEqual(buildPackArgs("@cyberskill/design"), ["pack", "--dry-run", "--json", "-w", "@cyberskill/design"]);

  assert.deepEqual(
    buildPublishArgs({ workspace: "", ignoreScripts: false, npmTag: "latest", useProvenance: true }),
    ["publish", "--access", "public", "--tag", "latest", "--provenance"],
  );
  assert.deepEqual(
    buildPublishArgs({
      workspace: "@cyberskill/design",
      ignoreScripts: true,
      npmTag: "next",
      useProvenance: false,
    }),
    ["publish", "-w", "@cyberskill/design", "--ignore-scripts", "--access", "public", "--tag", "next"],
  );

  assert.equal(shouldPromoteLatest({ npmTag: "next", currentLatest: "2026.12.1", version: "2026.12.2" }).action, "skip");
  assert.equal(
    shouldPromoteLatest({ npmTag: "latest", currentLatest: "2026.12.2", version: "2026.12.2" }).action,
    "already",
  );
  assert.equal(
    shouldPromoteLatest({ npmTag: "latest", currentLatest: "2026.12.5", version: "2026.12.2" }).action,
    "keep",
  );
  assert.equal(
    shouldPromoteLatest({ npmTag: "latest", currentLatest: "2026.12.1", version: "2026.12.2" }).action,
    "promote",
  );
  assert.equal(
    shouldPromoteLatest({ npmTag: "latest", currentLatest: "", version: "2026.12.1" }).action,
    "promote",
  );

  console.log("NPM_PUBLISH_SELF_TEST_OK");
}

function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      "self-test": { type: "boolean", default: false },
      help: { type: "boolean", short: "h", default: false },
    },
  });
  if (values.help) {
    console.log("Usage: node actions/release-npm-publish/npm-publish.mjs [--self-test]");
    process.exit(0);
  }
  if (positionals.length > 0) {
    console.error(`ERROR: unexpected argument '${positionals[0]}'.`);
    process.exit(2);
  }
  if (values["self-test"]) {
    runSelfTest();
    process.exit(0);
  }
  runPublishFromEnv();
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (err) {
    console.error(`ERROR: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }
}
