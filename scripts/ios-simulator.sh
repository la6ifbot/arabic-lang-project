#!/usr/bin/env bash
# Runs on GitHub's macOS machine (.github/workflows/ios.yml) after `npm run build:ios`: builds the iPhone
# app for the simulator (unsigned, so no Apple account is needed), opens it on a simulated iPhone, lets
# the sea load, swipes through a few cards with Maestro (ios/maestro/first-look.yaml) and keeps the
# screenshots and the app's log in ios-simulator/, which the workflow uploads.
# Written for macOS's own bash 3.2: no associative arrays or mapfile.
set -euo pipefail

OUT="$PWD/ios-simulator"
FLOW="$PWD/ios/maestro/first-look.yaml"
APP_ID=space.durar.app
DEVICE_NAME="${DEVICE_NAME:-iPhone 17 Pro}"
WORK="${RUNNER_TEMP:-$(mktemp -d)}"
SUMMARY="${GITHUB_STEP_SUMMARY:-/dev/null}"
mkdir -p "$OUT/shots"

# The newest released Xcode on the machine (betas are named Xcode_27_beta.app and left out).
XCODE=$(ls -d /Applications/Xcode_*.app | grep -E '/Xcode_[0-9.]+\.app$' | python3 -c '
import re, sys
paths = sys.stdin.read().split()
print(max(paths, key=lambda p: [int(n) for n in re.findall(r"\d+", p.rsplit("/", 1)[1])]))')
sudo xcode-select -s "$XCODE"
xcodebuild -version > "$OUT/versions.txt"

# That Xcode's newest iOS simulator of the chosen iPhone model.
UDID=$(xcrun simctl list devices available -j | DEVICE_NAME="$DEVICE_NAME" python3 -c '
import json, os, re, sys
devices = json.load(sys.stdin)["devices"]
runtimes = sorted((r for r in devices if ".iOS-" in r), key=lambda r: [int(n) for n in re.findall(r"\d+", r)], reverse=True)
for r in runtimes:
    for d in devices[r]:
        if d["name"] == os.environ["DEVICE_NAME"]:
            print(d["udid"], r.rsplit(".", 1)[1], file=sys.stdout)
            sys.exit()
sys.exit("no " + os.environ["DEVICE_NAME"] + " simulator on this machine")')
RUNTIME=${UDID#* }
UDID=${UDID%% *}
echo "Simulator: $DEVICE_NAME, $RUNTIME ($UDID)" >> "$OUT/versions.txt"
cat "$OUT/versions.txt"

echo "::group::Build the app (log: ios-simulator/xcodebuild.log)"
if ! xcodebuild -project ios/App/App.xcodeproj -scheme App -configuration Debug -destination "id=$UDID" \
  -derivedDataPath "$WORK/derived" CODE_SIGNING_ALLOWED=NO build > "$OUT/xcodebuild.log" 2>&1; then
  grep -E "error:|BUILD FAILED" "$OUT/xcodebuild.log" | head -40 || true
  tail -40 "$OUT/xcodebuild.log"
  exit 1
fi
tail -3 "$OUT/xcodebuild.log"
echo "::endgroup::"
APP="$WORK/derived/Build/Products/Debug-iphonesimulator/App.app"

echo "::group::Open the app on the simulator"
xcrun simctl boot "$UDID" || true
xcrun simctl bootstatus "$UDID" -b > /dev/null
# A tidy status bar, as on Apple's own screenshots.
xcrun simctl status_bar "$UDID" override --time 9:41 --batteryState charged --batteryLevel 100 \
  --cellularBars 4 --wifiBars 3 || true
xcrun simctl install "$UDID" "$APP"
# The app's own log (Capacitor prints the page's console there in debug builds) and the system's view of it.
xcrun simctl spawn "$UDID" log stream --level debug --style compact --predicate 'process == "App"' \
  > "$OUT/device.log" 2>&1 &
LOG_PID=$!
xcrun simctl launch --console-pty "$UDID" "$APP_ID" > "$OUT/console.log" 2>&1 &
CONSOLE_PID=$!
echo "::endgroup::"

sleep 8
xcrun simctl io "$UDID" screenshot "$OUT/shots/1-after-8-seconds.png" > /dev/null
sleep 22
xcrun simctl io "$UDID" screenshot "$OUT/shots/2-after-30-seconds.png" > /dev/null

echo "::group::Swipe through cards with Maestro (log: ios-simulator/maestro.log)"
MAESTRO=passed
(cd "$OUT" && MAESTRO_CLI_NO_ANALYTICS=1 MAESTRO_CLI_ANALYSIS_NOTIFICATION_DISABLED=true \
  maestro --device "$UDID" test "$FLOW" > "$OUT/maestro.log" 2>&1) || MAESTRO=failed
tail -15 "$OUT/maestro.log"
echo "::endgroup::"
# Wherever this Maestro version saved them, keep the screenshots with the others.
find "$OUT" "$HOME/.maestro/tests" -path "$OUT/shots" -prune -o -name '[345]-*.png' -print 2>/dev/null |
  while read -r f; do mv "$f" "$OUT/shots/"; done
sleep 3
xcrun simctl io "$UDID" screenshot "$OUT/shots/6-end.png" > /dev/null

kill "$LOG_PID" "$CONSOLE_PID" 2> /dev/null || true

# What the page said: Capacitor marks its console lines with ⚡️. Errors and warnings first.
grep -h "⚡️" "$OUT/console.log" "$OUT/device.log" 2> /dev/null | sort -u > "$OUT/page-console.txt" || true
{
  echo "## iPhone simulator"
  echo
  echo '```'
  cat "$OUT/versions.txt"
  echo '```'
  echo
  echo "Maestro swipes: **$MAESTRO**. Screenshots: $(ls "$OUT/shots" | wc -l | tr -d ' ') in the ios-simulator download."
  echo
  echo "Page console, errors and warnings (first 40 lines):"
  echo
  echo '```'
  grep -iE "\[(error|warn)\]|error|exception|webgl" "$OUT/page-console.txt" | head -40 || echo "(none)"
  echo '```'
} >> "$SUMMARY"
ls -1 "$OUT/shots"
[ "$MAESTRO" = passed ]
