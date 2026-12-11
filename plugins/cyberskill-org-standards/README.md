# CyberSkill Org Standards Plugin

Organization-wide onboarding and compliance guardrail plugin for **CyberSkill (`cyberskill-official`)** repositories.

It equips AI coding agents (Claude Code, Codex, Cursor, Copilot, Gemini CLI, Antigravity) with CyberSkill's repository conventions—including when opening a brand-new repository before any local `AGENTS.md` exists—and bundles a zero-dependency Node.js compliance auditor (`audit-org-repo.mjs`).

## Included Capabilities

- **Skill (`cyberskill-org-standards`):** Step-by-step decision matrix and bootstrap guide covering `AGENTS.md`/`CLAUDE.md` setup, public vs. private governance boundaries, Monotonic CalVer (`vYYYY.M.INT`) release contracts, read-only CLA verification, and shared `actions/signed-commit@main` usage.
- **Compliance Auditor (`scripts/audit-org-repo.mjs`):** Zero-dependency Node.js script verifying `AGENTS.md`/`CLAUDE.md`, `LICENSE` and `cla.yml`, manual-only `publish.yml`/`pages.yml` triggers, merge-commit-only workflow hygiene (`--merge`, no `--squash`/`--rebase`), absence of vendored `signed-commit.mjs` copies, host-path hygiene, and plugin manifests.

## Install

### Terminal CLI (1-line, auto-adds marketplace)

```sh
# CyberSkill internal hub (org members — installs all CyberSkill skills as cyberskill:*)
claude plugin install cyberskill --marketplace cyberskill-official/plugins

# Standalone from public repo (works for anyone)
claude plugin install cyberskill-org-standards --marketplace cyberskill-official/.github
```

### In-session Claude Code slash commands

Add the marketplace first before installing by `@marketplace`:

```text
# CyberSkill Hub (org members)
/plugin marketplace add cyberskill-official/plugins
/plugin install cyberskill@cyberskill-plugins

# Or standalone public repo
/plugin marketplace add cyberskill-official/.github
/plugin install cyberskill-org-standards@cyberskill-org-standards
```

If private GitHub authentication to `cyberskill-official/plugins` fails, register a local checkout first (`claude plugin marketplace add <path-to-local-plugins-clone>`), then run `claude plugin install cyberskill@cyberskill-plugins`.

## Usage

Run the deterministic compliance auditor from `cyberskill-official/.github`:

```sh
node plugins/cyberskill-org-standards/skills/cyberskill-org-standards/scripts/audit-org-repo.mjs <target-repo-dir> --type <public-oss|public-lib|private-app|plugin-hub|auto>
```

Or from a workspace using mirrored `.agents/skills/` from `cyberskill-official/plugins` (exposing `cyberskill:org-standards` cleanly alongside `cyberskill:dsaf`, `cyberskill:umlimator-diagram`, and `cyberskill:umlimator-map-repo`):

```sh
node .agents/skills/org-standards/scripts/audit-org-repo.mjs <target-repo-dir> --type auto
```

Use `--type auto` for repository type auto-detection, `--json` for structured JSON output, and `--self-test` to run the auditor's built-in test suite.

## Requirements & License

- **Runtime:** Node.js 18+ (required only when running `scripts/audit-org-repo.mjs`).
- **License:** MIT (`cyberskill-official/.github`).
