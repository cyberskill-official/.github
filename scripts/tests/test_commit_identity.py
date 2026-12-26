"""Tests for .github/workflows/commit-identity.yml: the script of the check, with fake `gh` and `curl` programs."""

from __future__ import annotations

import json
import os
import subprocess
from collections.abc import Callable
from pathlib import Path
from typing import Any

import pytest
import yaml

WORKFLOW = Path(__file__).resolve().parents[2] / ".github" / "workflows" / "commit-identity.yml"
BASE = "b" * 40

# The fake gh gives the file of the page that the address names. No file is an HTTP error. It keeps each address.
FAKE_GH = """#!/usr/bin/env bash
echo "$*" >> "$FAKE/calls"
page="$FAKE/page-${2##*page=}.json"
if [ -f "$page" ]; then cat "$page"; else echo '{"message": "Server Error"}'; exit 1; fi
"""
# The fake curl answers the lookup of a member: 204 for a member, 404 for each other account.
FAKE_CURL = """#!/usr/bin/env bash
case "${!#}" in */members/member) printf 204 ;; */members/broken) printf 500 ;; *) printf 404 ;; esac
"""


def commit(number: int, author: str = "member", committer: str = "member", verified: bool = True) -> dict[str, Any]:
    """One commit as the comparison of GitHub gives it. An empty login is an account that GitHub does not know."""
    return {
        "sha": f"{number:040x}",
        "author": {"login": author} if author else None,
        "committer": {"login": committer} if committer else None,
        "commit": {
            "author": {"email": "author-mail"},
            "committer": {"email": "committer-mail"},
            "verification": {"verified": verified, "reason": "valid" if verified else "unsigned"},
        },
    }


Check = Callable[..., "subprocess.CompletedProcess[str]"]


@pytest.fixture()
def check(tmp_path: Path) -> Check:
    """Run the script of the workflow for a list of commits, as the event and the pages of GitHub give them."""
    steps = yaml.safe_load(WORKFLOW.read_text(encoding="utf-8"))["jobs"]["commit-identity"]["steps"]
    script = steps[-1]["run"]
    for name, text in (("gh", FAKE_GH), ("curl", FAKE_CURL)):
        (tmp_path / name).write_text(text, encoding="utf-8")
        (tmp_path / name).chmod(0o755)

    def run(
        commits: list[dict[str, Any]],
        *,
        pr_commits: int | str | None = None,
        total: int | None = None,
        head: str | None = None,
        base: str = BASE,
        lost_page: int = 0,
    ) -> subprocess.CompletedProcess[str]:
        count = len(commits) if total is None else total
        for start in range(0, len(commits), 100):
            page = start // 100 + 1
            if page != lost_page:
                body = json.dumps({"total_commits": count, "commits": commits[start : start + 100]})
                (tmp_path / f"page-{page}.json").write_text(body, encoding="utf-8")
        env = {
            "PATH": f"{tmp_path}{os.pathsep}{os.environ['PATH']}",
            "FAKE": str(tmp_path),
            "GITHUB_STEP_SUMMARY": str(tmp_path / "summary.md"),
            "ORG": "org",
            "REPO": "org/repo",
            "BASE_SHA": base,
            "HEAD_SHA": commits[-1]["sha"] if head is None else head,
            "PR_COMMITS": str(len(commits) if pr_commits is None else pr_commits),
            "MEMBERS_TOKEN": "fake",
            "REPO_TOKEN": "fake",
        }
        return subprocess.run(["bash", "-e", "-c", script], env=env, capture_output=True, text=True)

    return run


def commits(count: int) -> list[dict[str, Any]]:
    return [commit(n) for n in range(1, count + 1)]


