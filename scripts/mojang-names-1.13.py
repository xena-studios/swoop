#!/usr/bin/env python3
"""Mojang-style names for Minecraft 1.13.2, which has no official mappings.

mods/modern compiles against the game with Mojang's names (1.14.4 and later). For the 1.13.2
nodes this script makes a Tiny v2 file (official, intermediary, named) whose "named" column is
1.14.4's Mojang name of the same class, field or method, matched through Ornithe's Calamus
intermediary (gen2), which gives a class or member one name in every version it exists in.
What 1.14.4 doesn't have keeps its Legacy Yarn name (Legacy Fabric's 1.13.2 Yarn), else its
intermediary name. "intermediary" is Legacy Fabric's 1.13.2 intermediary, which Legacy Fabric
runs with.

    scripts/mojang-names-1.13.py <out.jar>

Downloads its inputs (cached next to the output) and writes a jar holding
mappings/mappings.tiny, which Loom takes as the node's mappings. See docs/modern-status.md,
"Minecraft 1.13.2".
"""
import json
import os
import sys
import urllib.request
import zipfile

INPUTS = {
    "cal13": "https://maven.ornithemc.net/releases/net/ornithemc/calamus-intermediary-gen2/1.13.2/calamus-intermediary-gen2-1.13.2-v2.jar",
    "cal14": "https://maven.ornithemc.net/releases/net/ornithemc/calamus-intermediary-gen2/1.14.4/calamus-intermediary-gen2-1.14.4-v2.jar",
    "lf13": "https://repo.legacyfabric.net/repository/legacyfabric/net/legacyfabric/intermediary/1.13.2/intermediary-1.13.2-v2.jar",
    "yarn13": "https://repo.legacyfabric.net/repository/legacyfabric/net/legacyfabric/yarn/1.13.2+build.604/yarn-1.13.2+build.604-v2.jar",
    # Mojang's 1.14.4 client mappings (from the 1.14.4 version JSON).
    "moj14": "https://piston-data.mojang.com/v1/objects/6073e4ba6949217eb708c4512be2ccc1850a603f/client.txt",
}


def fetch(cache, key):
    url = INPUTS[key]
    path = os.path.join(cache, key + (".txt" if url.endswith(".txt") else ".jar"))
    if not os.path.isfile(path):
        with urllib.request.urlopen(url) as r, open(path + ".part", "wb") as f:
            f.write(r.read())
        os.replace(path + ".part", path)
    if path.endswith(".jar"):
        with zipfile.ZipFile(path) as z:
            return z.read("mappings/mappings.tiny").decode()
    with open(path, encoding="utf-8") as f:
        return f.read()


def read_tiny(text):
    """Two-namespace Tiny v2: {cls: (name, {(m, desc): name}, {(f, desc): name})}."""
    classes = {}
    cur = None
    for line in text.splitlines()[1:]:
        parts = line.split("\t")
        if parts[0] == "c":
            cur = (parts[2], {}, {})
            classes[parts[1]] = cur
        elif len(parts) >= 5 and parts[0] == "" and parts[1] in ("m", "f") and cur is not None:
            (cur[1] if parts[1] == "m" else cur[2])[(parts[3], parts[2])] = parts[4]
    return classes


PRIM = {"void": "V", "boolean": "Z", "byte": "B", "char": "C", "short": "S", "int": "I",
        "long": "J", "float": "F", "double": "D"}


def read_proguard(text):
    """Mojang's mappings: obf class -> (named, {(obf m, named desc): name}, {(obf f): name})."""
    out = {}
    cur = None
    for line in text.splitlines():
        if not line or line.startswith("#"):
            continue
        if not line.startswith(" "):
            named, obf = line.rstrip(":").split(" -> ")
            cur = (named.replace(".", "/"), [], [])
            out[obf.replace(".", "/")] = cur
            continue
        left, obf = line.strip().split(" -> ")
        if "(" in left:
            left = left.split(":")[-1]
            ret, rest = left.split(" ", 1)
            name, args = rest.split("(", 1)
            args = args.rstrip(")")
            cur[1].append((obf, name, ret, [a for a in args.split(",") if a]))
        else:
            typ, name = left.split(" ")
            cur[2].append((obf, name, typ))
    return out


