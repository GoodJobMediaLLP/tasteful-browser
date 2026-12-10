#!/usr/bin/env bash
set -euo pipefail

# Package a compiled Tasteful Browser Linux tarball into:
#   - tasteful-browser-linux-<arch>.tar.xz
#   - tasteful-browser-linux-<arch>.AppImage
#   - tasteful-browser-linux-<arch>.deb
#   - tasteful-browser-linux-<arch>.rpm
#
# Usage:
#   ./scripts/packaging/package-linux.sh \
#     --tarball /path/to/tasteful-browser-162.0-1.en-US.linux-x86_64.tar.xz \
#     --version 162.0-1 \
#     --arch x86_64 \
#     --out-dir ./release-artifacts

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd -- "$SCRIPT_DIR/../.." && pwd)"

TARBALL=""
VERSION=""
ARCH="x86_64"
OUT_DIR="$REPO_ROOT/release-artifacts"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --tarball) TARBALL="$2"; shift 2 ;;
    --version) VERSION="$2"; shift 2 ;;
    --arch) ARCH="$2"; shift 2 ;;
    --out-dir) OUT_DIR="$2"; shift 2 ;;
    *) echo "Unknown arg: $1" >&2; exit 1 ;;
  esac
done

if [[ -z "$TARBALL" || ! -f "$TARBALL" ]]; then
  echo "error: --tarball must point to an existing packaged .tar.xz" >&2
  exit 1
fi
if [[ -z "$VERSION" ]]; then
  VERSION="$(make -C "$REPO_ROOT" version)-$(make -C "$REPO_ROOT" release)"
fi

mkdir -p "$OUT_DIR"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

echo "-> Extracting $TARBALL"
tar -xf "$TARBALL" -C "$WORK"

APP_SRC=""
if [[ -d "$WORK/tasteful-browser" ]]; then
  APP_SRC="$WORK/tasteful-browser"
else
  APP_SRC="$(find "$WORK" -mindepth 1 -maxdepth 1 -type d | head -n 1)"
fi
if [[ -z "$APP_SRC" || ! -x "$APP_SRC/tasteful-browser" ]]; then
  echo "error: could not locate tasteful-browser binary inside $TARBALL" >&2
  exit 1
fi

# 1. Clean, stable-named release tarball
OUT_TAR="$OUT_DIR/tasteful-browser-linux-${ARCH}.tar.xz"
cp -f "$TARBALL" "$OUT_TAR"
echo "[OK] Tarball: $OUT_TAR"

# Stage standard FHS root for .deb and .rpm
STAGE="$WORK/stage"
mkdir -p \
  "$STAGE/usr/lib/tasteful-browser" \
  "$STAGE/usr/bin" \
  "$STAGE/usr/share/applications" \
  "$STAGE/usr/share/metainfo" \
  "$STAGE/usr/share/icons/hicolor/scalable/apps" \
  "$STAGE/usr/share/icons/hicolor/symbolic/apps"

cp -a "$APP_SRC/." "$STAGE/usr/lib/tasteful-browser/"
ln -s ../lib/tasteful-browser/tasteful-browser "$STAGE/usr/bin/tasteful-browser"
cp -f "$REPO_ROOT/assets/tasteful-browser.desktop" "$STAGE/usr/share/applications/tasteful-browser.desktop"
cp -f "$REPO_ROOT/packaging/linux/media.goodjob.TastefulBrowser.metainfo.xml" "$STAGE/usr/share/metainfo/media.goodjob.TastefulBrowser.metainfo.xml"
cp -f "$REPO_ROOT/assets/branding/app-icon.svg" "$STAGE/usr/share/icons/hicolor/scalable/apps/tasteful-browser.svg"
cp -f "$REPO_ROOT/assets/branding/logo-silhouette.svg" "$STAGE/usr/share/icons/hicolor/symbolic/apps/tasteful-browser-symbolic.svg"

