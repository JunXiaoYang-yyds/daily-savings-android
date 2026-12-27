#!/usr/bin/env bash
# 每日存钱罐 APK 手工打包脚本（不依赖 Gradle）
# 用法：bash tools/build_apk.sh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SDK="${ANDROID_SDK_ROOT:-$HOME/Android/Sdk}"
BT="$SDK/build-tools/36.0.0"
PLATFORM="$SDK/platforms/android-34/android.jar"

OUT="$ROOT/build"
DIST="$ROOT/dist"
mkdir -p "$OUT/res" "$OUT/gen" "$OUT/classes" "$OUT/dex" "$DIST"

# 1) 解码 base64 图标到 res/
python3 - "$ROOT" <<'PY'
import base64, glob, os, sys
root = sys.argv[1]
res = os.path.join(root, "android", "res")
for f in glob.glob(os.path.join(root, "android", "res-b64", "*.b64")):
    folder, name = os.path.basename(f)[:-4].split("__", 1)
    d = os.path.join(res, folder)
    os.makedirs(d, exist_ok=True)
    data = base64.b64decode(open(f).read())
    open(os.path.join(d, name), "wb").write(data)
print("icons decoded")
PY

# 2) 解码密钥
mkdir -p "$OUT/keystore"
if [ ! -f "$OUT/keystore/release.jks" ]; then
  python3 - "$ROOT" "$OUT/keystore/release.jks" <<'PY'
import base64, sys
open(sys.argv[2], "wb").write(base64.b64decode(open(sys.argv[1] + "/signing/keystore.jks.b64").read()))
PY
fi

# 3) 资源
"$BT/aapt2.exe" compile --dir "$ROOT/android/res" -o "$OUT/res.zip"

# 4) 链接资源 + 资产（assets/www 为页面目录）
mkdir -p "$ROOT/android/assets"
cp -r "$ROOT/android/www" "$ROOT/android/assets/www"
"$BT/aapt2.exe" link -o "$OUT/app-unsigned.apk" \
  -I "$PLATFORM" \
  --manifest "$ROOT/android/AndroidManifest.xml" \
  -R "$OUT/res.zip" --java "$OUT/gen" \
  -A "$ROOT/android/assets" \
  --min-sdk-version 24 --target-sdk-version 34 \
  --version-code 6 --version-name 1.0.5 --auto-add-overlay

# 5) 编译 Java
find "$ROOT/android/java" -name "*.java" > "$OUT/sources.txt"
find "$OUT/gen" -name "*.java" >> "$OUT/sources.txt"
javac --release 8 -Xlint:-options -classpath "$PLATFORM" -d "$OUT/classes" @"$OUT/sources.txt"

# 6) dex
"$BT/d8.bat" --min-api 24 --lib "$PLATFORM" --output "$OUT/dex" $(find "$OUT/classes" -name "*.class")

# 7) 把 classes.dex 塞进 APK
python3 - "$OUT" <<'PY'
import sys, zipfile, os
out = sys.argv[1]
src = os.path.join(out, "app-unsigned.apk")
dst = os.path.join(out, "app-with-dex.apk")
with zipfile.ZipFile(src) as zin, zipfile.ZipFile(dst, "w", zipfile.ZIP_DEFLATED) as zout:
    for item in zin.infolist():
        zout.writestr(item, zin.read(item.filename))
    zout.write(os.path.join(out, "dex", "classes.dex"), "classes.dex", zipfile.ZIP_DEFLATED)
PY

# 8) 对齐 + 签名
"$BT/zipalign.exe" -f 4 "$OUT/app-with-dex.apk" "$OUT/app-aligned.apk"
"$BT/apksigner.bat" sign \
  --ks "$OUT/keystore/release.jks" --ks-key-alias dailysavings \
  --ks-pass pass:DailySavings2026 --key-pass pass:DailySavings2026 \
  --v1-signing-enabled true --v2-signing-enabled true --v3-signing-enabled true \
  --out "$DIST/daily-savings-1.0.5.apk" "$OUT/app-aligned.apk"

echo "OK -> $DIST/daily-savings-1.0.5.apk"
