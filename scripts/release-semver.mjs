#!/usr/bin/env node
/**
 * Zero-dependency SemVer and Monotonic CalVer (`YYYY.M.INT[-pre]`) helpers
 * for CyberSkill centralized release workflows and composite actions.
 *
 * Usage:
 *   node scripts/release-semver.mjs --self-test
 *   node scripts/release-semver.mjs validate-calver <version> [--json]
 *   node scripts/release-semver.mjs validate-semver <version> [--json]
 *   node scripts/release-semver.mjs next-calver <current-version> [--now <iso-date>]
 *   node scripts/release-semver.mjs policy --version <ver> [--tags <csv>] [--tags-file <path>]
 *       [--publish-config-tag <tag>] [--promote-latest]
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const SEMVER_RE =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*)(?:\.(?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*))*))?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/;

const CALVER_RE =
  /^(\d{4})\.(1[0-2]|[1-9])\.([1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*)(?:\.(?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*))*))?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/;

function stripLeadingV(raw) {
  return String(raw || "").trim().replace(/^v/i, "");
}

/**
 * Parse a SemVer string (with optional leading `v`) into numeric components and prerelease identifiers.
 */
export function parseSemver(raw) {
  const clean = stripLeadingV(raw);
  const m = SEMVER_RE.exec(clean);
  if (!m) return null;
  return {
    major: Number.parseInt(m[1], 10),
    minor: Number.parseInt(m[2], 10),
    patch: Number.parseInt(m[3], 10),
    pre: m[4] ? m[4].split(".") : [],
  };
}

/**
 * Compare two SemVer strings or parsed SemVer objects (-1, 0, 1; null if invalid).
 */
export function compareSemver(a, b) {
  const pa = typeof a === "object" && a !== null && "major" in a ? a : parseSemver(a);
  const pb = typeof b === "object" && b !== null && "major" in b ? b : parseSemver(b);
  if (!pa || !pb) return null;

  for (const k of ["major", "minor", "patch"]) {
    if (pa[k] !== pb[k]) return pa[k] < pb[k] ? -1 : 1;
  }
  if (pa.pre.length === 0 && pb.pre.length === 0) return 0;
  if (pa.pre.length === 0) return 1;
  if (pb.pre.length === 0) return -1;

  const maxLen = Math.max(pa.pre.length, pb.pre.length);
  for (let i = 0; i < maxLen; i++) {
    const ia = pa.pre[i];
    const ib = pb.pre[i];
    if (ia === undefined) return -1;
    if (ib === undefined) return 1;
    const na = /^\d+$/.test(ia) ? Number(ia) : null;
    const nb = /^\d+$/.test(ib) ? Number(ib) : null;
    if (na !== null && nb !== null) {
      if (na !== nb) return na < nb ? -1 : 1;
    } else if (na !== null) {
      return -1;
    } else if (nb !== null) {
      return 1;
    } else if (ia !== ib) {
      return ia < ib ? -1 : 1;
    }
  }
  return 0;
}

/**
 * Parse a CyberSkill Monotonic CalVer version (`YYYY.M.INT[-pre]`, YYYY >= 2026,
 * M in 1..12 with no leading zero, INT >= 1 with no leading zero).
 */
export function parseCalver(raw) {
  const clean = stripLeadingV(raw);
  const m = CALVER_RE.exec(clean);
  if (!m) return null;
  const year = Number.parseInt(m[1], 10);
  if (year < 2026) return null;
  const month = Number.parseInt(m[2], 10);
  const counter = Number.parseInt(m[3], 10);
  return {
    year,
    month,
    counter,
    pre: m[4] ? m[4].split(".") : [],
  };
}

/**
 * Compute the next Monotonic CalVer string from `current` using UTC year/month
 * and strictly incrementing `INT` without resetting across months or years.
 */
export function nextCalver(current, now = new Date()) {
  const parsed = parseCalver(current);
  if (!parsed) {
    throw new Error('Invalid CalVer version "' + String(current) + '"; expected YYYY.M.INT (e.g. 2026.12.1)');
  }
  if (!(now instanceof Date) || Number.isNaN(now.getTime())) {
    throw new Error("Invalid Date passed to nextCalver");
  }
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth() + 1;
  return `${year}.${month}.${parsed.counter + 1}`;
}

/**
 * Compute npm dist-tag, prerelease status, and floating major tag (`v<major>`) policy.
 *
 * Precedence:
 * 1. Prerelease (`-pre`) -> channel (`publishConfigTag` if non-`latest`, else `next`), no floating tag.
 * 2. Behind any existing stable tag in `allTags` -> `maintenance-v<major>`, no floating tag.
 * 3. `promoteLatest` -> `latest` (`shouldUpdateFloating: true`).
 * 4. `publishConfigTag` (when non-empty and not `latest`) -> that channel, `isPrerelease: true`, no floating tag.
 * 5. Otherwise -> `latest` (`shouldUpdateFloating: true`).
 */
