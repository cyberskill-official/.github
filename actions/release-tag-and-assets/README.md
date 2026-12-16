# 🏷️ Release Tag & Assets

Package optional plugin archives, extract release notes, ensure remote git tag, and create or update GitHub Release

## Inputs

| Name | Description | Required | Default |
| ---- | ----------- | -------- | ------- |
| `GH_TOKEN` | GitHub token with contents write permission to create tags and releases | `true` | — |
| `TAG` | Git tag name for the release (e.g. v2026.12.1) | `true` | — |
| `VERSION` | Release version without leading 'v' | `true` | — |
| `TARGET_SHA` | Target commit SHA for tag creation | `false` | `${{ github.sha }}` |
| `IS_PRERELEASE` | Mark GitHub Release as prerelease ('true' or 'false') | `false` | `false` |
| `RELEASE_NOTES_PATH` | Path to release notes markdown file | `false` | `RELEASE_NOTES.md` |
| `INCLUDE_TITLE_SUFFIX` | Include heading suffix after '## v<version>' in the GitHub Release title ('true' or 'false') | `false` | `false` |
| `INSTALL_HEADER` | Optional install command line prepended above the extracted release notes | `false` | `` |
| `PLUGIN_DIR` | Optional plugin directory to package as .plugin and -plugin.zip assets | `false` | `` |
| `PLUGIN_SLUG` | Optional plugin slug used in packaged asset filenames (required when PLUGIN_DIR is set) | `false` | `` |

## Outputs

| Name | Description |
| ---- | ----------- |
| `release_url` | URL of the created or updated GitHub Release |
| `tag` | Released git tag name |

## Usage

```yaml
uses: cyberskill-official/.github/actions/release-tag-and-assets@main
with:
  GH_TOKEN: # required
  TAG: # required
  VERSION: # required
```
