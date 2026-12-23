#!/usr/bin/env python3
"""Summarise benchmark results: report.py <results dir> <baseline label> <label>..."""
import json
import os
import sys


def load(d, label):
    p = os.path.join(d, label + ".json")
    return json.load(open(p)) if os.path.exists(p) else None


def main():
    d, base_label, labels = sys.argv[1], sys.argv[2], sys.argv[3:]
    base = load(d, base_label)
    cols = f"{'run':16} {'perf modules':44} {'load':>5} {'start ms':>8} {'chunks ms':>9} {'heap MB':>7} | {'cpu ms/f':>8} {'fps':>6} {'1% low':>6} {'p99 ms':>6} {'alloc MB/s':>10} {'KB/frame':>8} {'all thr':>7} | {'F3 fps':>6} {'F3 1%':>6}"
    print(cols)
    for label in [base_label] + labels:
        r = load(d, label)
        if r is None:
            print(f"{label:16} NO RESULT")
            continue
        w, g = r.get("world") or {}, r.get("gui") or {}
        print(f"{label:16} {r['perf']:44} {r.get('load_avg', 0):5.1f} {r['startup_ms']:8} {r['chunks_ms']:9} {r['retained_heap_mb']:7} | "
              f"{w.get('cpu_ms_frame', 0):8.2f} {w.get('avg_fps', 0):6.1f} {w.get('low1_fps', 0):6.1f} {w.get('p99_ms', 0):6.1f} {w.get('alloc_mb_s', 0):10.1f} {1024 * w.get('alloc_mb_s', 0) / max(w.get('avg_fps', 1), 1):8.0f} {w.get('alloc_all_mb_s', 0):7.1f} | "
              f"{g.get('avg_fps', 0):6.1f} {g.get('low1_fps', 0):6.1f}")
    if base and base.get("world"):
        for label in labels:
            r = load(d, label)
            if r and r.get("world"):
                gain = 100.0 * (r["world"]["avg_fps"] / base["world"]["avg_fps"] - 1)
                low = 100.0 * (r["world"]["low1_fps"] / base["world"]["low1_fps"] - 1)
                print(f"{label}: avg fps {gain:+.0f}%, 1% lows {low:+.0f}% vs {base_label}")


if __name__ == "__main__":
    main()
