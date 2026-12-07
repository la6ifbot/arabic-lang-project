#!/usr/bin/env bash
# Signs the iPhone app and sends it to TestFlight (.github/workflows/ios-testflight.yml), on GitHub's
# macOS machine after `npm run build:ios`. Signing is automatic: Xcode fetches or makes the certificates
# and profiles it needs from Apple with the App Store Connect API key (role Admin, which Apple requires
# for that). The key comes from the repository's secrets in ASC_KEY_ID, ASC_ISSUER_ID and ASC_KEY (the
# .p8 file's text). It is written to a file only this user can read, and removed when the script ends.
# Logs go to ios-testflight/, which the workflow keeps; they never contain the key.
# Written for macOS's own bash 3.2.
set -euo pipefail

: "${ASC_KEY_ID:?missing}" "${ASC_ISSUER_ID:?missing}" "${ASC_KEY:?missing}"
TEAM=YZNWYJ5DN3
OUT="$PWD/ios-testflight"
WORK="${RUNNER_TEMP:-$(mktemp -d)}/testflight"
mkdir -p "$OUT" "$WORK"

say() { echo "[$(date +%H:%M:%S)] $*" | tee -a "$OUT/stages.log"; }
# fail STEP LOG: shows the errors of a failed step and stops.
fail() {
  say "$1 failed"
  grep -E "error:|error ->|ERROR|\*\* .* FAILED \*\*" "$2" | head -40 || true
  tail -30 "$2"
  exit 1
}

# The newest released Xcode (betas are named like Xcode_27_beta.app and left out).
XCODE=$(ls -d /Applications/Xcode_*.app | grep -E '/Xcode_[0-9.]+\.app$' | python3 -c '
import re, sys
paths = sys.stdin.read().split()
print(max(paths, key=lambda p: [int(n) for n in re.findall(r"\d+", p.rsplit("/", 1)[1])]))')
sudo xcode-select -s "$XCODE"
xcodebuild -version | tee "$OUT/versions.txt"

# Where Apple's upload tool looks for the key (AuthKey_<id>.p8), for this user only.
KEYDIR="$HOME/.appstoreconnect/private_keys"
mkdir -p "$KEYDIR"
chmod 700 "$KEYDIR"
KEY="$KEYDIR/AuthKey_$ASC_KEY_ID.p8"
(umask 077 && printf '%s\n' "$ASC_KEY" > "$KEY")
# At the end, success or not: the key file goes, and the key's two IDs, which xcodebuild writes into its
# logs with its own command line, are blanked in the logs the workflow keeps.
cleanup() {
  rm -f "$KEY"
  for f in "$OUT"/*.log; do
    [ -f "$f" ] && sed -i '' -e "s/$ASC_KEY_ID/[key id]/g" -e "s/$ASC_ISSUER_ID/[issuer id]/g" "$f"
  done
  return 0
}
trap cleanup EXIT
AUTH=(-allowProvisioningUpdates -authenticationKeyPath "$KEY" -authenticationKeyID "$ASC_KEY_ID"
  -authenticationKeyIssuerID "$ASC_ISSUER_ID")

# Every upload needs a new, higher build number: the time in UTC, e.g. 2612071530 for 7 Dec 2026 15:30.
BUILD=$(date -u +%y%m%d%H%M)
VERSION=$(grep -m1 'MARKETING_VERSION' ios/App/App.xcodeproj/project.pbxproj | tr -dc '0-9.')
echo "Durar $VERSION ($BUILD), team $TEAM" | tee -a "$OUT/versions.txt"

# The archive is built unsigned, and signed once, for the App Store, by the export below. Signing the
# archive itself would need a development profile, which Apple only makes for a team with registered
# iPhones ("Your team has no devices", 7 Dec), and would leave a new development certificate in the
# team's account on every run. App Store signing needs no devices.
say "archiving, unsigned (log: ios-testflight/archive.log)"
xcodebuild archive -project ios/App/App.xcodeproj -scheme App -configuration Release \
  -destination 'generic/platform=iOS' -archivePath "$WORK/Durar.xcarchive" \
  DEVELOPMENT_TEAM="$TEAM" CURRENT_PROJECT_VERSION="$BUILD" \
  CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO CODE_SIGN_IDENTITY="" \
  > "$OUT/archive.log" 2>&1 || fail archive "$OUT/archive.log"
say "archived"

cat > "$WORK/export.plist" << EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>method</key><string>app-store-connect</string>
  <key>destination</key><string>export</string>
  <key>signingStyle</key><string>automatic</string>
  <key>teamID</key><string>$TEAM</string>
  <key>uploadSymbols</key><true/>
  <key>manageAppVersionAndBuildNumber</key><false/>
</dict>
</plist>
EOF
say "signing for the App Store (log: ios-testflight/export.log)"
xcodebuild -exportArchive -archivePath "$WORK/Durar.xcarchive" -exportPath "$WORK/export" \
  -exportOptionsPlist "$WORK/export.plist" "${AUTH[@]}" \
  > "$OUT/export.log" 2>&1 || fail export "$OUT/export.log"
IPA=$(ls "$WORK"/export/*.ipa)
say "signed: $(basename "$IPA"), $(du -h "$IPA" | cut -f1)"

say "uploading to App Store Connect (log: ios-testflight/upload.log)"
xcrun altool --upload-app --type ios --file "$IPA" --apiKey "$ASC_KEY_ID" --apiIssuer "$ASC_ISSUER_ID" \
  > "$OUT/upload.log" 2>&1 || fail upload "$OUT/upload.log"
say "uploaded: build $BUILD. Apple processes it (5–30 minutes), then it shows in TestFlight."
# For the workflow's next job, which waits for Apple's processing (scripts/ios-testflight-status.mjs).
echo "build=$BUILD" >> "${GITHUB_OUTPUT:-/dev/null}"
{
  echo "## TestFlight"
  echo
  echo '```'
  cat "$OUT/versions.txt" "$OUT/stages.log"
  echo '```'
} >> "${GITHUB_STEP_SUMMARY:-/dev/null}"
