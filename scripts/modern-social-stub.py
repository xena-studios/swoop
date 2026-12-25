#!/usr/bin/env python3
"""Stand-ins for the Swoop launcher's bridge and the public cosmetics lookup, for the two-player
`social` walk (scripts/modern-social-walk.sh, docs/core-social.md). Loopback only.

  modern-social-stub.py --http PORT --bridge PORT --token HEX32 --main UUID --peer UUID --peer-name NAME
                 --server HOST:PORT --textures DIR --log FILE

The lookup (`GET /v1/players/cosmetics?uuids=...`) lists the main player with `badge: false` (they
turned "Show me as a Swoop user" off) and the peer with the badge, the test cape and the test
wings; textures are served from /v1/cosmetics/assets/<sha256>.png. The bridge speaks protocol 1:
`welcome` with the peer as the only friend, `result` for replies, and two walk triggers sent as
replies to that friend: "walk:toasts" (the friend joins a server, then sends a message) and
"walk:invite" (an invite to --server, accepted with `join`). The friend answers an emote with the same one. Every line from the game is logged.
"""
import argparse
import hashlib
import json
import os
import socket
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

args = None
log_lock = threading.Lock()


def log(msg):
    line = time.strftime("%H:%M:%S ") + msg
    with log_lock:
        with open(args.log, "a", encoding="utf-8") as f:
            f.write(line + "\n")
    print(line, flush=True)


def textures():
    out = {}
    for item, name in (("cape-test", "cape-test.png"), ("wings-test", "wings-test.png")):
        with open(os.path.join(args.textures, name), "rb") as f:
            data = f.read()
        out[item] = (hashlib.sha256(data).hexdigest(), data)
    return out


class Lookup(BaseHTTPRequestHandler):
    def log_message(self, fmt, *a):
        pass

    def do_GET(self):
        url = urlparse(self.path)
        base = "http://127.0.0.1:%d" % args.http
        if url.path == "/v1/players/cosmetics":
            uuids = parse_qs(url.query).get("uuids", [""])[0].split(",")
            players = {}
            for u in uuids:
                u = u.replace("-", "").lower()
                if u == args.main:
                    players[u] = {"badge": False, "equipped": {}}
                elif u == args.peer:
                    players[u] = {"badge": True, "equipped": {"cape": "cape-test", "wings": "wings-test"}}
            items = {}
            if args.peer in players:
                tex = textures()
                items = {
                    "cape-test": {"kind": "cape", "texture": "%s/v1/cosmetics/assets/%s.png" % (base, tex["cape-test"][0])},
                    "wings-test": {"kind": "wings", "texture": "%s/v1/cosmetics/assets/%s.png" % (base, tex["wings-test"][0])},
                }
            body = json.dumps({"players": players, "items": items}).encode()
            log("lookup %s -> %s" % (",".join(uuids), ",".join(sorted(players))))
            self.send(200, body, "application/json")
            return
        if url.path.startswith("/v1/cosmetics/assets/"):
            want = url.path.rsplit("/", 1)[1].replace(".png", "")
            for item, (sha, data) in textures().items():
                if sha == want:
                    log("texture %s" % item)
                    self.send(200, data, "image/png")
                    return
        self.send(404, b"{}", "application/json")

    def send(self, status, body, kind):
        self.send_response(status)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


def bridge_session(conn):
    f = conn.makefile("rwb")

    def send(obj):
        f.write((json.dumps(obj) + "\n").encode())
        f.flush()
        log("-> %s" % obj["type"])

    friend = {"uuid": args.peer, "name": args.peer_name, "state": "online", "server": None}
    welcomed = False
    for raw in f:
        try:
            o = json.loads(raw)
        except ValueError:
            continue
        t = o.get("type")
        log("<- %s" % json.dumps(o if t != "hello" else dict(o, token="...")))
        if t == "hello":
            if o.get("token") != args.token:
                log("bad token")
                return
            welcomed = True
            send({"type": "welcome", "protocol": 1, "me": {"uuid": args.main, "name": "Main"}, "friends": [friend]})
        elif not welcomed:
            return
        elif t == "ping":
            send({"type": "pong"})
        elif t == "reply":
            send({"type": "result", "ref": o.get("ref"), "ok": True})
            now = int(time.time())
            if o.get("text") == "walk:toasts":
                send({"type": "presence", "uuid": args.peer, "name": args.peer_name, "state": "in_game", "version": "1.8.9",
                      "server": args.server})
                send({"type": "message", "id": "msg_walk", "from": args.peer, "name": args.peer_name, "text": "you on?", "at": now})
            elif o.get("text") == "walk:invite":
                send({"type": "invite", "id": "inv_walk", "from": args.peer, "name": args.peer_name, "server": args.server, "at": now})
        elif t == "accept_invite":
            if o.get("id") == "inv_walk":
                send({"type": "join", "ref": o.get("ref"), "server": args.server})
            else:
                send({"type": "result", "ref": o.get("ref"), "ok": False, "error": "That invite has expired."})
        elif t == "emote":
            send({"type": "emote", "uuid": args.peer, "id": o.get("id")})  # the friend joins in
        elif t == "invite":
            send({"type": "result", "ref": o.get("ref"), "ok": True})


def bridge():
    s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    s.bind(("127.0.0.1", args.bridge))
    s.listen(4)
    while True:
        conn, _ = s.accept()
        log("bridge: game connected")
        threading.Thread(target=lambda c=conn: (bridge_session(c), c.close(), log("bridge: game gone")), daemon=True).start()


def main():
    global args
    p = argparse.ArgumentParser()
    p.add_argument("--http", type=int, required=True)
    p.add_argument("--bridge", type=int, required=True)
    p.add_argument("--token", required=True)
    p.add_argument("--main", required=True)
    p.add_argument("--peer", required=True)
    p.add_argument("--peer-name", required=True)
    p.add_argument("--server", required=True)
    p.add_argument("--textures", required=True)
    p.add_argument("--log", required=True)
    args = p.parse_args()
    args.main = args.main.replace("-", "").lower()
    args.peer = args.peer.replace("-", "").lower()
    threading.Thread(target=bridge, daemon=True).start()
    log("stub: lookup on %d, bridge on %d" % (args.http, args.bridge))
    ThreadingHTTPServer(("127.0.0.1", args.http), Lookup).serve_forever()


if __name__ == "__main__":
    main()
