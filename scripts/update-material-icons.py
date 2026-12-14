#!/usr/bin/env python3
"""Fetch and regenerate Material Icon Theme (VS Code, MIT) file icons and
MaterialFileIcons.sys.mjs for Tasteful Browser's Download Manager and popups.

Usage:
  ./scripts/update-material-icons.py                  # fetch latest from npm
  ./scripts/update-material-icons.py --version 5.41.0 # pin specific version
  ./scripts/update-material-icons.py --sync-tree      # also sync active build tree
"""

import argparse
import io
import json
import shutil
import tarfile
import urllib.request
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = REPO_ROOT / "assets" / "material-file-icons"
REGISTRY_BASE = "https://registry.npmjs.org/material-icon-theme"

# Extra download-oriented extensions not mapped in VS Code's default table
EXTRA_DOWNLOAD_EXTENSIONS = {
    "apks": "android",
    "aab": "android",
    "xapk": "android",
    "svgz": "svg",
    "avifs": "image",
    "apng": "image",
    "oga": "audio",
    "midi": "audio",
    "3gp": "video",
    "m2ts": "video",
    "mobi": "epub",
    "azw": "epub",
    "azw3": "epub",
    "kfx": "epub",
    "node": "nodejs_alt",
    "phps": "php_elephant_pink",
    "ahk2": "ahk2",
    "mat": "matlab",
    "apex": "salesforce",
    "trigger": "salesforce",
    "service": "systemd",
    "timer": "systemd",
    "socket": "systemd",
    "mount": "systemd",
    "target": "systemd",
    "latex.cls": "latex-class",
    "latex.sty": "latex-package",
    "latex.dtx": "doctex",
    "qwik.tsx": "qwik",
    "gguf": "safetensors",
    "ggml": "safetensors",
    "pt": "pytorch",
    "pth": "pytorch",
    "ckpt": "pytorch",
    "mlmodel": "onnx",
    "appimage": "exe",
    "flatpak": "zip",
    "flatpakref": "zip",
    "snap": "zip",
    "pkg": "zip",
    "run": "console",
    "xpi": "zip",
    "crx": "chrome",
    "msix": "exe",
    "cab": "zip",
    "zstd": "zip",
    "lz4": "zip",
    "lzma": "zip",
    "tar.gz": "zip",
    "tar.xz": "zip",
    "tar.bz2": "zip",
    "tar.zst": "zip",
    "tar.lz4": "zip",
    "tgz": "zip",
    "txz": "zip",
    "tbz2": "zip",
    "tzst": "zip",
    "jxl": "image",
    "avif": "image",
    "heic": "image",
    "heif": "image",
    "webp": "image",
    "opus": "audio",
    "m4a": "audio",
    "aac": "audio",
    "m4v": "video",
    "mov": "video",
    "epub": "epub",
    "cbr": "zip",
    "cbz": "zip",
    "whl": "python",
    "torrent": "url",
    "dmg": "disc",
    "iso": "disc",
    "img": "disc",
    "vhd": "disc",
    "vhdx": "disc",
    "vmdk": "disc",
    "qcow2": "disc",
}


# Alternate packs are not in the default VS Code associations. Prefer
# unambiguous names so e.g. ordinary .service.ts files keep their Angular icon.
EXTRA_FILE_NAMES = {
    "php.ini": "php_elephant",
    "main.go": "go_gopher",
    "qwik.config.ts": "qwik",
    "default.project.json": "rojo",
    "src/initialize.sh": "bashly-hook",
    "src/before.sh": "bashly-hook",
    "src/after.sh": "bashly-hook",
    "_ss_environment.php": "silverstripe",
}
EXTRA_FOLDER_NAMES = {
    "react-components": "folder-react-components",
    "vue-directives": "folder-vue-directives",
    "vuex": "folder-vuex-store",
    "redux": "folder-redux-store",
    "redux-toolkit": "folder-redux-toolkit",
    "ngrx": "folder-ngrx-store",
}
for pack, roles in {
    "redux": ["actions", "reducer", "selector"],
    "ngrx": ["actions", "effects", "entities", "reducer", "selectors", "state"],
}.items():
    for role in roles:
        folder = f"folder-{pack}-{role}"
        EXTRA_FOLDER_NAMES[f"{pack}-{role}"] = folder
        EXTRA_FOLDER_NAMES[f"{pack}/{role}"] = folder

for pack, roles in {
    "nest": ["controller", "middleware", "module", "service", "decorator", "pipe",
             "filter", "gateway", "guard", "resolver", "interceptor"],
    "redux": ["action", "reducer", "selector", "store"],
    "ngrx": ["reducer", "state", "actions", "effects", "entity", "selectors"],
    "vuex": ["store"],
}.items():
    for role in roles:
        for ext in ("js", "ts"):
            EXTRA_DOWNLOAD_EXTENSIONS[f"{pack}.{role}.{ext}"] = f"{pack}-{role}"
            EXTRA_FILE_NAMES[f"{pack}/{role}.{ext}"] = f"{pack}-{role}"