export function determineReleasePolicy({
  version,
  allTags = [],
  publishConfigTag = "",
  promoteLatest = false,
}) {
  const clean = stripLeadingV(version);
  const pPkg = parseSemver(clean);
  if (!pPkg) {
    throw new Error(`Invalid version: ${version}`);
  }
  const pkgTag = `v${clean}`;
  const major = `v${pPkg.major}`;
  const channel = String(publishConfigTag || "").trim();
  const promote = promoteLatest === true || promoteLatest === "true";

  const stableTags = (allTags || [])
    .map((t) => String(t || "").trim())
    .filter((t) => {
      const p = parseSemver(t);
      return Boolean(p && p.pre.length === 0);
    });

  const newerStable = stableTags
    .filter((t) => compareSemver(pkgTag, t) < 0)
    .sort((a, b) => compareSemver(b, a));
  const behindAnyStable = newerStable.length > 0;

  if (pPkg.pre.length > 0) {
    const npmTag = channel && channel !== "latest" ? channel : "next";
    return {
      npmTag,
      major,
      isPrerelease: true,
      shouldUpdateFloating: false,
      skipReason: "is a prerelease",
    };
  }

  if (behindAnyStable) {
    return {
      npmTag: `maintenance-${major}`,
      major,
      isPrerelease: false,
      shouldUpdateFloating: false,
      skipReason: `is older than ${stripLeadingV(newerStable[0])}`,
    };
  }

  if (!promote && channel && channel !== "latest") {
    return {
      npmTag: channel,
      major,
      isPrerelease: true,
      shouldUpdateFloating: false,
      skipReason: `publishConfig.tag '${channel}' is not latest`,
    };
  }

  return {
    npmTag: "latest",
    major,
    isPrerelease: false,
    shouldUpdateFloating: true,
    skipReason: "",
  };
}

function runSelfTest() {
  assert.deepEqual(parseSemver("v2026.12.1"), { major: 2026, minor: 12, patch: 1, pre: [] });
  assert.deepEqual(parseSemver("1.2.3-rc.1+build.4"), { major: 1, minor: 2, patch: 3, pre: ["rc", "1"] });
  assert.equal(parseSemver("01.2.3"), null);
  assert.equal(parseSemver("1.2"), null);
  assert.equal(parseSemver("1.2.3-01"), null);

  assert.equal(compareSemver("2026.12.10", "2026.12.2"), 1);
  assert.equal(compareSemver("2026.12.1-next.1", "2026.12.1"), -1);
  assert.equal(compareSemver("2026.12.1-next.2", "2026.12.1-next.10"), -1);
  assert.equal(compareSemver("2026.12.1-alpha.1", "2026.12.1-alpha.beta"), -1);
  assert.equal(compareSemver("2026.12.1", "2026.12.1"), 0);
  assert.equal(compareSemver("bad", "1.0.0"), null);

  assert.deepEqual(parseCalver("2026.12.1"), { year: 2026, month: 12, counter: 1, pre: [] });
  assert.deepEqual(parseCalver("v2027.1.14-next.1"), { year: 2027, month: 1, counter: 14, pre: ["next", "1"] });
  assert.equal(parseCalver("2025.12.1"), null);
  assert.equal(parseCalver("2026.01.1"), null);
  assert.equal(parseCalver("2026.13.1"), null);
  assert.equal(parseCalver("2026.12.0"), null);
  assert.equal(parseCalver("2026.12.01"), null);

  const dec2026 = new Date(Date.UTC(2026, 11, 20));
  const jan2027 = new Date(Date.UTC(2027, 0, 5));
  assert.equal(nextCalver("2026.12.4", dec2026), "2026.12.5");
  assert.equal(nextCalver("2026.12.5", jan2027), "2027.1.6");
  assert.equal(nextCalver("2026.12.5-next.2", jan2027), "2027.1.6");
  assert.throws(() => nextCalver("1.2.3", jan2027), /Invalid CalVer/);

  assert.deepEqual(
    determineReleasePolicy({ version: "2026.12.1", allTags: [] }),
    { npmTag: "latest", major: "v2026", isPrerelease: false, shouldUpdateFloating: true, skipReason: "" },
  );
  assert.deepEqual(
    determineReleasePolicy({ version: "2026.12.2-next.1", allTags: ["v2026.12.1", "v2026"] }),
    {
      npmTag: "next",
      major: "v2026",
      isPrerelease: true,
      shouldUpdateFloating: false,
      skipReason: "is a prerelease",
    },
  );
  assert.deepEqual(
    determineReleasePolicy({ version: "2026.12.1", allTags: ["v2026.12.2"] }),
    {
      npmTag: "maintenance-v2026",
      major: "v2026",
      isPrerelease: false,
      shouldUpdateFloating: false,
      skipReason: "is older than 2026.12.2",
    },
  );
  assert.deepEqual(
    determineReleasePolicy({ version: "2026.12.2", allTags: ["v2026.12.1"], publishConfigTag: "next" }),
    {
      npmTag: "next",
      major: "v2026",
      isPrerelease: true,
      shouldUpdateFloating: false,
      skipReason: "publishConfig.tag 'next' is not latest",
    },
  );
  assert.deepEqual(
    determineReleasePolicy({
      version: "2026.12.2",
      allTags: ["v2026.12.1"],
      publishConfigTag: "next",
      promoteLatest: true,
    }),
    { npmTag: "latest", major: "v2026", isPrerelease: false, shouldUpdateFloating: true, skipReason: "" },
  );
  assert.deepEqual(
    determineReleasePolicy({
      version: "2026.12.2-next.1",
      allTags: ["v2026.12.1"],
      publishConfigTag: "next",
      promoteLatest: true,
    }),
    {
      npmTag: "next",
      major: "v2026",
      isPrerelease: true,
      shouldUpdateFloating: false,
      skipReason: "is a prerelease",
    },
  );
  assert.deepEqual(
    determineReleasePolicy({
      version: "2026.12.1",
      allTags: ["v2026.12.2"],
      publishConfigTag: "next",
      promoteLatest: true,
    }),
    {
      npmTag: "maintenance-v2026",
      major: "v2026",
      isPrerelease: false,
      shouldUpdateFloating: false,
      skipReason: "is older than 2026.12.2",
    },
  );

  console.log("RELEASE_SEMVER_SELF_TEST_OK");
}

