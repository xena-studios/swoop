#!/usr/bin/env python3
"""Check a Swoop mod jar against a Minecraft version before running it there.

    scripts/modern-refcheck.py <intermediary client jar> <mod jar>...

Lists what a jar (intermediary names, as Loom builds it) needs from the game and the game
doesn't have: classes, fields and methods (following superclasses and interfaces), the target
classes and methods of the mixins in the jar's mixin lists, @Shadow members, injector handler
signatures (static or not, parameters) and the calls @At(INVOKE) targets inside the target
method. That's what fails at runtime when a jar built for one patch release runs on another,
or a mixin meets a version whose method changed. scripts/modern-refcheck.sh builds the game
jar for a version and runs this on a node's two jars.
"""
import json
import struct
import sys
import zipfile


def parse(data):
    """Minimal class file parser: constant pool, this/super/interfaces, fields, methods, annotations."""
    off = 8
    count = struct.unpack(">H", data[off:off + 2])[0]
    off += 2
    cp = [None] * count
    i = 1
    while i < count:
        tag = data[off]
        off += 1
        if tag == 1:
            ln = struct.unpack(">H", data[off:off + 2])[0]
            off += 2
            cp[i] = ("utf8", data[off:off + ln].decode("utf-8", "replace"))
            off += ln
        elif tag in (3, 4):
            off += 4
        elif tag in (5, 6):
            off += 8
            i += 1
        elif tag == 7:
            cp[i] = ("class", struct.unpack(">H", data[off:off + 2])[0])
            off += 2
        elif tag == 8:
            off += 2
        elif tag in (9, 10, 11):
            a, b = struct.unpack(">HH", data[off:off + 4])
            cp[i] = ({9: "field", 10: "method", 11: "imethod"}[tag], a, b)
            off += 4
        elif tag == 12:
            a, b = struct.unpack(">HH", data[off:off + 4])
            cp[i] = ("nat", a, b)
            off += 4
        elif tag == 15:
            off += 3
        elif tag == 16:
            off += 2
        elif tag in (17, 18):
            off += 4
        elif tag in (19, 20):
            off += 2
        else:
            raise ValueError("bad tag %d" % tag)
        i += 1

    def utf(k):
        return cp[k][1]

    def cls(k):
        return utf(cp[k][1]) if k else None

    access, this, sup = struct.unpack(">HHH", data[off:off + 6])
    off += 6
    n = struct.unpack(">H", data[off:off + 2])[0]
    off += 2
    ifaces = []
    for _ in range(n):
        ifaces.append(cls(struct.unpack(">H", data[off:off + 2])[0]))
        off += 2

    annotations = []

    full = []

    def read_members(off, is_method=False):
        n = struct.unpack(">H", data[off:off + 2])[0]
        off += 2
        out = []
        for _ in range(n):
            acc, nm, ds, ac = struct.unpack(">HHHH", data[off:off + 8])
            off += 8
            out.append((utf(nm), utf(ds)))
            code = b""
            for _ in range(ac):
                an, al = struct.unpack(">HI", data[off:off + 6])
                if utf(an) in ("RuntimeInvisibleAnnotations", "RuntimeVisibleAnnotations"):
                    annotations.append((utf(nm), data[off + 6:off + 6 + al], utf(ds)))
                if utf(an) == "Code":
                    clen = struct.unpack(">I", data[off + 10:off + 14])[0]
                    code = data[off + 14:off + 14 + clen]
                off += 6 + al
            if is_method:
                full.append((acc, utf(nm), utf(ds), code))
        return off, out

    off, fields = read_members(off)
    off, methods = read_members(off, True)
    n = struct.unpack(">H", data[off:off + 2])[0]
    off += 2
    class_ann = []
    for _ in range(n):
        an, al = struct.unpack(">HI", data[off:off + 6])
        if utf(an) in ("RuntimeInvisibleAnnotations", "RuntimeVisibleAnnotations"):
            class_ann.append(data[off + 6:off + 6 + al])
        off += 6 + al

    refs = []
    for e in cp:
        if e and e[0] in ("field", "method", "imethod"):
            owner = cls(e[1])
            nat = cp[e[2]]
            refs.append((e[0], owner, utf(nat[1]), utf(nat[2])))
    classes = [utf(e[1]) for e in cp if e and e[0] == "class"]
    return {
        "name": cls(this), "super": cls(sup), "ifaces": ifaces,
        "fields": set(fields), "methods": set(methods), "refs": refs, "classes": classes,
        "cp": cp, "class_ann": class_ann, "member_ann": annotations, "full": full,
    }