@pytest.mark.parametrize(("count", "pages"), [(1, 1), (100, 1), (101, 2), (250, 3), (466, 5), (1000, 10)])
def test_each_commit_is_read(check: Check, tmp_path: Path, count: int, pages: int) -> None:
    res = check(commits(count))
    assert (res.returncode, res.stdout) == (0, f"All {count} commits passed.\n"), res.stderr
    calls = (tmp_path / "calls").read_text(encoding="utf-8").splitlines()
    address = f"api repos/org/repo/compare/{BASE}...{count:040x}?per_page=100&page="
    assert calls == [f"{address}{page}" for page in range(1, pages + 1)]


@pytest.mark.parametrize(
    ("bad", "problem"),
    [
        ({"verified": False}, "not signed or signature not verified (unsigned)"),
        ({"author": "stranger"}, "belongs to account 'stranger', which is not a org member"),
        ({"author": ""}, "author email <author-mail> is not verified on any GitHub account"),
        ({"committer": "stranger"}, "committer email <committer-mail> belongs to account 'stranger'"),
        ({"committer": ""}, "committer email <committer-mail> is not verified on any GitHub account"),
        ({"author": "dependabot[bot]", "committer": "web-flow", "verified": False}, "not signed"),
        # only GitHub or an allowed bot commits for an allowed bot: another account cannot use the name of the bot
        ({"author": "dependabot[bot]", "committer": "stranger"}, "belongs to account 'dependabot[bot]', which is not"),
    ],
)
def test_one_bad_commit_on_the_last_page_fails(check: Check, bad: dict[str, Any], problem: str) -> None:
    res = check([*commits(465), commit(466, **bad)])
    assert res.returncode == 1
    assert f"::error::{466:040x}"[:16] in res.stdout and problem in res.stdout
    assert "1 of 466 commits failed the identity check." in res.stdout


def test_a_signed_commit_of_an_allowed_bot_passes(check: Check) -> None:
    assert check([commit(1), commit(2, "dependabot[bot]", "web-flow")]).returncode == 0


@pytest.mark.parametrize("page", [1, 3, 5])
def test_a_page_that_cannot_be_read_fails(check: Check, page: int) -> None:
    res = check(commits(466), lost_page=page)
    assert res.returncode == 1 and f"::error::Page {page} of the commits could not be read." in res.stdout


@pytest.mark.parametrize(
    ("wrong", "message"),
    [
        ({"total": 467}, "The PR has 466 commits, but the comparison of its base and head has 467."),
        ({"pr_commits": 465}, "The PR has 465 commits, but the comparison of its base and head has 466."),
        ({"pr_commits": 467, "total": 467}, "Read 466 of the 467 commits of the PR"),
        ({"head": "a" * 40}, "its last commit is not in the list"),
        ({"base": ""}, "The event does not give the base, the head and the number of commits of the PR."),
        ({"head": ""}, "The event does not give the base, the head and the number of commits of the PR."),
        ({"pr_commits": "none"}, "The event does not give the base, the head and the number of commits of the PR."),
        ({"pr_commits": 0}, "The event does not give the base, the head and the number of commits of the PR."),
    ],
)
def test_a_list_that_is_not_proved_fails(check: Check, wrong: dict[str, Any], message: str) -> None:
    res = check(commits(466), **wrong)
    assert res.returncode == 1 and message in res.stdout and "passed" not in res.stdout


def test_a_commit_that_is_listed_two_times_does_not_hide_another(check: Check) -> None:
    listed = commits(300)
    listed[150] = listed[149]
    res = check(listed)
    assert res.returncode == 1 and "Read 299 of the 300 commits of the PR" in res.stdout


def test_more_commits_than_the_limit_fails_before_a_page_is_read(check: Check, tmp_path: Path) -> None:
    res = check(commits(1001))
    assert res.returncode == 1 and not (tmp_path / "calls").exists()
    assert "::error::PR has 1001 commits; this check reads at most 1000. Split the PR." in res.stdout


def test_a_member_lookup_that_fails_stops_the_check(check: Check) -> None:
    res = check([commit(1, "broken")])
    assert res.returncode == 1 and "Membership lookup for broken returned HTTP 500." in res.stdout
