# CyberSkill `.github`

[![OpenSSF Scorecard](https://api.securityscorecards.dev/projects/github.com/cyberskill-official/.github/badge)](https://securityscorecards.dev/viewer/?uri=github.com/cyberskill-official/.github)

Organization-wide engineering standards, legal & community health defaults, **reusable composite actions**, and **org governance / reusable workflows** for all [CyberSkill](https://github.com/cyberskill-official) repositories.

## 📜 Organization Standards

Canonical engineering, release, and PR governance standards for `cyberskill-official` repositories:

| Standard | Scope | Document |
| -------- | ----- | -------- |
| **Unified Release & CalVer Standard** | Manual `publish.yml`, Pages contract, Monotonic CalVer (`YYYY.M.INT`), OIDC publishing, rollback | [standards/release.md](standards/release.md) |
| **Org-Wide CLA Workflow Standard** | Read-only `cla-check.yml` caller setup, pass rules, fork PR handling | [standards/cla-workflow.md](standards/cla-workflow.md) |
| **Commit Identity & Signed Commits** | `org-commit-identity` & `org-require-signed-commits`, `ALLOWED_BOTS`, remediation | [standards/commit-identity.md](standards/commit-identity.md) |
| **AI Agent Readiness Standard** | Canonical `AGENTS.md` + `CLAUDE.md` (`@AGENTS.md`) convention, guardrails, `cyberskill-org-standards` skill | [standards/ai-agents.md](standards/ai-agents.md) |
| **New Repository Bootstrap Standard** | Repo profile matrix (`public-oss`, `public-lib`, `private-app`, `plugin-hub`), workflows, self-audit | [standards/new-repo-bootstrap.md](standards/new-repo-bootstrap.md) |

## 🔄 Reusable & Org Governance Workflows

Shared workflows in `.github/workflows/` consumed across CyberSkill repositories:

| Workflow | Trigger / Type | Purpose |
| -------- | -------------- | ------- |
| [`commit-identity.yml`](../.github/workflows/commit-identity.yml) | Org Ruleset (`org-commit-identity`) | Verifies all PR commits are signed and authored by CyberSkill org members or allowlisted bots |
| [`cla-check.yml`](../.github/workflows/cla-check.yml) | Reusable (`workflow_call`) | Read-only CLA check (`contents: read`, `pull-requests: read`) for public repositories |
| [`release-plan.yml`](../.github/workflows/release-plan.yml) | Reusable (`workflow_call`) | Plans `prepare` vs. `release` mode, validates CalVer/SemVer, checks release notes & preflight |
| [`release-prepare.yml`](../.github/workflows/release-prepare.yml) | Reusable (`workflow_call`) | Runs bump command, creates GraphQL signed release PR, optionally auto-merges & dispatches Run #2 |
| [`release-finalize.yml`](../.github/workflows/release-finalize.yml) | Reusable (`workflow_call`) | Creates/updates GitHub Release (with optional plugin assets), moves floating major tag, notifies plugins hub |
| [`deploy-pages.yml`](../.github/workflows/deploy-pages.yml) | Reusable (`workflow_call`) | Builds static site on `main` and deploys to `github-pages` environment |

## 📦 Reusable Actions

All actions live under `actions/` and can be referenced by any repo in the org:

```yaml
uses: cyberskill-official/.github/actions/<action-name>@main
```

| Action | Description | Key Inputs |
| ------ | ----------- | ---------- |
| [`env-deps`](../actions/env-deps) | Sets up pnpm, Node.js, `.env`, and installs dependencies | `NODE_VERSION` (default: `24.14.0`), `PNPM_VERSION` (default: `10.29.3`), `PACKAGE_MANAGER` |
| [`build`](../actions/build) | Runs `pnpm build` and optionally uploads artifacts | `BUILD_ARTIFACT_NAME`, `BUILD_PATH`, `RETENTION_DAYS` |
| [`lint`](../actions/lint) | Runs YAML lint + `pnpm lint` (with optional `SKIP_YAML_LINT` input) | `SKIP_YAML_LINT` |
| [`lint-yaml`](../actions/lint-yaml) | Standalone YAML linting via `yamllint` | — |
| [`test`](../actions/test) | Runs `pnpm test` with optional coverage upload and multi-metric threshold | `COVERAGE`, `COVERAGE_THRESHOLD`, `COVERAGE_ARTIFACT_NAME` |
| [`security-audit`](../actions/security-audit) | Runs `pnpm audit` with configurable severity threshold | `AUDIT_LEVEL` (default: `high`), `OUTPUT_FORMAT` |
| [`deploy`](../actions/deploy) | SSH deploy with health-check and automatic rollback | `HOST`\*, `KEY`\*, `PATH`\*, `BRANCH`\*, `BUILD_COMMAND`, `RELOAD_COMMAND` |
| [`create-pr`](../actions/create-pr) | Creates a pull request via `gh` CLI (idempotent) | `GH_TOKEN`\*, `FROM`\*, `TO`\*, `LABELS`, `ASSIGNEES` |
| [`merge`](../actions/merge) | Merges one branch into another with strategy option | `GH_TOKEN`\*, `FROM`\*, `TO`\*, `CHOOSE_STRATEGY` |
| [`rebase`](../actions/rebase) | Rebases a branch onto another | `GH_TOKEN`\*, `FROM`\*, `TO`\*, `DRY_RUN` |
| [`git-auth`](../actions/git-auth) | Sets up Git identity and token-based URL auth (callers add cleanup step) | `GH_TOKEN`\* |
| [`match-branch`](../actions/match-branch) | Checks branch match and sets `matched` output | `BRANCH`\* |
| [`trigger-events`](../actions/trigger-events) | Fires `repository_dispatch` events with concurrency control | `GH_TOKEN`\*, `REPO`\*, `EVENTS`\*, `MAX_CONCURRENCY` |
| [`signed-commit`](../actions/signed-commit) | Creates a GitHub-verified signed commit via GraphQL `createCommitOnBranch` | `GH_TOKEN`\*, `BRANCH`\*, `MESSAGE`\*, `BASE`, `ALLOW_EXEC_DOWNGRADE` |
| [`release-plan`](../actions/release-plan) | Plans `prepare` vs. `release` mode and validates version & release notes | `GH_TOKEN`\*, `INPUT_VERSION`, `PACKAGE_JSON`, `VERSION_SCHEME`, `PROMOTE_LATEST` |
| [`release-prepare`](../actions/release-prepare) | Runs prepare command, opens signed release PR, merges & dispatches Run #2 | `TARGET_VER`\*, `TARGET_TAG`\*, `PREPARE_COMMAND`\*, `GH_TOKEN`\*, `DRY_RUN` |
| [`release-npm-publish`](../actions/release-npm-publish) | Publishes npm package idempotently inside caller's job (preserving OIDC `job_workflow_ref`) | `GH_TOKEN`\*, `PACKAGE_JSON`, `WORKSPACE`, `PROVENANCE`, `PROMOTE_LATEST` |
| [`release-tag-and-assets`](../actions/release-tag-and-assets) | Packages optional plugin archives, ensures tag, creates/uploads GitHub Release | `GH_TOKEN`\*, `TAG`\*, `VERSION`\*, `PLUGIN_DIR`, `PLUGIN_SLUG` |
| [`release-floating-tag`](../actions/release-floating-tag) | Force-moves floating `v<major>` tag with graceful warning on protected refs | `TAG_TOKEN`\*, `MAJOR_TAG`\*, `HAS_CUSTOM_TOKEN`, `TARGET_SHA` |
| [`notify-plugins`](../actions/notify-plugins) | Dispatches `sync-plugin` event to `cyberskill-official/plugins` via App token | `PLUGIN_SLUG`\*, `TAG`\*, `APP_ID`, `APP_PRIVATE_KEY` |
| [`release-summary`](../actions/release-summary) | Writes release step summary table and fails if any stage failed | `MODE`\*, `VERSION`, `TAG`, `DRY_RUN`, `FAIL_ON_ERROR` |

\* = required

### Permissions Reference

Minimum GitHub token permissions required by each action:

| Action | Required Permissions |
| ------ | -------------------- |
| `env-deps` | `contents: read` |
| `build` | `contents: read` (+ `actions: write` if uploading artifacts) |
| `lint` | `contents: read` |
| `lint-yaml` | `contents: read` |
| `test` | `contents: read` (+ `actions: write` if uploading coverage) |
| `security-audit` | `contents: read` (+ `actions: write` if uploading report) |
| `deploy` | None (runs on remote SSH server) |
| `create-pr` | `contents: write`, `pull-requests: write` |
| `merge` | `contents: write` |
| `rebase` | `contents: write` |
| `git-auth` | — (sets up auth for subsequent steps) |
| `match-branch` | `contents: read` |
| `trigger-events` | — requires a PAT or GitHub App with `repo` scope |
| `signed-commit` | `contents: write` |
| `release-plan` | `contents: read` |
| `release-prepare` | `contents: write`, `pull-requests: write` |
| `release-npm-publish` | `contents: read`, `id-token: write` |
| `release-tag-and-assets` | `contents: write` |
| `release-floating-tag` | `contents: write` |
| `notify-plugins` | — (App token scoped to `cyberskill-official/plugins`) |
| `release-summary` | — |

### Quick Start

A typical CI pipeline using these actions:

```yaml
jobs:
  ci:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@de0fac2e4500dabe0009e67214ff5f5447ce83dd  # v6.0.2

      - name: Setup environment
        uses: cyberskill-official/.github/actions/env-deps@main

      - name: Security Audit
        uses: cyberskill-official/.github/actions/security-audit@main

      - name: Lint
        uses: cyberskill-official/.github/actions/lint@main

      - name: Test
        uses: cyberskill-official/.github/actions/test@main

      - name: Build
        uses: cyberskill-official/.github/actions/build@main
        with:
          BUILD_ARTIFACT_NAME: my-app
```

## 🛡️ Rulesets

Active organization rulesets are managed in **GitHub Organization Rulesets** ([`settings.yml`](../settings.yml) is retained only as a legacy reference):

| Ruleset | Target | Key Enforcement |
| ------- | ------ | --------------- |
| **`baseline-default-branch`** | Branch | Default branch PR & protection baseline |
| **`lock-tags`** | Tag | Prevents tag deletion and updates |
| **`org-commit-identity`** | Branch | Requires PRs and passing [`commit-identity`](../.github/workflows/commit-identity.yml) |
| **`org-require-signed-commits`** | Branch | Requires GitHub-verified commit signatures |
| **`owners-only-workflow-changes`** | Push | Restricts `.github/workflows/**` changes on protected repos to Org Owners |

## 📄 Community Health & Legal Files

Default [community health files](https://docs.github.com/en/communities/setting-up-your-project-for-healthy-contributions/creating-a-default-community-health-file) inherited by all repos (plus legal & `.github` repo documentation):

- [CLA.md](CLA.md) — CyberSkill Individual Contributor License Agreement (v1.0)
- [CONTRIBUTING.md](CONTRIBUTING.md) — Org-wide default contributing guidelines
- [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) — Contributor Covenant v2.1
- [SECURITY.md](SECURITY.md) — Vulnerability reporting & disclosure policy
- [ACTION_DEVELOPMENT.md](ACTION_DEVELOPMENT.md) — Developing, testing, and releasing composite actions in this repo
- [ARCHITECTURE.md](ARCHITECTURE.md) — Repository design decisions and directory layout
- [LICENSE](../LICENSE) — MIT License for `cyberskill-official/.github`

## 🤖 CI for This Repo

The [CI workflow](../.github/workflows/ci.yml) validates this repo itself:

1. **Validate YAML** — `yamllint` on all YAML files
2. **Validate CODEOWNERS** — Syntax validation for ownership rules
3. **Verify README Sync** — Ensures all actions are documented
4. **Verify Generated Docs** — Ensures generated docs and graphs are up-to-date
5. **Validate Settings Schema** — Validates `settings.yml` structure and values
6. **Validate Changelog Format** — Validates `CHANGELOG.md` structure and version headers
7. **Validate Action Schemas** — `actionlint` on all workflow/action files
8. **Verify SHA Pinning** — Ensures all external `uses:` are pinned to full commit SHAs
9. **Detect Breaking Changes** — Flags removed or newly-required inputs/outputs (override with label)
10. **Dependency Review** — Scans PR dependencies for known vulnerabilities (PR only)
11. **Secret Scanning** — Gitleaks scan for leaked credentials and secrets
12. **Verify Git Auth Cleanup** — Ensures all `git-auth` consumers have `if: always()` cleanup steps
13. **Python Script Tests** — `pytest` for Python scripts and CLI (matrix: 3.10, 3.12, 3.14)
14. **OSSF Scorecard** — Automated supply-chain security scoring
15. **CI Summary** — Posts consolidated status comment to PRs

## 🤖 AI-Agent Readiness & Bootstrap Templates

Starter blueprints and agent tooling for onboarding new CyberSkill repositories:

- **AI Agent Entry Points:** [`AGENTS.md`](../AGENTS.md) and [`CLAUDE.md`](../CLAUDE.md) for this repo; starter templates under [`templates/`](../templates) (`AGENTS.md`, `CLAUDE.md`, `CLA.md`).
- **GitHub Workflow Templates:** [`workflow-templates/`](../workflow-templates) (`cla.yml`, `ci-node.yml`, `pages.yml`, `publish-calver.yml`) surfaced in GitHub **Actions → New workflow**.
- **Org Standards Agent Plugin:** [`plugins/cyberskill-org-standards/`](../plugins/cyberskill-org-standards) (synced automatically into `cyberskill-official/plugins` on `main` updates via [`.github/workflows/sync-org-standards-plugin.yml`](../.github/workflows/sync-org-standards-plugin.yml) and installable standalone via `.claude-plugin/marketplace.json`), bundling [`audit-org-repo.mjs`](../plugins/cyberskill-org-standards/skills/cyberskill-org-standards/scripts/audit-org-repo.mjs).

## 📋 Other Config

| File | Purpose |
| ---- | ------- |
| [`CODEOWNERS`](../CODEOWNERS) | Auto-assigns `@cyberskill-official/internal-products` (and org owners for workflows/`settings.yml`) |
| [`renovate.json`](../renovate.json) | Automated dependency updates (pnpm + GitHub Actions) |
| [`.yamllint`](../.yamllint) | Shared YAML lint configuration |
| [`.editorconfig`](../.editorconfig) | Consistent editor settings (indent, line endings) |
| [`CHANGELOG.md`](CHANGELOG.md) | Notable changes to actions and configurations |
