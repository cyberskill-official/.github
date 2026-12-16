# Architecture

Overview of the CyberSkill `.github` organization repository — design decisions, directory layout, and integration patterns.

## Directory Layout

```
.github/                    # GitHub-specific files (workflows, templates)
  workflows/
    ci.yml                  # CI pipeline validating this repo itself
    cla-check.yml           # Reusable read-only CLA check (workflow_call)
    commit-identity.yml     # Org-enforced commit author/signature check
  ISSUE_TEMPLATE/           # Bug report + feature request forms
  PULL_REQUEST_TEMPLATE.md  # Org default PR template (includes CLA checkbox)
actions/                    # Reusable composite actions (the main product)
  git-auth/                 # Shared git identity + token auth setup
  env-deps/                 # Node.js + pnpm + .env setup
  build/                    # Build + optional artifact upload
  lint/                     # YAML lint + pnpm lint
  lint-yaml/                # Standalone yamllint
  test/                     # Test runner + coverage thresholds
  security-audit/           # pnpm audit with JSON reporting
  deploy/                   # SSH deploy with health check + rollback
  create-pr/                # Idempotent PR creation via gh CLI
  merge/                    # Branch merge with strategy selection
  rebase/                   # Branch rebase with dry-run support
  match-branch/             # Branch name matching utility
  trigger-events/           # Concurrent repository_dispatch firing
  signed-commit/            # GraphQL createCommitOnBranch verified signed commits
scripts/                    # Python/bash utilities for CI
  cli.py                    # Unified CLI (lint-all, generate, deploy, release)
  validate-branch.sh        # Shared branch name validation (sourced by actions)
  requirements.txt          # Hash-pinned Python dependencies
  lib/                      # CLI handler modules
    deploy.py               # Deployment logic (validation, rollback, health check)
    generators.py           # Mermaid graph + action docs generation
    helpers.sh              # Shared bash functions (trim, split_csv, retry)
    linters.py              # Static validation checks
    release.py              # Release workflow (changelog, tag, push)
  tests/                    # pytest tests for CLI
docs/                       # Community health, legal files & org standards
  CLA.md                    # CyberSkill Individual CLA v1.0
  CODE_OF_CONDUCT.md        # Contributor Covenant v2.1
  CONTRIBUTING.md           # Org-wide default contributing guide
  SECURITY.md               # Vulnerability reporting & disclosure policy
  ACTION_DEVELOPMENT.md     # Action authoring, testing, and rolling release guide
  ARCHITECTURE.md           # This document
  README.md                 # Repository index
  CHANGELOG.md              # Action & repo changelog
  standards/                # Canonical org-wide workflow, release & agent standards
    release.md              # Unified Release & CalVer Versioning Standard
    cla-workflow.md         # Org-Wide CLA Workflow Standard
    commit-identity.md      # Commit Identity & Signed Commits Standard
    ai-agents.md            # AI Agent Readiness Standard (AGENTS.md + CLAUDE.md)
    new-repo-bootstrap.md   # New Repository Bootstrap & Decision Matrix
.claude-plugin/
  marketplace.json          # Standalone marketplace manifest for cyberskill-org-standards
plugins/
  cyberskill-org-standards/ # Org-wide agent skill + deterministic audit-org-repo.mjs
templates/                  # Starter AGENTS.md, CLAUDE.md, CLA.md templates
workflow-templates/         # GitHub-native workflow starters (cla, ci-node, pages, publish-calver)
AGENTS.md                   # AI-agent instructions (SSOT for this repo)
CLAUDE.md                   # Imports @AGENTS.md for Claude Code
LICENSE                     # MIT License
settings.yml                # Legacy ruleset reference (active rulesets in Org UI)
renovate.json               # Automated dependency updates
CODEOWNERS                  # Review assignment rules
```

## Design Principles

### Two-Layer Automation Model (Composite Actions + Org Governance / Reusable Workflows)

Shared CI building blocks under `actions/` are **composite actions** (`using: "composite"`), allowing consuming repositories to compose steps freely inside their own jobs without imposing a rigid job boundary. Alongside them, `.github/workflows/` hosts organization-level governance and reusable job-boundary workflows where GitHub requires workflow semantics: [`commit-identity.yml`](../.github/workflows/commit-identity.yml) (org ruleset check) and [`cla-check.yml`](../.github/workflows/cla-check.yml) (read-only `workflow_call` check for public repositories).

### Rolling Release on `@main`