def strings_in_annotations(info, blobs):
    """Every (element name, string or class) pair in annotation blobs, flattened."""
    cp = info["cp"]
    out = []

    def utf(k):
        return cp[k][1]

    def value(b, o, name):
        tag = chr(b[o])
        o += 1
        if tag in "BCDFIJSZs":
            k = struct.unpack(">H", b[o:o + 2])[0]
            if tag == "s":
                out.append((name, utf(k)))
            return o + 2
        if tag == "e":
            return o + 4
        if tag == "c":
            out.append((name + "#class", utf(struct.unpack(">H", b[o:o + 2])[0])))
            return o + 2
        if tag == "@":
            return ann(b, o, name)
        if tag == "[":
            n = struct.unpack(">H", b[o:o + 2])[0]
            o += 2
            for _ in range(n):
                o = value(b, o, name)
            return o
        raise ValueError(tag)

    def ann(b, o, outer):
        t, n = struct.unpack(">HH", b[o:o + 4])
        o += 4
        typ = utf(t)
        out.append((typ.split("/")[-1].rstrip(";") + ".@", ""))
        for _ in range(n):
            en = struct.unpack(">H", b[o:o + 2])[0]
            o += 2
            o = value(b, o, typ.split("/")[-1].rstrip(";") + "." + utf(en))
        return o

    for blob in blobs:
        n = struct.unpack(">H", blob[0:2])[0]
        o = 2
        for _ in range(n):
            o = ann(blob, o, "")
    return out


def invokes(info, code):
    """(owner, name, desc) of method calls in a method's bytecode (a byte scan: may over-report)."""
    cp = info["cp"]
    out = set()
    for i in range(len(code) - 2):
        if code[i] in (0xb6, 0xb7, 0xb8, 0xb9):
            k = struct.unpack(">H", code[i + 1:i + 3])[0]
            if 0 < k < len(cp) and cp[k] and cp[k][0] in ("method", "imethod"):
                owner = cp[cp[cp[k][1]][1]][1]
                nat = cp[cp[k][2]]
                out.add((owner, cp[nat[1]][1], cp[nat[2]][1]))
    return out


def args_of(desc):
    """Parameter type descriptors of a method descriptor."""
    out = []
    i = 1
    while desc[i] != ")":
        j = i
        while desc[j] == "[":
            j += 1
        if desc[j] == "L":
            j = desc.index(";", j)
        out.append(desc[i:j + 1])
        i = j + 1
    return out


def load_game(path):
    classes = {}
    with zipfile.ZipFile(path) as z:
        for n in z.namelist():
            if n.endswith(".class"):
                try:
                    c = parse(z.read(n))
                    classes[c["name"]] = c
                except Exception:
                    pass  # not a class file this parser reads
    return classes


OBJECT_METHODS = {
    ("getClass", "()Ljava/lang/Class;"), ("hashCode", "()I"), ("equals", "(Ljava/lang/Object;)Z"),
    ("toString", "()Ljava/lang/String;"), ("notify", "()V"), ("notifyAll", "()V"), ("wait", "()V"),
}


def has_member(game, owner, kind, name, desc):
    # java.lang.Object's methods are on every type, interfaces included (called through them as imethods).
    if kind != "field" and (name, desc) in OBJECT_METHODS:
        return True
    c = game.get(owner)
    if c is None:
        return None  # not a game class (JDK, library): unknown
    if (name, desc) in (c["fields"] if kind == "field" else c["methods"]):
        return True
    if kind != "field" and any(m[0] == name and m[1] == desc for m in c["methods"]):
        return True
    unknown = False
    for parent in [c["super"]] + c["ifaces"]:
        if parent is None:
            continue
        r = has_member(game, parent, kind, name, desc)
        if r:
            return True
        if r is None and not parent.startswith("java/lang/Object"):
            unknown = True  # inherited from a library type: can't tell
    return None if unknown else False


INJECTORS = ("Inject", "Redirect", "ModifyArg", "ModifyArgs", "ModifyVariable", "ModifyConstant", "ModifyReturnValue", "WrapOperation")


def check_injector(game, c, n, member, handler_desc, pairs, targets, problems):
    kinds = [k.split(".")[0] for k, v in pairs if k.endswith(".@") and k.split(".")[0] in INJECTORS]
    if not kinds or not targets:
        return
    kind = kinds[0]
    methods = [v for k, v in pairs if k == kind + ".method"]
    at_targets = [v for k, v in pairs if k == "At.target"]
    for t in targets:
        tc = game.get(t)
        if tc is None:
            continue
        for mref in methods:
            mname = mref.split("(")[0]
            mdesc = mref[len(mname):] or None
            cands = [(acc, nm, ds, code) for (acc, nm, ds, code) in tc["full"] if nm == mname and (mdesc is None or ds == mdesc)]
            if not cands:
                continue  # reported elsewhere
            ok_sig = False
            ok_at = not at_targets
            hstatic = any((ha & 8) != 0 for (ha, hn, hd, _) in c["full"] if hn == member and hd == handler_desc)
            for acc, nm, ds, code in cands:
                if kind == "Inject" and ((acc & 8) != 0) != hstatic:
                    problems.append("%s: %s %s static=%s but %s.%s static=%s" % (n, kind, member, hstatic, t, mname, (acc & 8) != 0))
                targs = args_of(ds)
                hargs = args_of(handler_desc)
                if kind == "Inject":
                    cb = [i for i, a in enumerate(hargs) if a.startswith("Lorg/spongepowered/asm/mixin/injection/callback/CallbackInfo")]
                    if cb and hargs[:cb[0]] in (targs, []):
                        ok_sig = True
                else:
                    ok_sig = True  # Redirect/ModifyArg: checked through the invoke below
                if at_targets:
                    calls = invokes(tc, code)
                    for at in at_targets:
                        if not at.startswith("L") or ";" not in at or "(" not in at:
                            ok_at = True
                            continue
                        owner = at[1:at.index(";")]
                        rest = at[at.index(";") + 1:]
                        name, desc = rest[:rest.index("(")], rest[rest.index("("):]
                        if (owner, name, desc) in calls:
                            ok_at = True
            if not ok_sig:
                problems.append("%s: %s %s handler %s doesn't match %s.%s %s" % (n, kind, member, handler_desc, t, mname, [c[2] for c in cands]))
            if not ok_at:
                problems.append("%s: %s %s: %s has no call to %s" % (n, kind, member, mname, at_targets))


