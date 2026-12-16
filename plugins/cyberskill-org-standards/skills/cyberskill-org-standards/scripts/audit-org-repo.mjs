#!/usr/bin/env node
/**
 * Deterministic org-standards compliance auditor for CyberSkill repositories.
 * Usage:
 *   node audit-org-repo.mjs [targetDir] [--type auto|public-oss|public-lib|private-app|plugin-hub] [--json]
 *   node audit-org-repo.mjs --self-test
 */

import assert from "node:assert/strict";
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const VALID_TYPES = new Set(["auto", "public-oss", "public-lib", "private-app", "plugin-hub"]);
const MAX_SKILL_DESC = 1024;
const HOST_LEAK_RE = new RegExp(
  "(?:(?<![A-Za-z0-9_.-])(?<!https?:\\/\\/[^\\s\"'<>()[\\]{},;\\\\|`]*)(?:\\/|(?:[A-Za-z]:)?\\\\{1,2})(?:" +
    "Users|home)(?:\\/|\\\\{1,2})[A-Za-z0-9._-]+(?=$|[\\s\"'<>()[\\]{},;`:\\/\\\\])|(?:^|[^a-z])" +
    "file" +
    ":\\/\\/[A-Za-z0-9._:\\/\\\\-]+)",
  "i"
);

function readText(filePath) {
  return readFileSync(filePath, "utf8");
}

function readJson(filePath) {
  return JSON.parse(readText(filePath));
}

function extractOnSection(yamlText) {
  const lines = String(yamlText || "").split(/\r?\n/);
  const out = [];
  let inOn = false;
  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    if (!inOn) {
      if (/^on\s*:/.test(rawLine)) {
        inOn = true;
        out.push(rawLine);
      }
      continue;
    }
    if (/^[A-Za-z0-9_-]+\s*:/.test(rawLine)) break;
    out.push(rawLine);
  }
  return out.join("\n");
}

function extractSkillDescription(frontmatter) {
  const lines = frontmatter.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const m = /^description:[ \t]*(.*)$/.exec(lines[i]);
    if (!m) continue;
    const rest = m[1].trim();
    if (rest && !/^[>|][+-]?$/.test(rest)) {
      if ((rest.startsWith('"') && rest.endsWith('"')) || (rest.startsWith("'") && rest.endsWith("'"))) {
        return rest.slice(1, -1);
      }
      return rest;
    }
    const block = [];
    for (let j = i + 1; j < lines.length; j++) {
      if (/^[ \t]+\S/.test(lines[j]) || lines[j].trim() === "") {
        block.push(lines[j].trim());
      } else {
        break;
      }
    }
    return block.filter(Boolean).join(" ").trim();
  }
  return "";
}

export function detectRepoType(rootDir) {
  const sourcesPath = join(rootDir, "sources.json");
  if (existsSync(sourcesPath) && existsSync(join(rootDir, ".claude-plugin", "marketplace.json"))) {
    try {
      const sources = readJson(sourcesPath);
      if (sources?.schema === "cyberskill-plugins-sources/1") return "plugin-hub";
    } catch {
      return "plugin-hub";
    }
  }
  if (existsSync(join(rootDir, "actions")) && existsSync(join(rootDir, ".github", "workflows", "cla-check.yml"))) {
    return "public-lib";
  }
  const agentsPath = join(rootDir, "AGENTS.md");
  const agentsPrivate = existsSync(agentsPath) && /\*\*PRIVATE\*\*|\bvisibility\s*:\s*PRIVATE\b/i.test(readText(agentsPath));
  const pkgPath = join(rootDir, "package.json");
  const hasLicense = existsSync(join(rootDir, "LICENSE"));
  if (existsSync(pkgPath)) {
    try {
      const pkg = readJson(pkgPath);
      if (pkg?.private === true && (String(pkg?.license || "").toUpperCase() === "UNLICENSED" || agentsPrivate)) {
        return "private-app";
      }
      if (hasLicense && (existsSync(join(rootDir, ".github", "workflows", "publish.yml")) || pkg?.private !== true)) {
        return "public-oss";
      }
    } catch {
      if (hasLicense) return "public-oss";
    }
  }
  if (agentsPrivate) {
    return "private-app";
  }
  if (hasLicense || existsSync(join(rootDir, ".github", "workflows", "cla.yml"))) {
    return "public-lib";
  }
  return "private-app";
}

