# 🔔 Notify Plugins Hub

Dispatch a sync-plugin repository_dispatch event to cyberskill-official/plugins using GitHub App credentials

## Inputs

| Name | Description | Required | Default |
| ---- | ----------- | -------- | ------- |
| `PLUGIN_SLUG` | Plugin slug registered in the plugins hub sources.json | `true` | — |
| `TAG` | Released git tag (e.g. v2026.12.1) | `true` | — |
| `SHA` | Released commit SHA | `false` | `${{ github.sha }}` |
| `APP_ID` | GitHub App client ID for plugins hub dispatch (soft-skips when empty) | `false` | `` |
| `APP_PRIVATE_KEY` | GitHub App private key for plugins hub dispatch (soft-skips when empty) | `false` | `` |
| `HUB_OWNER` | GitHub owner of the target plugins hub repository | `false` | `cyberskill-official` |
| `HUB_REPO` | Repository name of the target plugins hub | `false` | `plugins` |

## Outputs

| Name | Description |
| ---- | ----------- |
| `dispatched` | Whether sync-plugin repository_dispatch was sent ('true' or 'false') |

## Usage

```yaml
uses: cyberskill-official/.github/actions/notify-plugins@main
with:
  PLUGIN_SLUG: # required
  TAG: # required
```
