"""Tests for centralized release scripts, composite actions, reusable workflows, and templates."""

from __future__ import annotations

import hashlib
import json
import os
import subprocess
import sys
import zipfile

import pytest
import yaml

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
ACTIONS_DIR = os.path.join(REPO_ROOT, "actions")
WORKFLOWS_DIR = os.path.join(REPO_ROOT, ".github", "workflows")
TEMPLATES_DIR = os.path.join(REPO_ROOT, "workflow-templates")
SEMVER_SCRIPT = os.path.join(REPO_ROOT, "scripts", "release-semver.mjs")
NPM_PUBLISH_SCRIPT = os.path.join(ACTIONS_DIR, "release-npm-publish", "npm-publish.mjs")
PACKAGE_PLUGIN_SCRIPT = os.path.join(ACTIONS_DIR, "release-tag-and-assets", "package-plugin.py")
EXTRACT_NOTES_SCRIPT = os.path.join(ACTIONS_DIR, "release-tag-and-assets", "extract-notes.py")


def test_release_semver_self_test() -> None:
    """Verify scripts/release-semver.mjs built-in self-test suite passes."""
    assert os.path.isfile(SEMVER_SCRIPT)
    res = subprocess.run(["node", SEMVER_SCRIPT, "--self-test"], capture_output=True, text=True)
    assert res.returncode == 0, f"release-semver --self-test failed:\n{res.stdout}\n{res.stderr}"
    assert "RELEASE_SEMVER_SELF_TEST_OK" in res.stdout


def test_release_semver_cli_subcommands() -> None:
    """Verify validate-calver, validate-semver, next-calver, and policy CLI subcommands."""
    res_cal = subprocess.run(["node", SEMVER_SCRIPT, "validate-calver", "v2026.12.1"], capture_output=True, text=True)
    assert res_cal.returncode == 0
    assert res_cal.stdout.strip() == "2026.12.1"

    res_bad_cal = subprocess.run(
        ["node", SEMVER_SCRIPT, "validate-calver", "2026.01.1"],
        capture_output=True,
        text=True,
    )
    assert res_bad_cal.returncode != 0

    res_sem = subprocess.run(["node", SEMVER_SCRIPT, "validate-semver", "1.2.3-rc.1"], capture_output=True, text=True)
    assert res_sem.returncode == 0
    assert res_sem.stdout.strip() == "1.2.3-rc.1"

    res_next = subprocess.run(
        ["node", SEMVER_SCRIPT, "next-calver", "2026.12.9", "--now", "2027-01-05T00:00:00Z"],
        capture_output=True,
        text=True,
    )
    assert res_next.returncode == 0
    assert res_next.stdout.strip() == "2027.1.10"

    res_policy = subprocess.run(
        [
            "node",
            SEMVER_SCRIPT,
            "policy",
            "--version",
            "2026.12.2",
            "--tags",
            "v2026.12.1",
            "--publish-config-tag",
            "next",
            "--promote-latest",
        ],
        capture_output=True,
        text=True,
    )
    assert res_policy.returncode == 0
    policy = json.loads(res_policy.stdout)
    assert policy == {
        "npmTag": "latest",
        "major": "v2026",
        "isPrerelease": False,
        "shouldUpdateFloating": True,
        "skipReason": "",
    }


def test_npm_publish_self_test() -> None:
    """Verify actions/release-npm-publish/npm-publish.mjs built-in self-test suite passes."""
    assert os.path.isfile(NPM_PUBLISH_SCRIPT)
    res = subprocess.run(["node", NPM_PUBLISH_SCRIPT, "--self-test"], capture_output=True, text=True)
    assert res.returncode == 0, f"npm-publish --self-test failed:\n{res.stdout}\n{res.stderr}"
    assert "NPM_PUBLISH_SELF_TEST_OK" in res.stdout


def test_release_npm_publish_check_npm_ver_from_action() -> None:
    """Verify check_npm_ver in actions/release-npm-publish/action.yml passes >= 11.5.1 and fails < 11.5.1."""
    action_yml = os.path.join(ACTIONS_DIR, "release-npm-publish", "action.yml")
    with open(action_yml, encoding="utf-8") as f:
        data = yaml.safe_load(f)
    run_script = data["runs"]["steps"][0]["run"]
    start = run_script.index("check_npm_ver() {")
    end = run_script.index("\ncur_npm=", start)
    func_def = run_script[start:end]

    for ver, should_pass in [
        ("11.5.1", True),
        ("11.21.0", True),
        ("12.0.0", True),
        ("11.5.0", False),
        ("10.9.2", False),
    ]:
        cmd = f'semver_helper="{SEMVER_SCRIPT}"\n{func_def}\ncheck_npm_ver "{ver}"'
        res = subprocess.run(["bash", "-euo", "pipefail", "-c", cmd], capture_output=True, text=True)
        if should_pass:
            assert res.returncode == 0, f"Expected check_npm_ver({ver}) to pass: {res.stderr}"
        else:
            assert res.returncode != 0, f"Expected check_npm_ver({ver}) to fail"


