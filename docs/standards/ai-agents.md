# AI Agent Readiness Standard

Organization-wide standard for configuring CyberSkill (`cyberskill-official`) repositories so autonomous coding agents (Claude Code, OpenAI Codex, Cursor, GitHub Copilot, Gemini CLI, Antigravity) can operate safely, deterministically, and without manual guesswork.

---

## 1. Repository Entry-Point Convention

Every CyberSkill repository uses a **two-file minimal entry point** at the repository root:

| File | Purpose | Maintenance Rule |
|---|---|---|
| `AGENTS.md` | **Single Source of Truth (SSOT)** for all AI coding agents | Keep concise, concrete, and up-to-date with real paths & commands |
| `CLAUDE.md` | Native import shim for Claude Code | Exact 1-line contents: `@AGENTS.md` |

> **Do not create duplicate vendor shims** (such as `.cursorrules`, `GEMINI.md`, or `.github/copilot-instructions.md`) in new repositories unless an active workflow explicitly requires one. Legacy repositories already running multi-shim CyberOS layouts can migrate gradually to `AGENTS.md` + `CLAUDE.md`.

### Required Sections in `AGENTS.md`
1. **Repository Role & Visibility:** State clearly whether the repo is `PUBLIC` or `PRIVATE` and what product/hub/library it owns.
2. **Directory Map (SSOT vs. Generated / Read-Only):** Identify where code is authored vs. auto-generated build artifacts (`lib/`, `docs/rules-reference.md`, `plugins/<slug>/` when synced from source) or read-only mirror directories.
3. **Hard Invariants & Forbidden Edits:** List rules that break CI, security, or downstream consumers if violated (upstream pinned copies, protected tests, leak regexes, release triggers, directory rules).
4. **Exact Local Verification Commands:** Provide copy-pasteable commands that match CI gates.
5. **Git, PR, Release & Legal Rules:** Reference org-wide signed commits, CLA rules (for public repos), and manual-only Monotonic CalVer (`vYYYY.M.INT`) release pipelines.

Starter templates live at [`templates/AGENTS.md`](../../templates/AGENTS.md) and [`templates/CLAUDE.md`](../../templates/CLAUDE.md).

---

## 2. Universal Guardrails for Autonomous Agents

When an AI agent works in **any** `cyberskill-official` repository:

1. **Signed Commits, PR-Only & Merge Commits Only (`--merge`):** Never push directly to `main`. Commits must be signed (`commit.gpgsign=true`) and authored by a verified org member (`commit-identity`), or created via [`cyberskill-official/.github/actions/signed-commit@main`](../../actions/signed-commit) in CI automation. Always merge PRs with merge commits (`--merge`, never `--squash` or `--rebase`) so original commit SHAs and author signatures remain verifiable on `main`.
2. **Protected Workflow Edits:** Repositories governed by `owners-only-workflow-changes` (such as `cyberskill-official/plugins`) require Organization Owner privileges for changes under `.github/workflows/**`.
3. **CI Must Be 100% Green Before Merging:** Never merge a PR while any required CI check is failing or pending. Inspect logs (`gh run view --log-failed`), fix cleanly, and re-verify.
4. **No Accidental Releases on Merge:** Merging to `main` runs CI only (`publish.yml` and `pages.yml` never trigger on `push: [main]`). Releases use manual `workflow_dispatch` on `publish.yml` following [Unified Release Standard](release.md).
5. **No Host Path or Secret Leaks:** Never commit local user paths, credentials, `.env` secrets, or private internal emails/handles into public repositories.
6. **Public vs. Private Distribution Boundary:** Never submit a `PRIVATE` repository (like `cyberskill-official/plugins`) to the public Anthropic Plugin Directory; external directory submissions belong on public upstream repositories (`dsaf`, `umlimator`, `.github`, etc.).

---

## 3. Org-Wide Agent Skill (`cyberskill-org-standards`)

Even when an AI agent opens a **brand-new empty repository** without an `AGENTS.md` yet, it can load CyberSkill's rules automatically:

- **CyberSkill Internal Hub (`.agents/skills/` & Claude Admin Console):** Automatically synced into `cyberskill-official/plugins` as the unified `cyberskill` umbrella plugin (exposing `cyberskill:org-standards`, `cyberskill:dsaf`, `cyberskill:umlimator-diagram`, and `cyberskill:umlimator-map-repo`, plus `.agents/skills/org-standards/` for multi-agent tools).
- **Claude Code Terminal CLI (1-line, auto-adds marketplace):**
  ```sh
  # From CyberSkill internal hub (org members — installs all CyberSkill skills as cyberskill:*)
  claude plugin install cyberskill --marketplace cyberskill-official/plugins

  # Or standalone from public repo (works for anyone)
  claude plugin install cyberskill-org-standards --marketplace cyberskill-official/.github
  ```
- **In-session Claude Code Slash Commands** *(add marketplace first, or fall back to `claude plugin marketplace add <path-to-local-plugins-clone>` if private GitHub auth fails)*:
  ```text
  # CyberSkill Hub (org members)
  /plugin marketplace add cyberskill-official/plugins
  /plugin install cyberskill@cyberskill-plugins

  # Or standalone public repo
  /plugin marketplace add cyberskill-official/.github
  /plugin install cyberskill-org-standards@cyberskill-org-standards
  ```
- **Deterministic Compliance Auditor:** The skill bundles `scripts/audit-org-repo.mjs` (zero dependencies, Node 18+), which verifies `AGENTS.md`/`CLAUDE.md`, CLA workflows, manual-only `publish.yml`/`pages.yml`, absence of vendored `signed-commit.mjs` duplicates, host-path hygiene, and plugin manifests before an agent opens a PR:
  ```sh
  # From cyberskill-official/.github
  node plugins/cyberskill-org-standards/skills/cyberskill-org-standards/scripts/audit-org-repo.mjs <target-repo-dir> --type <public-oss|public-lib|private-app|plugin-hub|auto>
  ```
  Workspaces using `cyberskill-official/plugins` can also run `node .agents/skills/org-standards/scripts/audit-org-repo.mjs <target-repo-dir> --type auto` (or `node plugins/cyberskill/skills/org-standards/scripts/audit-org-repo.mjs <target-repo-dir> --type auto` inside `plugins`), and pass `--json` or `--self-test` as needed.
