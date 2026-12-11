# Working in `<repo-name>` (Humans and AI Agents)

`<One-line description of repository purpose, visibility (PUBLIC or PRIVATE), and primary outputs.>`

## Directory Map (SSOT vs. Generated / Read-Only)

| Path | Role | Edit Rule |
|---|---|---|
| `<src-or-skill/>` | Canonical source code | Edit here |
| `<build-or-generated/>` | Generated build outputs / docs | Regenerate via `<build-cmd>` — never hand-edit |
| `.github/workflows/` | CI, CLA (if public), Pages, and manual release workflows | Keep SHA-pinned; never add `push` triggers to `publish.yml` or `pages.yml` |

## Hard Invariants & Forbidden Edits

1. **No vendored `signed-commit.mjs`:** Always use `cyberskill-official/.github/actions/signed-commit@main` for automated GraphQL signed commits.
2. **Release & Pages contract:** Merging to `main` runs CI only — never ship releases or Pages deploys on `push`. Use manual `workflow_dispatch` on `.github/workflows/publish.yml` following Monotonic CalVer (`vYYYY.M.INT`).
3. **Public repo hygiene (if PUBLIC):** Never commit host file paths, secrets, or internal-only emails/handles. Keep `.github/workflows/cla.yml` read-only (`cla-check.yml@main`) and keep the CLA checkbox in PR templates.
4. **Git & PR rules:** Never push directly to `main`. Sign all commits (`commit-identity`), use merge commits only (`--merge`, never `--squash` or `--rebase`), and wait for 100% green CI before merging.

## Local Verification Commands

```sh
# Replace with exact test/lint/build commands for this repository
<test-cmd>
<lint-cmd>
<build-cmd>
```

## Canonical CyberSkill Standards

- [AI Agent Readiness](https://github.com/cyberskill-official/.github/blob/main/docs/standards/ai-agents.md)
- [New Repository Bootstrap](https://github.com/cyberskill-official/.github/blob/main/docs/standards/new-repo-bootstrap.md)
- [Unified Release & CalVer Standard](https://github.com/cyberskill-official/.github/blob/main/docs/standards/release.md)
- [Org-Wide CLA Workflow Standard](https://github.com/cyberskill-official/.github/blob/main/docs/standards/cla-workflow.md)
- [Commit Identity & Signed Commits](https://github.com/cyberskill-official/.github/blob/main/docs/standards/commit-identity.md)
