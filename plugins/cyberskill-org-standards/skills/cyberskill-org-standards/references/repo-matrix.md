# CyberSkill Repository Decision Matrix

Reference matrix for choosing workflows, community health files, versioning, and AI-agent setup in `cyberskill-official` repositories.

## 1. Profile Comparison

| Requirement | `public-oss` | `public-lib` | `private-app` | `plugin-hub` |
|---|---|---|---|---|
| **GitHub Visibility** | `PUBLIC` | `PUBLIC` | `PRIVATE` | `PRIVATE` |
| **Root `AGENTS.md` + `CLAUDE.md` (`@AGENTS.md`)** | Required | Required | Required | Required |
| **Root `LICENSE` (MIT)** | Required | Required | Optional | Present (MIT) |
| **`.github/workflows/cla.yml` (`cla-check.yml@main`)** | Required | Required (except `.github`) | Not needed | Not needed |
| **PR Template CLA Checkbox** | Inherited or local | Inherited or local | Not needed | Inherited |
| **Versioning Standard** | Monotonic CalVer (`vYYYY.M.INT`) | Monotonic CalVer (`.github` actions use `@main`) | Monotonic CalVer (new projects) | `sync-lock.json` upstream pins |
| **`.github/workflows/publish.yml`** | Manual `workflow_dispatch` only | Optional | Optional | Not used |
| **`.github/workflows/pages.yml`** | `workflow_call` + `workflow_dispatch` only | `workflow_call` + `workflow_dispatch` only | Optional | Not used |
| **GraphQL Signed Commits in CI** | `cyberskill-official/.github/actions/signed-commit@main` | `cyberskill-official/.github/actions/signed-commit@main` | `cyberskill-official/.github/actions/signed-commit@main` | `cyberskill-official/.github/actions/signed-commit@main` |
| **PR Merge Method** | Merge commits only (`--merge`) | Merge commits only (`--merge`) | Merge commits only (`--merge`) | Merge commits only (`--merge`) |

## 2. Canonical References in `cyberskill-official/.github`

- `docs/standards/ai-agents.md` — `AGENTS.md` + `CLAUDE.md` structure and autonomous agent guardrails
- `docs/standards/new-repo-bootstrap.md` — Step-by-step new repository bootstrap checklist
- `docs/standards/release.md` — CyberSkill Unified Release Standard & Monotonic CalVer contract
- `docs/standards/cla-workflow.md` — Read-only public repository CLA workflow
- `docs/standards/commit-identity.md` — Org member commit identity & signature rules
- `templates/` — Starter `AGENTS.md`, `CLAUDE.md`, `CLA.md`
- `workflow-templates/` — Starter `cla.yml`, `ci-node.yml`, `pages.yml`, `publish-calver.yml`
