# Third-Party Licenses and Attributions

Tasteful Browser is licensed under the [Mozilla Public License 2.0](./LICENSE) (MPL-2.0) and builds upon the work of several open-source projects.

## Disclaimer of Affiliation

Tasteful Browser is an independent open-source project. It is **not affiliated with, endorsed by, or sponsored by** the Mozilla Foundation, Mozilla Corporation, the LibreWolf project, Zen Browser, or any other upstream project or trademark holder listed below. All trademarks, service marks, and logos remain the property of their respective owners.

---

## Upstream Projects

### Mozilla Firefox
- **Website:** https://www.mozilla.org/firefox/
- **Source:** https://hg.mozilla.org/mozilla-unified
- **License:** Mozilla Public License 2.0 (MPL-2.0) and other compatible open-source licenses as documented in the Firefox source tree (`about:license`).
- **Usage:** Core browser engine (Gecko, SpiderMonkey, Servo/Stylo, WebRender) and browser frontend.

### LibreWolf
- **Website:** https://librewolf.net/
- **Source:** https://codeberg.org/librewolf/source
- **License:** Mozilla Public License 2.0 (MPL-2.0)
- **Usage:** Build system structure, privacy and security patches, default hardened configuration (`settings/`), and localization overrides (`l10n/`). LibreWolf's default settings also draw inspiration from [arkenfox](https://github.com/arkenfox/user.js) (MIT License).

### Zen Browser
- **Website:** https://zen-browser.app/
- **Source:** https://github.com/zen-browser/desktop
- **License:** Mozilla Public License 2.0 (MPL-2.0)
- **Usage:** Selected UX, Gecko/Servo, and build-system patches adapted for Tasteful Browser, including Glance quick-preview, smart Picture-in-Picture guards, SubDialog close motion, cross-platform settings shortcut, close-tab-on-back, Ctrl+Tab unloaded-tab skipping, SessionWriter length hint, Servo `-moz-bool-pref` media query support, configurable drag-image opacity, website shortcut conflict overrides, MediaController position state API, and Context-Sensitive PGO build configuration.

### Phosphor Icons
- **Website:** https://phosphoricons.com/
- **Source:** https://github.com/phosphor-icons/core
- **License:** MIT License
- **Usage:** UI icon replacements (`patches/ui-patches/phosphor-icons-pack.patch`).

```text
MIT License

Copyright (c) 2020 Phosphor Icons

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### Material Icon Theme
- **Website:** https://marketplace.visualstudio.com/items?itemName=PKief.material-icon-theme
- **Source:** https://github.com/material-extensions/vscode-material-icon-theme
- **License:** MIT License
- **Usage:** File and folder icons for the Download Manager and Downloads Panel popup, plus file icons for file-open dialogs (`assets/material-file-icons/`, `patches/ui-patches/material-download-file-icons.patch`).

```text
MIT License

Copyright (c) 2023 Philipp Kief

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### uBlock Origin Filter Lists Configuration
- **Source:** https://github.com/gorhill/uBlock
- **License:** GNU General Public License v3.0 (GPL-3.0)
- **Usage:** Filter list bootstrap metadata (`assets/uBOAssets.json`, derived from uBlock Origin's `assets.json` via LibreWolf's configuration).