def test_release_plan_notes_check_and_input_trim(tmp_path) -> None:
    """Verify release-plan notes extraction snippet and INPUT_VERSION trim+v-strip logic."""
    action_yml = os.path.join(ACTIONS_DIR, "release-plan", "action.yml")
    with open(action_yml, encoding="utf-8") as f:
        data = yaml.safe_load(f)
    run_script = data["runs"]["steps"][0]["run"]

    # Verify INPUT_VERSION whitespace trimming before leading v/V strip
    trim_start = run_script.index('req_ver="$(printf')
    trim_end = run_script.index("\ngit_auth_b64=", trim_start)
    trim_snippet = run_script[trim_start:trim_end]
    for raw_in, expected in [
        (" v2026.12.1 ", "2026.12.1"),
        ("  V2026.12.2\n", "2026.12.2"),
        ("2026.12.3", "2026.12.3"),
    ]:
        res = subprocess.run(
            ["bash", "-euo", "pipefail", "-c", f'{trim_snippet}\nprintf "%s" "$req_ver"'],
            env={**os.environ, "INPUT_VERSION": raw_in},
            capture_output=True,
            text=True,
        )
        assert res.returncode == 0, res.stderr
        assert res.stdout == expected

    # Verify RELEASE_NOTES.md check snippet handles boundaries and empty bodies
    notes_start = run_script.index('TARGET_VER="$cur_ver" node -e ')
    notes_end = run_script.index('\n  fi\n  if [ -n "$PREFLIGHT_COMMAND"', notes_start)
    notes_snippet = run_script[notes_start:notes_end]
    notes_file = tmp_path / "RELEASE_NOTES.md"
    notes_file.write_text(
        "## v2026.12.10\n- ten\n\n## v2026.12.1-next.1\n- next\n\n## v2026.12.1 — GA\n- first\n",
        encoding="utf-8",
    )
    for ver, should_pass in [
        ("2026.12.1", True),
        ("2026.12.1-next.1", True),
        ("2026.12.10", True),
        ("2026.12.2", False),
    ]:
        cmd = notes_snippet.replace('"$cur_ver"', f'"{ver}"')
        res = subprocess.run(
            ["bash", "-euo", "pipefail", "-c", cmd],
            env={**os.environ, "RELEASE_NOTES_PATH": str(notes_file)},
            capture_output=True,
            text=True,
        )
        assert (res.returncode == 0) == should_pass, f"ver={ver} rc={res.returncode} err={res.stderr}"


def test_package_plugin_deterministic_and_checksums(tmp_path) -> None:
    """Verify package-plugin.py produces deterministic archives, mode bits, and SHA256SUMS.txt."""
    plugin_dir = tmp_path / "demo-plugin"
    (plugin_dir / ".claude-plugin").mkdir(parents=True)
    (plugin_dir / ".claude-plugin" / "plugin.json").write_text('{"name":"demo"}\n', encoding="utf-8")
    bin_dir = plugin_dir / "scripts"
    bin_dir.mkdir()
    exec_file = bin_dir / "run.sh"
    exec_file.write_text("#!/bin/sh\necho ok\n", encoding="utf-8")
    os.chmod(exec_file, 0o700)
    (plugin_dir / ".DS_Store").write_bytes(b"junk")
    (plugin_dir / "__pycache__").mkdir()
    (plugin_dir / "__pycache__" / "x.pyc").write_bytes(b"pyc")

    out_dir = tmp_path / "out"
    res = subprocess.run(
        [
            sys.executable,
            "-I",
            PACKAGE_PLUGIN_SCRIPT,
            "--plugin-dir",
            str(plugin_dir),
            "--plugin-slug",
            "demo",
            "--tag",
            "v2026.12.1",
            "--output-dir",
            str(out_dir),
        ],
        capture_output=True,
        text=True,
    )
    assert res.returncode == 0, res.stderr

    plugin_path = out_dir / "demo-v2026.12.1.plugin"
    zip_path = out_dir / "demo-v2026.12.1-plugin.zip"
    sums_path = out_dir / "SHA256SUMS.txt"
    assert plugin_path.is_file()
    assert zip_path.is_file()
    assert sums_path.is_file()

    with zipfile.ZipFile(plugin_path, "r") as zf:
        names = zf.namelist()
        assert names == [".claude-plugin/plugin.json", "scripts/run.sh"]
        for info in zf.infolist():
            assert info.date_time == (2026, 1, 1, 0, 0, 0)
        run_info = zf.getinfo("scripts/run.sh")
        assert (run_info.external_attr >> 16) & 0o777 == 0o700

    sums_lines = sums_path.read_text(encoding="utf-8").strip().splitlines()
    assert len(sums_lines) == 2
    expected_plugin_hash = hashlib.sha256(plugin_path.read_bytes()).hexdigest()
    expected_zip_hash = hashlib.sha256(zip_path.read_bytes()).hexdigest()
    assert sums_lines[0] == f"{expected_plugin_hash}  {plugin_path.name}"
    assert sums_lines[1] == f"{expected_zip_hash}  {zip_path.name}"


