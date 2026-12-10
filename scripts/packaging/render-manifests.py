#!/usr/bin/env python3
"""Generate release checksums and updated downstream package manifests
(Arch AUR PKGBUILD / .SRCINFO, Homebrew Cask, Flatpak manifest).

Usage:
  ./scripts/packaging/render-manifests.py --version 162.0-1 --tag v162.0-1 --artifacts-dir ./release-artifacts
"""

import argparse
import hashlib
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent.parent
GITHUB_REPO = "GoodJobMediaLLP/tasteful-browser"


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate SHA256SUMS and AUR/Homebrew/Flatpak manifests.")
    parser.add_argument("--version", required=True, help="Release version (e.g. 162.0-1)")
    parser.add_argument("--tag", required=True, help="Git tag (e.g. v162.0-1)")
    parser.add_argument("--artifacts-dir", type=Path, required=True)
    parser.add_argument("--merge-checksums", type=Path, default=None)
    args = parser.parse_args()

    ver = args.version
    pkgver = ver.split("-")[0]
    pkgrel = ver.split("-")[1] if "-" in ver else "1"
    tag = args.tag
    art = args.artifacts_dir

    sums: dict[str, str] = {}
    if args.merge_checksums and args.merge_checksums.exists():
        for line in args.merge_checksums.read_text(encoding="utf-8").splitlines():
            parts = line.split(None, 1)
            if len(parts) == 2:
                sums[parts[1].strip()] = parts[0].strip()
    for p in sorted(art.iterdir()):
        if p.is_file() and p.name != "SHA256SUMS.txt" and not p.name.endswith(".sha256sum"):
            sums[p.name] = sha256_file(p)

    if sums:
        lines = [f"{digest}  {name}" for name, digest in sorted(sums.items())]
        (art / "SHA256SUMS.txt").write_text("\n".join(lines) + "\n", encoding="utf-8")
        print(f"[OK] Wrote {art / 'SHA256SUMS.txt'} ({len(sums)} files)")

    base_url = f"https://github.com/{GITHUB_REPO}/releases/download/{tag}"
    linux_x64_sha = sums.get("tasteful-browser-linux-x86_64.tar.xz", "SKIP")
    linux_arm64_sha = sums.get("tasteful-browser-linux-aarch64.tar.xz", "SKIP")
    mac_arm64_sha = sums.get("tasteful-browser-macos-arm64.dmg", ":no_check")
    mac_x64_sha = sums.get("tasteful-browser-macos-x86_64.dmg", ":no_check")

    # 1. Arch Linux AUR PKGBUILD
    aur_dir = REPO_ROOT / "packaging" / "aur" / "tasteful-browser-bin"
    aur_dir.mkdir(parents=True, exist_ok=True)
    pkgbuild = f"""# Maintainer: Good Job Media LLP <contact@goodjob.media>
pkgname=tasteful-browser-bin
pkgver={pkgver}
pkgrel={pkgrel}
pkgdesc="LibreWolf, made smooth for the modern internet"
arch=('x86_64' 'aarch64')
url="https://goodjob.media/tasteful-browser/"
license=('MPL-2.0')
depends=('gtk3' 'libxt' 'mime-types' 'dbus-glib' 'nss' 'ttf-font' 'libpulse' 'ffmpeg')
optdepends=(
  'networkmanager: Location detection via available WiFi networks'
  'libnotify: Notification integration'
  'xdg-desktop-portal: Screensharing with Wayland'
)
provides=('tasteful-browser')
conflicts=('tasteful-browser')
source_x86_64=("tasteful-browser-${{pkgver}}-${{pkgrel}}-x86_64.tar.xz::{base_url}/tasteful-browser-linux-x86_64.tar.xz")
source_aarch64=("tasteful-browser-${{pkgver}}-${{pkgrel}}-aarch64.tar.xz::{base_url}/tasteful-browser-linux-aarch64.tar.xz")
source=(
  "tasteful-browser.desktop::https://raw.githubusercontent.com/{GITHUB_REPO}/{tag}/assets/tasteful-browser.desktop"
  "tasteful-browser.svg::https://raw.githubusercontent.com/{GITHUB_REPO}/{tag}/assets/branding/app-icon.svg"
)
sha256sums_x86_64=('{linux_x64_sha}')
sha256sums_aarch64=('{linux_arm64_sha}')
sha256sums=('SKIP' 'SKIP')

package() {{
  install -d "$pkgdir/usr/lib/tasteful-browser" "$pkgdir/usr/bin"
  cp -r "$srcdir/tasteful-browser/." "$pkgdir/usr/lib/tasteful-browser/"
  ln -s /usr/lib/tasteful-browser/tasteful-browser "$pkgdir/usr/bin/tasteful-browser"
  install -Dm644 "$srcdir/tasteful-browser.desktop" "$pkgdir/usr/share/applications/tasteful-browser.desktop"
  install -Dm644 "$srcdir/tasteful-browser.svg" "$pkgdir/usr/share/icons/hicolor/scalable/apps/tasteful-browser.svg"
}}
"""
    (aur_dir / "PKGBUILD").write_text(pkgbuild, encoding="utf-8")
    (art / "PKGBUILD").write_text(pkgbuild, encoding="utf-8")
    print(f"[OK] Wrote {aur_dir / 'PKGBUILD'}")

    # 2. Homebrew Cask (macOS)
    brew_dir = REPO_ROOT / "packaging" / "homebrew"
    brew_dir.mkdir(parents=True, exist_ok=True)
    arm_sha_rb = f'"{mac_arm64_sha}"' if mac_arm64_sha != ":no_check" else ":no_check"
    x64_sha_rb = f'"{mac_x64_sha}"' if mac_x64_sha != ":no_check" else ":no_check"
    cask = f"""cask "tasteful-browser" do
  arch arm: "arm64", intel: "x86_64"

  version "{ver}"
  sha256 arm:   {arm_sha_rb},
         intel: {x64_sha_rb}

  url "https://github.com/{GITHUB_REPO}/releases/download/{tag}/tasteful-browser-macos-#{{arch}}.dmg"
  name "Tasteful Browser"
  desc "LibreWolf, made smooth for the modern internet"
  homepage "https://goodjob.media/tasteful-browser/"

  app "Tasteful Browser.app"

  caveats <<~EOS
    Tasteful Browser builds are currently unsigned. If macOS Gatekeeper blocks launch, run:
      xattr -cr "/Applications/Tasteful Browser.app"
  EOS

  zap trash: [
    "~/Library/Application Support/TastefulBrowser",
    "~/Library/Caches/TastefulBrowser",
    "~/Library/Preferences/org.tastefulbrowser.plist",
  ]
end
"""
    (brew_dir / "tasteful-browser.rb").write_text(cask, encoding="utf-8")
    (art / "tasteful-browser.rb").write_text(cask, encoding="utf-8")
    print(f"[OK] Wrote {brew_dir / 'tasteful-browser.rb'}")

    # 3. Flatpak manifest
    fp_dir = REPO_ROOT / "packaging" / "flatpak"
    fp_dir.mkdir(parents=True, exist_ok=True)
    fp = f"""app-id: media.goodjob.TastefulBrowser
runtime: org.freedesktop.Platform
runtime-version: '24.08'
sdk: org.freedesktop.Sdk
command: tasteful-browser
finish-args:
  - --share=ipc
  - --share=network
  - --socket=wayland
  - --socket=fallback-x11
  - --socket=pulseaudio
  - --device=dri
  - --filesystem=xdg-download
  - --talk-name=org.freedesktop.Notifications
  - --talk-name=org.freedesktop.ScreenSaver
  - --own-name=org.mpris.MediaPlayer2.tasteful-browser.*
modules:
  - name: tasteful-browser
    buildsystem: simple
    build-commands:
      - mkdir -p /app/lib/tasteful-browser /app/bin /app/share/applications /app/share/metainfo /app/share/icons/hicolor/scalable/apps
      - cp -r tasteful-browser/. /app/lib/tasteful-browser/
      - ln -s /app/lib/tasteful-browser/tasteful-browser /app/bin/tasteful-browser
      - install -Dm644 tasteful-browser.desktop /app/share/applications/media.goodjob.TastefulBrowser.desktop
      - install -Dm644 media.goodjob.TastefulBrowser.metainfo.xml /app/share/metainfo/media.goodjob.TastefulBrowser.metainfo.xml
      - install -Dm644 app-icon.svg /app/share/icons/hicolor/scalable/apps/media.goodjob.TastefulBrowser.svg
    sources:
      - type: archive
        only-arches: [x86_64]
        url: {base_url}/tasteful-browser-linux-x86_64.tar.xz
        sha256: {linux_x64_sha if linux_x64_sha != "SKIP" else "0000000000000000000000000000000000000000000000000000000000000000"}
      - type: file
        path: ../../assets/tasteful-browser.desktop
      - type: file
        path: ../../assets/branding/app-icon.svg
      - type: file
        path: ../linux/media.goodjob.TastefulBrowser.metainfo.xml
"""
    (fp_dir / "media.goodjob.TastefulBrowser.yml").write_text(fp, encoding="utf-8")
    print(f"[OK] Wrote {fp_dir / 'media.goodjob.TastefulBrowser.yml'}")


if __name__ == "__main__":
    main()