def build_mjs(version, manifest, svgs):
    icons = {}
    for name, definition in manifest["iconDefinitions"].items():
        path = Path(definition["iconPath"])
        if path.name not in svgs:
            raise ValueError(f"Missing SVG for {name}: {path.name}")
        icons[name] = path.stem

    def associations(key, extras):
        result = {k.lower(): v for k, v in manifest[key].items()}
        for k, v in extras.items():
            if v in icons:
                result.setdefault(k, v)
        return {k: icons[v] for k, v in result.items()}

    folders = associations("folderNames", EXTRA_FOLDER_NAMES)
    # The theme repeats each name as .name, _name, -name and __name__.
    # Normalize these aliases in the resolver instead of shipping five copies.
    for name, icon in list(folders.items()):
        if "/" in name:
            continue  # Preserve literal paths such as .github/workflows.
        for alias in (f".{name}", f"_{name}", f"-{name}", f"__{name}__"):
            if folders.get(alias) == icon:
                del folders[alias]
    expanded = {
        icons[icon]: icons[manifest["folderNamesExpanded"][key]]
        for key, icon in manifest["folderNames"].items()
    }
    for icon in [*EXTRA_FOLDER_NAMES.values(), "folder", "folder-root"]:
        if icon in icons:
            expanded[icons[icon]] = icons[icon + "-open"]

    tables = {
        "FILE_NAMES": associations("fileNames", EXTRA_FILE_NAMES),
        "FILE_EXTENSIONS": associations("fileExtensions", EXTRA_DOWNLOAD_EXTENSIONS),
        "FOLDER_NAMES": folders,
        "OPEN_FOLDERS": expanded,
        "LANGUAGES": associations("languageIds", {}),
        "LIGHT_ICONS": {icons[k]: icons[k + "_light"] for k in icons if k + "_light" in icons},
    }
    lines = [f'const DEFAULT_ICON = {json.dumps(icons[manifest["file"]])};']
    for name, table in tables.items():
        data = json.dumps(table, sort_keys=True, separators=(",", ":"))
        lines.append(f"const {name} = Object.freeze({data});")
    template = Path(__file__).with_name("MaterialFileIcons.sys.mjs.in").read_text(encoding="utf-8")
    return template.replace("@VERSION@", version).replace("// @THEME_TABLES@", "\n".join(lines))


def sync_to_build_trees() -> None:
    for pattern in ("librewolf-*", "tasteful-browser-*"):
        for tree in REPO_ROOT.glob(pattern):
            dl_dir = tree / "browser" / "components" / "downloads"
            if not dl_dir.is_dir():
                continue
            icons_dest = dl_dir / "file-icons"
            if icons_dest.exists():
                shutil.rmtree(icons_dest)
            icons_dest.mkdir(parents=True, exist_ok=True)
            for svg in OUT_DIR.glob("*.svg"):
                shutil.copy2(svg, icons_dest / svg.name)
            shutil.copy2(OUT_DIR / "MaterialFileIcons.sys.mjs", dl_dir / "MaterialFileIcons.sys.mjs")
            print(f"-> Synced updated Material icons into {dl_dir}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Update Material Icon Theme file icons for Tasteful Browser.")
    parser.add_argument("--version", default="latest", help="npm version or tag (default: latest)")
    parser.add_argument("--sync-tree", action="store_true", help="Also copy updated icons into local build tree(s)")
    args = parser.parse_args()

    meta_url = f"{REGISTRY_BASE}/{args.version}"
    print(f"-> Fetching metadata from {meta_url}")
    with urllib.request.urlopen(meta_url, timeout=30) as resp:
        meta = json.loads(resp.read().decode("utf-8"))

    version = meta["version"]
    tarball_url = meta["dist"]["tarball"]
    print(f"-> Downloading material-icon-theme v{version}")
    with urllib.request.urlopen(tarball_url, timeout=60) as resp:
        tgz_bytes = resp.read()

    svgs: dict[str, bytes] = {}
    manifest_data = None
    with tarfile.open(fileobj=io.BytesIO(tgz_bytes), mode="r:gz") as tf:
        for member in tf.getmembers():
            if not member.isfile():
                continue
            if member.name == "package/dist/material-icons.json":
                f = tf.extractfile(member)
                if f:
                    manifest_data = json.loads(f.read().decode("utf-8"))
            elif member.name.startswith("package/icons/") and member.name.endswith(".svg"):
                f = tf.extractfile(member)
                if f:
                    svgs[Path(member.name).name] = f.read()

    if not manifest_data:
        raise RuntimeError("material-icons.json not found in package tarball")

    module = build_mjs(version, manifest_data, svgs)
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for old in OUT_DIR.glob("*.svg"):
        if old.name not in svgs:
            old.unlink()
    for name, data in svgs.items():
        (OUT_DIR / name).write_bytes(data)

    (OUT_DIR / "MaterialFileIcons.sys.mjs").write_text(module, encoding="utf-8")
    (OUT_DIR / "VERSION").write_text(f"{version}\n", encoding="utf-8")
    print(f"-> Updated {OUT_DIR} to material-icon-theme v{version} ({len(svgs)} SVGs)")

    if args.sync_tree:
        sync_to_build_trees()


if __name__ == "__main__":
    main()
