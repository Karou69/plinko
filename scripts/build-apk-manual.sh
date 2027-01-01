#!/usr/bin/env bash
# Ręczny build APK bez Gradle: aapt2 + javac + d8 + zipalign + apksigner.
# Shell aplikacji to jeden Activity WebView bez zależności, więc ten build jest
# kompletny. Używany, gdy daemon Gradle nie działa w środowisku; normalnie
# ./gradlew :app:assembleDebug buduje ten sam asset.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SDK="${ANDROID_HOME:-$HOME/workspace/android-sdk}"
BT="$SDK/build-tools/36.0.0"
ANDROID_JAR="$SDK/platforms/android-36/android.jar"
JAVA_HOME="${JAVA_HOME:-$HOME/workspace/android-build-tools/jdk21}"
JAVAC="$JAVA_HOME/bin/javac"
export PATH="$JAVA_HOME/bin:$PATH"
KEYSTORE="${DEBUG_KEYSTORE:-$HOME/.android/debug.keystore}"
OUT_DIR="${1:-$ROOT/app/build/outputs/apk/debug}"
VERSION_CODE="$(sed -n 's/.*versionCode = \([0-9]*\).*/\1/p' "$ROOT/app/build.gradle.kts" | head -1)"
VERSION_NAME="$(sed -n 's/.*versionName = "\([^"]*\)".*/\1/p' "$ROOT/app/build.gradle.kts" | head -1)"
# Bramka świeżości: asset MUSI pochodzić z bieżących źródeł.
(cd "$ROOT" && node scripts/build-web.mjs >/dev/null)
grep -q "bossRegulator" "$ROOT/app/src/main/assets/index.html" || { echo "FAIL: asset bez bieżącego core.js"; exit 1; }
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

mkdir -p "$WORK/compiled" "$WORK/gen" "$WORK/classes" "$WORK/dex" "$OUT_DIR"

sed 's/<manifest /<manifest package="com.aistudio.plinkoimperium.xkmpzq" /' \
  "$ROOT/app/src/main/AndroidManifest.xml" > "$WORK/AndroidManifest.xml"
"$BT/aapt2" compile --dir "$ROOT/app/src/main/res" -o "$WORK/compiled/res.zip"
"$BT/aapt2" link \
  -o "$WORK/unsigned.apk" \
  -I "$ANDROID_JAR" \
  --manifest "$WORK/AndroidManifest.xml" \
  -A "$ROOT/app/src/main/assets" \
  --java "$WORK/gen" \
  --min-sdk-version 24 \
  --target-sdk-version 36 \
  --version-code "$VERSION_CODE" \
  --version-name "$VERSION_NAME" \
  "$WORK/compiled/res.zip"

"$JAVAC" -source 8 -target 8 -bootclasspath "$ANDROID_JAR" \
  -d "$WORK/classes" \
  "$ROOT/app/src/main/java/com/example/MainActivity.java" \
  $(find "$WORK/gen" -name '*.java')

"$BT/d8" --lib "$ANDROID_JAR" --min-api 24 --output "$WORK/dex" \
  $(find "$WORK/classes" -name '*.class')

cd "$WORK"
zip -q unsigned.apk -j dex/classes.dex
"$BT/zipalign" -f 4 unsigned.apk aligned.apk
"$BT/apksigner" sign \
  --ks "$KEYSTORE" --ks-pass pass:android --key-pass pass:android \
  --ks-key-alias androiddebugkey \
  --out "$OUT_DIR/app-debug.apk" aligned.apk
"$BT/apksigner" verify --print-certs "$OUT_DIR/app-debug.apk" | grep -E "Signer #1 certificate (DN|SHA-256 digest)" || true
# Weryfikacja: launchable activity z manifestu MUSI istnieć w DEX.
# (Regresja v2.0: manifest package=applicationId, .MainActivity wskazywało
#  nieistniejącą klasę i aplikacja crashowała przy starcie.)
python3 - "$OUT_DIR/app-debug.apk" "$BT/aapt2" <<'PYEOF'
import subprocess, sys, zipfile
apk, aapt2 = sys.argv[1], sys.argv[2]
badging = subprocess.check_output([aapt2, "dump", "badging", apk], text=True)
act = next(l.split("'")[1] for l in badging.splitlines() if l.startswith("launchable-activity"))
dex = zipfile.ZipFile(apk).read("classes.dex")
assert ("L" + act.replace(".", "/") + ";").encode() in dex, f"BRAK {act} w DEX!"
assert "assets/index.html" in zipfile.ZipFile(apk).namelist(), "BRAK assets/index.html!"
print("OK: activity", act, "jest w DEX, asset index.html obecny")
PYEOF
echo "APK: $OUT_DIR/app-debug.apk"
ls -lh "$OUT_DIR/app-debug.apk"
sha256sum "$OUT_DIR/app-debug.apk"
