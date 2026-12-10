# 🔏 Signed Commit

Create a GitHub-verified signed commit from working tree changes via GraphQL createCommitOnBranch

## Inputs

| Name | Description | Required | Default |
| ---- | ----------- | -------- | ------- |
| `GH_TOKEN` | GitHub token with contents write permission (GitHub App installation token or GITHUB_TOKEN) | `true` | — |
| `BRANCH` | Target branch name to create or reset and commit onto | `true` | — |
| `MESSAGE` | Commit message (headline, optionally followed by a blank line and body) | `true` | — |
| `BASE` | Base branch to branch or reset from | `false` | `main` |
| `REPO` | Target repository in owner/repo format (defaults to GITHUB_REPOSITORY) | `false` | `` |
| `ALLOW_EXEC_DOWNGRADE` | Set to 'true' to allow committing executable (100755) files as 100644 blobs | `false` | `false` |
| `WORKING_DIRECTORY` | Working directory inside the checked-out git repository | `false` | `.` |

## Outputs

| Name | Description |
| ---- | ----------- |
| `commit_sha` | Created signed commit SHA (empty when working tree has no changes) |
| `changed` | Whether working tree changes were committed ('true' or 'false') |

## Usage

```yaml
uses: cyberskill-official/.github/actions/signed-commit@main
with:
  GH_TOKEN: # required
  BRANCH: # required
  MESSAGE: # required
```
