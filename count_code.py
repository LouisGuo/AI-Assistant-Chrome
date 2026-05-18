#!/usr/bin/env python3
"""
统计本项目有效代码文件，每类文件个数，每类文件代码总行数。
使用 git ls-files 获取所有被跟踪的文件，自动排除 .gitignore 中忽略的文件。
"""

from __future__ import annotations

import subprocess
import sys
from collections import defaultdict
from pathlib import Path

# 统计的代码文件扩展名
CODE_EXTS = {
    ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs",
    ".py", ".pyw",
    ".css", ".scss", ".sass", ".less",
    ".html", ".htm",
    ".json", ".jsonc",
    ".md", ".markdown",
    ".yaml", ".yml", ".toml", ".ini", ".cfg",
    ".sh", ".bash", ".zsh",
    ".xml", ".svg",
    ".sql",
    ".graphql", ".gql",
    ".proto",
    ".env",            # .env / .env.* 统一归为 .env
}

# 无扩展名的常见代码文件名
CODE_NO_EXT = {
    "Dockerfile", "Makefile", "Gemfile", "Rakefile",
    "LICENSE", "CHANGELOG", "CONTRIBUTING",
}


def is_env_file(name: str) -> bool:
    """判断是否为 .env 系列文件"""
    return name.startswith(".env")


def classify_ext(filepath: Path) -> str | None:
    """返回文件归类扩展名，若不是代码文件则返回 None"""
    name = filepath.name
    suffix = filepath.suffix.lower()

    if is_env_file(name):
        return ".env"

    if suffix in CODE_EXTS:
        return suffix

    if suffix == "" and name in CODE_NO_EXT:
        return "(无扩展名)"

    return None


def is_binary(filepath: Path) -> bool:
    """通过检测空字节判断是否为二进制文件"""
    try:
        with open(filepath, "rb") as f:
            chunk = f.read(8192)
            return b"\x00" in chunk
    except Exception:
        return True


def count_lines(filepath: Path) -> int:
    """统计文件行数"""
    try:
        with open(filepath, "r", encoding="utf-8", errors="ignore") as f:
            return sum(1 for _ in f)
    except Exception:
        return 0


def main():
    project_root = Path(__file__).resolve().parent

    result = subprocess.run(
        ["git", "ls-files"],
        capture_output=True,
        text=True,
        cwd=project_root,
    )
    if result.returncode != 0:
        print("Error: git ls-files failed", file=sys.stderr)
        sys.exit(1)

    files = [f.strip() for f in result.stdout.strip().split("\n") if f.strip()]

    ext_stats: dict[str, dict] = defaultdict(lambda: {"count": 0, "lines": 0})

    for f in files:
        filepath = project_root / f
        if not filepath.is_file():
            continue

        ext = classify_ext(filepath)
        if ext is None:
            continue

        if is_binary(filepath):
            continue

        line_count = count_lines(filepath)
        ext_stats[ext]["count"] += 1
        ext_stats[ext]["lines"] += line_count

    sorted_stats = sorted(ext_stats.items(), key=lambda x: x[1]["count"], reverse=True)

    total_files = sum(s["count"] for s in ext_stats.values())
    total_lines = sum(s["lines"] for s in ext_stats.values())

    print(f"\n{'类型':<18} {'文件数':>8} {'行数':>10}  {'占比':>6}")
    print("-" * 48)

    for ext, stats in sorted_stats:
        pct = stats["lines"] / total_lines * 100 if total_lines else 0
        print(f"{ext:<18} {stats['count']:>8} {stats['lines']:>10,}  {pct:>5.1f}%")

    print("-" * 48)
    print(f"{'合计':<18} {total_files:>8} {total_lines:>10,}")


if __name__ == "__main__":
    main()
