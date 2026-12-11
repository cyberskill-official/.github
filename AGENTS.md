# Working in `cyberskill-official/.github` (Humans and AI Agents)

Public organization-level governance Single Source of Truth (SSOT) for all [CyberSkill](https://github.com/cyberskill-official) repositories: shared composite actions, org-wide governance & reusable workflows, inherited community health & legal files, canonical org standards, starter templates, GitHub `workflow-templates/`, and the `cyberskill-org-standards` agent plugin.

## Directory Map (SSOT vs. Auto-Generated)

| Path | Role | Edit Rule |
|---|---|---|
| `actions/<name>/action.yml` | Composite GitHub Actions (`@main` rolling release) | Hand-edit; run `cli.py generate` after changing inputs/outputs/dependencies |
| `actions/<name>/README.md` | Per-action docs generated from `action.yml` | **Auto-generated** by `scripts/cli.py generate` — never hand-edit |
| `.github/workflows/` | `ci.yml`, `commit-identity.yml`, `cla-check.yml`, `sync-org-standards-plugin.yml` | Hand-edit; requires SHA-pinning & `actionlint` parity |
| `docs/` (root level) | GitHub-inherited community health & legal files (`CLA.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`) + `ACTION_DEVELOPMENT.md`, `ARCHITECTURE.md`, `README.md`, `CHANGELOG.md` | Keep inherited files directly in `docs/`; Mermaid graph in `ARCHITECTURE.md` is auto-generated |
| `docs/standards/` | Org-wide engineering, release (`CalVer`), CLA, commit-identity, AI-agent, and bootstrap standards | Public-safe only; never include internal secrets or personal handles |
| `templates/` | Starter `AGENTS.md`, `CLAUDE.md`, `CLA.md` for new repos | Keep parameterized and public-safe |
| `workflow-templates/` | GitHub-native org starter workflows (`cla`, `ci-node`, `pages`, `publish-calver`) + `.properties.json` | Must pass `yamllint` and SHA-pin all external `uses:` |
| `plugins/cyberskill-org-standards/` & `.claude-plugin/marketplace.json` | Org standards agent skill & deterministic compliance auditor (`audit-org-repo.mjs`) | Must pass `claude plugin validate --profile directory --strict` and bump `version` on edits |
| `scripts/` & `scripts/tests/` | Python CLI (`cli.py`) and pytest suite | Python 3.9+ compatible; formatted and linted with `ruff` |
| `settings.yml` | Legacy ruleset reference (active rulesets live in GitHub Org Rulesets) | Keep YAML schema valid for `validate_settings` |

## Hard Invariants & Rules

1. **Community health inheritance:** GitHub inherits `CODE_OF_CONDUCT.md`, `CONTRIBUTING.md`, `SECURITY.md`, and `CLA.md` directly from `docs/`. Never move them into subdirectories, never rename `docs/CLA.md`, and never turn `docs/CONTRIBUTING.md` into `.github`-specific instructions (those belong in `docs/ACTION_DEVELOPMENT.md`).
2. **Composite actions (`actions/*`):**
   - Pin every external `uses:` to a full 40-char commit SHA (`pin-checker` enforces this).
   - Every `run:` step must specify `shell: bash` and `set -euo pipefail`.
   - Use `UPPER_SNAKE_CASE` inputs passed via `env:` (no raw `${{ inputs.* }}` shell interpolation).
   - Any consumer of `actions/git-auth` must include an `if: always()` step unsetting `http.https://github.com/.extraheader` (`git-auth-cleanup`).
   - Avoid breaking input/output removals without coordination (`breaking-change-guard`).
3. **Generated docs parity:** Run `python3 scripts/cli.py generate` after modifying `actions/*/action.yml` or dependencies; `cli.py generate-verify` must show zero drift before merging.
4. **Plugin bundle (`plugins/cyberskill-org-standards/`):**
   - Keep `SKILL.md` frontmatter `description` `<= 1024` chars and `README.md` `>= 40` non-code words.
   - Never include inline download-and-run commands (`npx`, `npm i -g`, `curl | sh`, `git fetch`, `git clone`) or host file paths anywhere in `plugins/cyberskill-org-standards/`.
   - Bump `version` in both `plugins/cyberskill-org-standards/.claude-plugin/plugin.json` and `.claude-plugin/marketplace.json` whenever plugin contents change so `cyberskill-official/plugins` sync updates cleanly.
5. **Git & PR governance:** Never push directly to `main`. All commits must be cryptographically signed and authored by a verified `cyberskill-official` org member (`commit-identity`), and all PRs must use merge commits only (`--merge`, never `--squash` or `--rebase`) so original commit SHAs and signatures stay verifiable on `main`. Changes under `.github/` are also guarded by repository ruleset `protect-dotgithub-main` (`require_code_owner_review: true`, protecting CyberOS required workflows `gate.yml` and `review-evidence.yml`).

## Local Verification Commands

Run from repo root before opening a PR (CI matrix runs Python 3.10/3.12/3.14; on macOS hosts ensure a Python with PyYAML + pytest is first on `PATH`, e.g. `/usr/bin/python3`):

```sh
python3 scripts/cli.py generate
python3 scripts/cli.py lint-all
python3 -m pytest scripts/tests/ -v
ruff check scripts/
ruff format --check scripts/
shellcheck scripts/*.sh
yamllint -c .yamllint .
actionlint -color
node plugins/cyberskill-org-standards/skills/cyberskill-org-standards/scripts/audit-org-repo.mjs --self-test
node plugins/cyberskill-org-standards/skills/cyberskill-org-standards/scripts/audit-org-repo.mjs . --type public-lib
claude plugin validate --strict .
claude plugin validate --profile directory --strict ./plugins/cyberskill-org-standards
```

After committing on a clean tree, verify `python3 scripts/cli.py generate-verify` exits `0`.

## Canonical References

- [Organization Standards](docs/README.md#-organization-standards)
- [AI Agent Readiness Standard](docs/standards/ai-agents.md)
- [New Repository Bootstrap Standard](docs/standards/new-repo-bootstrap.md)
- [Unified Release & CalVer Standard](docs/standards/release.md)
- [Action Development Guide](docs/ACTION_DEVELOPMENT.md)
