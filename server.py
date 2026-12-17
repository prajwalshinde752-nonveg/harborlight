#!/usr/bin/env python3
"""Zero-dependency HTTP + real-time multiplayer state-sync server for SHADOW AGENT 3D."""

from __future__ import annotations

import json
import random
import string
import threading
import time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

ROOT = Path(__file__).resolve().parent
ROOMS: dict[str, dict] = {}
LOCK = threading.Lock()

FRAGMENTS = [
    {
        "full": "Security Log: Dome Control Room door opened at 00:42 AM with a cloned maintenance badge.",
        "incomplete": "Security Log: [REDACTED] door opened at 00:42 AM with a badge.",
    },
    {
        "full": "Server Spire: Marcus's real badge never left his desk in the basement.",
        "incomplete": "Server Spire: Marcus's real badge was found [REDACTED].",
    },
    {
        "full": "Roof Sensor: Lt. Priya verified the satellite dish was offline all night.",
        "incomplete": "Roof Sensor: Lt. Priya verified the dish was [REDACTED].",
    },
    {
        "full": "Lab Evidence: Fresh Dome telescope grease was spotted on Dr. Vance's sleeve.",
        "incomplete": "Lab Evidence: Fresh [REDACTED] was spotted on Dr. Vance's sleeve.",
    },
    {
        "full": "Backup Power: Generators switched at 00:41 AM, killing hallway cameras for 90 seconds.",
        "incomplete": "Backup Power: Generators switched around [REDACTED], killing cameras.",
    },
    {
        "full": "Archive Check: Victor was locked in the Cryo Archives reviewing telemetry reels.",
        "incomplete": "Archive Check: Victor was in the [REDACTED] reviewing reels.",
    },
]


def make_code() -> str:
    while True:
        code = "".join(random.choices("ABCDEFGHJKLMNPQRSTUVWXYZ23456789", k=4))
        if code not in ROOMS:
            return code


