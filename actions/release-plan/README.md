# 📋 Release Plan

Determine prepare vs. release mode, validate version format, check tag state, and run optional preflight checks

## Inputs

| Name | Description | Required | Default |
| ---- | ----------- | -------- | ------- |
| `GH_TOKEN` | GitHub token used for transient authenticated git ls-remote tag inspection | `true` | — |
| `INPUT_VERSION` | Optional requested version (CalVer or SemVer, with or without leading 'v') | `false` | `` |
| `PACKAGE_JSON` | Path to the package.json holding the current version | `false` | `package.json` |
| `VERSION_SCHEME` | Version validation scheme ('calver' or 'semver') | `false` | `calver` |
| `PROMOTE_LATEST` | Set to 'true' to allow entering release mode even if the current tag already exists | `false` | `false` |
| `CHECK_RELEASE_NOTES` | Set to 'true' to verify a non-empty '## v<version>' section exists in RELEASE_NOTES_PATH during release mode | `false` | `false` |
| `RELEASE_NOTES_PATH` | Path to release notes markdown file checked when CHECK_RELEASE_NOTES is 'true' | `false` | `RELEASE_NOTES.md` |
| `PREFLIGHT_COMMAND` | Optional shell command to run in release mode after release-notes validation | `false` | `` |
| `ALLOWED_BRANCH` | Branch name allowed to trigger releases (empty skips branch check) | `false` | `main` |

## Outputs

| Name | Description |
| ---- | ----------- |
| `mode` | Planned workflow mode ('prepare' or 'release') |
| `version` | Target release version without leading 'v' |
| `tag` | Target git tag (v<version>) |
| `is_prerelease` | Whether the target version carries a prerelease suffix ('true' or 'false') |

## Usage

```yaml
uses: cyberskill-official/.github/actions/release-plan@main
with:
  GH_TOKEN: # required
```
