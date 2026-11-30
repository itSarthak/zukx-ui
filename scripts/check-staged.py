#!/usr/bin/env python3
"""Run the frontend checks against files in the Git index."""

from pathlib import Path
import os
import subprocess
import sys
from tempfile import TemporaryDirectory


def main() -> int:
    root = Path(__file__).resolve().parents[1]
    tools = root / "node_modules" / ".bin"
    eslint = tools / "eslint"
    prettier = tools / "prettier"
    if not eslint.is_file() or not prettier.is_file():
        print("Install the frontend dependencies with npm ci before committing.", file=sys.stderr)
        return 1

    changes = subprocess.check_output(
        ["git", "diff", "--cached", "--name-only", "--diff-filter=ACMR", "-z"],
        cwd=root,
    )
    files = [os.fsdecode(name) for name in changes.split(b"\0") if name]
    if not files:
        return 0

    with TemporaryDirectory(prefix="zukx-frontend-index-") as directory:
        snapshot = Path(directory)
        subprocess.run(
            ["git", "checkout-index", "--all", f"--prefix={snapshot}/"],
            check=True,
            cwd=root,
        )
        (snapshot / "node_modules").symlink_to(root / "node_modules", target_is_directory=True)
        files = [name for name in files if (snapshot / name).is_file()]
        lint = [name for name in files if Path(name).suffix in {".js", ".jsx", ".mjs", ".cjs", ".ts", ".tsx", ".mts", ".cts"}]

        if lint:
            result = subprocess.run([str(eslint), "--", *lint], cwd=snapshot)
            if result.returncode:
                return result.returncode
        if files:
            return subprocess.run(
                [str(prettier), "--check", "--ignore-unknown", "--", *files],
                cwd=snapshot,
            ).returncode
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
