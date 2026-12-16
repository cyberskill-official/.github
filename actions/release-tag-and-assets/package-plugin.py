#!/usr/bin/env python3
"""Package a plugin directory into deterministic .plugin and -plugin.zip archives plus SHA256SUMS.txt."""

from __future__ import annotations

import argparse
import hashlib
import os
import sys
import zipfile
from pathlib import Path

FIXED_ZIP_DATE_TIME = (2026, 1, 1, 0, 0, 0)
SKIP_DIRS = frozenset({".DS_Store", "__pycache__", "node_modules"})
SKIP_FILES = frozenset({".DS_Store"})


def package_plugin(
    plugin_dir: str | Path, plugin_slug: str, tag: str, output_dir: str | Path
) -> tuple[Path, Path, Path]:
    """Create `<slug>-<tag>.plugin`, `<slug>-<tag>-plugin.zip`, and `SHA256SUMS.txt`."""
    slug = str(plugin_slug or "").strip()
    tag_clean = str(tag or "").strip()
    if not slug or "/" in slug or "\\" in slug or slug in (".", ".."):
        raise ValueError(f"Invalid plugin slug: {plugin_slug!r}")
    if not tag_clean or "/" in tag_clean or "\\" in tag_clean or tag_clean in (".", ".."):
        raise ValueError(f"Invalid tag: {tag!r}")

    root = os.fspath(plugin_dir)
    if os.path.islink(root):
        raise ValueError(f"Symlink not permitted at plugin root: {root}")
    if not os.path.isdir(root):
        raise FileNotFoundError(f"Plugin directory not found: {root}")

    entries: list[tuple[str, str]] = []
    for dirpath, dirnames, filenames in os.walk(root, followlinks=False):
        for d in dirnames:
            dp = os.path.join(dirpath, d)
            if os.path.islink(dp):
                raise ValueError(f"Symlink directory not permitted inside plugin archive: {dp}")
        dirnames[:] = sorted(d for d in dirnames if d not in SKIP_DIRS)
        for fname in sorted(filenames):
            if fname in SKIP_FILES:
                continue
            full = os.path.join(dirpath, fname)
            if os.path.islink(full):
                raise ValueError(f"Symlink file not permitted inside plugin archive: {full}")
            rel = os.path.relpath(full, root).replace(os.sep, "/")
            entries.append((full, rel))

    entries.sort(key=lambda item: item[1])
    if not any(rel == ".claude-plugin/plugin.json" for _, rel in entries):
        raise ValueError("Missing .claude-plugin/plugin.json at plugin archive root")

    out_root = Path(output_dir)
    out_root.mkdir(parents=True, exist_ok=True)
    plugin_path = out_root / f"{slug}-{tag_clean}.plugin"
    zip_path = out_root / f"{slug}-{tag_clean}-plugin.zip"
    sums_path = out_root / "SHA256SUMS.txt"

    for out_path in (plugin_path, zip_path):
        with zipfile.ZipFile(out_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
            for full, rel in entries:
                info = zipfile.ZipInfo(rel, date_time=FIXED_ZIP_DATE_TIME)
                info.compress_type = zipfile.ZIP_DEFLATED
                info.external_attr = (os.stat(full).st_mode & 0o777) << 16
                with open(full, "rb") as fh:
                    zf.writestr(info, fh.read())

    sum_lines: list[str] = []
    for archive_path in (plugin_path, zip_path):
        digest = hashlib.sha256(archive_path.read_bytes()).hexdigest()
        sum_lines.append(f"{digest}  {archive_path.name}")
    sums_path.write_text("\n".join(sum_lines) + "\n", encoding="utf-8")

    print(f"Packaged {len(entries)} files into {plugin_path.name} and {zip_path.name}")
    return plugin_path, zip_path, sums_path


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Package CyberSkill plugin release archives.")
    parser.add_argument("--plugin-dir", required=True, help="Source plugin directory")
    parser.add_argument("--plugin-slug", required=True, help="Plugin filename slug")
    parser.add_argument("--tag", required=True, help="Release git tag (e.g. v2026.12.1)")
    parser.add_argument("--output-dir", required=True, help="Output directory for archives and SHA256SUMS.txt")
    args = parser.parse_args(argv)

    try:
        package_plugin(args.plugin_dir, args.plugin_slug, args.tag, args.output_dir)
    except Exception as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
