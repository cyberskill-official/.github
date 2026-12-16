# 📦 Release npm Publish

Verify main ancestry, fetch tags, guard tarball contents, publish idempotently with OIDC provenance, and promote latest

## Inputs

| Name | Description | Required | Default |
| ---- | ----------- | -------- | ------- |
| `GH_TOKEN` | GitHub token used for main ancestry check and transient git tag fetch | `true` | — |
| `PACKAGE_JSON` | Path to package.json of the package being published | `false` | `package.json` |
| `WORKSPACE` | Optional npm workspace name or path (-w <workspace>) | `false` | `` |
| `IGNORE_SCRIPTS` | Pass --ignore-scripts to npm publish ('true' or 'false') | `false` | `false` |
| `PROVENANCE` | Provenance mode ('auto', 'true', or 'false'); 'auto' enables --provenance on public repos only | `false` | `auto` |
| `PROMOTE_LATEST` | Override publishConfig.tag and publish/promote to dist-tag latest ('true' or 'false') | `false` | `false` |
| `FORBIDDEN_TARBALL_REGEX` | Optional regex tested against npm pack --dry-run --json file paths to block accidental leaks | `false` | `` |
| `NPM_TOKEN` | Optional npm auth token fallback when not using OIDC Trusted Publishing | `false` | `` |
| `VERIFY_ON_MAIN` | Verify GITHUB_SHA is on main before publishing ('true' or 'false') | `false` | `true` |
| `SOFT_PROMOTE_FAILURE` | Emit a warning instead of failing if dist-tag latest promotion fails ('true' or 'false') | `false` | `false` |

## Outputs

| Name | Description |
| ---- | ----------- |
| `version` | Published package version |
| `package_name` | Published npm package name |
| `npm_tag` | Computed npm dist-tag used for publication |
| `major` | Floating major tag name (v<major>) |
| `is_prerelease` | Whether this release is marked as a prerelease ('true' or 'false') |
| `should_update_floating` | Whether floating major tag should be updated ('true' or 'false') |
| `already_published` | Whether this version was already present on npm ('true' or 'false') |
| `skip_reason` | Reason floating major tag update is skipped (empty when updated) |

## Usage

```yaml
uses: cyberskill-official/.github/actions/release-npm-publish@main
with:
  GH_TOKEN: # required
```
