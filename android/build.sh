#!/bin/bash
# MATView.apk — Gradle ve dış kitaplık gerekmez; yalnız Android SDK (platform + build-tools) ve JDK 17.
#   ANDROID_HOME=/yol/sdk bash android/build.sh      (önce: python3 build.py)
set -euo pipefail
cd "$(dirname "$0")"
SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:?Android SDK yolu gerekli}}"
BT=$(ls -d "$SDK"/build-tools/*/ | grep -v rc | sort -V | tail -1); PLAT=$(ls -d "$SDK"/platforms/android-3[4-9]/ | sort -V | head -1); JAR="$PLAT/android.jar"
VER=$(sed -n "s/.*APP_VER = '\([0-9.]*\)'.*/\1/p" ../src/testan.js | head -1); CODE=$(( ${VER%%.*} * 1000 + 10#${VER##*.} ))
echo "MATView $VER ($CODE) · $BT · $PLAT"
O=build; rm -rf $O; mkdir -p $O/{gen,cls,dex,assets}; cp ../dist/matview.html $O/assets/
"$BT/aapt2" compile --dir res -o $O/res.zip
"$BT/aapt2" link -o $O/base.apk -I "$JAR" --manifest AndroidManifest.xml --java $O/gen -A $O/assets --version-code "$CODE" --version-name "$VER" --auto-add-overlay $O/res.zip
javac -nowarn -Xlint:none -source 11 -target 11 -encoding UTF-8 -classpath "$JAR" -d $O/cls $(find java $O/gen -name '*.java')
"$BT/d8" --release --min-api 26 --lib "$JAR" --output $O/dex $(find $O/cls -name '*.class')
(cd $O/dex && zip -q ../base.apk classes.dex)
"$BT/zipalign" -f 4 $O/base.apk $O/aligned.apk
# İmza: MV_KS (anahtar deposu) + MV_KS_PASS verilirse onunla; yoksa o an üretilen deneme anahtarıyla. Asıl anahtar depoda
# DURMAZ. build/aligned.apk imzasızdır; dağıtılan APK android/sign.sh ile ayrıca imzalanır.
if [ -z "${MV_KS:-}" ]; then MV_KS=$O/deneme.jks; export MV_KS_PASS=deneme123; keytool -genkeypair -keystore $MV_KS -storepass $MV_KS_PASS -keypass $MV_KS_PASS -alias matview -keyalg RSA -keysize 2048 -validity 100 -dname "CN=MATView deneme" 2>/dev/null; fi
"$BT/apksigner" sign --ks "$MV_KS" --ks-pass env:MV_KS_PASS --ks-key-alias matview --out $O/MATView-deneme.apk $O/aligned.apk
"$BT/apksigner" verify --verbose $O/MATView-deneme.apk | head -5; cp "$BT/lib/apksigner.jar" $O/; ls -l $O/*.apk
