import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  DICE,
  SIZES,
  rollBoard,
  neighbours,
  isAdjacent,
  isValidPath,
  scoreWord,
  decodeWords,
  makeDictionary,
  isCommon,
  countCommon,
  lookup,
  hasPrefix,
  pathWord,
  findPath,
  solve,
  encodeBoard,
  decodeBoard,
  shareParams,
  readShareParams,
  minWordsOnBoard,
  findAllPaths,
} from "../src/logic.js";

const tiny = makeDictionary(["cat", "cats", "coat", "quit", "quite", "tac"], ["Paris", "yeet"]);

test("there are enough six-sided dice for a 6x6 board", () => {
  assert.equal(DICE.length, 36);
  for (const d of DICE) {
    assert.match(d, /^[A-Z]{6}$/);
    assert.equal(new Set(d).size, 6, `${d} repeats a face`);
  }
});

test("rollBoard gives size² tiles, Q becomes qu", () => {
  for (const n of SIZES) {
    const b = rollBoard(n);
    assert.equal(b.length, n * n);
    for (const t of b) assert.match(t, /^([a-pr-z]|qu)$/);
  }
});

test("scoring follows the table", () => {
  assert.deepEqual([2, 3, 4, 5, 6, 7, 8, 9, 12].map(scoreWord), [0, 1, 1, 2, 3, 5, 11, 11, 11]);
});

test("adjacency includes diagonals, not jumps", () => {
  assert.ok(isAdjacent(0, 1, 4));
  assert.ok(isAdjacent(0, 5, 4));
  assert.ok(!isAdjacent(0, 2, 4));
  assert.ok(!isAdjacent(3, 4, 4), "no wrap from row end to next row start");
  assert.equal(neighbours(3)[4].length, 8);
  assert.equal(neighbours(3)[0].length, 3);
});

test("paths can't reuse a tile or skip one", () => {
  assert.ok(isValidPath([0, 1, 5], 4));
  assert.ok(!isValidPath([0, 1, 0], 4));
  assert.ok(!isValidPath([0, 2], 4));
});

test("front-coded word lists decode", () => {
  assert.deepEqual(decodeWords("0aah\n3ed\n3ing\n0bat\n"), ["aah", "aahed", "aahing", "bat"]);
});

test("lookup separates scoring words, names and slang", () => {
  assert.equal(lookup(tiny, "cat").kind, "word");
  assert.deepEqual(lookup(tiny, "paris"), { kind: "name", display: "Paris" });
  assert.equal(lookup(tiny, "yeet").kind, "slang");
  assert.equal(lookup(tiny, "xyz").kind, null);
  assert.equal(lookup(tiny, "ca").kind, null);
});

test("prefix search", () => {
  assert.ok(hasPrefix(tiny.words.slice().sort(), "co"));
  assert.ok(!hasPrefix(tiny.words.slice().sort(), "cx"));
});

// c  a s
// t  i o
// qu e x
const board = ["c", "a", "s", "t", "i", "o", "qu", "e", "x"];

test("findPath traces typed words, including Qu tiles", () => {
  assert.deepEqual(findPath(board, 3, "cat"), [0, 1, 3]);
  assert.deepEqual(findPath(board, 3, "quit"), [6, 4, 3]);
  assert.equal(pathWord(board, findPath(board, 3, "quit")), "quit");
  assert.equal(findPath(board, 3, "coat"), null, "c and o aren't touching");
  assert.equal(findPath(board, 3, "q"), null, "a lone q can't match the Qu tile");
});

test("solve finds every dictionary word on the board", () => {
  const words = solve(board, 3, { ...tiny, words: tiny.words.slice().sort() });
  assert.deepEqual(words.sort(), ["cat", "quit", "quite", "tac"].sort());
});

test("shipped word lists load, with common and obscure words", () => {
  const read = (f) => readFileSync(new URL(`../words/${f}`, import.meta.url), "utf8");
  const common = decodeWords(read("words.txt"));
  const obscure = decodeWords(read("obscure.txt"));
  for (const list of [common, obscure]) {
    for (let i = 1; i < list.length; i++) assert.ok(list[i - 1] < list[i], `unsorted at ${i}`);
  }
  const dict = makeDictionary(common, read("extra.txt").split("\n"), {
    obscure,
    customCommon: read("custom-common.txt").split("\n"),
    customObscure: read("custom-obscure.txt").split("\n"),
    customRemoved: read("custom-removed.txt").split("\n"),
  });
  assert.ok(dict.words.length > 170000);
  for (const w of ["cats", "quiet", "jumped", "boxes", "colour", "favourite", "ramen", "tikka"]) {
    assert.equal(lookup(dict, w).kind, "word", w);
    assert.ok(isCommon(dict, w), `${w} is common`);
  }
  for (const w of ["qoph", "zaffars", "gomeril"]) {
    assert.equal(lookup(dict, w).kind, "word", `${w} still scores`);
    assert.ok(!isCommon(dict, w), `${w} is obscure`);
  }
  assert.equal(lookup(dict, "london").kind, "name");
  assert.equal(lookup(dict, "selfie").kind, "slang");
});

