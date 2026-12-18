#!/usr/bin/env bash
# Renders banner.html to banner-light.png and banner-dark.png at 2x with headless Chrome.
set -euo pipefail
cd "$(dirname "$0")"
CHROME="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
for theme in light dark; do
  "$CHROME" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=2 \
    --window-size=1280,400 --virtual-time-budget=8000 \
    --screenshot="$PWD/banner-$theme.png" "file://$PWD/banner.html#$theme" 2>/dev/null
done