for size in 16 22 24 32 48 64 128 256; do
  icon_src="$REPO_ROOT/themes/browser/branding/tasteful/default${size}.png"
  if [[ -f "$icon_src" ]]; then
    mkdir -p "$STAGE/usr/share/icons/hicolor/${size}x${size}/apps"
    cp -f "$icon_src" "$STAGE/usr/share/icons/hicolor/${size}x${size}/apps/tasteful-browser.png"
  fi
done

DEB_ARCH="amd64"
RPM_ARCH="x86_64"
if [[ "$ARCH" == "aarch64" || "$ARCH" == "arm64" ]]; then
  DEB_ARCH="arm64"
  RPM_ARCH="aarch64"
fi

# 2. Debian / Ubuntu (.deb)
OUT_DEB="$OUT_DIR/tasteful-browser-linux-${ARCH}.deb"
if command -v fpm >/dev/null 2>&1; then
  fpm -s dir -t deb \
    -n tasteful-browser \
    -v "$VERSION" \
    -a "$DEB_ARCH" \
    --license "MPL-2.0" \
    --vendor "Good Job Media LLP" \
    --maintainer "Good Job Media LLP <contact@goodjob.media>" \
    --url "https://goodjob.media/tasteful-browser/" \
    --description "Tasteful Browser: LibreWolf, made smooth for the modern internet." \
    --category web \
    --depends "libgtk-3-0" \
    --depends "libdbus-glib-1-2" \
    --depends "libasound2 | libasound2t64" \
    --depends "libx11-xcb1" \
    --deb-compression xz \
    -C "$STAGE" \
    -p "$OUT_DEB" \
    --force \
    usr
  echo "[OK] DEB (fpm): $OUT_DEB"
elif command -v dpkg-deb >/dev/null 2>&1; then
  DEB_ROOT="$WORK/deb-pkg"
  mkdir -p "$DEB_ROOT/DEBIAN"
  cp -a "$STAGE/usr" "$DEB_ROOT/"
  INSTALLED_KB="$(du -sk "$DEB_ROOT/usr" | awk '{print $1}')"
  cat > "$DEB_ROOT/DEBIAN/control" <<EOF
Package: tasteful-browser
Version: ${VERSION}
Section: web
Priority: optional
Architecture: ${DEB_ARCH}
Installed-Size: ${INSTALLED_KB}
Depends: libgtk-3-0, libdbus-glib-1-2, libx11-xcb1
Maintainer: Good Job Media LLP <contact@goodjob.media>
Homepage: https://goodjob.media/tasteful-browser/
Description: LibreWolf, made smooth for the modern internet
 Tasteful Browser is an independent open-source web browser based on LibreWolf
 and Mozilla Firefox with a monotone OLED interface and hardware smoothness.
EOF
  dpkg-deb --root-owner-group -Zxz -b "$DEB_ROOT" "$OUT_DEB"
  echo "[OK] DEB (dpkg-deb): $OUT_DEB"
else
  echo "[SKIP] Neither fpm nor dpkg-deb installed; skipping .deb"
fi

# 3. Fedora / RHEL / openSUSE (.rpm)
OUT_RPM="$OUT_DIR/tasteful-browser-linux-${ARCH}.rpm"
if command -v fpm >/dev/null 2>&1; then
  fpm -s dir -t rpm \
    -n tasteful-browser \
    -v "${VERSION//-/.}" \
    -a "$RPM_ARCH" \
    --license "MPL-2.0" \
    --vendor "Good Job Media LLP" \
    --maintainer "Good Job Media LLP <contact@goodjob.media>" \
    --url "https://goodjob.media/tasteful-browser/" \
    --description "Tasteful Browser: LibreWolf, made smooth for the modern internet." \
    --rpm-compression xz \
    --rpm-os linux \
    -C "$STAGE" \
    -p "$OUT_RPM" \
    --force \
    usr
  echo "[OK] RPM (fpm): $OUT_RPM"
