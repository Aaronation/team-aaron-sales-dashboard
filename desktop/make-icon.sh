#!/bin/bash
# Pack Saturday's day PNGs into the Mac bundle icon.
# The PNG bytes are stored as exported. iconutil is not used, because it
# rewrites the 16px and 32px images.
set -eu

root="$(cd "$(dirname "$0")/.." && pwd)"
python3 - "$root" <<'PY'
import struct
import sys
from pathlib import Path

root = Path(sys.argv[1])
day = root / "desktop" / "icons" / "day"
entries = [
    ("icp4", day / "sales-dashboard-icon-day-16.png"),
    ("ic11", day / "sales-dashboard-icon-day-32.png"),
    ("icp5", day / "sales-dashboard-icon-day-32.png"),
    ("ic12", day / "sales-dashboard-icon-day-64.png"),
    ("ic07", day / "sales-dashboard-icon-day-128.png"),
    ("ic13", day / "sales-dashboard-icon-day-256.png"),
    ("ic08", day / "sales-dashboard-icon-day-256.png"),
    ("ic14", day / "sales-dashboard-icon-day-512.png"),
    ("ic09", day / "sales-dashboard-icon-day-512.png"),
    ("ic10", day / "sales-dashboard-icon-day-1024.png"),
]
chunks = []
for ostype, path in entries:
    if not path.is_file():
        raise SystemExit(f"Missing icon export: {path}")
    data = path.read_bytes()
    if data[:8] != b"\x89PNG\r\n\x1a\n":
        raise SystemExit(f"Icon export is not a PNG: {path}")
    chunks.append(ostype.encode("ascii") + struct.pack(">I", 8 + len(data)) + data)
body = b"".join(chunks)
out = root / "desktop" / "icon.icns"
out.write_bytes(b"icns" + struct.pack(">I", 8 + len(body)) + body)
print("Wrote desktop/icon.icns from Saturday's day icon")
PY
