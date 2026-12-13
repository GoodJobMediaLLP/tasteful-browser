// Run with Node 24+ using node --test scripts/test-history-search.mjs.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { runInNewContext } from "node:vm";

const source = new URL("../themes/browser/components/places/content/historySearch.js", import.meta.url);
const worker = {};
runInNewContext(await readFile(source, "utf8"), { self: worker });

function search(query, mode = "fuzzy", rows = [["GitHub", "https://www.github.com/"]]) {
  let response;
  worker.postMessage = result => { response = structuredClone(result); };
  worker.onmessage({ data: { rows, mode, query } });
  return response;
}

test("typos, transpositions, skipped letters, and domains", () => {
  for (const typo of ["githbu", "githb", "githhub", "githib"]) {
    assert.deepEqual(search(typo).matches, [[0, [[0, 6]], [[12, 18]]]]);
  }
  assert.deepEqual(search("gthb").matches[0][1], [[0, 1], [2, 4], [5, 6]]);
  assert.deepEqual(search("githbu.com").matches, [[0, [], [[12, 22]]]]);
  assert.deepEqual(search("githbu", "plain").matches, []);
  assert.deepEqual(search("gi").matches, [[0, [[0, 2]], [[12, 14]]]]);
});

test("literal terms span fields and retain original offsets", () => {
  const rows = [["🔍 Test.* Test", "https://example.org/path"], ["Test", ""]];
  assert.deepEqual(search("test.* path", "plain", rows).matches,
    [[0, [[3, 9]], [[20, 24]]]]);
  assert.deepEqual(search("test est", "plain", rows).matches,
    [[0, [[3, 7], [10, 14]], []], [1, [[0, 4]], []]]);
});

test("regex anchors, flags, paths, empty matches and errors", () => {
  assert.deepEqual(search("^github", "regex").matches, [[0, [[0, 6]], []]]);
  assert.deepEqual(search("/^github/", "regex").matches, []);
  assert.deepEqual(search("/^github/i", "regex").matches, [[0, [[0, 6]], []]]);
  assert.deepEqual(search("/docs/path", "regex", [["", "/docs/path"]]).matches,
    [[0, [], [[0, 10]]]]);
  assert.deepEqual(search("(?=github)", "regex").matches, [[0, [], []]]);
  assert.match(search("[", "regex").error, /Invalid regular expression/);
});
