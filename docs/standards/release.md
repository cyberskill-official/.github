# CyberSkill Unified Release Standard

Organization-wide release and versioning contract for CyberSkill (`cyberskill-official`) repositories — covering npm packages (OIDC Trusted Publishing), GitHub Releases, GitHub Pages (`*.cyberskill.world`), and optional plugin distribution hooks.

---

## 1. Core Principles

1. **Merging to `main` NEVER ships a release.**
   - Pull requests and pushes to `main` run CI (`ci.yml`) only.
   - Neither `.github/workflows/publish.yml` nor `.github/workflows/pages.yml` triggers on `push` to `main` or `push` of `v*.*.*` tags.
2. **One manual workflow owns the entire release (`publish.yml`).**
   - Displayed in GitHub Actions as **`Release (npm, Tag, Pages & Plugins)`** (`on: workflow_dispatch`).
   - **Why the filename stays `.github/workflows/publish.yml`:** npm OIDC Trusted Publishing locks each package's trusted publisher configuration to the exact workflow filename (`publish.yml`). Customize the display `name:`, never rename the file unless updating npmjs.com Trusted Publisher settings at the same time.
3. **One-click Prepare + Release with clean SHA provenance:**
   - CyberSkill enforces `org-require-signed-commits` (`required_signatures`) and `org-commit-identity` (PR required, no direct push to `main`), and npm OIDC SLSA provenance binds tightly to the `GITHUB_SHA` that starts the run.
   - Running `publish.yml` handles both cases automatically via `mode`:
     - **Run #1 (`mode=prepare`):** If `version` is passed or `package.json`'s current version is already tagged, `publish.yml` delegates to [`release-prepare.yml`](../../.github/workflows/release-prepare.yml) (`actions/release-prepare`), runs `bump-version --release-notes`, creates a **GitHub-verified signed commit** via GraphQL `createCommitOnBranch`, opens `chore(release): v<ver>`, waits for `commit-identity`, merges into `main` (merge commit), and dispatches **Run #2** on the new `main` `HEAD`.
     - **Run #2 (`mode=release`):** Runs fail-fast preflight via [`release-plan.yml`](../../.github/workflows/release-plan.yml), full CI (`ci.yml`) on the exact release commit, manual gate (`environment: npm-release`), OIDC `npm publish` via [`actions/release-npm-publish`](../../actions/release-npm-publish) directly inside the caller's `publish:` job (preserving npm OIDC `job_workflow_ref` while supporting `--provenance` auto-detection, tarball guards, and `promote_latest`), and [`release-finalize.yml`](../../.github/workflows/release-finalize.yml) (`tag-and-release` with optional `.plugin` / `-plugin.zip` / `SHA256SUMS.txt` assets, floating major tag `v2026`, and optional plugin hub dispatch), alongside GitHub Pages ([`deploy-pages.yml`](../../.github/workflows/deploy-pages.yml)) and [`actions/release-summary`](../../actions/release-summary).

```mermaid
flowchart LR
  Start["Manual Run: Release (publish.yml)"] --> Plan{"plan: untagged version on main?"}
  Plan -- "No (or version input set)" --> Prepare["Run #1: prepare (bump-version + sync plugin + RELEASE_NOTES.md)"]
  Prepare --> SignedPR["GraphQL createCommitOnBranch -> PR -> merge to main"]
  SignedPR --> Redispatch["Auto-dispatch publish.yml on new main SHA"]
  Redispatch --> Plan
  Plan -- "Yes (mode=release)" --> CI["ci (full ci.yml on release SHA)"]
  CI --> Publish["publish (npm-release approval -> npm OIDC provenance)"]
  Publish --> TagRel["tag-and-release (vX.Y.Z tag + Release + .plugin/.zip + SHA256SUMS.txt)"]
  TagRel --> FloatTag["update-floating-tag (v2026)"]
  TagRel --> Pages["deploy-pages (workflow_call pages.yml)"]
  TagRel --> Plugins["notify-plugins (optional repository_dispatch)"]
  FloatTag --> Summary["summary ($GITHUB_STEP_SUMMARY)"]
  Pages --> Summary
  Plugins --> Summary
```

---

## 2. GitHub Pages Contract (`.github/workflows/pages.yml`)

- Remove `on.push` completely so docs edits on `main` never trigger unscheduled deploys.
- Expose only:
  - `workflow_call` (with `outputs.page_url`) so `publish.yml` deploys docs automatically during a release.
  - `workflow_dispatch` so maintainers can still publish an urgent docs-only hotfix without bumping package versions.
- Standard docs builds delegate to [`deploy-pages.yml`](../../.github/workflows/deploy-pages.yml) as a thin wrapper (see [`workflow-templates/pages.yml`](../../workflow-templates/pages.yml)).
- `publish.yml` exposes `skip_pages: true` if a release does not need a Pages rebuild.

---

## 3. Org-Wide Versioning Standard (`YYYY.M.INT` Monotonic CalVer)

**Monotonic CalVer (`YYYY.M.INT`, Git tag `vYYYY.M.INT`, optional floating `vYYYY`)** is CyberSkill's canonical versioning standard for **all new repositories** and the **target standard for existing repositories migrating over time**.

- `YYYY`: Four-digit release year (e.g., `2026`).
- `M`: Release month `1..12` **without a leading zero** (required by npm SemVer parser compatibility).
- `INT`: Strictly monotonic positive integer (`1`, `2`, `3`, …) that **never resets** when the month or year changes (e.g., `2026.12.3` → `2027.1.4`).
- **Floating major tag (`vYYYY`):** Optional convenience tag (e.g., `v2026`) updated alongside GA releases for GitHub Action consumers (`uses: cyberskill-official/<repo>@v2026`).

