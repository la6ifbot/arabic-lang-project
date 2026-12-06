#!/usr/bin/env bash
# The iPhone simulator run on GitHub's macOS machine (.github/workflows/ios.yml), after `npm run build:ios`.
# One stage per workflow step, so each has its own time limit and a stuck one shows by name:
#   build   pick the newest Xcode and iPhone simulator, start the simulator booting (a first boot can take
#           minutes), and meanwhile build the app unsigned (no Apple account needed)
#   boot    wait for the simulator to finish booting
#   open    install and open the app, screenshots after 8 and 30 seconds
#   swipe   swipe through a few cards with Maestro (ios/maestro/first-look.yaml), a screenshot after each
#   finish  a last screenshot, the page's console log and the run's summary (runs even after a failure)
# Everything lands in ios-simulator/, which the workflow uploads after each stage. Every simulator
# command runs under a time limit (`limit`): on a busy machine they can hang instead of failing.
# Written for macOS's own bash 3.2.
set -euo pipefail

STAGE="${1:?usage: scripts/ios-simulator.sh build|boot|open|swipe|finish}"
OUT="$PWD/ios-simulator"
FLOW="$PWD/ios/maestro/first-look.yaml"
APP_ID=space.durar.app
DEVICE_NAME="${DEVICE_NAME:-iPhone 17 Pro}"
WORK="${RUNNER_TEMP:-/tmp}/ios-simulator"
SUMMARY="${GITHUB_STEP_SUMMARY:-/dev/null}"
mkdir -p "$OUT/shots" "$WORK"

say() { echo "[$(date +%H:%M:%S)] $*" | tee -a "$OUT/stages.log"; }

# limit SECONDS command...: runs the command, and stops it if it takes longer.
limit() {
  local secs=$1 rc=0
  shift
  "$@" &
  local pid=$!
  # The watchdog keeps no hold on the step's output, so it can never keep the step open.
  (sleep "$secs" && kill -9 "$pid" && say "gave up after ${secs}s: $*") > /dev/null 2>&1 &
  local dog=$!
  wait "$pid" || rc=$?
  pkill -P "$dog" 2> /dev/null || true
  kill "$dog" 2> /dev/null || true
  return $rc
}

udid() { cat "$WORK/udid"; }
# shot NAME [SECONDS]: a screenshot of the simulated iPhone. Its output goes to a file, never to the step's
# own output: a screenshot helper left running would otherwise keep the step open until its time limit.
shot() {
  limit "${2:-120}" xcrun simctl io "$(udid)" screenshot "$OUT/shots/$1.png" >> "$OUT/screenshots.log" 2>&1 < /dev/null &&
    say "screenshot $1"
}

case "$STAGE" in
build)
  # The newest released Xcode (betas are named like Xcode_27_beta.app and left out).
  XCODE=$(ls -d /Applications/Xcode_*.app | grep -E '/Xcode_[0-9.]+\.app$' | python3 -c '
import re, sys
paths = sys.stdin.read().split()
print(max(paths, key=lambda p: [int(n) for n in re.findall(r"\d+", p.rsplit("/", 1)[1])]))')
  sudo xcode-select -s "$XCODE"
  xcodebuild -version > "$OUT/versions.txt"
  limit 120 xcrun simctl list runtimes > "$OUT/runtimes.txt" 2>&1 || true
  # That Xcode's newest iOS simulator of the chosen iPhone model.
  limit 120 xcrun simctl list devices available -j | DEVICE_NAME="$DEVICE_NAME" python3 -c '
import json, os, re, sys
devices = json.load(sys.stdin)["devices"]
runtimes = sorted((r for r in devices if ".iOS-" in r), key=lambda r: [int(n) for n in re.findall(r"\d+", r)], reverse=True)
for r in runtimes:
    for d in devices[r]:
        if d["name"] == os.environ["DEVICE_NAME"]:
            print(d["udid"], r.rsplit(".", 1)[1])
            sys.exit()
sys.exit("no " + os.environ["DEVICE_NAME"] + " simulator on this machine")' > "$WORK/device"
  cut -d' ' -f1 "$WORK/device" > "$WORK/udid"
  echo "Simulator: $DEVICE_NAME, $(cut -d' ' -f2 "$WORK/device")" >> "$OUT/versions.txt"
  cat "$OUT/versions.txt"
  say "simulator boot started"
  limit 300 xcrun simctl boot "$(udid)" > "$OUT/boot.log" 2>&1 || say "simctl boot: $(tail -1 "$OUT/boot.log")"
  say "building (log: ios-simulator/xcodebuild.log)"
  if ! xcodebuild -project ios/App/App.xcodeproj -scheme App -configuration Debug \
    -destination "id=$(udid)" -derivedDataPath "$WORK/derived" CODE_SIGNING_ALLOWED=NO build \
    > "$OUT/xcodebuild.log" 2>&1; then
    grep -E "error:|BUILD FAILED" "$OUT/xcodebuild.log" | head -40 || true
    tail -40 "$OUT/xcodebuild.log"
    exit 1
  fi
  say "built: $(tail -1 "$OUT/xcodebuild.log")"
  ;;
boot)
  say "waiting for the simulator to finish booting"
  limit 600 xcrun simctl bootstatus "$(udid)" > "$OUT/bootstatus.log" 2>&1
  say "booted"
  # The first screenshot after a boot can take minutes (later ones take seconds), so take it now, of
  # the home screen, rather than with the app open.
  shot 0-home-screen 420 || say "no home-screen screenshot"
  ;;
