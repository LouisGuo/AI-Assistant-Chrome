#!/usr/bin/env python3
"""
统计本项目有效代码文件，每类文件个数，每类文件代码总行数。
使用 git ls-files 获取所有被跟踪的文件，自动排除 .gitignore 中忽略的文件。
"""

from __future__ import annotations

import subprocess
import sys
import unicodedata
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


def display_width(s: str) -> int:
    """计算字符串的终端显示宽度（CJK 字符占 2 列）"""
    w = 0
    for ch in s:
        w += 2 if unicodedata.east_asian_width(ch) in ("W", "F") else 1
    return w


def pad_to_width(s: str, width: int, align: str = "left") -> str:
    """按显示宽度补齐字符串"""
    cur = display_width(s)
    padding = max(0, width - cur)
    if align == "left":
        return s + " " * padding
    elif align == "right":
        return " " * padding + s
    else:
        raise ValueError(f"Unknown align: {align}")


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

        if filepath.name == "package-lock.json":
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

    col1_w, col2_w, col3_w, col4_w = 18, 8, 10, 6

    print()
    print(f"{pad_to_width('类型', col1_w)} {pad_to_width('文件数', col2_w, 'right')} {pad_to_width('行数', col3_w, 'right')}  {pad_to_width('占比', col4_w)}")
    print("-" * 48)

    for ext, stats in sorted_stats:
        pct = stats["lines"] / total_lines * 100 if total_lines else 0
        lines_fmt = f'{stats["lines"]:,}'
        pct_fmt = f"{pct:>5.1f}%"
        print(f"{pad_to_width(ext, col1_w)} {pad_to_width(str(stats['count']), col2_w, 'right')} {pad_to_width(lines_fmt, col3_w, 'right')}  {pad_to_width(pct_fmt, col4_w)}")

    print("-" * 48)
    total_lines_fmt = f"{total_lines:,}"
    print(f"{pad_to_width('合计', col1_w)} {pad_to_width(str(total_files), col2_w, 'right')} {pad_to_width(total_lines_fmt, col3_w, 'right')}")


if __name__ == "__main__":
    main()