def main():
    game = load_game(sys.argv[1])
    problems = []
    for jar in sys.argv[2:]:
        with zipfile.ZipFile(jar) as z:
            listed = set()
            for n in z.namelist():
                if n.endswith(".mixins.json"):
                    j = json.loads(z.read(n))
                    for m in j.get("client", []) + j.get("mixins", []):
                        listed.add(j["package"].replace(".", "/") + "/" + m + ".class")
            for n in z.namelist():
                if not n.endswith(".class"):
                    continue
                if "/mixin/" in n and n not in listed:
                    continue  # a mixin this node leaves out of its list
                c = parse(z.read(n))
                for cl in c["classes"]:
                    base = cl.lstrip("[").lstrip("L").rstrip(";")
                    if base.startswith("net/minecraft/") and base not in game:
                        problems.append("%s: missing class %s" % (n, base))
                for kind, owner, name, desc in c["refs"]:
                    o = owner.lstrip("[").lstrip("L").rstrip(";")
                    if not (o.startswith("net/minecraft/") or o.startswith("com/mojang/blaze3d") or o.startswith("com/mojang/math")):
                        continue
                    if o not in game:
                        continue  # reported as a missing class
                    r = has_member(game, o, kind, name, desc)
                    if r is False:
                        problems.append("%s: missing %s %s.%s %s" % (n, kind, o, name, desc))
                # Mixins: target classes and method names.
                ann = strings_in_annotations(c, c["class_ann"])
                targets = [v for k, v in ann if k.startswith("Mixin.value#class")]
                targets += [v.replace(".", "/") for k, v in ann if k == "Mixin.targets"]
                targets = [t.lstrip("L").rstrip(";") for t in targets]
                for t in targets:
                    if t.startswith("net/minecraft") and t not in game:
                        problems.append("%s: mixin target class %s missing" % (n, t))
                for member, blob, mdesc_self in c["member_ann"]:
                    pairs = strings_in_annotations(c, [blob])
                    check_injector(game, c, n, member, mdesc_self, pairs, targets, problems)
                    for k, v in pairs:
                        if k == "Shadow.@" and targets:
                            ok = False
                            for t in targets:
                                tc = game.get(t)
                                if tc is None or any(nm == member for nm, _ in tc["methods"] | tc["fields"]):
                                    ok = True
                            if not ok:
                                problems.append("%s: @Shadow %s not in %s" % (n, member, targets))
                        if k.endswith(".method") and targets:
                            mname = v.split("(")[0]
                            mdesc = v[len(mname):] or None
                            found = False
                            for t in targets:
                                tc = game.get(t)
                                if tc is None:
                                    found = True
                                    continue
                                for (nm, ds) in tc["methods"]:
                                    if nm == mname and (mdesc is None or ds == mdesc):
                                        found = True
                            if not found:
                                problems.append("%s: %s targets missing method %s in %s" % (n, member, v, targets))
                        if k.endswith("At.target") and v.startswith("L") and ";" in v:
                            owner = v[1:v.index(";")]
                            rest = v[v.index(";") + 1:]
                            if ":" in rest:
                                fname, fdesc = rest.split(":", 1)
                                kind = "field"
                            elif "(" in rest:
                                fname, fdesc = rest[:rest.index("(")], rest[rest.index("("):]
                                kind = "method"
                            else:
                                continue
                            if owner.startswith("net/minecraft") or owner.startswith("com/mojang/blaze3d"):
                                if owner not in game:
                                    problems.append("%s: @At target class %s missing" % (n, owner))
                                elif has_member(game, owner, kind, fname, fdesc) is False:
                                    problems.append("%s: @At target %s missing" % (n, v))
    for p in sorted(set(problems)):
        print(p)
    print("%d problem(s)" % len(set(problems)))


if __name__ == "__main__":
    main()
