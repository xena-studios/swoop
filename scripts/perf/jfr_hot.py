#!/usr/bin/env python3
"""Where the client thread's time goes in a Java Flight Recorder recording (docs/perf.md).

    jfr_hot.py <recording.jfr> [--thread "Render thread"] [--top 40] [--match LevelRenderer,Entity]
               [--names srg.tsv]

Reads the execution samples (`jfr print --json --events jdk.ExecutionSample`; the `jfr` tool of
the JDK on PATH or JAVA_HOME) of one thread and prints, per method, the share of samples it's on
the stack for (inclusive) and on top of (self). With --match, only methods whose class or name
contains one of the words. The recordings come from SWOOP_BENCH_JFR (scripts/perf-check-forge.sh),
one per measured phase. Forge 1.17 to 1.20.4 run with SRG method names (m_109599_); --names
takes a file of "srg<TAB>Class.method" lines to print Mojang's names instead.
"""
import collections
import json
import os
import shutil
import subprocess
import sys


def main():
    args = sys.argv[1:]
    path = args[0]
    thread = "Render thread"
    top = 40
    match = None
    names = {}
    i = 1
    while i < len(args):
        if args[i] == "--thread":
            thread = args[i + 1]
            i += 2
        elif args[i] == "--top":
            top = int(args[i + 1])
            i += 2
        elif args[i] == "--names":
            for line in open(args[i + 1]):
                k, _, v = line.rstrip("\n").partition("\t")
                names[k] = v
            i += 2
        elif args[i] == "--match":
            match = args[i + 1].split(",")
            i += 2
        else:
            sys.exit("unknown option " + args[i])
    jfr = shutil.which("jfr") or os.path.join(os.environ.get("JAVA_HOME", ""), "bin", "jfr")
    out = subprocess.run([jfr, "print", "--json", "--stack-depth", "128", "--events", "jdk.ExecutionSample", path],
                         capture_output=True, text=True, check=True).stdout
    events = json.loads(out)["recording"]["events"]
    inclusive = collections.Counter()
    self_time = collections.Counter()
    n = 0
    for e in events:
        v = e["values"]
        t = v.get("sampledThread") or {}
        if (t.get("javaName") or t.get("osName")) != thread:
            continue
        frames = (v.get("stackTrace") or {}).get("frames") or []
        if not frames:
            continue
        n += 1
        seen = set()
        for k, f in enumerate(frames):
            m = f["method"]
            name = names.get(m["name"]) or (m["type"]["name"].split("/")[-1].replace("$", ".") + "." + m["name"])
            if k == 0:
                self_time[name] += 1
            if name not in seen:
                seen.add(name)
                inclusive[name] += 1
    if n == 0:
        sys.exit(f"no samples for thread {thread!r}")
    print(f"{n} samples on {thread!r} ({path})")
    print(f"{'incl':>6} {'self':>6}  method")
    rows = inclusive.most_common()
    shown = 0
    for name, count in rows:
        if match and not any(w in name for w in match):
            continue
        print(f"{100 * count / n:5.1f}% {100 * self_time[name] / n:5.1f}%  {name}")
        shown += 1
        if shown >= top:
            break


if __name__ == "__main__":
    main()
