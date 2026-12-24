#!/bin/bash
# İmzasız APK'yı asıl anahtarla imzalar (anahtar ve parola depoda tutulmaz).
#   bash android/sign.sh aligned.apk apksigner.jar anahtar.jks parola.txt
set -euo pipefail
java -jar "$2" sign --ks "$3" --ks-pass "file:$4" --ks-key-alias matview --out "$(dirname "$0")/../dist/MATView.apk" "$1"
java -jar "$2" verify --verbose --print-certs "$(dirname "$0")/../dist/MATView.apk" | grep -i 'verif\|SHA-256'
