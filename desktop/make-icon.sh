#!/bin/bash
# Rasterize the existing favicon into a Mac icon. If that fails, packaging
# continues with Electron's default icon.
set -eu

root="$(cd "$(dirname "$0")/.." && pwd)"
src="$root/public/favicon.svg"
work="$root/desktop/.icon-work"
iconset="$root/desktop/icon.iconset"
out="$root/desktop/icon.icns"

rm -rf "$work" "$iconset"
mkdir -p "$work"

if ! qlmanage -t -s 1024 -o "$work" "$src" >/dev/null 2>&1; then
  echo "Could not render public/favicon.svg. The Mac app will use the packager icon."
  exit 0
fi

png=""
for candidate in "$work/favicon.svg.png" "$work/favicon.png"; do
  if [ -f "$candidate" ]; then
    png="$candidate"
    break
  fi
done

if [ -z "$png" ]; then
  echo "Could not render public/favicon.svg. The Mac app will use the packager icon."
  exit 0
fi

mkdir -p "$iconset"
sips -z 16 16 "$png" --out "$iconset/icon_16x16.png" >/dev/null
sips -z 32 32 "$png" --out "$iconset/icon_16x16@2x.png" >/dev/null
sips -z 32 32 "$png" --out "$iconset/icon_32x32.png" >/dev/null
sips -z 64 64 "$png" --out "$iconset/icon_32x32@2x.png" >/dev/null
sips -z 128 128 "$png" --out "$iconset/icon_128x128.png" >/dev/null
sips -z 256 256 "$png" --out "$iconset/icon_128x128@2x.png" >/dev/null
sips -z 256 256 "$png" --out "$iconset/icon_256x256.png" >/dev/null
sips -z 512 512 "$png" --out "$iconset/icon_256x256@2x.png" >/dev/null
sips -z 512 512 "$png" --out "$iconset/icon_512x512.png" >/dev/null
sips -z 1024 1024 "$png" --out "$iconset/icon_512x512@2x.png" >/dev/null

iconutil -c icns "$iconset" -o "$out"
rm -rf "$work" "$iconset"
echo "Wrote desktop/icon.icns from public/favicon.svg"
