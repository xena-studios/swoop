#!/usr/bin/env python3
"""Summarise modern benchmark runs (scripts/bench-modern.sh, scripts/perf-check-modern.sh):

    report_modern.py [--base CONFIG] <results dir> <label>...

Prints one row per run, then per config the median of each number and the change against
the base config (default B: FO as Prism launches it; perf-check-modern.sh passes V). Primary numbers on a shared machine: client-thread CPU
ms per frame and 1% lows; FPS only between runs taken at similar load (docs/bench-modern.md).
"""
import json
import os
import statistics
import sys

PHASES = ("world", "terrain", "gui")
# (key, header, format, higher is better)
COLS = (
    ("avg_fps", "fps", "{:7.1f}", True),
    ("low1_fps", "1% low", "{:7.1f}", True),
    ("p99_ms", "p99 ms", "{:7.2f}", False),
    ("cpu_ms_frame", "cpu ms/f", "{:8.2f}", False),
    ("proc_cpu_ms_frame", "proc ms/f", "{:9.2f}", False),
    ("alloc_kb_frame", "KB/frame", "{:8.0f}", False),
)


def load(d, label):
    p = os.path.join(d, label + ".json")
    return json.load(open(p)) if os.path.exists(p) else None


def main():
    args = sys.argv[1:]
    base = "B"
    if args and args[0] == "--base":  # the config the others are compared with (perf-check-modern.sh: V)
        base, args = args[1], args[2:]
    d, labels = args[0], args[1:]
    runs = []
    for label in labels:
        r = load(d, label)
        if r is None:
            print(f"{label:16} NO RESULT")
            continue
        runs.append(r)
    if not runs:
        return 1
    for phase in PHASES:
        print(f"\n[{phase}]")
        print(f"{'run':14} {'cfg':3} {'load':>5} " + " ".join(f"{h:>{len(f.format(0))}}" for _, h, f, _ in COLS))
        for r in runs:
            p = r.get(phase) or {}
            print(f"{r['label']:14} {r.get('config', '?'):3} {r.get('load_avg', 0):5.1f} "
                  + " ".join(f.format(p.get(k, 0)) for k, _, f, _ in COLS))
    print(f"\n{'run':14} {'cfg':3} {'mods':>4} {'startup ms':>10} {'chunks ms':>9} {'heap MB':>7} {'peak MB':>7} {'max MB':>6}  jvm")
    for r in runs:
        print(f"{r['label']:14} {r.get('config', '?'):3} {r.get('mods', 0):4} {r['startup_ms']:10} {r['chunks_ms']:9} "
              f"{r['retained_heap_mb']:7} {r.get('peak_heap_mb', 0):7} {r.get('max_heap_mb', 0):6}  {r.get('java', '')}")

    configs = sorted({r.get("config", "?") for r in runs})
    med = {}
    for c in configs:
        rs = [r for r in runs if r.get("config") == c]
        m = {"n": len(rs), "load": statistics.median(r.get("load_avg", 0) for r in rs)}
        for k in ("startup_ms", "chunks_ms", "retained_heap_mb", "peak_heap_mb"):
            m[k] = statistics.median(r.get(k, 0) for r in rs)
        for phase in PHASES:
            for k, _, _, _ in COLS:
                vals = [r[phase][k] for r in rs if r.get(phase)]
                m[(phase, k)] = statistics.median(vals) if vals else 0
        med[c] = m
    print("\nMedians per config" + (f" (change vs {base})" if base in med else ""))
    for phase in PHASES:
        print(f"[{phase}]  " + "  ".join(f"{h}" for _, h, _, _ in COLS))
        for c in configs:
            m = med[c]
            cells = []
            for k, _, f, _ in COLS:
                v = m[(phase, k)]
                cell = f.format(v).strip()
                if c != base and base in med and med[base][(phase, k)]:
                    cell += f" ({100.0 * (v / med[base][(phase, k)] - 1):+.0f}%)"
                cells.append(cell)
            print(f"  {c} (n={m['n']}, load {m['load']:.1f}): " + " | ".join(cells))
    print("[load]")
    for c in configs:
        m = med[c]
        print(f"  {c}: startup {m['startup_ms']:.0f} ms, chunks {m['chunks_ms']:.0f} ms, retained heap {m['retained_heap_mb']:.0f} MB, peak heap {m['peak_heap_mb']:.0f} MB")
    return 0


if __name__ == "__main__":
    sys.exit(main())
