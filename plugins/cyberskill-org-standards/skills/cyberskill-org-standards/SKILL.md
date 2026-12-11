---
name: cyberskill-org-standards
description: "Apply and audit CyberSkill (cyberskill-official) organization standards across new or existing repositories: AGENTS.md and CLAUDE.md AI-agent entry points, public vs. private governance, read-only CLA workflows, Monotonic CalVer manual releases, and shared actions/signed-commit@main usage."
---

# CyberSkill Org Standards

Use this skill whenever initializing a new `cyberskill-official` repository, updating repository governance/workflows, configuring AI-agent instructions, or auditing compliance before opening a pull request.

## 1. Classify the Repository Profile

Determine which profile matches the target repository (full matrix in `references/repo-matrix.md`):

- **`public-oss`**: Public npm package, CLI, MCP, GitHub Action, or public plugin (`dsaf`, `umlimator`). Requires `LICENSE`, `.github/workflows/cla.yml`, PR CLA checkbox, `AGENTS.md` + `CLAUDE.md`, manual `publish.yml` (`vYYYY.M.INT` CalVer), and optional `pages.yml` / `plugins` dispatch.
- **`public-lib`**: Public library, tooling, or documentation repo without npm/plugin distribution (`.github`). Requires `LICENSE`, `cla.yml` (except `.github` which hosts `cla-check.yml`), PR CLA checkbox, and `AGENTS.md` + `CLAUDE.md`.
- **`private-app`**: Internal web app, API, or service (`library`, `portal`, `ssl`, `landing`). Requires `AGENTS.md` + `CLAUDE.md` and standard CI/deploy workflows using `.github/actions/*@main`; skips public CLA files.
- **`plugin-hub`**: `cyberskill-official/plugins` only (private distribution mirror). Never edit mirrored `plugins/`, `.agents/skills/`, `.claude-plugin/marketplace.json`, or `sync-lock.json` directly, and never submit it to the public Anthropic Plugin Directory.

## 2. Bootstrap Required Files & Workflows

From canonical sources in `cyberskill-official/.github` (`templates/`, `workflow-templates/`, `docs/standards/`):

1. **AI Agent Entry Point (All Repos):**
   - Create root `AGENTS.md` (SSOT: repo role & visibility, SSOT vs. generated directory map, hard invariants, exact local test/lint/build commands, and PR/release rules).
   - Create root `CLAUDE.md` containing `@AGENTS.md`. Do not add duplicate `.cursorrules`, `GEMINI.md`, or `.github/copilot-instructions.md` shims in new repos.
2. **Public Legal & CLA Compliance (`public-oss`, `public-lib`):**
   - Add `LICENSE` (MIT) and optional `CLA.md` summary pointing to `cyberskill-official/.github/blob/main/docs/CLA.md`.
   - Add `.github/workflows/cla.yml` calling `cyberskill-official/.github/.github/workflows/cla-check.yml@main` on `pull_request` (`opened`, `edited`, `reopened`, `synchronize`) with `contents: read`, `pull-requests: read` (never `pull_request_target`).
   - If the repo defines a local PR template, include the standard CLA checkbox referencing `CLA.md` / `CyberSkill CLA`.
3. **CI, Pages & CalVer Release Contract:**
   - Do **not** copy `signed-commit.mjs` locally; use `cyberskill-official/.github/actions/signed-commit@main`.
   - Keep `.github/workflows/publish.yml` (if present) triggered **only** by `workflow_dispatch` (never `push`), running `plan` -> `prepare` (GraphQL signed PR) -> `ci` -> `publish` (`npm-release` OIDC) -> `tag-and-release`.
   - Keep `.github/workflows/pages.yml` (if present) triggered **only** by `workflow_call` and `workflow_dispatch` (never `push`).
   - Pin all external `uses:` references to full 40-character commit SHAs.
4. **Git & PR Discipline:**
   - Never push directly to `main`. Sign all commits (`commit-identity`), use merge commits only (`--merge`; never `--squash` or `--rebase`) so original commit SHAs and signatures stay on `main`, wait for 100% green CI checks before merging, and avoid committing host paths or secrets.

## 3. Run the Deterministic Compliance Auditor

Before opening a pull request, run the bundled zero-dependency Node.js auditor against the target repository:

```sh
node scripts/audit-org-repo.mjs <target-repo-dir> --type auto
```

Pass `--type public-oss|public-lib|private-app|plugin-hub` to override auto-detection or `--json` for structured output. Fix every reported `FAIL` finding and re-run until the command exits `0`.
