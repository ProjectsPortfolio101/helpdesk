#!/bin/sh
# Renders every mockup in this folder to PNG with an installed Chrome in headless mode.
# Throwaway design tooling (ARCH-03). Installs nothing. Usage: sh render.sh
#
# Headless Chrome on macOS will not lay a page out narrower than 500 px, so each 375 px mockup
# is loaded in a 375 x 812 iframe from a temporary wrapper page and the screenshot is cropped
# to that frame. The mockup then really is laid out at 375 px.
cd "$(dirname "$0")" || exit 1
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
TMP="$(mktemp -d "${TMPDIR:-/tmp}/ws09-render.XXXXXX")" || exit 1
for f in *-1280.html *-1024.html *-1000.html *-375.html; do
  [ -f "$f" ] || continue
  w="${f##*-}"; w="${w%.html}"
  h=900; url="file://$PWD/$f"
  if [ "$w" = "375" ]; then
    h=812
    printf '<!doctype html><html><body style="margin:0;overflow:hidden"><iframe src="file://%s/%s" style="width:375px;height:812px;border:0;display:block"></iframe></body></html>' "$PWD" "$f" > "$TMP/wrap.html"
    url="file://$TMP/wrap.html"
  fi
  "$CHROME" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 \
    --allow-file-access-from-files --screenshot="$PWD/${f%.html}.png" --window-size="$w,$h" "$url" >/dev/null 2>&1
  if [ "${f%.html}.png" -nt "$f" ]; then echo "rendered ${f%.html}.png"; else echo "NOT RENDERED ${f%.html}.png"; fi
done
rm -rf "$TMP"
