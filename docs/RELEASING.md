# Releasing Tasteful Browser

Publishing a new version is fully automated via `.github/workflows/release.yml`.

## One-time GitHub CLI setup (for pushing workflow updates)

If pushing `.github/workflows/release.yml` fails with `refusing to allow an OAuth App to create or update workflow`, refresh your `gh` token once with the `workflow` scope:

```bash
gh auth refresh -s workflow
git push origin main
```

## How to publish a new release

1. Bump `VERSION` and `RELEASE` in `Makefile` (if updating Firefox/LibreWolf base) and commit your changes to `main`.
2. Tag and push:

```bash
git tag v162.0-1
git push origin main --tags
```

GitHub Actions automatically:
- Fetches & GPG-verifies Firefox source and applies all Tasteful Browser patches
- Builds **Linux** (`x86_64`, `aarch64`): `.AppImage`, `.deb`, `.rpm`, `.tar.xz`
- Builds **Windows** (`x86_64`, `aarch64`): `-setup.exe` installer and `-portable.zip`
- Builds **macOS** (`arm64` Apple Silicon, `x86_64` Intel): `.dmg`
- Generates `SHA256SUMS.txt`, Arch AUR `PKGBUILD`, and Homebrew Cask (`tasteful-browser.rb`)
- Publishes everything to **GitHub Releases** under the tag, where `releases/latest/download/...` links on the website update automatically.

## Optional: 5× faster builds with a self-hosted runner

You can also run the exact same workflow on your local 16-core machine via **Actions → Release Tasteful Browser → Run workflow → Runner: `self-hosted`** after registering a GitHub Actions runner in **Settings → Actions → Runners → New self-hosted runner**.

## Local Linux packaging (instant from an existing build)

If you already built locally in `librewolf-*/` or `tasteful-browser-*/`:

```bash
(cd librewolf-162.0-1 && ./mach package)
./scripts/packaging/package-linux.sh \
  --tarball librewolf-162.0-1/obj-x86_64-pc-linux-gnu/dist/tasteful-browser-*.tar.xz \
  --version 162.0-1 \
  --arch x86_64 \
  --out-dir ./release-artifacts
./scripts/packaging/render-manifests.py \
  --version 162.0-1 \
  --tag v162.0-1 \
  --artifacts-dir ./release-artifacts
```
