# Action Development Guide (`cyberskill-official/.github`)

Guide for developing, testing, and maintaining shared composite actions, scripts, and organization workflows inside **`cyberskill-official/.github`**.

> Looking to contribute to another CyberSkill repository? See the org-wide [Contributing Guide](CONTRIBUTING.md).

---

## 1. Forking, Cloning & Branching

1. Fork or clone [`cyberskill-official/.github`](https://github.com/cyberskill-official/.github/):

```sh
git clone git@github.com:cyberskill-official/.github.git
cd .github
```

2. Create a topic branch from `main`:

```sh
git switch main
git pull
git switch --create feat/my-action-change
```

3. Ensure your commits are signed and authored by your verified CyberSkill org account (see [Commit Identity & Signed Commits Standard](standards/commit-identity.md)), then open a pull request following the [PR template](../.github/PULL_REQUEST_TEMPLATE.md).

---

## 2. Composite Action Standards

When adding or modifying shared actions under `actions/<name>/`:

### Required Elements
- **SHA pinning:** All external `uses:` must be pinned to full 40-character commit SHAs (e.g., `@de0fac2e...`), never floating tags (enforced by `pin-checker` in CI). Internal references to `cyberskill-official/.github/` use `@main`.
- **Shell specification:** Every `run:` step must include `shell: bash`.
- **Input validation:** Validate all user-provided inputs strictly and pass untrusted inputs through `env:` rather than direct `${{ inputs.* }}` shell interpolation.
- **Error handling:** Start scripts with `set -euo pipefail`.

### Security Hardening
When creating or updating GitHub Actions workflows, always declare explicit job-level `permissions` blocks (never rely on broad default `GITHUB_TOKEN` permissions):
- **`contents: read`:** Minimum requirement for checking out code.
- **`actions: write`:** Required only if uploading artifacts (e.g., test coverage, build outputs).
- **Git auth cleanup:** Any action consuming `actions/git-auth` must include an `if: always()` step unsetting `http.https://github.com/.extraheader` (enforced by `git-auth-cleanup`).

### Naming Convention
- **Action name:** Emoji prefix + descriptive name (e.g., `🛠️ Build`, `🚀 Deploy`).
- **Input names:** `UPPER_SNAKE_CASE` (e.g., `BUILD_ARTIFACT_NAME`).
- **File structure:** `actions/<name>/action.yml` + generated `actions/<name>/README.md`.

---

## 3. Pre-Commit Hooks & Local Validation

Install [pre-commit](https://pre-commit.com/) to catch lint and formatting issues before pushing:

```sh
pip install pre-commit
pre-commit install
pre-commit run --all-files
```

Run the full validation suite locally before opening a PR:

```sh
# Lint all YAML files
yamllint -c .yamllint .

# Validate workflow and action schemas (requires Go)
go install github.com/rhysd/actionlint/cmd/actionlint@v1.7.12
actionlint -color

# Run unified Python CLI linters, doc generators, and tests
pip install -r scripts/requirements.txt
python3 scripts/cli.py generate
python3 scripts/cli.py lint-all
python3 scripts/cli.py self-test
python3 -m pytest scripts/tests/ -v
```

### Documentation Sync
- Run `python3 scripts/cli.py generate` whenever changing `actions/*/action.yml` or dependencies so `actions/*/README.md` and `docs/ARCHITECTURE.md` stay synchronized.
- Update [`docs/README.md`](README.md) if you add, remove, or rename actions, workflows, or standards.

---

## 4. Rolling Release Model & Breaking Changes

### How Actions Are Consumed
All composite actions in `.github` use a **main-branch rolling release** model:

```yaml
uses: cyberskill-official/.github/actions/<action-name>@main
```

Changes merged to `main` become **immediately available** to all consuming repositories.

### Breaking Changes Policy
The `breaking-change-guard` CI job automatically blocks PRs that remove required inputs, add required inputs without a `default`, or remove action outputs:

1. Avoid breaking changes by adding backward-compatible input defaults wherever possible.
2. When a breaking change is unavoidable, announce it clearly in the PR description, apply the `breaking-change-approved` label, and coordinate updates across consuming repositories.

> **Note on Product Repository Versioning:** Product, npm, CLI, and plugin repositories follow **Monotonic CalVer (`vYYYY.M.INT`)** rather than `@main` rolling consumption. See the [CyberSkill Unified Release Standard](standards/release.md).
