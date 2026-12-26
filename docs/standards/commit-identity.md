# Commit Identity & Signed Commits Standard

CyberSkill enforces two complementary organization-wide rulesets on default branches:

- **`org-require-signed-commits`:** Every commit must carry a GitHub-verified cryptographic signature (`verified: true`).
- **`org-commit-identity`:** Enforced via [`.github/workflows/commit-identity.yml`](../../.github/workflows/commit-identity.yml) on `pull_request` (`opened`, `synchronize`, `reopened`) and `merge_group`, with `allowed_merge_methods: ["merge"]` (merge commits only, never squash or rebase) so original commit SHAs and author signatures stay verifiable on `main`.

---

## 1. What `commit-identity` Verifies

For every commit in a pull request targeting a default branch (at most 1,000 commits per PR):

1. **Author Identity:** The commit author email must be verified on a GitHub account that belongs to the `cyberskill-official` organization (checked via the `cyberskill-commit-identity` GitHub App using `Members: read` and org secret `COMMIT_IDENTITY_APP_KEY`).
2. **Committer Identity:** If the committer is not GitHub's `web-flow`, the committer must also be a verified `cyberskill-official` organization member.
3. **Signature Verification:** `commit.verification.verified` must be `true`.

The check reads all commits between the base SHA and the head SHA of the event. It fails when it cannot prove that it read each commit. For example, a page cannot be read, or the count is not the count of the pull request.

---

## 2. Allowlisted Automation Bots

Commits whose author and committer are in `ALLOWED_BOTS` (or committed via `web-flow`) pass the identity check automatically, while still needing a GitHub-verified signature (for example, via GraphQL `createCommitOnBranch`):

- `dependabot[bot]`
- `github-actions[bot]`
- `renovate[bot]`
- `cyberskill-plugins-sync[bot]`

> **Adding a new automation bot:** Any new GitHub App bot opening automated release or sync PRs must be added to **both** the `env.ALLOWED_BOTS` value and the script's fallback default in [`.github/workflows/commit-identity.yml`](../../.github/workflows/commit-identity.yml).

---

## 3. Fixing Failed Commits (Contributor Remediation)

If a PR fails `commit-identity`:

1. Verify that your `git config user.email` is added and verified in your GitHub account (**Settings → Emails**) and belongs to your `cyberskill-official` member account.
2. Configure SSH or GPG commit signing (see [GitHub Commit Signature Verification](https://docs.github.com/authentication/managing-commit-signature-verification)).
3. Rewrite and re-sign the PR commits, then force-push safely:

```sh
git rebase -i <base-branch> --exec "git commit --amend --no-edit --reset-author -S"
git push --force-with-lease
```
