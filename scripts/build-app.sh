#!/usr/bin/env bash
# Builds the signed APK. Needs Java 11+, and these files in $TOOLS:
#   aapt2, r8.jar, android.jar (platform 34), signer.jar (uber-apk-signer)
set -euo pipefail
cd "$(dirname "$0")/.."; TOOLS=${TOOLS:-tools}; OUT=dist/app; VERSION_CODE=${VERSION_CODE:-2}; VERSION=${VERSION:-2.0}
node scripts/build-page.mjs
rm -rf "$OUT"; mkdir -p "$OUT/classes" "$OUT/assets"; cp android/assets/* dist/index.html "$OUT/assets/"
"$TOOLS/aapt2" compile --dir android/res -o "$OUT/res.zip"
"$TOOLS/aapt2" link -o "$OUT/base.apk" -I "$TOOLS/android.jar" --manifest android/AndroidManifest.xml -A "$OUT/assets" --min-sdk-version 26 --target-sdk-version 35 --version-code "$VERSION_CODE" --version-name "$VERSION" "$OUT/res.zip"
javac --release 8 -Xlint:-options -classpath "$TOOLS/android.jar" -d "$OUT/classes" android/src/pk/gbels/register/*.java
java -cp "$TOOLS/r8.jar" com.android.tools.r8.D8 --release --min-api 26 --lib "$TOOLS/android.jar" --output "$OUT" $(find "$OUT/classes" -name '*.class')
(cd "$OUT" && zip -q -X base.apk classes.dex)
PASS=$(cat android/signing/password.txt)
java -jar "$TOOLS/signer.jar" -a "$OUT/base.apk" --out "$OUT/signed" --ks android/signing/register.jks --ksAlias register --ksPass "$PASS" --ksKeyPass "$PASS"
cp "$OUT"/signed/*.apk "dist/GBELS Register.apk"; ls -la "dist/GBELS Register.apk"
