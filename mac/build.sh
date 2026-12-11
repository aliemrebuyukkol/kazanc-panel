#!/bin/zsh
# Kazanç Paneli.app'i derler ve verilen klasöre (varsayılan /Applications) kurar.
set -euo pipefail
ROOT="${0:A:h:h}"; DEST="${1:-/Applications}"; APP="$DEST/Kazanç Paneli.app"
TMP="$(mktemp -d)"; trap 'rm -rf "${TMP:?}"' EXIT
B="$TMP/Kazanc.app/Contents"; mkdir -p "$B/MacOS" "$B/Resources/panel" "$TMP/i.iconset"
swiftc -swift-version 5 -O -target "$(uname -m)-apple-macos13.0" -module-cache-path "$TMP/mc" "$ROOT/mac/main.swift" -o "$B/MacOS/KazancPaneli"
cp "$ROOT/server.mjs" "$ROOT/package.json" "$B/Resources/panel/"; cp -R "$ROOT/lib" "$ROOT/public" "$B/Resources/panel/"
for s in 16 32 128 256 512; do sips -z $s $s "$ROOT/mac/icon.png" --out "$TMP/i.iconset/icon_${s}x${s}.png" >/dev/null; sips -z $((s*2)) $((s*2)) "$ROOT/mac/icon.png" --out "$TMP/i.iconset/icon_${s}x${s}@2x.png" >/dev/null; done
iconutil -c icns "$TMP/i.iconset" -o "$B/Resources/AppIcon.icns"
cat > "$B/Info.plist" <<'P'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleIdentifier</key><string>app.kazancpaneli.mac</string><key>CFBundleName</key><string>Kazanç Paneli</string><key>CFBundleDisplayName</key><string>Kazanç Paneli</string>
<key>CFBundleExecutable</key><string>KazancPaneli</string><key>CFBundleIconFile</key><string>AppIcon</string><key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleShortVersionString</key><string>1.0</string><key>CFBundleVersion</key><string>1</string><key>CFBundleDevelopmentRegion</key><string>tr</string>
<key>CFBundleLocalizations</key><array><string>tr</string><string>en</string></array>
<key>LSMinimumSystemVersion</key><string>13.0</string><key>LSApplicationCategoryType</key><string>public.app-category.finance</string><key>NSHighResolutionCapable</key><true/>
<key>NSAppTransportSecurity</key><dict><key>NSAllowsLocalNetworking</key><true/></dict>
</dict></plist>
P
plutil -lint -s "$B/Info.plist"; codesign --force --sign - "$TMP/Kazanc.app"; codesign --verify --strict "$TMP/Kazanc.app"
if pgrep -xq KazancPaneli; then osascript -e 'quit app id "app.kazancpaneli.mac"' || true; sleep 1; fi
# Eski sürüm, yenisi hazır olduktan sonra değiştirilir.
if [[ -d "$APP" ]]; then mv "$APP" "$TMP/eski.app"; fi
ditto "$TMP/Kazanc.app" "$APP"; echo "Kuruldu: $APP"
