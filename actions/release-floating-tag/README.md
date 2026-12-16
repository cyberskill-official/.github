# 🔖 Release Floating Tag

Force-move a floating major tag (e.g. v2026) with transient auth and graceful warning fallback on protected refs

## Inputs

| Name | Description | Required | Default |
| ---- | ----------- | -------- | ------- |
| `TAG_TOKEN` | Token used to push the floating major tag (FLOATING_TAG_TOKEN or fallback github.token) | `true` | — |
| `HAS_CUSTOM_TOKEN` | Set to 'true' when TAG_TOKEN came from a custom secret (FLOATING_TAG_TOKEN) | `false` | `false` |
| `MAJOR_TAG` | Floating major tag name to move (e.g. v2026) | `true` | — |
| `TARGET_SHA` | Target commit SHA for the floating major tag | `false` | `${{ github.sha }}` |

## Usage

```yaml
uses: cyberskill-official/.github/actions/release-floating-tag@main
with:
  TAG_TOKEN: # required
  MAJOR_TAG: # required
```
