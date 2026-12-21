#!/usr/bin/env bash
# Wires the CSS Labs SDK and the native monitor bridge into the generated
# Capacitor Android project (cap/android). Run from the repository root after
# `npx cap add android` and after native/plugins has been overlaid.
#
#   1. copies csslabs-sdk/ into cap/ and registers the Gradle module :csslabs-sdk
#   2. puts the Kotlin Gradle plugin android-monitor/ uses on the buildscript classpath
#   3. applies kotlin-android to the app, adds the SDK dependency, sets jvmTarget 17
#   4. replaces the generated MainActivity.java with a Kotlin MainActivity that opens
#      CssLabsMonitor and attaches io.aegis.monitor.NativeBridge to the Capacitor WebView
#      as window.AegisNative
#   5. copies android-monitor/.../NativeBridge.kt and MonitorService.kt into the app source tree
set -euo pipefail

if [ ! -f native/capacitor.config.json ]; then
  echo "::error::native/capacitor.config.json is missing; run from the repository root"
  exit 1
fi

rm -rf cap/csslabs-sdk
cp -r csslabs-sdk cap/csslabs-sdk
mkdir -p cap/android/app/src/main/java/io/aegis/monitor
cp android-monitor/app/src/main/java/io/aegis/monitor/NativeBridge.kt cap/android/app/src/main/java/io/aegis/monitor/NativeBridge.kt
cp android-monitor/app/src/main/java/io/aegis/monitor/MonitorService.kt cap/android/app/src/main/java/io/aegis/monitor/MonitorService.kt
for f in NativeBridge.kt MonitorService.kt; do
  if [ ! -f "cap/android/app/src/main/java/io/aegis/monitor/$f" ]; then
    echo "::error::$f was not copied into the app source tree, so the monitor code this build compiles would be incomplete"
    exit 1
  fi
done

node scripts/wire-native-monitor.js

echo "--- settings.gradle ---"
cat cap/android/settings.gradle
echo "--- kotlin and csslabs wiring ---"
grep -n "kotlin\|csslabs" cap/android/build.gradle cap/android/app/build.gradle || true
find cap/android/app/src/main/java -name 'MainActivity.*' -o -name 'NativeBridge.kt' -o -name 'MonitorService.kt'
