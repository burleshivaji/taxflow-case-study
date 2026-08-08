"""Line the markdown tables up in the source, not just in the rendered page.

The tick and cross are East Asian "wide" characters: a terminal gives them two
columns, so padding by len() leaves every emoji column a character short and
drifting further right with each row. Widths here are counted the way a
monospace font actually draws them.

Prose tables are left alone. Padding a column of full sentences to its widest
row produces 200-character lines, which is worse than the problem.
"""

import re
import sys
import unicodedata

MAX_WIDTH = 125


def width(s: str) -> int:
    return sum(2 if unicodedata.east_asian_width(c) in "WF" else 1 for c in s)


def pad(s: str, target: int) -> str:
    return s + " " * (target - width(s))


def cells(line: str) -> list[str]:
    return [c.strip() for c in line.strip().strip("|").split("|")]


def is_divider(line: str) -> bool:
    return bool(re.fullmatch(r"\|[\s:\-|]+\|", line.strip()))


def align_table(rows: list[str]) -> list[str]:
    grid = [cells(r) for r in rows]
    divider = 1 if len(grid) > 1 and is_divider(rows[1]) else None
    if divider is None:
        return rows

    cols = max(len(r) for r in grid)
    for r in grid:
        r.extend([""] * (cols - len(r)))

    # The divider carries the alignment, not content, so it never sets a width.
    widths = [
        max(width(grid[i][c]) for i in range(len(grid)) if i != divider)
        for c in range(cols)
    ]

    if sum(widths) + 3 * cols + 1 > MAX_WIDTH:
        return rows

    out = []
    for i, row in enumerate(grid):
        if i == divider:
            parts = []
            for c, w in enumerate(widths):
                spec = grid[i][c]
                left, right = spec.startswith(":"), spec.endswith(":")
                if left and right:
                    parts.append(":" + "-" * (w - 2 + 2) + ":")
                elif right:
                    parts.append("-" * (w + 1) + ":")
                else:
                    parts.append("-" * (w + 2))
            out.append("|" + "|".join(parts) + "|")
        else:
            out.append("| " + " | ".join(pad(row[c], widths[c]) for c in range(cols)) + " |")
    return out


def main(path: str) -> None:
    lines = open(path, encoding="utf-8").read().split("\n")
    out, block, changed = [], [], 0

    def flush():
        nonlocal changed
        if not block:
            return
        fixed = align_table(block)
        if fixed != block:
            changed += 1
        out.extend(fixed)
        block.clear()

    for line in lines:
        if line.strip().startswith("|") and line.strip().endswith("|"):
            block.append(line)
        else:
            flush()
            out.append(line)
    flush()

    open(path, "w", encoding="utf-8").write("\n".join(out))
    print(f"{path}: {changed} table(s) aligned")


if __name__ == "__main__":
    for p in sys.argv[1:]:
        main(p)
