#!/usr/bin/env python3
"""Check every project in crates/swoop-core/src/data/roles.json against Modrinth and record
which loaders and sample game versions each one has builds for, in roles-verified.json.

The Rust tests read that file (no network in CI); `cargo test -- --ignored live_roles`
repeats the check live. Run this after editing roles.json.
"""
import json
import pathlib
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = ROOT / "crates/swoop-core/src/data"
UA = {"User-Agent": "xena-studios/swoop/0.1.0 (swoopclient.com)"}
# Versions the tests and profiles care about.
GAMES = ["1.7.10", "1.8.9", "1.12.2", "1.14.4", "1.15.2", "1.16.5", "1.17.1", "1.18.2", "1.19.1", "1.19.4", "1.20.1", "1.20.2", "1.20.3", "1.20.6", "1.21.1", "1.21.4", "1.21.11", "26.4"]


def get(path):
    req = urllib.request.Request("https://api.modrinth.com/v2" + path, headers=UA)
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)


def main():
    roles = json.loads((DATA / "roles.json").read_text())
    out = {"games": GAMES, "projects": {}}
    for slug, p in sorted(roles["projects"].items()):
        project = get("/project/" + p["id"])
        assert project["id"] == p["id"], slug
        support = {}
        for v in get("/project/" + p["id"] + "/version"):
            for loader in v["loaders"]:
                for game in v["game_versions"]:
                    if game in GAMES:
                        support.setdefault(loader, set()).add(game)
        out["projects"][slug] = {
            "id": p["id"],
            "title": project["title"],
            "support": {l: sorted(g, key=GAMES.index) for l, g in sorted(support.items())},
        }
        print(slug, out["projects"][slug]["support"])
    (DATA / "roles-verified.json").write_text(json.dumps(out, indent=1) + "\n")


if __name__ == "__main__":
    main()
