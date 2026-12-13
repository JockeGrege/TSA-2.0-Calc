#!/usr/bin/env bash
# Builds the Android app with JDK 21 on Linux and macOS.
#   scripts/android.sh build     signed release APK
#   scripts/android.sh install   build, install on the USB-connected phone and start it
#   scripts/android.sh debug     debug build on a connected device (cap run)
set -euo pipefail
cd "$(dirname "$0")/.."

is_jdk21() { [ -x "$1/bin/javac" ] && "$1/bin/javac" -version 2>&1 | grep -q '^javac 21\.'; }

find_jdk21() {
  local brew_jdk=""
  if command -v brew >/dev/null; then brew_jdk="$(brew --prefix openjdk@21 2>/dev/null)/libexec/openjdk.jdk/Contents/Home"; fi
  local candidate
  for candidate in "${JAVA_HOME:-}" /usr/lib/jvm/java-21-openjdk "$brew_jdk"; do
    if [ -n "$candidate" ] && is_jdk21 "$candidate"; then echo "$candidate"; return; fi
  done
  echo "JDK 21 not found. Arch/CachyOS: sudo pacman -S jdk21-openjdk. macOS: brew install openjdk@21." >&2
  return 1
}

JAVA_HOME="$(find_jdk21)"
export JAVA_HOME

# The Android SDK is found through ANDROID_HOME or android/local.properties; fall back to Android Studio's defaults.
if [ -z "${ANDROID_HOME:-}" ]; then
  for sdk in "$HOME/Android/Sdk" "$HOME/Library/Android/sdk"; do
    if [ -d "$sdk" ]; then export ANDROID_HOME="$sdk"; break; fi
  done
fi
if [ -n "${ANDROID_HOME:-}" ]; then PATH="$PATH:$ANDROID_HOME/platform-tools"; fi

case "${1:-}" in
  build) (cd android && ./gradlew -q assembleRelease) ;;
  install)
    (cd android && ./gradlew -q installRelease)
    adb shell am start -n com.anvilstrength.app/.MainActivity ;;
  debug) npx cap run android ;;
  *) echo "Usage: scripts/android.sh build|install|debug" >&2; exit 2 ;;
esac
