/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

"use strict";

// Search only the supplied strings. All offsets refer to the original UTF-16
// text so the page can highlight matches without parsing history as markup.
function compilePattern(query) {
  const slash = query.lastIndexOf("/");
  if (query.startsWith("/") && slash > 0 && /^[dgimsuvy]*$/.test(query.slice(slash + 1))) {
    const flags = query.slice(slash + 1);
    return new RegExp(query.slice(1, slash), flags.includes("g") ? flags : flags + "g");
  }
  return new RegExp(query, "giu");
}

function rangesFor(text, pattern) {
  if (!text) {
    return null;
  }
  let ranges = null;
  for (const match of text.matchAll(pattern)) {
    // An assertion can match a row without consuming any characters.
    ranges ??= [];
    if (match[0].length) {
      const end = match.index + match[0].length;
      const last = ranges.at(-1);
      if (last?.[1] === match.index) {
        last[1] = end;
      } else {
        ranges.push([match.index, end]);
      }
      // Bound the DOM work for patterns that match every other character.
      if (ranges.length >= 128) {
        break;
      }
    }
  }
  return ranges;
}

// Bounded edit distance, counting an adjacent transposition as one typo.
function nearWord(a, b, limit) {
  if (Math.abs(a.length - b.length) > limit) {
    return false;
  }
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  let older;
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(
        row[j - 1] + 1,
        previous[j] + 1,
        previous[j - 1] + Number(a[i - 1] !== b[j - 1])
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        row[j] = Math.min(row[j], older[j - 2] + 1);
      }
      best = Math.min(best, row[j]);
    }
    if (best > limit) {
      return false;
    }
    older = previous;
    previous = row;
  }
  return previous[b.length] <= limit;
}

function fuzzyRanges(text, { term, candidates }) {
  const limit = term.length >= 7 ? 2 : 1;
  const maxGap = Math.floor(term.length * 0.75);
  for (const match of text.matchAll(candidates)) {
    const word = match[1] || match[0];
    const index = match.index;
    if (word.length < term.length - limit || word.length > term.length + maxGap) {
      continue;
    }
    const lower = word.toLowerCase();
    if (nearWord(term, lower, limit)) {
      return [[index, index + word.length]];
    }
    // Match compact abbreviations such as "gthb" in "GitHub".
    if (lower.length !== word.length || !lower.startsWith(term[0]) || /[./_-]/.test(term)) {
      continue;
    }
    const letters = [];
    for (let i = 0; i < lower.length && letters.length < term.length; i++) {
      if (lower[i] === term[letters.length]) {
        letters.push([index + i, index + i + 1]);
      }
    }
    if (letters.length === term.length) {
      return letters;
    }
  }
  return null;
}

function fuzzyTerm(word) {
  // Keep URL separators literal while allowing typos in a host or slug.
  if (word.length < 4 || word.length > 48 ||
      !/^[\p{L}\p{N}]+(?:[./_-][\p{L}\p{N}]+)*$/u.test(word)) {
    return null;
  }
  const separators = word.match(/[./_-]/g);
  const token = String.raw`[\p{L}\p{N}]+`;
  // A lookahead lets "github.com" start after "www." in a longer hostname.
  let pattern = token;
  if (separators) {
    const rest = separators.map(part => RegExp.escape(part) + token).join("");
    pattern = String.raw`(?<![\p{L}\p{N}])(?=(${token}${rest}))`;
  }
  return { term: word.toLowerCase(), candidates: new RegExp(pattern, "gu") };
}

function merge(ranges) {
  const merged = [];
  for (const range of ranges.sort((a, b) => a[0] - b[0])) {
    const last = merged.at(-1);
    if (last && range[0] <= last[1]) {
      last[1] = Math.max(last[1], range[1]);
    } else {
      merged.push(range);
    }
  }
  return merged;
}

function matcher(query, mode) {
  if (mode === "regex") {
    const pattern = compilePattern(query);
    return (title, url) => {
      const a = rangesFor(title, pattern);
      const b = rangesFor(url, pattern);
      return a || b ? [a || [], b || []] : null;
    };
  }

  const terms = Array.from(new Set(query.trim().split(/\s+/)), word => ({
    literal: new RegExp(RegExp.escape(word), "giu"),
    fuzzy: mode === "fuzzy" ? fuzzyTerm(word) : null,
  }));
  return (title, url) => {
    const titles = [], urls = [];
    for (const { literal, fuzzy } of terms) {
      let a = rangesFor(title, literal);
      let b = rangesFor(url, literal);
      if (!a && !b && fuzzy) {
        a = fuzzyRanges(title, fuzzy);
        b = fuzzyRanges(url, fuzzy);
      }
      if (!a && !b) {
        return null;
      }
      if (a) {
        titles.push(...a);
      }
      if (b) {
        urls.push(...b);
      }
    }
    return [merge(titles), merge(urls)];
  };
}

self.onmessage = ({ data: { query, mode, rows } }) => {
  let match;
  try {
    match = matcher(query, mode);
  } catch (error) {
    self.postMessage({ error: "Invalid regular expression. " + error.message });
    return;
  }
  const matches = [];
  for (let i = 0; i < rows.length; i++) {
    const ranges = match(...rows[i]);
    if (ranges) {
      matches.push([i, ...ranges]);
    }
  }
  self.postMessage({ matches });
};
