"""Tests for cyberskill-org-standards plugin, templates, and workflow-templates."""

from __future__ import annotations

import glob
import json
import os
import re
import subprocess

import yaml

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
PLUGIN_DIR = os.path.join(REPO_ROOT, "plugins", "cyberskill-org-standards")
AUDITOR_PATH = os.path.join(PLUGIN_DIR, "skills", "cyberskill-org-standards", "scripts", "audit-org-repo.mjs")


def test_audit_org_repo_self_test() -> None:
    """Verify audit-org-repo.mjs built-in self-test suite passes."""
    assert os.path.isfile(AUDITOR_PATH)
    res = subprocess.run(["node", AUDITOR_PATH, "--self-test"], capture_output=True, text=True)
    assert res.returncode == 0, f"audit-org-repo --self-test failed:\n{res.stdout}\n{res.stderr}"
    assert "AUDIT_ORG_REPO_SELF_TEST_OK" in res.stdout


def test_audit_org_repo_passes_on_dot_github() -> None:
    """Verify .github itself satisfies public-lib org standards."""
    res = subprocess.run(
        ["node", AUDITOR_PATH, REPO_ROOT, "--type", "public-lib"],
        capture_output=True,
        text=True,
    )
    assert res.returncode == 0, f"Org audit on .github failed:\n{res.stdout}\n{res.stderr}"
    assert "ORG_AUDIT_PASSED" in res.stdout


def test_plugin_and_marketplace_manifests() -> None:
    """Verify marketplace.json, plugin.json, icon.png, README.md, and SKILL.md frontmatter."""
    marketplace_path = os.path.join(REPO_ROOT, ".claude-plugin", "marketplace.json")
    assert os.path.isfile(marketplace_path)
    with open(marketplace_path, encoding="utf-8") as f:
        marketplace = json.load(f)
    assert marketplace.get("plugins")

    plugin_json_path = os.path.join(PLUGIN_DIR, ".claude-plugin", "plugin.json")
    assert os.path.isfile(plugin_json_path)
    with open(plugin_json_path, encoding="utf-8") as f:
        plugin_json = json.load(f)
    assert plugin_json.get("name") == "cyberskill-org-standards"
    assert plugin_json.get("version") == marketplace["plugins"][0].get("version")

    icon_path = os.path.join(PLUGIN_DIR, ".claude-plugin", "icon.png")
    assert os.path.isfile(icon_path)
    assert os.path.getsize(icon_path) <= 2 * 1024 * 1024

    readme_path = os.path.join(PLUGIN_DIR, "README.md")
    assert os.path.isfile(readme_path)

    skill_md_path = os.path.join(PLUGIN_DIR, "skills", "cyberskill-org-standards", "SKILL.md")
    assert os.path.isfile(skill_md_path)
    with open(skill_md_path, encoding="utf-8") as f:
        raw = f.read()
    m = re.match(r"^---\n(.*?)\n---\n", raw, flags=re.S)
    assert m, "SKILL.md missing YAML frontmatter"
    fm = yaml.safe_load(m.group(1))
    assert fm.get("name") == "cyberskill-org-standards"
    desc = fm.get("description", "")
    assert 0 < len(desc) <= 1024


def test_agent_files_and_starter_templates_exist() -> None:
    """Verify root AGENTS.md/CLAUDE.md and starter templates exist."""
    for rel in (
        "AGENTS.md",
        "CLAUDE.md",
        os.path.join("templates", "AGENTS.md"),
        os.path.join("templates", "CLAUDE.md"),
        os.path.join("templates", "CLA.md"),
    ):
        assert os.path.isfile(os.path.join(REPO_ROOT, rel)), f"Missing {rel}"

    with open(os.path.join(REPO_ROOT, "CLAUDE.md"), encoding="utf-8") as f:
        assert f.read().strip() == "@AGENTS.md"


def test_workflow_templates_valid_yaml_and_properties() -> None:
    """Verify every workflow-templates/*.yml is valid YAML with companion .properties.json."""
    yml_files = sorted(glob.glob(os.path.join(REPO_ROOT, "workflow-templates", "*.yml")))
    assert len(yml_files) >= 4
    for yml_path in yml_files:
        with open(yml_path, encoding="utf-8") as f:
            text = f.read()
        assert text.startswith("---\n"), f"{yml_path} must start with ---"
        assert text.endswith("\n"), f"{yml_path} must end with newline"
        for idx, line in enumerate(text.splitlines(), 1):
            assert not line.endswith((" ", "\t")), f"{yml_path}:{idx} has trailing whitespace"
        data = yaml.safe_load(text)
        assert isinstance(data, dict) and "jobs" in data

        stem = os.path.splitext(yml_path)[0]
        props_path = f"{stem}.properties.json"
        assert os.path.isfile(props_path), f"Missing properties file: {props_path}"
        with open(props_path, encoding="utf-8") as pf:
            props = json.load(pf)
        assert props.get("name") and props.get("description")
