#!/bin/sh
set -eu

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
REPO_ROOT=$(CDPATH= cd -- "$SCRIPT_DIR/.." && pwd)

EXEC_PATH=""
DATA_DIR="${XDG_DATA_HOME:-$HOME/.local/share}"

while [ $# -gt 0 ]; do
    case "$1" in
        --exec)
            EXEC_PATH="$2"
            shift 2
            ;;
        --data-dir)
            DATA_DIR="$2"
            shift 2
            ;;
        *)
            echo "Usage: $0 [--exec /path/to/tasteful-browser] [--data-dir /path/to/share]" >&2
            exit 1
            ;;
    esac
done

if [ -z "$EXEC_PATH" ]; then
    # Prefer local compiled build if present, otherwise fall back to PATH
    for candidate in \
        "$REPO_ROOT"/tasteful-browser-*/obj-*/dist/bin/tasteful-browser \
        "$(command -v tasteful-browser 2>/dev/null || true)"; do
        if [ -n "$candidate" ] && [ -x "$candidate" ]; then
            EXEC_PATH="$candidate"
            break
        fi
    done
fi

if [ -z "$EXEC_PATH" ]; then
    EXEC_PATH="tasteful-browser"
fi

APPS_DIR="$DATA_DIR/applications"
ICONS_DIR="$DATA_DIR/icons/hicolor"
BRANDING_DIR="$REPO_ROOT/themes/browser/branding/tasteful"

mkdir -p "$APPS_DIR"
for size in 16 22 24 32 48 64 128 256; do
    mkdir -p "$ICONS_DIR/${size}x${size}/apps"
    cp -f "$BRANDING_DIR/default${size}.png" "$ICONS_DIR/${size}x${size}/apps/tasteful-browser.png"
done

mkdir -p "$ICONS_DIR/scalable/apps" "$ICONS_DIR/symbolic/apps"
cp -f "$REPO_ROOT/assets/branding/app-icon.svg" "$ICONS_DIR/scalable/apps/tasteful-browser.svg"
cp -f "$REPO_ROOT/assets/branding/logo-silhouette.svg" "$ICONS_DIR/symbolic/apps/tasteful-browser-symbolic.svg"

sed "s|^Exec=tasteful-browser|Exec=$EXEC_PATH|g" \
    "$REPO_ROOT/assets/tasteful-browser.desktop" > "$APPS_DIR/tasteful-browser.desktop"

if command -v gtk-update-icon-cache >/dev/null 2>&1; then
    gtk-update-icon-cache -f -t "$ICONS_DIR" 2>/dev/null || true
fi
if command -v update-desktop-database >/dev/null 2>&1; then
    update-desktop-database "$APPS_DIR" 2>/dev/null || true
fi

echo "Installed Tasteful Browser desktop entry ($APPS_DIR/tasteful-browser.desktop -> $EXEC_PATH)"
echo "Installed Tasteful Browser icons into $ICONS_DIR"