export function auditRepo(targetDir, requestedType = "auto") {
  if (!VALID_TYPES.has(requestedType)) {
    throw new Error(`Invalid --type '${requestedType}'. Expected one of: ${[...VALID_TYPES].join(", ")}`);
  }
  const rootDir = resolve(targetDir);
  if (!existsSync(rootDir) || !lstatSync(rootDir).isDirectory()) {
    throw new Error(`Target directory does not exist: ${rootDir}`);
  }

  const repoType = requestedType === "auto" ? detectRepoType(rootDir) : requestedType;
  const checks = [];
  const record = (id, passed, message) => checks.push({ id, passed, message });

  // 1. Root AGENTS.md & CLAUDE.md
  const agentsPath = join(rootDir, "AGENTS.md");
  const claudePath = join(rootDir, "CLAUDE.md");
  const agentsOk = existsSync(agentsPath) && readText(agentsPath).trim().length > 0;
  record("agents-md", agentsOk, agentsOk ? "AGENTS.md present" : "Missing or empty root AGENTS.md");

  const claudeOk = existsSync(claudePath) && /AGENTS\.md/.test(readText(claudePath));
  record("claude-md", claudeOk, claudeOk ? "CLAUDE.md points to AGENTS.md" : "Missing root CLAUDE.md referencing AGENTS.md");

  // 2. No vendored signed-commit.mjs duplicates
  const vendoredPaths = ["scripts/signed-commit.mjs", "tools/signed-commit.mjs"].filter((rel) =>
    existsSync(join(rootDir, rel))
  );
  record(
    "no-vendored-signed-commit",
    vendoredPaths.length === 0,
    vendoredPaths.length === 0
      ? "No vendored signed-commit.mjs copies"
      : `Remove vendored copy (${vendoredPaths.join(", ")}) and use cyberskill-official/.github/actions/signed-commit@main`
  );

  // 3. No host path leaks in AGENTS.md / CLAUDE.md / README.md / plugins/
  const leakHits = [];
  const checkLeakFile = (rel, abs) => {
    const m = HOST_LEAK_RE.exec(readText(abs));
    if (m) leakHits.push(`${rel}: ${m[0]}`);
  };
  for (const rel of ["AGENTS.md", "CLAUDE.md", "README.md"]) {
    const abs = join(rootDir, rel);
    if (existsSync(abs)) checkLeakFile(rel, abs);
  }
  const pluginsLeakRoot = join(rootDir, "plugins");
  if (existsSync(pluginsLeakRoot)) {
    const leakTextExts = /\.(?:md|mjs|js|ts|py|json|yml|yaml|txt|sh)$/i;
    const walkLeaks = (absDir, relDir) => {
      for (const entry of readdirSync(absDir, { withFileTypes: true })) {
        if (entry.isSymbolicLink() || entry.name === "node_modules" || entry.name === ".git") continue;
        const abs = join(absDir, entry.name);
        const rel = `${relDir}/${entry.name}`;
        if (entry.isDirectory()) {
          walkLeaks(abs, rel);
        } else if (entry.isFile() && leakTextExts.test(entry.name)) {
          if (entry.name === "audit-org-repo.mjs" || entry.name === "check-integrity.mjs") continue;
          checkLeakFile(rel, abs);
        }
      }
    };
    walkLeaks(pluginsLeakRoot, "plugins");
  }
  record(
    "no-host-path-leaks",
    leakHits.length === 0,
    leakHits.length === 0 ? "No host path leaks in agent instructions or plugins" : `Host path leak detected (${leakHits.join("; ")})`
  );

  // 4. Public repo LICENSE, CLA workflow, and PR template checkbox
  if (repoType === "public-oss" || repoType === "public-lib") {
    const hasLicense = existsSync(join(rootDir, "LICENSE"));
    record("public-license", hasLicense, hasLicense ? "Root LICENSE present" : "Public repo missing root LICENSE");

    const isDotGithubSelf =
      existsSync(join(rootDir, ".github", "workflows", "cla-check.yml")) && existsSync(join(rootDir, "docs", "CLA.md"));
    if (isDotGithubSelf) {
      record("public-cla-workflow", true, "Hosts canonical cla-check.yml and docs/CLA.md");
    } else {
      const claPath = join(rootDir, ".github", "workflows", "cla.yml");
      if (!existsSync(claPath)) {
        record("public-cla-workflow", false, "Missing .github/workflows/cla.yml calling cla-check.yml@main");
      } else {
        const claText = readText(claPath);
        const callsCanonical = /cyberskill-official\/\.github\/\.github\/workflows\/cla-check\.yml@main/.test(claText);
        const usesPrTarget = /\bpull_request_target\b/.test(extractOnSection(claText));
        const ok = callsCanonical && !usesPrTarget;
        record(
          "public-cla-workflow",
          ok,
          ok
            ? ".github/workflows/cla.yml calls cla-check.yml@main (read-only)"
            : ".github/workflows/cla.yml must call cla-check.yml@main without pull_request_target"
        );
      }
    }

    const prTemplates = [".github/PULL_REQUEST_TEMPLATE.md", ".github/pull_request_template.md"].filter((rel) =>
      existsSync(join(rootDir, rel))
    );
    if (prTemplates.length > 0) {
      const badTemplates = prTemplates.filter((rel) => !/(CLA\.md|CyberSkill CLA)/i.test(readText(join(rootDir, rel))));
      record(
        "pr-template-cla",
        badTemplates.length === 0,
        badTemplates.length === 0
          ? "Local PR template includes CyberSkill CLA checkbox"
          : `Local PR template missing CyberSkill CLA reference (${badTemplates.join(", ")})`
      );
    }
  }

  // 5. Manual-only release workflows + shared signed-commit action + chore/release- branch prefix
  const releaseWorkflows = ["publish.yml", "npm-publish.yml", "release.yml"].filter((wf) =>
    existsSync(join(rootDir, ".github", "workflows", wf))
  );
  if (releaseWorkflows.length > 0) {
    const badReleaseWorkflows = [];
    for (const wf of releaseWorkflows) {
      const pubText = readText(join(rootDir, ".github", "workflows", wf));
      const onSection = extractOnSection(pubText);
      const hasDispatch = /\bworkflow_dispatch\b/.test(onSection);
      const hasPush = /^\s*push\s*:/m.test(onSection);
      const usesSharedPrepare =
        /cyberskill-official\/\.github\/(?:\.github\/workflows\/release-prepare\.yml|actions\/(?:release-prepare|signed-commit))@main/.test(
          pubText
        ) && !/node\s+(?:scripts|tools)\/signed-commit\.mjs/.test(pubText);
      const usesSharedOrNone = !/^\s{2}prepare\s*:/m.test(pubText) || usesSharedPrepare;
      const usesForbiddenReleaseBranch = /\bBRANCH\s*:\s*["']?release\//.test(pubText);
      if (!hasDispatch || hasPush || !usesSharedOrNone || usesForbiddenReleaseBranch) {
        badReleaseWorkflows.push(wf);
      }
    }
    const ok = badReleaseWorkflows.length === 0;
    record(
      "manual-publish-workflow",
      ok,
      ok
        ? `.github/workflows/${releaseWorkflows.join(", ")} is manual workflow_dispatch-only and compliant`
        : `Release workflow violation in ${badReleaseWorkflows.join(", ")}: must trigger only on workflow_dispatch (no push), use release-prepare.yml@main / actions/release-prepare@main / actions/signed-commit@main, and avoid release/ branch prefix`
    );
  }

  // 6. Manual / workflow_call-only pages.yml
  const pagesPath = join(rootDir, ".github", "workflows", "pages.yml");
  if (existsSync(pagesPath)) {
    const onSection = extractOnSection(readText(pagesPath));
    const hasAllowed = /\bworkflow_call\b|\bworkflow_dispatch\b/.test(onSection);
    const hasPush = /^\s*push\s*:/m.test(onSection);
    const ok = hasAllowed && !hasPush;
    record(
      "manual-pages-workflow",
      ok,
      ok
        ? ".github/workflows/pages.yml uses workflow_call/workflow_dispatch without push triggers"
        : ".github/workflows/pages.yml must not trigger on push (use workflow_call and workflow_dispatch only)"
    );
  }

  // 7. Merge-commits-only workflow hygiene & SHA-pinned external actions
  const workflowsDir = join(rootDir, ".github", "workflows");
  if (existsSync(workflowsDir)) {
    const offendingWorkflows = [];
    const unpinnedUses = [];
    for (const wf of readdirSync(workflowsDir, { withFileTypes: true })) {
      if (!wf.isFile() || !/\.(?:yml|yaml)$/i.test(wf.name)) continue;
      const lines = readText(join(workflowsDir, wf.name)).split(/\r?\n/);
      const hasDisallowedMergeFlag = lines.some((raw) => {
        const trimmed = raw.trim();
        if (!trimmed || trimmed.startsWith("#")) return false;
        return /\bgh\s+pr\s+merge\b[^\n]*--(?:squash|rebase)\b/.test(trimmed);
      });
      if (hasDisallowedMergeFlag) offendingWorkflows.push(wf.name);

      lines.forEach((raw, idx) => {
        const trimmed = raw.trim();
        if (!trimmed || trimmed.startsWith("#")) return;
        const m = /^(?:-\s+)?uses:\s*([^\s#]+)/.exec(trimmed);
        if (!m) return;
        const ref = m[1].replace(/^["']|["']$/g, "");
        if (ref.startsWith("./") || ref.startsWith("cyberskill-official/.github/") || ref.startsWith("docker://")) {
          return;
        }
        if (!/@[0-9a-f]{40}$/i.test(ref)) {
          unpinnedUses.push(`${wf.name}:${idx + 1} (${ref})`);
        }
      });
    }
    record(
      "no-squash-merge-workflows",
      offendingWorkflows.length === 0,
      offendingWorkflows.length === 0
        ? ".github/workflows avoids --squash and --rebase on gh pr merge"
        : `Replace --squash/--rebase with --merge in .github/workflows/${offendingWorkflows.join(", ")}`
    );
    record(
      "sha-pinned-actions",
      unpinnedUses.length === 0,
      unpinnedUses.length === 0
        ? "All external uses: references in .github/workflows are pinned to 40-char SHAs"
        : `Unpinned external action(s): ${unpinnedUses.join(", ")}`
    );
  }

  // 8. Marketplace & plugin manifests
  const marketplacePath = join(rootDir, ".claude-plugin", "marketplace.json");
  if (existsSync(marketplacePath)) {
    const errors = [];
    let manifest = null;
    const marketplaceVersions = new Map();
    try {
      manifest = readJson(marketplacePath);
      if (!Array.isArray(manifest.plugins) || manifest.plugins.length === 0) {
        errors.push(".claude-plugin/marketplace.json must declare at least one plugin");
      } else {
        for (const mp of manifest.plugins) {
          if (mp?.name && mp?.version) marketplaceVersions.set(mp.name, mp.version);
        }
      }
    } catch (err) {
      errors.push(`Invalid .claude-plugin/marketplace.json: ${err instanceof Error ? err.message : String(err)}`);
    }

    const pluginsRoot = join(rootDir, "plugins");
    if (existsSync(pluginsRoot)) {
      for (const entry of readdirSync(pluginsRoot, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        const pDir = join(pluginsRoot, entry.name);
        const pJsonPath = join(pDir, ".claude-plugin", "plugin.json");
        if (!existsSync(pJsonPath)) {
          errors.push(`plugins/${entry.name} missing .claude-plugin/plugin.json`);
          continue;
        }
        try {
          const pJson = readJson(pJsonPath);
          const expectedVer = marketplaceVersions.get(pJson.name || entry.name);
          if (expectedVer && pJson.version !== expectedVer) {
            errors.push(
              `plugins/${entry.name}/.claude-plugin/plugin.json version (${pJson.version}) != marketplace.json (${expectedVer})`
            );
          }
        } catch (err) {
          errors.push(`Invalid plugins/${entry.name}/.claude-plugin/plugin.json: ${err instanceof Error ? err.message : String(err)}`);
        }

        const iconPath = join(pDir, ".claude-plugin", "icon.png");
        if (existsSync(iconPath)) {
          const buf = readFileSync(iconPath);
          const isPng = buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
          const isJpeg = buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
          if (!isPng && !isJpeg) {
            errors.push(`plugins/${entry.name}/.claude-plugin/icon.png is not a valid PNG/JPEG image`);
          }
          if (buf.length > 2 * 1024 * 1024) {
            errors.push(`plugins/${entry.name}/.claude-plugin/icon.png exceeds 2 MiB (${buf.length} bytes)`);
          }
        }

        const readmePath = join(pDir, "README.md");
        if (!existsSync(readmePath)) {
          errors.push(`plugins/${entry.name} missing README.md`);
        } else {
          const nonCodeWords = readText(readmePath)
            .replace(/```[\s\S]*?```/g, " ")
            .replace(/[#*_`>|[\]()!~-]/g, " ")
            .trim()
            .split(/\s+/)
            .filter((w) => /[A-Za-z0-9]/.test(w)).length;
          if (nonCodeWords < 40) {
            errors.push(`plugins/${entry.name}/README.md has ${nonCodeWords} non-code words (need >= 40)`);
          }
        }

        const skillsDir = join(pDir, "skills");
        if (existsSync(skillsDir)) {
          for (const sd of readdirSync(skillsDir, { withFileTypes: true })) {
            if (!sd.isDirectory()) continue;
            const skillMd = join(skillsDir, sd.name, "SKILL.md");
            if (!existsSync(skillMd)) {
              errors.push(`plugins/${entry.name}/skills/${sd.name} missing SKILL.md`);
              continue;
            }
            const raw = readText(skillMd);
            const fm = /^\uFEFF?---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(raw);
            if (!fm) {
              errors.push(`plugins/${entry.name}/skills/${sd.name}/SKILL.md missing YAML frontmatter`);
              continue;
            }
            const escapedSkill = sd.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
            if (!new RegExp(`^name:[ \\t]*(?:["']${escapedSkill}["']|${escapedSkill})(?:[ \\t]+#.*)?[ \\t]*$`, "m").test(fm[1])) {
              errors.push(`plugins/${entry.name}/skills/${sd.name}/SKILL.md frontmatter 'name' must match '${sd.name}'`);
            }
            const desc = extractSkillDescription(fm[1]);
            if (!desc || desc.length > MAX_SKILL_DESC) {
              errors.push(
                `plugins/${entry.name}/skills/${sd.name}/SKILL.md description length (${desc.length}) must be 1..${MAX_SKILL_DESC}`
              );
            }
          }
        }
      }
    }

    if (repoType === "plugin-hub") {
      if (!existsSync(join(rootDir, "sources.json"))) errors.push("plugin-hub missing sources.json");
      if (!existsSync(join(rootDir, ".agents", "skills"))) errors.push("plugin-hub missing .agents/skills/");
    }

    record(
      "plugin-manifests",
      errors.length === 0,
      errors.length === 0 ? "Plugin & marketplace manifests valid" : errors.join("; ")
    );
  }

  const ok = checks.every((c) => c.passed);
  return { rootDir, repoType, ok, checks };
}

function runSelfTest() {
  const baseTmp = mkdtempSync(join(tmpdir(), "cyberskill-audit-test-"));
  try {
    // 1. Clean public-oss repo passes
    const good = join(baseTmp, "good-oss");
    mkdirSync(join(good, ".github", "workflows"), { recursive: true });
    writeFileSync(join(good, "package.json"), JSON.stringify({ name: "@cyberskill/demo", version: "2026.12.1" }));
    writeFileSync(join(good, "LICENSE"), "MIT\n");
    writeFileSync(join(good, "AGENTS.md"), "# Working in demo\n");
    writeFileSync(join(good, "CLAUDE.md"), "@AGENTS.md\n");
    writeFileSync(
      join(good, ".github", "workflows", "cla.yml"),
      "on:\n  pull_request:\n    types: [opened]\njobs:\n  cla:\n    uses: cyberskill-official/.github/.github/workflows/cla-check.yml@main\n"
    );
    writeFileSync(
      join(good, ".github", "workflows", "publish.yml"),
      "on:\n  workflow_dispatch:\njobs:\n  prepare:\n    steps:\n      - uses: cyberskill-official/.github/actions/signed-commit@main\n      - run: gh pr merge \"$pr_url\" --merge --delete-branch\n"
    );
    writeFileSync(
      join(good, ".github", "workflows", "pages.yml"),
      "on:\n  workflow_call:\n  workflow_dispatch:\njobs:\n  deploy:\n    runs-on: ubuntu-latest\n"
    );
    writeFileSync(join(good, ".github", "PULL_REQUEST_TEMPLATE.md"), "- [ ] I agree to the [CyberSkill CLA](CLA.md)\n");

    const goodRes = auditRepo(good, "auto");
    assert.equal(goodRes.repoType, "public-oss");
    assert.equal(goodRes.ok, true, JSON.stringify(goodRes.checks));

    // 2. Failing repo triggers expected checks
    const bad = join(baseTmp, "bad-oss");
    mkdirSync(join(bad, ".github", "workflows"), { recursive: true });
    mkdirSync(join(bad, "scripts"), { recursive: true });
    const badLeak = "/" + "Users" + "/alice/workspace";
    writeFileSync(join(bad, "AGENTS.md"), `# Bad\nPath: ${badLeak}\n`);
    writeFileSync(join(bad, "scripts", "signed-commit.mjs"), "// duplicate\n");
    writeFileSync(
      join(bad, ".github", "workflows", "pages.yml"),
      "on:\n  push:\n    branches: [main]\njobs:\n  deploy:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v7\n      - run: gh pr merge \"$pr_url\" --squash\n"
    );
    const badRes = auditRepo(bad, "public-oss");
    assert.equal(badRes.ok, false);
    const failedIds = new Set(badRes.checks.filter((c) => !c.passed).map((c) => c.id));
    for (const expected of [
      "claude-md",
      "no-vendored-signed-commit",
      "no-host-path-leaks",
      "public-license",
      "public-cla-workflow",
      "manual-pages-workflow",
      "no-squash-merge-workflows",
      "sha-pinned-actions",
    ]) {
      assert.ok(failedIds.has(expected), `Expected '${expected}' to fail, got: ${[...failedIds].join(", ")}`);
    }

    // 3. Private app without LICENSE/CLA passes (even with proprietary UNLICENSED LICENSE)
    const priv = join(baseTmp, "priv-app");
    mkdirSync(join(priv, ".github", "workflows"), { recursive: true });
    writeFileSync(join(priv, "package.json"), JSON.stringify({ name: "@cyberskill/priv", private: true, license: "UNLICENSED" }));
    writeFileSync(join(priv, "LICENSE"), "Proprietary\n");
    writeFileSync(join(priv, "AGENTS.md"), "# Internal App\n\n**PRIVATE** repository.\n");
    writeFileSync(join(priv, "CLAUDE.md"), "@AGENTS.md\n");
    writeFileSync(
      join(priv, ".github", "workflows", "ci.yml"),
      "on:\n  pull_request:\njobs:\n  ci:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1\n"
    );
    const privRes = auditRepo(priv, "auto");
    assert.equal(privRes.repoType, "private-app");
    assert.equal(privRes.ok, true, JSON.stringify(privRes.checks));

    // 4. Thin-wrapper publish.yml using centralized release-prepare.yml@main passes, while custom prepare fails
    const thin = join(baseTmp, "thin-wrapper");
    mkdirSync(join(thin, ".github", "workflows"), { recursive: true });
    writeFileSync(join(thin, "package.json"), JSON.stringify({ name: "@cyberskill/thin", version: "2026.12.1" }));
    writeFileSync(join(thin, "LICENSE"), "MIT\n");
    writeFileSync(join(thin, "AGENTS.md"), "# Working in thin\n");
    writeFileSync(join(thin, "CLAUDE.md"), "@AGENTS.md\n");
    writeFileSync(
      join(thin, ".github", "workflows", "cla.yml"),
      "on:\n  pull_request:\n    types: [opened]\njobs:\n  cla:\n    uses: cyberskill-official/.github/.github/workflows/cla-check.yml@main\n"
    );
    writeFileSync(
      join(thin, ".github", "workflows", "publish.yml"),
      [
        "on:",
        "  workflow_dispatch:",
        "jobs:",
        "  plan:",
        "    uses: cyberskill-official/.github/.github/workflows/release-plan.yml@main",
        "  prepare:",
        "    uses: cyberskill-official/.github/.github/workflows/release-prepare.yml@main",
        "  publish:",
        "    runs-on: ubuntu-latest",
        "    steps:",
        "      - uses: cyberskill-official/.github/actions/release-npm-publish@main",
        "  finalize:",
        "    uses: cyberskill-official/.github/.github/workflows/release-finalize.yml@main",
        "",
      ].join("\n")
    );
    const thinRes = auditRepo(thin, "auto");
    assert.equal(thinRes.ok, true, JSON.stringify(thinRes.checks));

    // Composite action actions/release-prepare@main also passes
    writeFileSync(
      join(thin, ".github", "workflows", "publish.yml"),
      "on:\n  workflow_dispatch:\njobs:\n  prepare:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: cyberskill-official/.github/actions/release-prepare@main\n"
    );
    const thinActionRes = auditRepo(thin, "auto");
    assert.equal(thinActionRes.ok, true, JSON.stringify(thinActionRes.checks));

    // Inline prepare without shared release-prepare or signed-commit fails
    writeFileSync(
      join(thin, ".github", "workflows", "publish.yml"),
      "on:\n  workflow_dispatch:\njobs:\n  prepare:\n    runs-on: ubuntu-latest\n    steps:\n      - run: git commit -m 'bad'\n"
    );
    const badPrepareRes = auditRepo(thin, "auto");
    assert.equal(badPrepareRes.ok, false);
    assert.ok(badPrepareRes.checks.some((c) => c.id === "manual-publish-workflow" && !c.passed));

    console.log("AUDIT_ORG_REPO_SELF_TEST_OK");
  } finally {
    rmSync(baseTmp, { recursive: true, force: true });
  }
}

function main() {
  let values;
  let positionals;
  try {
    ({ values, positionals } = parseArgs({
      allowPositionals: true,
      options: {
        type: { type: "string", default: "auto" },
        json: { type: "boolean", default: false },
        "self-test": { type: "boolean", default: false },
        help: { type: "boolean", short: "h", default: false },
      },
    }));
  } catch (err) {
    console.error(`ERROR: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(2);
  }

  if (values.help) {
    console.log(
      "Usage: node audit-org-repo.mjs [targetDir] [--type auto|public-oss|public-lib|private-app|plugin-hub] [--json] [--self-test]"
    );
    process.exit(0);
  }
  if (values["self-test"]) {
    runSelfTest();
    process.exit(0);
  }
  if (positionals.length > 1) {
    console.error(`ERROR: expected at most 1 target directory, got ${positionals.length}.`);
    process.exit(2);
  }

  const targetDir = positionals[0] || ".";
  const result = auditRepo(targetDir, values.type.trim());
  if (values.json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log(`ORG_AUDIT type=${result.repoType} root=${result.rootDir}`);
    for (const c of result.checks) {
      console.log(`  ${c.passed ? "PASS" : "FAIL"} [${c.id}] ${c.message}`);
    }
    console.log(result.ok ? "ORG_AUDIT_PASSED" : "ORG_AUDIT_FAILED");
  }
  if (!result.ok) process.exit(1);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
