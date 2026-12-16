# 📊 Release Summary

Write a consolidated release pipeline summary table and fail if any upstream stage did not succeed or skip

## Inputs

| Name | Description | Required | Default |
| ---- | ----------- | -------- | ------- |
| `MODE` | Release plan mode ('prepare' or 'release') | `true` | — |
| `VERSION` | Target release version without leading 'v' | `false` | `` |
| `TAG` | Target git tag (v<version>) | `false` | `` |
| `DRY_RUN` | Whether this run executed in dry-run mode ('true' or 'false') | `false` | `false` |
| `PACKAGE_NAME` | Optional npm package name for linking in summary | `false` | `` |
| `DOCS_URL` | Fallback docs URL displayed when PAGE_URL is empty | `false` | `` |
| `PAGE_URL` | Deployed GitHub Pages URL from deploy-pages output | `false` | `` |
| `NPM_TAG` | npm dist-tag published to (e.g. latest, next, maintenance-v2026) | `false` | `` |
| `MAJOR_TAG` | Floating major tag name (e.g. v2026) | `false` | `` |
| `PLAN_RESULT` | Result of plan job | `false` | `skipped` |
| `PREPARE_RESULT` | Result of prepare job | `false` | `skipped` |
| `CI_RESULT` | Result of ci job | `false` | `skipped` |
| `PUBLISH_RESULT` | Result of publish job | `false` | `skipped` |
| `FINALIZE_RESULT` | Result of finalize job | `false` | `skipped` |
| `PAGES_RESULT` | Result of deploy-pages job | `false` | `skipped` |
| `FAIL_ON_ERROR` | Exit non-zero if any stage result is not 'success' or 'skipped' ('true' or 'false') | `false` | `true` |

## Usage

```yaml
uses: cyberskill-official/.github/actions/release-summary@main
with:
  MODE: # required
```
