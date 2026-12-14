// Run with node --test scripts/test-material-icons.mjs after updating the theme.
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import test from "node:test";
import { MaterialFileIcons as icons } from "../assets/material-file-icons/MaterialFileIcons.sys.mjs";

const base = "chrome://browser/content/downloads/file-icons/";
const directory = new URL("../assets/material-file-icons/", import.meta.url);

test("filenames and compound suffixes take precedence over MIME fallbacks", () => {
  const cases = [
    ["C:\\project\\.github\\FUNDING.yml", "github-sponsors"],
    ["/src/bashly-strings.yaml", "bashly-strings.clone"],
    ["/app/.devcontainer/devcontainer.json", "container.clone"],
    ["/project/.github/workflows/build.yml", "github-actions-workflow"],
    ["https://example.org/docs/package%2Ejson?x=.pdf#page", "nodejs"],
    ["https://example.org/bad%xx.pdf", "pdf"],
    ["/tmp/#1 draft?.pdf", "pdf"],
    ["photo.PNG.part.tmp", "image"],
    ["main.test.ts.crdownload", "test-ts"],
    ["model.gguf", "safetensors"],
    ["book.azw3", "epub"],
    ["app.xapk", "android"],
    ["sample.nest.service.ts", "nest-service.clone"],
  ];
  for (const [file, expected] of cases) {
    assert.equal(icons.getIconNameForFile(file, "text/plain"), expected, file);
  }
});

test("MIME, language, light mode and generic fallbacks", () => {
  assert.equal(icons.getIconNameForFile("", "Application/EPUB+zip; charset=utf-8"), "epub");
  assert.equal(icons.getIconNameForFile(null, "text/x-python"), "python");
  assert.equal(icons.getIconNameForFile("download", "image/svg+xml"), "svg");
  assert.equal(icons.getIconNameForFile("download", "audio/ogg"), "audio");
  assert.equal(icons.getIconNameForFile("data:text/plain,foo.jpg", "text/plain"), "document");
  assert.equal(icons.getIconNameForFile("constructor", "application/octet-stream"), "file");
  assert.equal(icons.getIconNameForFile("x.__proto__"), "file");
  assert.equal(icons.getIconURLForFile("mockup.psd"), base + "adobe-photoshop.svg");
  assert.equal(icons.getIconURLForFile("mockup.psd", "", true), base + "adobe-photoshop_light.svg");
});

test("shared icons have format labels derived only from recognized extensions", () => {
  for (const format of ["jpg", "png", "webp", "zip", "7z", "mp4", "mkv", "mp3", "flac"]) {
    assert.equal(icons.getFileIcon("item." + format + ".part").format, format.toUpperCase());
  }
  assert.equal(icons.getFileIcon("example.tar.gz").format, "GZ");
  assert.equal(icons.getFileIcon("item.pdf").format, "");
  assert.equal(icons.getFileIcon("item.foo", "image/png").format, "");
});

test("destination folders have matching closed and open variants", () => {
  for (const [file, expected] of [
    ["C:\\Users\\me\\Pictures\\test.png", "folder-images"],
    ["/home/me/Downloads/test.zip", "folder-download"],
    ["/home/me/.github/workflows/check.yaml", "folder-gh-workflows"],
    ["/home/me/__src__/main.ts", "folder-src"],
    ["/file", "folder-root"],
    ["file", "folder"],
  ]) {
    assert.deepEqual(icons.getFolderIconsForFile(file), {
      closed: base + expected + ".svg",
      open: base + expected + "-open.svg",
    });
  }
  assert.equal(icons.getFolderIconsForFile("/.cursor/file", true).open, base + "folder-cursor-open_light.svg");
});

test("the resolver reaches every bundled SVG and never references a missing asset", async () => {
  const [files, source] = await Promise.all([
    readdir(directory),
    readFile(new URL("MaterialFileIcons.sys.mjs", directory), "utf8"),
  ]);
  // Use the generator's input keys as fixtures, exercising the public resolver
  // for every combination without embedding a second copy of the manifest.
  const keys = name => {
    const line = source.split("\n").find(s => s.startsWith("const " + name + " = "));
    return Object.keys(JSON.parse(line.slice(line.indexOf("{"), line.lastIndexOf("}") + 1)));
  };
  const paths = [...keys("FILE_NAMES"), ...keys("FILE_EXTENSIONS").map(ext => "testfile." + ext), ""];
  const urls = new Set();
  for (const light of [false, true]) {
    for (const path of paths) {
      urls.add(icons.getIconURLForFile(path, "", light));
    }
    for (const language of keys("LANGUAGES")) {
      urls.add(icons.getIconURLForFile("", "text/x-" + language, light));
    }
    for (const folder of [...keys("FOLDER_NAMES"), "", "unknown-folder"]) {
      const { closed, open } = icons.getFolderIconsForFile(folder + "/example", light);
      urls.add(closed);
      urls.add(open);
    }
  }
  const bundled = new Set(files.filter(file => file.endsWith(".svg")).map(file => base + file));
  assert.deepEqual([...urls].filter(url => !bundled.has(url)), [], "missing assets");
  assert.deepEqual([...bundled].filter(url => !urls.has(url)), [], "unreachable assets");
});