def assign_secret_fragments(players: dict[str, dict]) -> None:
    pids = list(players.keys())
    if not pids:
        return
    pool = FRAGMENTS.copy()
    random.shuffle(pool)
    incomplete_pid = random.choice(pids) if len(pids) >= 3 else None
    for i, pid in enumerate(pids):
        frag = pool[i % len(pool)]
        is_inc = pid == incomplete_pid
        players[pid]["isIncomplete"] = is_inc
        players[pid]["fragment"] = frag["incomplete"] if is_inc else frag["full"]


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def log_message(self, format: str, *args) -> None:
        # Keep stdout clean during high-frequency sync
        return

    def send_json(self, status: int, payload: dict) -> None:
        raw = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(raw)

    def read_json(self) -> dict:
        length = int(self.headers.get("Content-Length", "0"))
        body = self.rfile.read(length) if length else b"{}"
        return json.loads(body.decode("utf-8"))

    def prune_stale(self, room: dict) -> None:
        now = time.time()
        stale = [pid for pid, p in room["players"].items() if now - p["lastSeen"] > 15.0]
        for pid in stale:
            del room["players"][pid]

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        if parsed.path == "/api/room":
            qs = parse_qs(parsed.query)
            code = (qs.get("code") or [""])[0].upper()
            with LOCK:
                room = ROOMS.get(code)
                if not room:
                    return self.send_json(404, {"error": "Room not found"})
                self.prune_stale(room)
                return self.send_json(200, room)
        super().do_GET()

    def do_POST(self) -> None:
        parsed = urlparse(self.path)
        data = self.read_json()
        now = time.time()

        if parsed.path == "/api/create":
            with LOCK:
                code = make_code()
                pid = f"p_{random.randint(10000, 99999)}"
                name = str(data.get("name") or "Agent 1")[:18]
                color = str(data.get("color") or "#38bdf8")
                ROOMS[code] = {
                    "code": code,
                    "hostId": pid,
                    "players": {
                        pid: {
                            "id": pid,
                            "name": name,
                            "color": color,
                            "x": 0.0,
                            "y": 1.8,
                            "z": 15.5,
                            "yaw": 3.14159,
                            "speed": 0.0,
                            "grounded": True,
                            "sprinting": False,
                            "lastSeen": now,
                            "fragment": "",
                            "isIncomplete": False,
                        }
                    },
                    "collectedClues": [],
                    "notes": [],
                    "chat": [{"sender": "SYSTEM", "text": f"{name} opened room {code}."}],
                    "verdict": None,
                }
                assign_secret_fragments(ROOMS[code]["players"])
                return self.send_json(200, {"code": code, "playerId": pid})

        if parsed.path == "/api/join":
            code = str(data.get("code") or "").upper()
            with LOCK:
                room = ROOMS.get(code)
                if not room:
                    return self.send_json(404, {"error": "Room not found"})
                self.prune_stale(room)
                if len(room["players"]) >= 6:
                    return self.send_json(400, {"error": "Room is full (max 6 players)"})
                pid = f"p_{random.randint(10000, 99999)}"
                name = str(data.get("name") or f"Agent {len(room['players']) + 1}")[:18]
                color = str(data.get("color") or "#22d3ee")
                offset_x = (len(room["players"]) - 1) * 1.8
                room["players"][pid] = {
                    "id": pid,
                    "name": name,
                    "color": color,
                    "x": offset_x,
                    "y": 1.8,
                    "z": 16.5,
                    "yaw": 3.14159,
                    "speed": 0.0,
                    "grounded": True,
                    "sprinting": False,
                    "lastSeen": now,
                    "fragment": "",
                    "isIncomplete": False,
                }
                assign_secret_fragments(room["players"])
                room["chat"].append({"sender": "SYSTEM", "text": f"{name} joined the island."})
                return self.send_json(200, {"code": code, "playerId": pid})

        if parsed.path == "/api/sync":
            code = str(data.get("code") or "").upper()
            pid = str(data.get("playerId") or "")
            with LOCK:
                room = ROOMS.get(code)
                if not room:
                    return self.send_json(404, {"error": "Room not found"})
                p = room["players"].get(pid)
                if p:
                    p["x"] = float(data.get("x", p["x"]))
                    p["y"] = float(data.get("y", p["y"]))
                    p["z"] = float(data.get("z", p["z"]))
                    p["yaw"] = float(data.get("yaw", p["yaw"]))
                    p["speed"] = float(data.get("speed", 0.0))
                    p["grounded"] = bool(data.get("grounded", True))
                    p["sprinting"] = bool(data.get("sprinting", False))
                    p["lastSeen"] = now
                self.prune_stale(room)
                return self.send_json(
                    200,
                    {
                        "players": room["players"],
                        "collectedClues": room["collectedClues"],
                        "notes": room["notes"],
                        "chat": room["chat"][-30:],
                        "verdict": room["verdict"],
                    },
                )

        if parsed.path == "/api/collect":
            code = str(data.get("code") or "").upper()
            clue_id = int(data.get("clueId", -1))
            note = str(data.get("note") or "")
            sender = str(data.get("sender") or "Agent")
            with LOCK:
                room = ROOMS.get(code)
                if not room:
                    return self.send_json(404, {"error": "Room not found"})
                if clue_id >= 0 and clue_id not in room["collectedClues"]:
                    room["collectedClues"].append(clue_id)
                    if note and note not in room["notes"]:
                        room["notes"].append(note)
                    room["chat"].append({"sender": "CLUE", "text": f"{sender} found a clue: {note}"})
                return self.send_json(200, {"ok": True})

        if parsed.path == "/api/chat":
            code = str(data.get("code") or "").upper()
            sender = str(data.get("sender") or "Agent")[:18]
            text = str(data.get("text") or "").strip()[:180]
            with LOCK:
                room = ROOMS.get(code)
                if not room:
                    return self.send_json(404, {"error": "Room not found"})
                if text:
                    room["chat"].append({"sender": sender, "text": text})
                return self.send_json(200, {"ok": True})

        if parsed.path == "/api/verdict":
            code = str(data.get("code") or "").upper()
            guess = str(data.get("guess") or "")
            sender = str(data.get("sender") or "Agent")
            with LOCK:
                room = ROOMS.get(code)
                if not room:
                    return self.send_json(404, {"error": "Room not found"})
                solved = guess == "Dr. Vance (Cyan)"
                room["verdict"] = {"guess": guess, "by": sender, "solved": solved}
                msg = (
                    f"{sender} SOLVED THE CASE ({guess})!"
                    if solved
                    else f"{sender} accused {guess} — alibi held up!"
                )
                room["chat"].append({"sender": "CASE", "text": msg})
                return self.send_json(200, {"ok": True, "solved": solved})

        self.send_json(404, {"error": "Unknown endpoint"})


if __name__ == "__main__":
    server = ThreadingHTTPServer(("0.0.0.0", 8768), Handler)
    print("SHADOW AGENT 3D multiplayer server running on http://0.0.0.0:8768")
    server.serve_forever()