### Transition & Exceptions

1. **Legacy SemVer repositories:** Existing repositories still on SemVer (`vX.Y.Z`, such as `gam` and `cyberos`) remain supported during their migration to Monotonic CalVer.
2. **`.github` composite actions:** Shared composite actions in `cyberskill-official/.github` follow a rolling `@main` consumption model rather than versioned tags for callers (see [Action Development Guide](../ACTION_DEVELOPMENT.md)).

### Version Pinning Contract

Before tagging or publishing, the repository's `bump-version` script (with `--check` and `--release-notes`) must synchronize and verify **all** version locations present in the repository:

| Location | Requirement |
|---|---|
| Root `package.json` | Canonical `"version"` (e.g., `"2026.12.5"`) |
| Workspace / sub-packages | `packages/*/package.json`, `build.gradle.kts`, extension manifests (if present) |
| `action.yml` / root docs | `README.md`, `docs/`, example report headers |
| `plugins/<slug>/.claude-plugin/plugin.json` | `"version"` matches root `package.json` and `"homepage"` matches docs URL |
| `.claude-plugin/marketplace.json` | `plugins[0].version` matches root `package.json` |
| `RELEASE_NOTES.md` | Contains `## v<version>` section (`plan` fails fast if missing) |

---

## 4. Org Rulesets, Signed Bot Commits & Required Environments

### A. Org Rulesets Compatibility
- **`org-require-signed-commits` (`required_signatures`):** Bots must never use plain `git commit` + `git push`. Automated release preparation (`publish.yml` `mode=prepare`) uses [`cyberskill-official/.github/actions/signed-commit@main`](../../actions/signed-commit), which invokes GitHub GraphQL `createCommitOnBranch` so GitHub signs every automated commit (`verified: true`).
  - *Executable files (`100755`):* GraphQL `createCommitOnBranch` writes `100644` blobs and strips `+x`. `actions/signed-commit` rejects `100755` files by default unless `ALLOW_EXEC_DOWNGRADE: "true"` is passed (safe for scripts invoked via `python3`/`node` like `cli.py`, unsafe for `bin/*` entrypoints).
- **`org-commit-identity` (`pull_request` + `commit-identity`):** Automated changes always land on `main` via PR (e.g., `chore(release): v<ver>`) after the [`commit-identity`](commit-identity.md) check passes. Any release automation bot account must be listed in `ALLOWED_BOTS` in [`.github/workflows/commit-identity.yml`](../../.github/workflows/commit-identity.yml).
- **`protect-long-lived-branches` (branch naming):** Org ruleset `protect-long-lived-branches` guards `refs/heads/release/**` against deletion, which blocks `gh pr merge --delete-branch` and repository auto-delete. Temporary automated release PR branches must use `chore/release-<tag>` (never `release/<tag>`).
- **`lock-tags` (tag deletion/update protection):** Moving a floating `vYYYY` major tag requires `secrets.FLOATING_TAG_TOKEN` (OrganizationAdmin bypass) or a manual update by an Organization Admin; `update-floating-tag` warns cleanly on `GH013` instead of failing the release.

### B. Required Environments
- **`npm-release`:** Configured in the npmjs.com OIDC Trusted Publisher for `@cyberskill/<pkg>` bound to workflow `publish.yml`. On public repositories (or GitHub Enterprise), add required reviewers designated by organization maintainers; on private repositories under GitHub Team plan, configure a `main` deployment branch policy (`required_reviewers` is only available on public repos) and omit `--provenance` on `npm publish`.
- **`release-tags`:** Configured with a `main` deployment branch policy to hold `secrets.FLOATING_TAG_TOKEN` for updating floating `vYYYY` tags.
- **`github-pages`:** Configured on `main` for GitHub Pages deployment.

### C. Optional Plugin Hub Dispatch (`notify-plugins`)
Repositories that ship Claude or multi-agent plugins can append an optional `notify-plugins` `repository_dispatch` (`sync-plugin`) job after `tag-and-release` succeeds, with a graceful soft-skip when sync credentials are absent.

For internal CyberSkill maintainers configuring the private `cyberskill-official/plugins` hub, GitHub App permissions, or org secret access lists, refer to `cyberskill-official/plugins` `docs/hub-sync-ops.md` (internal repository).

---

## 5. PR Governance & CLA (Public Repositories)

All public CyberSkill repositories enforce two org-wide pull request governance checks:

- **Commit Identity & Signatures (`commit-identity`):** Required org check ensuring PR commits are signed and authored by verified CyberSkill members or allowlisted bots. See [Commit Identity & Signed Commits Standard](commit-identity.md).
- **Contributor License Agreement (`cla`):** Read-only reusable check (`cyberskill-official/.github/.github/workflows/cla-check.yml@main`) verifying external contributor agreement to the [CyberSkill CLA v1.0](../CLA.md). See [Org-Wide CLA Workflow Standard](cla-workflow.md).

---

## 6. Troubleshooting & Rollback

- **Re-running an interrupted release:** `publish` skips `npm publish` cleanly if `@cyberskill/<pkg>@<version>` is already on npm, and `tag-and-release` uses `gh release upload --clobber` if the release already exists.
- **Bad npm package after publish:** Do **not** delete or reuse tags (`lock-tags`). Immediately ship a forward fix (`bump-version --next` → `Release`), or run `npm deprecate @cyberskill/<pkg>@<bad> "Use v<good>"`.
- **Dry-run validation:** Run **`Release (npm, Tag, Pages & Plugins)`** with `dry_run: true` to test `plan` + `prepare` (without creating PRs) or `plan` + `ci` (without publishing npm, tagging, or deploying Pages).