Actions are consumed via `@main` — no versioned tags for actions. This means:
- Changes to `main` propagate immediately to all org repos
- Breaking changes require coordination (see [ACTION_DEVELOPMENT.md — Rolling Release Model & Breaking Changes](ACTION_DEVELOPMENT.md#4-rolling-release-model--breaking-changes))
- The `breaking-change-guard` CI job detects removed/added required inputs automatically

### SHA Pinning for External Dependencies

All external `uses:` references are pinned to full 40-character commit SHAs (not floating tags). The `pin-checker` CI job enforces this. Internal references to `cyberskill-official/.github/` use `@main` since SHA-pinning the same repo is impractical.


### Shared Git Auth via `git-auth` Action

The `merge` and `rebase` actions share identical git identity/auth logic extracted into `actions/git-auth`. This composite action sets up `github-actions[bot]` identity and configures `http.extraheader`-based token auth (neutralizing checkout-injected credentials across `actions/checkout` v4–v7). Callers add their own `if: always()` cleanup step to unset `http.https://github.com/.extraheader` and restore the remote URL after use.

## CI Pipeline

The CI workflow (`ci.yml`) runs multiple independent jobs on PRs to `main` (excluding paths matched by its `paths-ignore` filters, with `workflow_dispatch` for manual reruns):

```mermaid
graph LR
    A["static-checks<br/>(YAML lint, CODEOWNERS, README sync,<br/>settings, CHANGELOG)"] --> Z[All Pass]
    B[validate-actions] --> Z
    C[pin-checker] --> Z
    D[secret-scan] --> Z
    F[breaking-change-guard] --> Z
    G[dependency-review] --> Z
    H[git-auth-cleanup] --> Z
    I[python-tests] --> Z
    J[scorecard] --> Z
```

The main validation jobs have no `needs:` dependencies — maximum parallelism. Each job checks out independently for isolation. The `ci-summary` job (not shown) depends on all other jobs via `needs:` and runs `if: always()` to post a consolidated status table comment on PRs.

## Integration Pattern for Consumers

A typical consumer workflow:

```yaml
jobs:
  ci:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@<sha>
      - uses: cyberskill-official/.github/actions/env-deps@main
      - uses: cyberskill-official/.github/actions/security-audit@main
      - uses: cyberskill-official/.github/actions/lint@main
      - uses: cyberskill-official/.github/actions/test@main
      - uses: cyberskill-official/.github/actions/build@main
```

The `env-deps` action must always run first (sets up Node.js, pnpm, dependencies). Other actions can run in any order after that.

### Multi-Package-Manager Support

The `env-deps` action auto-detects the project's package manager (pnpm, npm, yarn) from lockfiles and exports `PM_RUN` and `PM_INSTALL` environment variables. The `build`, `lint`, and `test` actions use `${{ env.PM_RUN }} --if-present <script>` — they work with any supported package manager without modification.

- `env-deps` must run first in any workflow using these actions (it sets the env vars)
- Default is `pnpm` when no lockfile is detected (most CyberSkill repos use pnpm)
- The `deploy` action supports configurable `BUILD_COMMAND`/`RELOAD_COMMAND` because it runs on remote servers where the package manager is environment-specific

## Dependency Map

<!-- START MERMAID -->
```mermaid
graph TD
    subgraph Actions
        build["build"]
        createpr["create-pr"]
        deploy["deploy"]
        envdeps["env-deps"]
        gitauth["git-auth"]
        lintyaml["lint-yaml"]
        lint["lint"]
        matchbranch["match-branch"]
        merge["merge"]
        notifyplugins["notify-plugins"]
        rebase["rebase"]
        releasefloatingtag["release-floating-tag"]
        releasenpmpublish["release-npm-publish"]
        releaseplan["release-plan"]
        releaseprepare["release-prepare"]
        releasesummary["release-summary"]
        releasetagandassets["release-tag-and-assets"]
        securityaudit["security-audit"]
        signedcommit["signed-commit"]
        test["test"]
        triggerevents["trigger-events"]
    end
    subgraph Scripts
        __init__py["__init__.py"]
        cisummaryjs["ci-summary.js"]
        clipy["cli.py"]
        releasesemvermjs["release-semver.mjs"]
        requirementstxt["requirements.txt"]
        validatebranchsh["validate-branch.sh"]
    end
    subgraph Config
        settingsyml["settings.yml"]
        renovatejson["renovate.json"]
        yamllint[".yamllint"]
        editorconfig[".editorconfig"]
        CODEOWNERS["CODEOWNERS"]
    end
    subgraph CI
        ci["ci.yml"]
    end
    %% Auto-detected dependencies
    ci --> lintyaml
    ci --> lint
    ci --> cisummaryjs
    ci --> clipy
    ci --> requirementstxt
    createpr --> validatebranchsh
    deploy --> clipy
    lint --> lintyaml
    merge --> gitauth
    merge --> validatebranchsh
    rebase --> gitauth
    rebase --> validatebranchsh
    releasenpmpublish --> releasesemvermjs
    releaseplan --> releasesemvermjs
    releaseplan --> validatebranchsh
    releaseprepare --> signedcommit
    releaseprepare --> validatebranchsh
    signedcommit --> validatebranchsh
```
<!-- END MERMAID -->

## Shared Patterns

| Pattern | Used By | Location |
|---------|---------|----------|
| Git auth + cleanup | `merge`, `rebase` | `actions/git-auth` + `if: always()` cleanup step |
| `upload-artifact` with SHA pin | `build`, `test`, `security-audit` | Same SHA: `@cf430e030ddbb5...` (`v7.0.2`) |
| `set -euo pipefail` | All actions with `run:` blocks | Convention (see [ACTION_DEVELOPMENT.md](ACTION_DEVELOPMENT.md#2-composite-action-standards)) |
