# Tasteful Browser

An independent open-source web browser built on Mozilla Firefox and the [LibreWolf](https://librewolf.net/) privacy-focused patchset, with additional UX, performance, and design refinements.

Website: [goodjob.media/tasteful-browser](https://goodjob.media/tasteful-browser/)

> **Disclaimer:** Tasteful Browser is an independent community project and is **not affiliated with, endorsed by, or sponsored by** the Mozilla Foundation, Mozilla Corporation, the LibreWolf team, or Zen Browser. Firefox and Mozilla are trademarks of the Mozilla Foundation.

## License & Attributions

Tasteful Browser is licensed under the [Mozilla Public License 2.0](./LICENSE).

This project builds on and adapts open-source work from:
- **[Mozilla Firefox](https://www.mozilla.org/firefox/)** (MPL-2.0) — Browser engine and platform
- **[LibreWolf](https://librewolf.net/)** (MPL-2.0) — Privacy/security patches, hardened defaults, and build pipeline
- **[Zen Browser](https://github.com/zen-browser/desktop)** (MPL-2.0) — Selected UX, Gecko/Servo, and build optimization patches
- **[Phosphor Icons](https://phosphoricons.com/)** (MIT License) — UI iconography
- **[Material Icon Theme](https://github.com/material-extensions/vscode-material-icon-theme)** (MIT License) — File and folder icons in Downloads

See [THIRD_PARTY_LICENSES.md](./THIRD_PARTY_LICENSES.md) for full license notices and attributions.

## Download & Install

Prebuilt binaries for Linux (`.AppImage`, `.deb`, `.rpm`, `.tar.xz`, Arch `PKGBUILD`), Windows (`.exe`, `.zip`), and macOS (`.dmg`, Homebrew Cask) are published on [GitHub Releases](https://github.com/GoodJobMediaLLP/tasteful-browser/releases/latest).

See [goodjob.media/tasteful-browser/#download](https://goodjob.media/tasteful-browser/#download) for per-OS install commands, and [docs/RELEASING.md](./docs/RELEASING.md) for automated release publishing.

![Code activity](./docs/activity.svg)

## Project Structure

- `assets/` — Build configuration (`mozconfig.new`), branding SVGs, patch icons, search configs, desktop entry, and patch list
- `patches/` — Source patches applied on top of Firefox
- `settings/` — Browser configuration (`librewolf.cfg`, policies, default prefs)
- `themes/` — Browser branding and theme assets
- `scripts/` — Patching, desktop integration, and build helper scripts
- `l10n/` — Localization overrides
- `Makefile` — Top-level fetch, patch, bootstrap, build, package, and run targets
- `UPSTREAM_README.md` — Archived upstream LibreWolf source repository documentation (for reference)

## Building from Source

```bash
# 1. Fetch Firefox source, apply patches, and bootstrap build dependencies (first time)
make bootstrap

# 2. Build the browser
make build

# 3. Run the compiled browser
make run
```

To install a Linux desktop entry and icons for a local build:

```bash
make install-desktop
```

## Upstream Tracking

- `upstream` may be configured to track `https://codeberg.org/librewolf/source.git` for pulling future LibreWolf base updates.
- Please report Tasteful Browser issues to **this** repository — do not report issues to LibreWolf or Mozilla.
