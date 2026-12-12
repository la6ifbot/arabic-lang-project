#!/usr/bin/env bash
# The iPhone simulator run on GitHub's macOS machine (.github/workflows/ios.yml), after `npm run build:ios`.
# One stage per workflow step, so each has its own time limit and a stuck one shows by name:
#   build   pick the newest Xcode and iPhone simulator, start the simulator booting (a first boot can take
#           minutes), and meanwhile build the app unsigned (no Apple account needed)
#   boot    wait for the simulator to finish booting; a first screenshot of the home screen
#   install install the app; a screenshot of its icon on the home screen
#   open    only when asked for (see below): open the app, one screenshot, close it
#   finish  the run's summary (runs even after a failure)
# Everything lands in ios-simulator/, which the workflow uploads. Every simulator command runs under a
# time limit (`limit`): on a busy machine they can hang instead of failing.
#
# GitHub's Mac has no graphics chip. While Durar's sea first loads, the whole simulator crawls (on 6 Dec
# a screenshot took 8 minutes, then seconds), and 4 of the first 8 runs lost the machine altogether
# while the app was open, even briefly. So pull requests stop at the installed icon, and opening the app
# is a by-hand extra. Swipes and sound are checked on a real iPhone (TestFlight), and the swipe rules
# in the browser (tests/gestures.spec.ts).
# Written for macOS's own bash 3.2.
set -euo pipefail

STAGE="${1:?usage: scripts/ios-simulator.sh build|boot|install|open|finish}"
OUT="$PWD/ios-simulator"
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
  # That Xcode's newest iOS simulator of the chosen iPhone model. The first simulator command on a fresh
  # machine starts the simulator service, which took over 2 minutes on 7 Dec.
  limit 600 xcrun simctl list devices available -j | DEVICE_NAME="$DEVICE_NAME" python3 -c '
import json, os, re, sys
devices = json.load(sys.stdin)["devices"]
runtimes = sorted((r for r in devices if ".iOS-" in r), key=lambda r: [int(n) for n in re.findall(r"\d+", r)], reverse=True)
want = os.environ["DEVICE_NAME"]
# The exact model; or, for a bare "iPad" (the App Store reviewer may use one), the newest runtime
# first iPad, whatever this Xcode calls its models.
for r in runtimes:
    for d in devices[r]:
        if d["name"] == want or (want == "iPad" and d["name"].startswith("iPad")):
            print(d["udid"], r.rsplit(".", 1)[1], d["name"].replace(" ", "_"))
            sys.exit()
sys.exit("no " + want + " simulator on this machine")' > "$WORK/device"
  cut -d' ' -f1 "$WORK/device" > "$WORK/udid"
  echo "Simulator: $(cut -d' ' -f3 "$WORK/device" | tr '_' ' '), $(cut -d' ' -f2 "$WORK/device")" >> "$OUT/versions.txt"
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
  say "built"
  # Xcode's build services stay in memory after a build; the simulator needs it more.
  killall SWBBuildService XCBBuildService SourceKitService 2> /dev/null || true
  ;;
boot)
  say "waiting for the simulator to finish booting"
  limit 600 xcrun simctl bootstatus "$(udid)" > "$OUT/bootstatus.log" 2>&1
  say "booted"
  # The first screenshot after a boot can take minutes (later ones take seconds), so take it now, of
  # the home screen, rather than with the app open.
  shot 0-home-screen 420 || say "no home-screen screenshot"
  ;;
install)
  # A tidy status bar, as on Apple's own screenshots.
  limit 60 xcrun simctl status_bar "$(udid)" override --time 9:41 --batteryState charged --batteryLevel 100 \
    --cellularBars 4 --wifiBars 3 || true
  limit 180 xcrun simctl install "$(udid)" "$WORK/derived/Build/Products/Debug-iphonesimulator/App.app"
  say "installed"
  sleep 5
  shot 1-icon-on-home-screen
  ;;
open)
  # The app's system log, in the background until the end of this stage.
  nohup xcrun simctl spawn "$(udid)" log stream --style compact --predicate 'process == "App"' \
    > "$OUT/device.log" 2>&1 < /dev/null &
  LOG_PID=$!
  limit 120 xcrun simctl launch --stdout="$OUT/app-stdout.log" --stderr="$OUT/app-stderr.log" "$(udid)" "$APP_ID"
  say "opened"
  # One screenshot, given as long as it needs (see the top), then the app is closed again.
  sleep 45
  shot 2-opened 600 || say "no screenshot of the open app"
  limit 120 xcrun simctl terminate "$(udid)" "$APP_ID" || true
  say "closed"
  kill "$LOG_PID" 2> /dev/null || true
  ;;
finish)
  {
    echo "## iPhone simulator"
    echo
    echo '```'
    cat "$OUT/versions.txt" "$OUT/stages.log" 2> /dev/null || true
    echo '```'
    echo
    echo "Screenshots: $(ls "$OUT/shots" | wc -l | tr -d ' '), in the ios-simulator download below."
    echo
    echo "The app's own errors in the system log (first 20 lines):"
    echo
    echo '```'
    grep -E " E  App\[" "$OUT/device.log" 2> /dev/null | cut -c1-200 | head -20 || echo "(none)"
    echo '```'
  } >> "$SUMMARY"
  ls -1 "$OUT/shots"
  ;;
*)
  echo "unknown stage: $STAGE" >&2
  exit 2
  ;;
esac
