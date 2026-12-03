#!/usr/bin/env node
// Builds the word files Word Hunt loads at runtime.
//
//   node tools/build-words.mjs <enable1.txt> <scowl.db> [web2] [propernames]
//
// Inputs
//   enable1.txt  The ENABLE word list (public domain), e.g. from
//                https://github.com/dolph/dictionary/blob/master/enable1.txt
//   scowl.db     SCOWL / ESDB database, from https://github.com/en-wl/wordlist
//                (run `make` there). Decides which words are common.
//   web2         Webster's 2nd International (public domain). Defaults to
//                /usr/share/dict/web2, which ships with macOS and BSDs.
//   propernames  Defaults to /usr/share/dict/propernames.
//   tools/places.txt Hand-written place and other proper names (in this repo).
//   tools/first-names.txt Common first names from ONS baby-name data
//                (see tools/build-names.py).
//   tools/slang.txt  Hand-written list of informal words (in this repo).
//   tools/gb-extra.txt British spellings missing from ENABLE (favourite), made
//                by tools/build-spelling.py. They score like ENABLE words.
//
// Outputs (in words/)
//   words.txt  Common scoring words (3+ letters): in SCOWL at size <= 50, its
//              medium dictionary. Front-coded: each line is one digit (how
//              many leading letters it shares with the previous word, capped
//              at 9) followed by the rest of the word. Sorted.
//   obscure.txt The other scoring words, same format. They score when found
//              but aren't counted or revealed as missed (except on request).
//   extra.txt  Recognised-but-zero-point words, one per line. Capitalised
//              entries are proper nouns, lowercase entries are slang.

import { readFileSync, writeFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");

const [enablePath, scowlPath, web2Path = "/usr/share/dict/web2", namesPath = "/usr/share/dict/propernames"] =
  process.argv.slice(2);
if (!enablePath || !scowlPath) {
  console.error("usage: node tools/build-words.mjs <enable1.txt> <scowl.db> [web2] [propernames]");
  process.exit(1);
}

const lines = (path) =>
  readFileSync(path, "utf8")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#"));

// --- scoring words -------------------------------------------------------
const COMMON_SIZE = 50; // SCOWL sizes run 35 (small) .. 95; 60 is a full spell checker

const words = [
  ...new Set([...lines(enablePath), ...lines(join(here, "gb-extra.txt"))].filter((w) => /^[a-z]{3,}$/.test(w))),
].sort();
const wordSet = new Set(words);

// Common: in SCOWL's general vocabulary at COMMON_SIZE or below, as a
// preferred or common variant spelling (variant_level <= 4), in any dialect.
const db = new DatabaseSync(scowlPath, { readOnly: true });
const common = new Set(
  db
    .prepare("select distinct word from scowl_v0 where size <= ? and category = '' and variant_level <= 4")
    .all(COMMON_SIZE)
    .map((r) => r.word),
);
db.close();

const frontCode = (list) => {
  let prev = "";
  return list.map((w) => {
    let n = 0;
    const max = Math.min(prev.length, w.length, 9);
    while (n < max && prev[n] === w[n]) n++;
    prev = w;
    return n + w.slice(n);
  });
};
const commonWords = words.filter((w) => common.has(w));
const obscureWords = words.filter((w) => !common.has(w));
writeFileSync(join(root, "words/words.txt"), frontCode(commonWords).join("\n") + "\n");
writeFileSync(join(root, "words/obscure.txt"), frontCode(obscureWords).join("\n") + "\n");

// --- zero-point words ----------------------------------------------------
const extra = new Map(); // lowercase -> display form
const addExtra = (display) => {
  const key = display.toLowerCase();
  if (key.length < 3 || wordSet.has(key) || extra.has(key)) return;
  extra.set(key, display);
};

for (const w of [
  ...lines(join(here, "places.txt")),
  ...lines(join(here, "first-names.txt")),
  ...lines(web2Path),
  ...lines(namesPath),
]) {
  if (/^[A-Z][a-z]+$/.test(w)) addExtra(w);
}
for (const w of lines(join(here, "slang.txt"))) {
  if (/^[a-z]+$/.test(w)) addExtra(w);
}

const extraList = [...extra.values()].sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));
writeFileSync(join(root, "words/extra.txt"), extraList.join("\n") + "\n");

console.log(`words.txt: ${commonWords.length} common words`);
console.log(`obscure.txt: ${obscureWords.length} words`);
console.log(`extra.txt: ${extraList.length} words`);
