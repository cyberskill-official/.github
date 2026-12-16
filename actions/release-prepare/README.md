# 🛠️ Release Prepare

Run release preparation command, create a signed release PR, optionally auto-merge, and dispatch the release workflow

## Inputs

| Name | Description | Required | Default |
| ---- | ----------- | -------- | ------- |
| `TARGET_VER` | Target release version without leading 'v' | `true` | — |
| `TARGET_TAG` | Target git tag (v<version>) | `true` | — |
| `PREPARE_COMMAND` | Shell command to bump versions and sync release artifacts (receives TARGET_VER and TARGET_TAG) | `true` | — |
| `GH_TOKEN` | Fallback GitHub token when App credentials are unavailable | `true` | — |
| `APP_ID` | Optional GitHub App client ID for auto-merge and workflow dispatch | `false` | `` |
| `APP_PRIVATE_KEY` | Optional GitHub App private key for auto-merge and workflow dispatch | `false` | `` |
| `DRY_RUN` | Set to 'true' to run PREPARE_COMMAND and print git status without creating commits or PRs | `false` | `false` |
| `SKIP_PAGES` | Value forwarded to workflow_dispatch skip_pages input on Run #2 | `false` | `false` |
| `PROMOTE_LATEST` | Value forwarded to workflow_dispatch promote_latest input when PASS_PROMOTE_LATEST is 'true' | `false` | `false` |
| `PASS_PROMOTE_LATEST` | Set to 'true' to pass -f promote_latest on Run #2 dispatch | `false` | `false` |
| `ALLOW_EXEC_DOWNGRADE` | Forwarded to actions/signed-commit ALLOW_EXEC_DOWNGRADE input | `false` | `false` |
| `BASE_BRANCH` | Target base branch for the release preparation PR | `false` | `main` |
| `WORKFLOW_FILE` | Workflow filename to dispatch after merging the preparation PR | `false` | `publish.yml` |
| `MERGE_POLL_ATTEMPTS` | Maximum attempts polling PR mergeStateStatus before attempting merge | `false` | `60` |
| `MERGE_POLL_INTERVAL` | Seconds to wait between mergeStateStatus poll attempts | `false` | `10` |

## Outputs

| Name | Description |
| ---- | ----------- |
| `pr_url` | URL of the created or reused release preparation PR (empty on dry-run) |
| `merged` | Whether the release preparation PR merged cleanly ('true' or 'false') |
| `dispatched` | Whether the release workflow was dispatched on BASE_BRANCH ('true' or 'false') |
| `commit_sha` | Signed commit SHA created on the release preparation branch (empty if unchanged or dry-run) |

## Usage

```yaml
uses: cyberskill-official/.github/actions/release-prepare@main
with:
  TARGET_VER: # required
  TARGET_TAG: # required
  PREPARE_COMMAND: # required
  GH_TOKEN: # required
```