test("custom lists add, promote, demote and remove words", () => {
  const dict = makeDictionary(["cat", "dog"], ["Rex", "yeet"], {
    obscure: ["qoph", "zarf"],
    customCommon: ["# comment", "ramen", "zarf", ""],
    customObscure: ["dog", "xyst"],
    customRemoved: ["cat", "qoph", "yeet"],
  });
  assert.ok(isCommon(dict, "ramen") && dict.set.has("ramen"), "added");
  assert.ok(isCommon(dict, "zarf"), "promoted");
  assert.ok(!isCommon(dict, "dog") && dict.set.has("dog"), "demoted, still scores");
  assert.ok(!isCommon(dict, "xyst") && dict.set.has("xyst"), "added as obscure");
  for (const w of ["cat", "qoph", "yeet"]) assert.equal(lookup(dict, w).kind, null, `${w} removed`);
  assert.equal(lookup(dict, "rex").kind, "name");
  assert.deepEqual(dict.words, ["dog", "ramen", "xyst", "zarf"], "sorted for prefix search");
  assert.equal(countCommon(["ramen", "zarf", "dog", "xyst"], dict), 2);
});

test("boards round-trip through share codes", () => {
  for (const n of SIZES) {
    for (let k = 0; k < 50; k++) {
      const tiles = rollBoard(n);
      const code = encodeBoard(tiles, n);
      assert.match(code, new RegExp(`^${n}[a-z]{${n * n}}$`));
      assert.deepEqual(decodeBoard(code), { size: n, tiles });
    }
  }
});

test("share codes don't spell the board", () => {
  const tiles = ["c", "a", "t", "s", "o", "x", "qu", "i", "e"];
  assert.notEqual(encodeBoard(tiles, 3).slice(1, 4), "cat");
});

test("bad share codes are rejected", () => {
  for (const bad of [null, "", "4abc", "7" + "a".repeat(49), "3abcdefgh1", "2abcd", "4" + "a".repeat(17)]) {
    assert.equal(decodeBoard(bad), null, String(bad));
  }
});

test("share links carry the timer and the score to beat", () => {
  const tiles = rollBoard(4);
  const q = shareParams(tiles, 4, 2, 23, 3);
  assert.deepEqual(readShareParams("?" + q), {
    board: { size: 4, tiles },
    invalid: false,
    timer: 2,
    minWord: 3,
    british: true,
    target: 23,
  });

  const untimed = readShareParams("?" + shareParams(tiles, 4, 0, 0));
  assert.equal(untimed.timer, 0);
  assert.equal(untimed.target, null, "no score yet means nothing to beat");
  assert.match(shareParams(tiles, 4, 0, 0), /(^|&)t=0(&|$)/, "untimed is passed explicitly");
});

test("share link params are checked", () => {
  assert.deepEqual(readShareParams(""), { board: null, invalid: false });
  assert.deepEqual(readShareParams("?b=4zz"), { board: null, invalid: true });
  const b = encodeBoard(rollBoard(3), 3);
  assert.equal(readShareParams(`?b=${b}&t=9`).timer, 0);
  assert.equal(readShareParams(`?b=${b}&s=-4`).target, null);
  assert.equal(readShareParams(`?b=${b}&s=12345`).target, null);
  assert.equal(readShareParams(`?b=${b}&s=abc`).target, null);
});

test("share links carry the shortest word length", () => {
  const tiles = rollBoard(4);
  assert.equal(readShareParams("?" + shareParams(tiles, 4, 0, 0, 4)).minWord, 4);
  assert.equal(readShareParams("?" + shareParams(tiles, 4, 0, 0)).minWord, 4, "defaults to 4+");
  assert.equal(readShareParams("?" + shareParams(tiles, 4, 0, 0, 3)).minWord, 3);
  // Links made before the option existed always counted 3-letter words.
  assert.equal(readShareParams(`?b=${encodeBoard(tiles, 4)}&t=0`).minWord, 3);
  assert.equal(readShareParams(`?b=${encodeBoard(tiles, 4)}&m=7`).minWord, 3);
});

