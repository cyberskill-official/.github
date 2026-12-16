#!/usr/bin/env python3
"""Extract release title and notes body for `## v<version>` from RELEASE_NOTES.md."""

from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path


def extract_release_notes(
    notes_path: str | Path,
    version: str,
    *,
    tag: str = "",
    include_title_suffix: bool = False,
    install_header: str = "",
) -> tuple[str, str]:
    """Return `(title, notes_markdown)` for `version` from `notes_path`."""
    ver = str(version or "").strip().lstrip("vV")
    if not ver:
        raise ValueError("version must not be empty")

    path = Path(notes_path)
    if not path.is_file():
        raise FileNotFoundError(f"Release notes file not found: {path}")

    text = path.read_text(encoding="utf-8")
    pattern = re.compile(
        rf"^## v{re.escape(ver)}(?:$|[ \t]+([^\n]*))\r?\n([\s\S]*?)(?=^## |\Z)",
        re.MULTILINE,
    )
    match = pattern.search(text)
    if not match:
        raise ValueError(f"{path} is missing section '## v{ver}'")

    suffix = (match.group(1) or "").strip()
    raw_body = match.group(2)
    cleaned_lines = [line for line in raw_body.splitlines() if line.strip() != "---"]
    body = "\n".join(cleaned_lines).strip()
    if not body:
        raise ValueError(f"{path} section '## v{ver}' has an empty body")

    base_tag = str(tag or "").strip() or f"v{ver}"
    title = f"{base_tag} {suffix}".strip() if (include_title_suffix and suffix) else base_tag

    header = str(install_header or "").strip()
    notes_md = f"{header}\n\n{body}\n" if header else f"{body}\n"
    return title, notes_md


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Extract release notes for a specific version.")
    parser.add_argument("--notes-path", required=True, help="Path to RELEASE_NOTES.md")
    parser.add_argument("--version", required=True, help="Release version without leading v")
    parser.add_argument("--tag", default="", help="Git tag used as base release title")
    parser.add_argument(
        "--include-title-suffix",
        default="false",
        help="Include heading text after '## v<version>' in title ('true' or 'false')",
    )
    parser.add_argument("--install-header", default="", help="Optional header line prepended to release notes")
    parser.add_argument("--out-notes", required=True, help="Output path for rendered release notes markdown")
    parser.add_argument("--out-title", default="", help="Optional output path for release title")
    args = parser.parse_args(argv)

    include_suffix = str(args.include_title_suffix).strip().lower() == "true"
    try:
        title, notes_md = extract_release_notes(
            args.notes_path,
            args.version,
            tag=args.tag,
            include_title_suffix=include_suffix,
            install_header=args.install_header,
        )
    except Exception as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1

    Path(args.out_notes).write_text(notes_md, encoding="utf-8")
    if args.out_title:
        Path(args.out_title).write_text(title, encoding="utf-8")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