open)
  # A tidy status bar, as on Apple's own screenshots.
  limit 60 xcrun simctl status_bar "$(udid)" override --time 9:41 --batteryState charged --batteryLevel 100 \
    --cellularBars 4 --wifiBars 3 || true
  limit 180 xcrun simctl install "$(udid)" "$WORK/derived/Build/Products/Debug-iphonesimulator/App.app"
  say "installed"
  # The system log of the app (Capacitor prints the page's console there in debug builds), in the background
  # until the finish stage stops it; the app's own output goes straight to files.
  nohup xcrun simctl spawn "$(udid)" log stream --level debug --style compact --predicate 'process == "App"' \
    > "$OUT/device.log" 2>&1 < /dev/null &
  echo $! > "$WORK/log.pid"
  sleep 5
  shot 1-icon-on-home-screen || true
  limit 120 xcrun simctl launch --stdout="$OUT/app-stdout.log" --stderr="$OUT/app-stderr.log" "$(udid)" "$APP_ID"
  say "opened"
  # GitHub's Mac has no graphics chip, so while the sea first loads the whole simulator crawls (on
  # 6 Dec a screenshot took 8 minutes, then seconds once it settled). Wait until a screenshot comes
  # back quickly before swiping; a real iPhone is quick from the start.
  sleep 20
  started=$(date +%s)
  until shot 2-opened 45; do
    [ $(($(date +%s) - started)) -gt 900 ] && { say "still not settled after 15 minutes"; exit 1; }
    sleep 30
  done
  say "settled after $(($(date +%s) - started + 20))s"
  ;;
swipe)
  say "Maestro starting (log: ios-simulator/maestro.log)"
  export MAESTRO_CLI_NO_ANALYTICS=1 MAESTRO_CLI_ANALYSIS_NOTIFICATION_DISABLED=true
  (cd "$OUT" && limit 600 maestro --device "$(udid)" test --debug-output "$OUT/maestro-debug" "$FLOW" \
    > "$OUT/maestro.log" 2>&1) || {
    say "Maestro failed"
    tail -30 "$OUT/maestro.log"
    exit 1
  }
  say "Maestro passed"
  tail -12 "$OUT/maestro.log"
  ;;
finish)
  if [ -s "$WORK/udid" ] && limit 60 xcrun simctl list devices booted | grep -q "$(udid)"; then
    shot 6-end || true
  fi
  [ -s "$WORK/log.pid" ] && kill "$(cat "$WORK/log.pid")" 2> /dev/null || true
  # Wherever this Maestro version saved them, keep its screenshots with the others.
  # (find fails when Maestro never made its folder: that's fine.)
  { find "$OUT" "$HOME/.maestro/tests" -path "$OUT/shots" -prune -o -name '[345]-*.png' -print 2> /dev/null || true; } |
    while read -r f; do mv "$f" "$OUT/shots/"; done
  # What the page said: Capacitor marks its console lines with ⚡️.
  cat "$OUT"/app-std*.log "$OUT/device.log" 2> /dev/null | grep "⚡️" | sort -u > "$OUT/page-console.txt" || true
  {
    echo "## iPhone simulator"
    echo
    echo '```'
    cat "$OUT/versions.txt" "$OUT/stages.log" 2> /dev/null || true
    echo '```'
    echo
    echo "Screenshots: $(ls "$OUT/shots" | wc -l | tr -d ' '), in the ios-simulator download below."
    echo
    echo "Page console, errors and warnings (first 40 lines):"
    echo
    echo '```'
    grep -iE "error|warn|exception|webgl" "$OUT/page-console.txt" | head -40 || echo "(none)"
    echo '```'
  } >> "$SUMMARY"
  ls -1 "$OUT/shots"
  ;;
*)
  echo "unknown stage: $STAGE" >&2
  exit 2
  ;;
esac
