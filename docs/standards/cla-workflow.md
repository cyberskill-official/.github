# Org-Wide CLA Workflow Standard (Public Repositories)

Public CyberSkill (`cyberskill-official`) repositories use a centralized, read-only Contributor License Agreement (CLA) check instead of per-repo `contributor-assistant` or `pull_request_target` workflows.

---

## 1. Canonical Files

- **Canonical CLA Document:** [`docs/CLA.md`](../CLA.md) (`https://github.com/cyberskill-official/.github/blob/main/docs/CLA.md`)
- **Reusable Check Workflow:** `cyberskill-official/.github/.github/workflows/cla-check.yml@main` (`permissions: contents: read, pull-requests: read`)

---

## 2. Why Read-Only `pull_request` (Not `pull_request_target`)?

- GitHub disables `pull_request_target` by default on public repositories (triggering `startup_failure`).
- Running `cla-check.yml` on standard `pull_request` with strictly `contents: read` and `pull-requests: read` avoids exposing repository tokens or write secrets to external fork contexts.

---

## 3. How the CLA Check Passes

The reusable workflow [`cla-check.yml`](../../.github/workflows/cla-check.yml) evaluates pull requests on `opened`, `edited`, `reopened`, and `synchronize` in this order:

1. **Public Org Members (`OWNER` / `MEMBER`):** Pull requests whose `author_association` is `OWNER` or `MEMBER` pass automatically.
2. **Same-Repository Non-Fork Branches:** Pull requests where `head.repo.full_name == repository` and `head.repo.fork == false` pass automatically (this handles CyberSkill org members whose org membership is private, which GitHub masks as `author_association=CONTRIBUTOR` in webhook payloads).
3. **Allowlisted Bots & Accounts:** Authors listed in `allowed-bots` (default: `cyberskill-plugins-sync[bot] dependabot[bot] github-actions[bot] renovate[bot]`) or the optional `allowlist` input pass automatically so automated release and sync PRs are never blocked.
4. **External Fork Contributors:** Agree by checking the CLA box in the pull request description (seeded in [`.github/PULL_REQUEST_TEMPLATE.md`](../../.github/PULL_REQUEST_TEMPLATE.md) or the repository's local PR template):

```markdown
- [x] I have read the [CyberSkill CLA](https://github.com/cyberskill-official/.github/blob/main/docs/CLA.md) and agree to its terms
```

Because the caller listens on `edited`, checking the box in an existing PR description re-runs and passes the check automatically. External fork PRs fail closed if `head.repo` is missing or `fork == true` without a checked box.

---

## 4. Standard Caller Workflow (`.github/workflows/cla.yml`)

Add `.github/workflows/cla.yml` to any public CyberSkill repository:

```yaml
name: cla

# CyberSkill org-wide read-only CLA check (reusable workflow; no pull_request_target).
on:
  pull_request:
    types: [opened, edited, reopened, synchronize]

permissions:
  contents: read
  pull-requests: read

jobs:
  cla:
    uses: cyberskill-official/.github/.github/workflows/cla-check.yml@main
```

### Optional `workflow_call` Inputs

| Input | Default | Purpose |
|---|---|---|
| `cla-url` | `https://github.com/cyberskill-official/.github/blob/main/docs/CLA.md` | Override CLA URL shown in check summaries |
| `allowed-bots` | `cyberskill-plugins-sync[bot] dependabot[bot] github-actions[bot] renovate[bot]` | Space-separated bot logins exempt from CLA |
| `allowlist` | `""` | Optional space-separated contributor logins exempt from CLA |
