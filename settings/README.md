# Tasteful Browser Settings

Default browser configuration, enterprise policies, and preferences for Tasteful Browser across all platforms.

## Overview

- `librewolf.cfg` — Main AutoConfig preferences file (based on LibreWolf's hardened configuration with Tasteful Browser defaults appended).
- `defaults/pref/local-settings.js` — Loads the AutoConfig `.cfg` file at startup.
- `distribution/policies.json` — Enterprise policy defaults (disables telemetry/studies/auto-update, installs uBlock Origin, etc.).

Users can customize or override defaults by creating a `tasteful-browser.overrides.cfg` file inside their Tasteful Browser profile configuration directory (e.g., `~/.config/tastefulbrowser/tasteful-browser/tasteful-browser.overrides.cfg` on Linux).

## Attributions

These settings are derived from the [LibreWolf](https://librewolf.net/) settings repository (MPL-2.0), which itself draws inspiration from [arkenfox](https://github.com/arkenfox/user.js). Tasteful Browser is an independent fork and is not affiliated with LibreWolf or Mozilla.