def test_package_plugin_rejects_symlinks_and_missing_manifest(tmp_path) -> None:
    """Verify package-plugin.py rejects symlinks and missing .claude-plugin/plugin.json."""
    out_dir = tmp_path / "out"
    no_manifest = tmp_path / "no-manifest"
    no_manifest.mkdir()
    (no_manifest / "README.md").write_text("hi\n", encoding="utf-8")

    res_missing = subprocess.run(
        [
            sys.executable,
            "-I",
            PACKAGE_PLUGIN_SCRIPT,
            "--plugin-dir",
            str(no_manifest),
            "--plugin-slug",
            "demo",
            "--tag",
            "v2026.12.1",
            "--output-dir",
            str(out_dir),
        ],
        capture_output=True,
        text=True,
    )
    assert res_missing.returncode != 0
    assert "plugin.json" in res_missing.stderr

    symlink_plugin = tmp_path / "sym-plugin"
    (symlink_plugin / ".claude-plugin").mkdir(parents=True)
    (symlink_plugin / ".claude-plugin" / "plugin.json").write_text('{"name":"sym"}\n', encoding="utf-8")
    target = tmp_path / "outside.txt"
    target.write_text("secret\n", encoding="utf-8")
    os.symlink(target, symlink_plugin / "link.txt")

    res_sym = subprocess.run(
        [
            sys.executable,
            "-I",
            PACKAGE_PLUGIN_SCRIPT,
            "--plugin-dir",
            str(symlink_plugin),
            "--plugin-slug",
            "sym",
            "--tag",
            "v2026.12.1",
            "--output-dir",
            str(out_dir),
        ],
        capture_output=True,
        text=True,
    )
    assert res_sym.returncode != 0
    assert "Symlink" in res_sym.stderr


def test_extract_notes_cli_and_edge_cases(tmp_path) -> None:
    """Verify extract-notes.py handles boundaries, suffixes, empty install headers, and missing sections."""
    notes_file = tmp_path / "RELEASE_NOTES.md"
    notes_file.write_text(
        "# Release Notes\n\n"
        "## v2026.12.10 — Tenth\n"
        "- Ten\n\n"
        "## v2026.12.1-next.1\n"
        "- Next\n\n"
        "## v2026.12.1 — First GA\n"
        "---\n"
        "- Initial release\n"
        "---\n",
        encoding="utf-8",
    )

    out_notes = tmp_path / "notes.md"
    out_title = tmp_path / "title.txt"
    res = subprocess.run(
        [
            sys.executable,
            "-I",
            EXTRACT_NOTES_SCRIPT,
            f"--notes-path={notes_file}",
            "--version=2026.12.1",
            "--tag=v2026.12.1",
            "--include-title-suffix=false",
            "--install-header=",
            f"--out-notes={out_notes}",
            f"--out-title={out_title}",
        ],
        capture_output=True,
        text=True,
    )
    assert res.returncode == 0, res.stderr
    assert out_title.read_text(encoding="utf-8") == "v2026.12.1"
    assert out_notes.read_text(encoding="utf-8") == "- Initial release\n"

    res_hdr = subprocess.run(
        [
            sys.executable,
            "-I",
            EXTRACT_NOTES_SCRIPT,
            f"--notes-path={notes_file}",
            "--version=2026.12.1",
            "--tag=v2026.12.1",
            "--include-title-suffix=true",
            "--install-header=Install: `npm i @cyberskill/demo@2026.12.1`.",
            f"--out-notes={out_notes}",
            f"--out-title={out_title}",
        ],
        capture_output=True,
        text=True,
    )
    assert res_hdr.returncode == 0, res_hdr.stderr
    assert out_title.read_text(encoding="utf-8") == "v2026.12.1 — First GA"
    expected_notes = "Install: `npm i @cyberskill/demo@2026.12.1`.\n\n- Initial release\n"
    assert out_notes.read_text(encoding="utf-8") == expected_notes

    res_missing = subprocess.run(
        [
            sys.executable,
            "-I",
            EXTRACT_NOTES_SCRIPT,
            f"--notes-path={notes_file}",
            "--version=2026.12.99",
            f"--out-notes={out_notes}",
        ],
        capture_output=True,
        text=True,
    )
    assert res_missing.returncode != 0