test("the solver can leave out 3-letter words", () => {
  const sorted = { ...tiny, words: tiny.words.slice().sort() };
  assert.deepEqual(solve(board, 3, sorted, 4).sort(), ["quit", "quite"]);
  assert.ok(minWordsOnBoard(4, 4) < minWordsOnBoard(4, 3));
});

test("findAllPaths lists every route for a word", () => {
  // e e
  // e x
  const tiles = ["e", "e", "e", "x"];
  const paths = findAllPaths(tiles, 2, "eee");
  assert.equal(paths.length, 6, "3 tiles in any order");
  for (const p of paths) {
    assert.ok(isValidPath(p, 2));
    assert.equal(pathWord(tiles, p), "eee");
  }
  assert.equal(findAllPaths(tiles, 2, "eee", 4).length, 4, "respects the limit");
  assert.deepEqual(findAllPaths(board, 3, "quit"), [[6, 4, 3]]);
  assert.deepEqual(findAllPaths(board, 3, "coat"), []);
});

test("British English mode blocks American spellings", () => {
  const dict = makeDictionary(["cat", "color", "colour", "tire"], [], {
    usOnly: ["color"],
    obscure: ["favourite"],
  });
  assert.equal(lookup(dict, "color", true).kind, "us");
  assert.equal(lookup(dict, "color", false).kind, "word");
  assert.equal(lookup(dict, "colour", true).kind, "word");
  assert.equal(lookup(dict, "favourite", true).kind, "word", "merged words count");
  assert.equal(lookup(dict, "favourite", false).kind, "word", "in both modes");
  assert.ok(hasPrefix(dict.words, "favo"), "merged words stay sorted for prefix search");

  // c o l
  // r o u
  // x x x
  const b = ["c", "o", "l", "r", "o", "u", "x", "x", "x"];
  assert.deepEqual(solve(b, 3, dict, 3, true).includes("color"), false);
  assert.deepEqual(solve(b, 3, dict, 3, false).includes("color"), true);
});

test("share links carry the spelling rule", () => {
  const tiles = rollBoard(4);
  assert.equal(readShareParams("?" + shareParams(tiles, 4, 0, 0, 4, true)).british, true);
  assert.equal(readShareParams("?" + shareParams(tiles, 4, 0, 0, 4, false)).british, false);
  // Links from before the option existed allowed American spellings.
  assert.equal(readShareParams(`?b=${encodeBoard(tiles, 4)}&t=0&m=4`).british, false);
});

test("shipped spelling lists look right", () => {
  const read = (f) => readFileSync(new URL(`../words/${f}`, import.meta.url), "utf8").split("\n");
  const us = new Set(read("us-only.txt"));
  const gb = new Set(readFileSync(new URL("../tools/gb-extra.txt", import.meta.url), "utf8").split("\n"));
  for (const w of ["color", "center", "realize", "traveled", "theater", "analyze"]) assert.ok(us.has(w), w);
  for (const w of ["colour", "centre", "realise", "travelled", "program", "tire", "stipule"]) {
    assert.ok(!us.has(w), `${w} should not be blocked`);
  }
  assert.ok(gb.has("favourite"));
});

test("American words are flagged, not blocked", () => {
  const dict = makeDictionary(["faucet", "tap"], [], { usWords: ["# comment", "faucet", ""] });
  assert.ok(dict.usWords.has("faucet"));
  assert.ok(!dict.usWords.has("# comment"), "comment lines are ignored");
  assert.equal(lookup(dict, "faucet", true).kind, "word", "still scores in British mode");
  const shipped = readFileSync(new URL("../words/us-words.txt", import.meta.url), "utf8");
  for (const w of ["faucet", "sidewalk", "zucchini"]) assert.match(shipped, new RegExp(`^${w}$`, "m"));
});

test("common modern first names are recognised as names", () => {
  const extra = readFileSync(new URL("../words/extra.txt", import.meta.url), "utf8").split("\n");
  const dict = makeDictionary(["harry"], extra);
  for (const n of ["liam", "isla", "aisha", "muhammad", "arthur"]) {
    assert.equal(lookup(dict, n).kind, "name", n);
  }
  assert.equal(lookup(dict, "harry").kind, "word", "names that are words still score");
});
