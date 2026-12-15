"""Tests for actions/signed-commit/action.yml and signed-commit.mjs."""

from __future__ import annotations

import os
import subprocess

import yaml

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
ACTION_DIR = os.path.join(REPO_ROOT, "actions", "signed-commit")


def test_signed_commit_self_test() -> None:
    """Verify signed-commit.mjs built-in self-test suite passes."""
    script_path = os.path.join(ACTION_DIR, "signed-commit.mjs")
    assert os.path.isfile(script_path)
    res = subprocess.run(["node", script_path, "--self-test"], capture_output=True, text=True)
    assert res.returncode == 0, f"signed-commit --self-test failed:\n{res.stdout}\n{res.stderr}"
    assert "SIGNED_COMMIT_SELF_TEST_OK" in res.stdout


def test_signed_commit_rejects_branch_equal_base() -> None:
    """Verify signed-commit.mjs refuses --branch matching --base."""
    script_path = os.path.join(ACTION_DIR, "signed-commit.mjs")
    res = subprocess.run(
        ["node", script_path, "--branch", "main", "--base", "main", "--message", "test"],
        env={**os.environ, "GH_TOKEN": "dummy-token-for-validation"},
        capture_output=True,
        text=True,
    )
    assert res.returncode != 0
    assert "equals --base" in res.stderr


def test_signed_commit_action_schema() -> None:
    """Verify actions/signed-commit/action.yml declares expected inputs and outputs."""
    action_yml = os.path.join(ACTION_DIR, "action.yml")
    assert os.path.isfile(action_yml)
    with open(action_yml, encoding="utf-8") as f:
        data = yaml.safe_load(f)

    inputs = data.get("inputs", {})
    for req in ("GH_TOKEN", "BRANCH", "MESSAGE"):
        assert req in inputs
        assert inputs[req].get("required") is True

    for opt in ("BASE", "REPO", "ALLOW_EXEC_DOWNGRADE", "WORKING_DIRECTORY"):
        assert opt in inputs
        assert inputs[opt].get("required") is False
        assert "default" in inputs[opt]

    outputs = data.get("outputs", {})
    assert "commit_sha" in outputs
    assert "changed" in outputs
