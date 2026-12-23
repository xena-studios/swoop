#!/usr/bin/env python3
"""Compare the benchmark's fixed-angle screenshots of two runs.

    compare.py <screenshots dir> <base label> <other label> <max % of pixels that may differ>

Prints the share of differing pixels per angle and exits 1 if any angle exceeds the limit.
A pixel "differs" when any colour channel moves by more than 2 (GPU rounding noise).
Needs Pillow (pip install pillow).
"""
import glob
import os
import sys

from PIL import Image, ImageChops


def main():
    shots, base, other, limit = sys.argv[1], sys.argv[2], sys.argv[3], float(sys.argv[4])
    base_files = sorted(glob.glob(os.path.join(shots, f"bench-{base}-*.png")))
    if not base_files:
        print(f"  no screenshots for {base}")
        return 1
    worst = 0.0
    parts = []
    for bf in base_files:
        angle = bf.rsplit("-", 1)[1][:-4]
        of = os.path.join(shots, f"bench-{other}-{angle}.png")
        if not os.path.exists(of):
            print(f"  missing {os.path.basename(of)}")
            return 1
        a = Image.open(bf).convert("RGB")
        b = Image.open(of).convert("RGB")
        if a.size != b.size:
            print(f"  {angle}: different sizes {a.size} vs {b.size}")
            return 1
        diff = ImageChops.difference(a, b).convert("L").point(lambda v: 255 if v > 2 else 0)
        changed = diff.histogram()[255]
        pct = 100.0 * changed / (a.size[0] * a.size[1])
        worst = max(worst, pct)
        parts.append(f"{angle}°:{pct:.3f}%")
        if changed:
            diff.save(os.path.join(shots, f"diff-{base}-vs-{other}-{angle}.png"))
    status = "ok" if worst <= limit else "FAIL"
    print(f"  {other:24} max {worst:.3f}%  [{status}]  " + " ".join(parts))
    return 0 if worst <= limit else 1


if __name__ == "__main__":
    sys.exit(main())
