# Tasteful Browser

An open-source web browser built on the [LibreWolf](https://librewolf.net/) (Firefox) base.

## License

Licensed under the [Mozilla Public License 2.0](./LICENSE).

## Project Structure

- `assets/` — Build configuration (`mozconfig.new`), icons, search configs, and patch list
- `patches/` — Source patches applied on top of Firefox
- `settings/` — Browser configuration (`librewolf.cfg`, policies, default prefs)
- `themes/` — Browser branding and theme assets
- `scripts/` — Patching and build helper scripts
- `l10n/` — Localization overrides
- `Makefile` — Top-level fetch, patch, bootstrap, build, and run targets
- `UPSTREAM_README.md` — Original LibreWolf source repository documentation

## Building from Source

```bash
# 1. Fetch Firefox source, apply patches, and bootstrap build dependencies (first time)
make bootstrap

# 2. Build the browser
make build

# 3. Run the compiled browser
make run
```

## Git Remotes

- `upstream` points to `https://codeberg.org/librewolf/source.git` for pulling future LibreWolf updates.
- Add your own `origin` remote when ready to publish:
  ```bash
  git remote add origin <your-repo-url>
  git push -u origin main
  ```
