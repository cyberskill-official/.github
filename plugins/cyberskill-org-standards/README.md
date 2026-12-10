# CyberSkill Org Standards Plugin

Organization-wide onboarding and compliance guardrail plugin for **CyberSkill (`cyberskill-official`)** repositories.

It equips AI coding agents (Claude Code, Codex, Cursor, Copilot, Gemini CLI, Antigravity) with CyberSkill's repository conventions—including when opening a brand-new repository before any local `AGENTS.md` exists—and bundles a zero-dependency Node.js compliance auditor (`audit-org-repo.mjs`).

## Included Capabilities

- **Skill (`cyberskill-org-standards`):** Step-by-step decision matrix and bootstrap guide covering `AGENTS.md`/`CLAUDE.md` setup, public vs. private governance boundaries, Monotonic CalVer (`vYYYY.M.INT`) release contracts, read-only CLA verification, and shared `actions/signed-commit@main` usage.
- **Compliance Auditor (`scripts/audit-org-repo.mjs`):** Zero-dependency Node.js script verifying `AGENTS.md`/`CLAUDE.md`, `LICENSE` and `cla.yml`, manual-only `publish.yml`/`pages.yml` triggers, absence of vendored `signed-commit.mjs` copies, host-path hygiene, and plugin manifests.

## Install

```text
/plugin install cyberskill-org-standards --marketplace cyberskill-official/.github
```

## Requirements & License

- **Runtime:** Node.js 18+ (required only when running `scripts/audit-org-repo.mjs`).
- **License:** MIT (`cyberskill-official/.github`).
