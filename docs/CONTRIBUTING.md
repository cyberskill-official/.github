# Contributing to CyberSkill

Thank you for contributing to **CyberSkill (`cyberskill-official`)**! This document serves as the organization-wide default contributing guide for repositories that do not define a repository-specific `CONTRIBUTING.md`.

---

## Code of Conduct

All contributors and maintainers agree to follow the [CyberSkill Code of Conduct](CODE_OF_CONDUCT.md). Please report unacceptable behavior to **conduct@cyberskill.world**.

---

## How to Contribute

1. **Check repository documentation:** Read the target repository's `README.md` (and local `CONTRIBUTING.md`, if present) for language, build, and test instructions.
2. **Fork and branch:**
   - External contributors: fork the repository on GitHub and create a branch from its default branch (`main`).
   - CyberSkill org members: create a focused feature or fix branch from `main`.
3. **Keep changes focused & tested:** Add or update unit/integration tests covering your change and ensure all local checks pass before opening a pull request.
4. **Open a Pull Request:** Follow the repository's Pull Request template, link any related issue, and verify all CI checks pass.

---

## Commit & Identity Requirements

- **Signed commits:** CyberSkill enforces verified commit signatures (`org-require-signed-commits`) on default branches. Configure SSH or GPG signing in Git (see [GitHub Commit Signature Verification](https://docs.github.com/authentication/managing-commit-signature-verification)).
- **Organization members:** Every commit in PRs from org members is checked by `commit-identity` to confirm verified org email authorship and a valid signature. See the [Commit Identity & Signed Commits Standard](standards/commit-identity.md).

---

## Contributor License Agreement (CLA)

External contributions to public CyberSkill repositories are governed by the [**CyberSkill Individual Contributor License Agreement (v1.0)**](CLA.md).

- **External contributors:** Check the CLA confirmation box in your pull request description:
  ```markdown
  - [x] I have read the [CyberSkill CLA](https://github.com/cyberskill-official/.github/blob/main/docs/CLA.md) and agree to its terms
  ```
- **CyberSkill org members & allowlisted bots:** Pass the read-only `cla` check automatically (details in the [Org-Wide CLA Workflow Standard](standards/cla-workflow.md)).

---

## Versioning & Releases

CyberSkill repositories standardize on **Monotonic CalVer (`vYYYY.M.INT`)** and a manual release pipeline. See the [CyberSkill Unified Release Standard](standards/release.md).

---

## Security Vulnerabilities

Please **do not** report security vulnerabilities in public issues or pull requests. Follow the private disclosure steps in our [Security Policy](SECURITY.md) (GitHub Private Security Advisories or **security@cyberskill.world**).

---

## Contributing to `cyberskill-official/.github`

If you are modifying shared composite actions, CI scripts, or org-wide governance workflows in `.github` itself, follow the [Action Development Guide](ACTION_DEVELOPMENT.md).
