#!/bin/sh
# Renders each mood board to board.png at 1600 x 1200 with an installed Chrome in headless mode.
# Throwaway design tooling (ARCH-04a). Installs nothing. Usage: sh render.sh [folder ...]
# The virtual time budget gives the web fonts time to load before the screenshot is taken.
cd "$(dirname "$0")" || exit 1
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
[ $# -gt 0 ] || set -- a-calm-refined b-distinctive c-warm-human d-signal compare
for d in "$@"; do
  [ -f "$d/board.html" ] || continue
  size="1600,1200"
  [ "$d" = "compare" ] && size="1600,900"
  "$CHROME" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 \
    --virtual-time-budget=10000 --screenshot="$PWD/$d/board.png" --window-size="$size" \
    "file://$PWD/$d/board.html" >/dev/null 2>&1
  echo "rendered $d/board.png"
done
