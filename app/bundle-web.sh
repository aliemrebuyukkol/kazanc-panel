#!/bin/zsh
# Panelin arayüzünü ve hesap kodunu uygulama paketine koyar. Yalnızca adı geçen klasörler alınır; anahtar dosyaları pakete giremez.
set -euo pipefail
ROOT="${SRCROOT:?}/.."; OUT="${TARGET_BUILD_DIR:?}/${UNLOCALIZED_RESOURCES_FOLDER_PATH:?}/web"
rm -rf "$OUT"; mkdir -p "$OUT/lib" "$OUT/public" "$OUT/locales"
cp "$ROOT"/public/*.(html|js|css) "$OUT/"; rm -f "$OUT"/connected.*
cp "$ROOT"/public/locales/*.js "$OUT/locales/" 2>/dev/null || true
cp "$ROOT/public/range.js" "$OUT/public/"
cp "$ROOT"/lib/*.mjs "$OUT/lib/"; cp "$SRCROOT"/web/*.mjs "$OUT/lib/"; cp "$SRCROOT/web/native.js" "$OUT/"
for p in index mini; do sed -i '' 's#<script type="module"#<script type="module" src="/native.js"></script><script type="module"#' "$OUT/$p.html"; grep -q native.js "$OUT/$p.html"; done