function parseTagsList(raw) {
  return String(raw || "")
    .split(/[\r\n,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function printHelp() {
  console.log(
    "Usage:\n" +
      "  node scripts/release-semver.mjs --self-test\n" +
      "  node scripts/release-semver.mjs validate-calver <version> [--json]\n" +
      "  node scripts/release-semver.mjs validate-semver <version> [--json]\n" +
      "  node scripts/release-semver.mjs next-calver <current-version> [--now <iso-date>]\n" +
      "  node scripts/release-semver.mjs policy --version <ver> [--tags <csv>] [--tags-file <path>] [--publish-config-tag <tag>] [--promote-latest]",
  );
}

function main() {
  let values;
  let positionals;
  try {
    ({ values, positionals } = parseArgs({
      allowPositionals: true,
      options: {
        "self-test": { type: "boolean", default: false },
        json: { type: "boolean", default: false },
        now: { type: "string", default: "" },
        version: { type: "string", default: "" },
        tags: { type: "string", default: "" },
        "tags-file": { type: "string", default: "" },
        "publish-config-tag": { type: "string", default: "" },
        "promote-latest": { type: "boolean", default: false },
        help: { type: "boolean", short: "h", default: false },
      },
    }));
  } catch (err) {
    console.error(`ERROR: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(2);
  }

  if (values.help) {
    printHelp();
    process.exit(0);
  }
  if (values["self-test"]) {
    runSelfTest();
    process.exit(0);
  }

  const subcommand = positionals[0] || "";
  if (!subcommand) {
    printHelp();
    process.exit(2);
  }

  if (subcommand === "validate-calver") {
    const raw = positionals[1] || values.version;
    const parsed = parseCalver(raw);
    if (!parsed) {
      console.error(`ERROR: '${raw}' is not a valid Monotonic CalVer (YYYY.M.INT[-pre], YYYY >= 2026).`);
      process.exit(1);
    }
    console.log(values.json ? JSON.stringify(parsed) : stripLeadingV(raw));
    process.exit(0);
  }

  if (subcommand === "validate-semver") {
    const raw = positionals[1] || values.version;
    const parsed = parseSemver(raw);
    if (!parsed) {
      console.error(`ERROR: '${raw}' is not a valid SemVer string.`);
      process.exit(1);
    }
    console.log(values.json ? JSON.stringify(parsed) : stripLeadingV(raw));
    process.exit(0);
  }

  if (subcommand === "next-calver") {
    const current = positionals[1] || values.version;
    const now = values.now ? new Date(values.now) : new Date();
    console.log(nextCalver(current, now));
    process.exit(0);
  }

  if (subcommand === "policy") {
    const version = values.version || positionals[1] || "";
    let allTags = parseTagsList(values.tags);
    if (values["tags-file"]) {
      allTags = allTags.concat(parseTagsList(readFileSync(values["tags-file"], "utf8")));
    }
    const policy = determineReleasePolicy({
      version,
      allTags,
      publishConfigTag: values["publish-config-tag"],
      promoteLatest: values["promote-latest"],
    });
    console.log(JSON.stringify(policy));
    process.exit(0);
  }

  console.error(`ERROR: unknown subcommand '${subcommand}'.`);
  process.exit(2);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (err) {
    console.error(`ERROR: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }
}