@pytest.mark.parametrize(
    ("action_name", "req_inputs", "opt_inputs", "expected_outputs"),
    [
        (
            "release-plan",
            {"GH_TOKEN"},
            {
                "INPUT_VERSION",
                "PACKAGE_JSON",
                "VERSION_SCHEME",
                "PROMOTE_LATEST",
                "CHECK_RELEASE_NOTES",
                "RELEASE_NOTES_PATH",
                "PREFLIGHT_COMMAND",
                "ALLOWED_BRANCH",
            },
            {"mode", "version", "tag", "is_prerelease"},
        ),
        (
            "release-prepare",
            {"TARGET_VER", "TARGET_TAG", "PREPARE_COMMAND", "GH_TOKEN"},
            {
                "APP_ID",
                "APP_PRIVATE_KEY",
                "DRY_RUN",
                "SKIP_PAGES",
                "PROMOTE_LATEST",
                "PASS_PROMOTE_LATEST",
                "ALLOW_EXEC_DOWNGRADE",
                "BASE_BRANCH",
                "WORKFLOW_FILE",
                "MERGE_POLL_ATTEMPTS",
                "MERGE_POLL_INTERVAL",
            },
            {"pr_url", "merged", "dispatched", "commit_sha"},
        ),
        (
            "release-npm-publish",
            {"GH_TOKEN"},
            {
                "PACKAGE_JSON",
                "WORKSPACE",
                "IGNORE_SCRIPTS",
                "PROVENANCE",
                "PROMOTE_LATEST",
                "FORBIDDEN_TARBALL_REGEX",
                "NPM_TOKEN",
                "VERIFY_ON_MAIN",
                "SOFT_PROMOTE_FAILURE",
            },
            {
                "version",
                "package_name",
                "npm_tag",
                "major",
                "is_prerelease",
                "should_update_floating",
                "already_published",
                "skip_reason",
            },
        ),
        (
            "release-tag-and-assets",
            {"GH_TOKEN", "TAG", "VERSION"},
            {
                "TARGET_SHA",
                "IS_PRERELEASE",
                "RELEASE_NOTES_PATH",
                "INCLUDE_TITLE_SUFFIX",
                "INSTALL_HEADER",
                "PLUGIN_DIR",
                "PLUGIN_SLUG",
            },
            {"release_url", "tag"},
        ),
        (
            "release-floating-tag",
            {"TAG_TOKEN", "MAJOR_TAG"},
            {"HAS_CUSTOM_TOKEN", "TARGET_SHA"},
            set(),
        ),
        (
            "notify-plugins",
            {"PLUGIN_SLUG", "TAG"},
            {"SHA", "APP_ID", "APP_PRIVATE_KEY", "HUB_OWNER", "HUB_REPO"},
            {"dispatched"},
        ),
        (
            "release-summary",
            {"MODE"},
            {
                "VERSION",
                "TAG",
                "DRY_RUN",
                "PACKAGE_NAME",
                "DOCS_URL",
                "PAGE_URL",
                "NPM_TAG",
                "MAJOR_TAG",
                "PLAN_RESULT",
                "PREPARE_RESULT",
                "CI_RESULT",
                "PUBLISH_RESULT",
                "FINALIZE_RESULT",
                "PAGES_RESULT",
                "FAIL_ON_ERROR",
            },
            set(),
        ),
    ],
)
def test_new_release_actions_schemas(
    action_name: str,
    req_inputs: set[str],
    opt_inputs: set[str],
    expected_outputs: set[str],
) -> None:
    """Verify composite action schemas, strict bash steps, and absence of direct secrets references."""
    action_dir = os.path.join(ACTIONS_DIR, action_name)
    action_yml = os.path.join(action_dir, "action.yml")
    assert os.path.isfile(action_yml)

    # No subdirectories inside actions/<name> without action.yml
    for entry in os.scandir(action_dir):
        if entry.is_dir():
            nested_action = os.path.join(entry.path, "action.yml")
            assert os.path.isfile(nested_action), f"Unexpected subdir without action.yml: {entry.path}"

    with open(action_yml, encoding="utf-8") as f:
        raw = f.read()
    assert "${{ secrets." not in raw, f"{action_name} must accept secrets as inputs instead of reading secrets context"

    data = yaml.safe_load(raw)
    inputs = data.get("inputs", {})
    assert set(inputs.keys()) == req_inputs | opt_inputs
    for name in req_inputs:
        assert inputs[name].get("required") is True
    for name in opt_inputs:
        assert inputs[name].get("required") is False
        assert "default" in inputs[name]

    outputs = data.get("outputs", {})
    assert set(outputs.keys()) == expected_outputs

    assert data.get("runs", {}).get("using") == "composite"
    for step in data.get("runs", {}).get("steps", []):
        if "run" in step:
            assert step.get("shell") == "bash"
            assert "set -euo pipefail" in step["run"]