elif command -v rpmbuild >/dev/null 2>&1; then
  RPM_TOP="$WORK/rpmbuild"
  mkdir -p "$RPM_TOP"/{BUILD,RPMS,SOURCES,SPECS,SRPMS}
  RPM_VER="${VERSION%%-*}"
  RPM_REL="${VERSION#*-}"
  [[ "$RPM_REL" == "$RPM_VER" ]] && RPM_REL="1"
  cat > "$RPM_TOP/SPECS/tasteful-browser.spec" <<EOF
%global debug_package %{nil}
%define _build_id_links none
Name:           tasteful-browser
Version:        ${RPM_VER}
Release:        ${RPM_REL}
Summary:        LibreWolf, made smooth for the modern internet
License:        MPL-2.0
URL:            https://goodjob.media/tasteful-browser/
AutoReqProv:    no

%description
Tasteful Browser is an independent open-source web browser based on LibreWolf
and Mozilla Firefox with a monotone OLED interface and hardware smoothness.

%install
cp -a ${STAGE}/usr %{buildroot}/

%files
/usr/bin/tasteful-browser
/usr/lib/tasteful-browser
/usr/share/applications/tasteful-browser.desktop
/usr/share/metainfo/media.goodjob.TastefulBrowser.metainfo.xml
/usr/share/icons/hicolor
EOF
  rpmbuild --define "_topdir $RPM_TOP" --target "$RPM_ARCH" -bb "$RPM_TOP/SPECS/tasteful-browser.spec"
  cp -f "$(find "$RPM_TOP/RPMS" -name '*.rpm' | head -n 1)" "$OUT_RPM"
  echo "[OK] RPM (rpmbuild): $OUT_RPM"
else
  echo "[SKIP] Neither fpm nor rpmbuild installed; skipping .rpm"
fi

# 4. Universal Linux AppImage (.AppImage)
OUT_APPIMAGE="$OUT_DIR/tasteful-browser-linux-${ARCH}.AppImage"
if command -v appimagetool >/dev/null 2>&1; then
  APPDIR="$WORK/TastefulBrowser.AppDir"
  mkdir -p "$APPDIR/usr/lib/tasteful-browser" "$APPDIR/usr/share/metainfo"
  cp -a "$APP_SRC/." "$APPDIR/usr/lib/tasteful-browser/"
  cp -f "$REPO_ROOT/assets/tasteful-browser.desktop" "$APPDIR/tasteful-browser.desktop"
  cp -f "$REPO_ROOT/themes/browser/branding/tasteful/default256.png" "$APPDIR/tasteful-browser.png"
  ln -sf tasteful-browser.png "$APPDIR/.DirIcon"
  cp -f "$REPO_ROOT/packaging/linux/media.goodjob.TastefulBrowser.metainfo.xml" "$APPDIR/usr/share/metainfo/media.goodjob.TastefulBrowser.metainfo.xml"
  cat > "$APPDIR/AppRun" <<'EOF'
#!/bin/sh
HERE="$(dirname "$(readlink -f "$0")")"
export APPDIR="$HERE"
exec "$HERE/usr/lib/tasteful-browser/tasteful-browser" "$@"
EOF
  chmod +x "$APPDIR/AppRun"

  RUNTIME_FLAG=()
  if [[ -f "/usr/local/lib/appimage-runtime-${ARCH}" ]]; then
    RUNTIME_FLAG=(--runtime-file "/usr/local/lib/appimage-runtime-${ARCH}")
  fi

  APPIMAGE_EXTRACT_AND_RUN=1 ARCH="$ARCH" appimagetool --no-appstream "${RUNTIME_FLAG[@]}" "$APPDIR" "$OUT_APPIMAGE"
  chmod +x "$OUT_APPIMAGE"
  echo "[OK] AppImage: $OUT_APPIMAGE"
else
  echo "[SKIP] appimagetool not installed; skipping .AppImage"
fi