def main():
    out_jar = sys.argv[1]
    cache = os.path.join(os.path.dirname(os.path.abspath(out_jar)), "mojang-names-cache")
    os.makedirs(cache, exist_ok=True)
    cal13 = read_tiny(fetch(cache, "cal13"))
    cal14 = read_tiny(fetch(cache, "cal14"))
    lf13 = read_tiny(fetch(cache, "lf13"))
    yarn = read_tiny(fetch(cache, "yarn13"))  # intermediary -> named
    moj = read_proguard(fetch(cache, "moj14"))

    named_to_obf14 = {v[0]: k for k, v in moj.items()}

    def obf_type(t):
        dims = 0
        while t.endswith("[]"):
            dims += 1
            t = t[:-2]
        if t in PRIM:
            d = PRIM[t]
        else:
            t = t.replace(".", "/")
            d = "L" + named_to_obf14.get(t, t) + ";"
        return "[" * dims + d

    # Calamus ids (1.14.4) -> Mojang names.
    cal_cls, cal_m, cal_f = {}, {}, {}
    for obf, (named, methods, fields) in moj.items():
        c = cal14.get(obf)
        if c is None:
            continue
        cal_cls[c[0]] = named
        for mobf, name, ret, args in methods:
            if name in ("<init>", "<clinit>"):
                continue
            desc = "(" + "".join(obf_type(a) for a in args) + ")" + obf_type(ret)
            cid = c[1].get((mobf, desc))
            if cid is not None:
                cal_m[cid] = name
        for fobf, name, typ in fields:
            for (fo, fd), cid in c[2].items():
                if fo == fobf and fd == obf_type(typ):
                    cal_f[cid] = name

    # Yarn names by intermediary name.
    y_cls = {k: v[0] for k, v in yarn.items()}
    y_m, y_f = {}, {}
    for v in yarn.values():
        for (n, _), named in v[1].items():
            y_m[n] = named
        for (n, _), named in v[2].items():
            y_f[n] = named

    stats = {"class": [0, 0], "method": [0, 0], "field": [0, 0]}
    cls_named = {}
    taken = set()
    for obf in sorted(set(cal13) | set(lf13)):
        cid = cal13.get(obf, (None,))[0]
        inter = lf13.get(obf, (obf,))[0]
        named = cal_cls.get(cid)
        if named is not None and named not in taken:
            stats["class"][0] += 1
        else:
            named = y_cls.get(inter, inter)
            if named in taken:
                named = inter
            stats["class"][1] += 1
        taken.add(named)
        cls_named[obf] = (inter, named)

    lines = ["tiny\t2\t0\tofficial\tintermediary\tnamed"]
    for obf in sorted(cls_named):
        inter, named = cls_named[obf]
        lines.append(f"c\t{obf}\t{inter}\t{named}")
        c13 = cal13.get(obf, (None, {}, {}))
        l13 = lf13.get(obf, (None, {}, {}))
        for kind, idx, by_cal, by_yarn in (("m", 1, cal_m, y_m), ("f", 2, cal_f, y_f)):
            used = set()
            # Only what the intermediary names: an override inherits its declaration's name
            # (listing it again could give it another one, which remapping can't resolve).
            for key in sorted(l13[idx]):
                name, desc = key
                mi = l13[idx].get(key, name)
                mn = by_cal.get(c13[idx].get(key))
                if mn is not None and (mn, desc if kind == "m" else "") not in used:
                    stats["method" if kind == "m" else "field"][0] += 1
                else:
                    mn = by_yarn.get(mi, mi)
                    if (mn, desc if kind == "m" else "") in used:
                        mn = mi
                    stats["method" if kind == "m" else "field"][1] += 1
                used.add((mn, desc if kind == "m" else ""))
                lines.append(f"\t{kind}\t{desc}\t{name}\t{mi}\t{mn}")
    with zipfile.ZipFile(out_jar, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("mappings/mappings.tiny", "\n".join(lines) + "\n")
    for k, (m, f) in stats.items():
        print(f"{k}: {m} Mojang names from 1.14.4, {f} Yarn or intermediary")


if __name__ == "__main__":
    main()
