# New Repository Bootstrap Standard

Standard checklist and decision matrix for creating or onboarding a new `cyberskill-official` repository so GitHub rulesets, CI, release automation, legal compliance, and AI-agent configuration work out of the box.

---

## 1. Choose a Repository Profile

| Profile | Typical Examples | Visibility | CLA (`cla.yml` + `CLA.md`) | Versioning & Release Pipeline |
|---|---|---|---|---|
| **`public-oss`** | Public npm package, CLI, MCP, GitHub Action, or public Claude plugin (`dsaf`, `umlimator`) | **PUBLIC** | **Required** (`cla.yml` + PR checkbox + `CLA.md`) | Monotonic CalVer (`vYYYY.M.INT`) via manual `publish.yml` + optional `pages.yml` + optional `plugins` dispatch |
| **`public-lib`** | Public library, tooling, or documentation repo without npm/plugin distribution (`.github`) | **PUBLIC** | **Required** (`cla.yml` + PR checkbox + `CLA.md`) | Monotonic CalVer (`vYYYY.M.INT`) on tagged releases (exception: `.github` actions consume `@main`) |
| **`private-app`** | Internal web apps, APIs, portals, or services (`library`, `portal`, `ssl`, `landing`) | **PRIVATE** | Not required (internal org members only) | Monotonic CalVer (`vYYYY.M.INT`) for new projects; CI + deploy workflows using `.github/actions/*@main` |
| **`plugin-hub`** | `cyberskill-official/plugins` only (unique org marketplace mirror) | **PRIVATE** | Not required (internal distribution mirror) | Automated `sync.yml` using `actions/signed-commit@main` + `verify-marketplace.mjs` |

> **Org Inheritance (`cyberskill-official/.github`):** Because `cyberskill-official/.github` is **PUBLIC**, GitHub automatically supplies default `CODE_OF_CONDUCT.md`, `CONTRIBUTING.md`, `SECURITY.md`, `ISSUE_TEMPLATE/`, and `PULL_REQUEST_TEMPLATE.md` (with the CLA checkbox) to any repository that does not override them locally.

---

## 2. Required Files & Starter Templates

Copy and customize from `cyberskill-official/.github`:

1. **All repositories:**
   - `AGENTS.md` from [`templates/AGENTS.md`](../../templates/AGENTS.md)
   - `CLAUDE.md` from [`templates/CLAUDE.md`](../../templates/CLAUDE.md) (`@AGENTS.md`)
2. **Public repositories (`public-oss`, `public-lib`):**
   - `LICENSE` (MIT unless approved otherwise by org maintainers)
   - `CLA.md` from [`templates/CLA.md`](../../templates/CLA.md) (optional local summary linking to canonical `docs/CLA.md`)
   - If defining a local `.github/PULL_REQUEST_TEMPLATE.md`, include the standard CLA checkbox:
     ```markdown
     - [ ] I have read the [CyberSkill CLA](https://github.com/cyberskill-official/.github/blob/main/docs/CLA.md) and agree to its terms (external contributors; CyberSkill org members and allowlisted bots pass automatically)
     ```
3. **Repositories shipping a Claude / multi-agent plugin (`public-oss`):**
   - Expose `.claude-plugin/marketplace.json` at root and `plugins/<slug>/` per `cyberskill-official/plugins` `docs/authoring-and-onboarding.md`.
   - Never duplicate `signed-commit.mjs` locally — always use `cyberskill-official/.github/actions/signed-commit@main`.

---

## 3. GitHub Actions Workflows (`workflow-templates/`)

GitHub's **Actions → New workflow** tab surfaces starter templates from [`workflow-templates/`](../../workflow-templates):

| Template | When to Add | Key Contract |
|---|---|---|
| `workflow-templates/cla.yml` | Every `public-oss` and `public-lib` repo | Calls `cyberskill-official/.github/.github/workflows/cla-check.yml@main` (`contents: read`, `pull-requests: read`; never `pull_request_target`) |
| `workflow-templates/ci-node.yml` | Node.js/pnpm repos (`public-oss`, `private-app`) | Runs on `push`/`pull_request` + `workflow_call` using `.github/actions/{env-deps,security-audit,lint,test,build}@main` |
| `workflow-templates/pages.yml` | Any repo publishing docs to GitHub Pages | Triggers **only** on `workflow_call` + `workflow_dispatch` (zero `on.push`) |
| `workflow-templates/publish-calver.yml` | Any repo releasing npm packages, tags, or plugins | Manual `workflow_dispatch`-only (`publish.yml`), uses `actions/signed-commit@main` in `prepare`, gates on `ci.yml`, publishes via OIDC (`environment: npm-release`) |

---

## 4. Org Rulesets & Secrets Checklist

1. **Default branch protection:** Org rulesets (`org-commit-identity`, `org-require-signed-commits`, `baseline-default-branch`) automatically require PRs and signed org-member commits (`commit-identity.yml` + `ALLOWED_BOTS`).
2. **Tag protection:** `lock-tags` prevents tag deletion/overwrites.
3. **Secrets & Environments (if releasing via `publish.yml`):**
   - Grant the new repo access to `PLUGINS_SYNC_APP_ID` / `PLUGINS_SYNC_APP_PRIVATE_KEY` (and install the `CyberSkill Plugins Sync` GitHub App if using 1-click auto-merge + `plugins` dispatch).
   - Create GitHub environment `npm-release` (with required reviewers) and configure npmjs.com OIDC Trusted Publisher bound to workflow filename `publish.yml`.
   - Create GitHub environment `github-pages` on `main` if deploying Pages.

---

## 5. Self-Audit Before Opening First PR

Run the deterministic org compliance auditor bundled with [`plugins/cyberskill-org-standards`](../../plugins/cyberskill-org-standards):

- From `cyberskill-official/.github` or `cyberskill-official/plugins`:
  ```sh
  node plugins/cyberskill-org-standards/skills/cyberskill-org-standards/scripts/audit-org-repo.mjs <target-repo-dir> --type <public-oss|public-lib|private-app|plugin-hub|auto>
  ```
- From a workspace using mirrored `.agents/skills/` (from `cyberskill-official/plugins`):
  ```sh
  node .agents/skills/cyberskill-org-standards/scripts/audit-org-repo.mjs <target-repo-dir> --type auto
  ```

Pass `--json` for structured JSON output or `--self-test` to verify the auditor's built-in checks. Ensure all checks exit `0` before pushing your branch and opening a PR.
