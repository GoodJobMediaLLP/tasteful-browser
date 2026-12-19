#!/usr/bin/env bash
set -euo pipefail

# Fetch and unpack the macOS SDK required by Firefox cross-compilation.
# Tries Firefox's pinned swcdn.apple.com URL from macos-sdk.yml first; if Apple
# has retired that URL (403/404), falls back to the newest CLTools SDK package
# from Apple's live software update catalog and verifies its catalog digest.
#
# Usage (run from inside the extracted tasteful-browser source tree):
#   ../scripts/packaging/fetch-macos-sdk.sh <out_dir>

OUT_DIR="${1:?Usage: $0 <out_dir>}"
FORCE_FALLBACK="${FORCE_APPLE_CATALOG_FALLBACK:-0}"

readarray -t SDK_ARGS < <(python3 -c "
import re
txt = open('taskcluster/kinds/toolchain/macos-sdk.yml', encoding='utf-8').read()
m = re.search(
    r'macosx64-sdk-[^:]+:.*?arguments:\s*\n\s*-\s*(\S+)\s*\n\s*-\s*(\S+)\s*\n\s*-\s*(\S+)',
    txt,
    re.S,
)
assert m, 'Could not parse macosx64-sdk arguments from macos-sdk.yml'
print('\n'.join(m.groups()))
")

rm -rf "$OUT_DIR"

if [ "$FORCE_FALLBACK" != "1" ]; then
  echo "Trying pinned macOS SDK from macos-sdk.yml: ${SDK_ARGS[0]}"
  if ./mach --no-interactive python --virtualenv build \
      taskcluster/scripts/misc/unpack-sdk.py \
      "${SDK_ARGS[0]}" "${SDK_ARGS[1]}" "${SDK_ARGS[2]}" \
      "$OUT_DIR"; then
    test -f "$OUT_DIR/SDKSettings.plist"
    echo "[OK] Unpacked pinned macOS SDK into $OUT_DIR"
    exit 0
  fi
  echo "Pinned macOS SDK download failed; falling back to Apple's live software update catalog..." >&2
  rm -rf "$OUT_DIR"
fi

readarray -t CAT_INFO < <(python3 -c "
import gzip, plistlib, urllib.request

CATALOGS = [
    'https://swscan.apple.com/content/catalogs/others/index-27-26-15-14-13-12-10.16-10.15-10.14-10.13-10.12-10.11-10.10-10.9-mountainlion-lion-snowleopard-leopard.merged-1.sucatalog.gz',
    'https://swscan.apple.com/content/catalogs/others/index-26-15-14-13-12-10.16-10.15-10.14-10.13-10.12-10.11-10.10-10.9-mountainlion-lion-snowleopard-leopard.merged-1.sucatalog.gz',
]

best = None
for cat_url in CATALOGS:
    try:
        with urllib.request.urlopen(cat_url, timeout=60) as resp:
            raw = gzip.decompress(resp.read())
    except Exception:
        continue
    data = plistlib.loads(raw)
    for pid, prod in data.get('Products', {}).items():
        post = str(prod.get('PostDate', ''))
        for pkg in prod.get('Packages', []):
            url = pkg.get('URL', '')
            if url.endswith('/CLTools_macOSNMOS_SDK.pkg'):
                size = str(pkg.get('Size', ''))
                cand = (post, pid, url, size)
                if best is None or cand[0] > best[0]:
                    best = cand
    if best is not None:
        break

assert best is not None, 'No CLTools_macOSNMOS_SDK.pkg found in Apple catalog'
print(best[1])
print(best[2])
print(best[3])
")

CAT_PID="${CAT_INFO[0]}"
CAT_URL="${CAT_INFO[1]}"
CAT_SIZE="${CAT_INFO[2]}"

TMP_PKG="$(mktemp /tmp/cltools-macos-sdk.XXXXXX.pkg)"
trap 'rm -f "$TMP_PKG"' EXIT

echo "Downloading Apple catalog SDK ${CAT_PID}: ${CAT_URL}"
curl -fsSL --retry 3 --retry-delay 5 "$CAT_URL" -o "$TMP_PKG"

if [ -n "$CAT_SIZE" ]; then
  ACTUAL_SIZE="$(wc -c < "$TMP_PKG" | tr -d ' ')"
  if [ "$ACTUAL_SIZE" != "$CAT_SIZE" ]; then
    echo "Downloaded SDK size mismatch: got ${ACTUAL_SIZE}, expected ${CAT_SIZE}" >&2
    exit 1
  fi
fi

PKG_SHA512="$(sha512sum "$TMP_PKG" | awk '{print $1}')"

SDK_PREFIX="$(./mach --no-interactive python --virtualenv build -c "
import re, sys
from mozpack.macpkg import Pbzx, uncpio, unxar

pkg_path = sys.argv[1]
candidates = set()
with open(pkg_path, 'rb') as pkg:
    for name, content in unxar(pkg):
        if name in ('Payload', 'Content'):
            for path, _st, _ in uncpio(Pbzx(content)):
                p = path.decode(errors='ignore') if path else ''
                m = re.match(r'^(Library/Developer/CommandLineTools/SDKs/MacOSX(\d+)\.(\d+)\.sdk)(?:/|$)', p)
                if m:
                    candidates.add((int(m.group(2)), int(m.group(3)), m.group(1)))

assert candidates, 'No versioned MacOSX*.sdk directory found in package'
best = max(candidates)
print(best[2])
" "$TMP_PKG")"

echo "Unpacking ${SDK_PREFIX} into ${OUT_DIR}"
./mach --no-interactive python --virtualenv build \
  taskcluster/scripts/misc/unpack-sdk.py \
  "file://${TMP_PKG}" "$PKG_SHA512" "$SDK_PREFIX" \
  "$OUT_DIR"

test -f "$OUT_DIR/SDKSettings.plist"
echo "[OK] Unpacked fallback macOS SDK (${SDK_PREFIX}) into ${OUT_DIR}"