def test_reusable_workflows_schemas_and_org_uses() -> None:
    """Verify all 4 reusable workflows declare workflow_call, expected outputs, and @main action refs."""
    expected = {
        "release-plan.yml": {"outputs": {"mode", "version", "tag", "is_prerelease"}, "secrets": set()},
        "release-prepare.yml": {
            "outputs": {"pr_url", "merged", "dispatched", "commit_sha"},
            "secrets": {
                "RELEASE_APP_ID",
                "RELEASE_APP_PRIVATE_KEY",
                "PLUGINS_SYNC_APP_ID",
                "PLUGINS_SYNC_APP_PRIVATE_KEY",
            },
        },
        "release-finalize.yml": {
            "outputs": {"release_url"},
            "secrets": {"FLOATING_TAG_TOKEN", "PLUGINS_SYNC_APP_ID", "PLUGINS_SYNC_APP_PRIVATE_KEY"},
        },
        "deploy-pages.yml": {"outputs": {"page_url"}, "secrets": set()},
    }
    for fname, spec in expected.items():
        fpath = os.path.join(WORKFLOWS_DIR, fname)
        assert os.path.isfile(fpath), f"Missing reusable workflow: {fpath}"
        with open(fpath, encoding="utf-8") as f:
            raw = f.read()
        assert "./actions/" not in raw, f"{fname} must use cyberskill-official/.github/actions/*@main, never ./actions/"
        data = yaml.safe_load(raw)
        on_block = data.get("on") or data.get(True)
        wf_call = on_block["workflow_call"]
        assert set(wf_call.get("outputs", {}).keys()) == spec["outputs"]
        assert set(wf_call.get("secrets", {}).keys()) == spec["secrets"]


def test_workflow_templates_thin_wrappers() -> None:
    """Verify workflow-templates/publish-calver.yml and pages.yml delegate to centralized workflows."""
    pub_path = os.path.join(TEMPLATES_DIR, "publish-calver.yml")
    pages_path = os.path.join(TEMPLATES_DIR, "pages.yml")

    with open(pub_path, encoding="utf-8") as f:
        pub_raw = f.read()
    pub = yaml.safe_load(pub_raw)
    pub_on = pub.get("on") or pub.get(True)
    assert "workflow_dispatch" in pub_on
    assert "push" not in pub_on
    assert "cyberskill-official/.github/.github/workflows/release-plan.yml@main" in pub_raw
    assert "cyberskill-official/.github/.github/workflows/release-prepare.yml@main" in pub_raw
    assert "pass-promote-latest: true" in pub_raw
    assert "cyberskill-official/.github/actions/release-npm-publish@main" in pub_raw
    assert "cyberskill-official/.github/.github/workflows/release-finalize.yml@main" in pub_raw
    assert "cyberskill-official/.github/actions/release-summary@main" in pub_raw

    with open(pages_path, encoding="utf-8") as f:
        pages_raw = f.read()
    pages = yaml.safe_load(pages_raw)
    pages_on = pages.get("on") or pages.get(True)
    assert "workflow_call" in pages_on
    assert "workflow_dispatch" in pages_on
    assert "push" not in pages_on
    assert "cyberskill-official/.github/.github/workflows/deploy-pages.yml@main" in pages_raw
