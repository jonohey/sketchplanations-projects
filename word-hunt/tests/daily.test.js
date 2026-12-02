import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DAILY_SIZE,
  DAILY_TIMER_MINUTES,
  DAILY_MIN_WORD,
  DAILY_BRITISH,
  mulberry32,
  hashString,
  isValidPuzzleDate,
  puzzleDateUTC,
  clampPuzzleDate,
  formatPuzzleDate,
  rollDailyBoard,
  longestWordLength,
  dailyShareText,
  readDailyParam,
  getDailyResult,
  saveDailyResult,
  resultFromGame,
  publishDailyResult,
} from "../src/daily.js";
import { hasGoodVowelMix } from "../src/logic.js";

function memoryStore(start = {}) {
  const data = { ...start };
  return {
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => {
      data[k] = String(v);
    },
    _data: data,
  };
}

test("daily puzzle is locked to 4x4, 1 minute, 4+ letters, British English", () => {
  assert.equal(DAILY_SIZE, 4);
  assert.equal(DAILY_TIMER_MINUTES, 1);
  assert.equal(DAILY_MIN_WORD, 4);
  assert.equal(DAILY_BRITISH, true);
});

test("puzzle dates are YYYY-MM-DD and reject impossible days", () => {
  assert.ok(isValidPuzzleDate("2026-12-02"));
  assert.ok(isValidPuzzleDate("2024-02-29"));
  assert.ok(!isValidPuzzleDate("2026-13-01"));
  assert.ok(!isValidPuzzleDate("2026-02-31"));
  assert.ok(!isValidPuzzleDate("26-12-02"));
  assert.ok(!isValidPuzzleDate(""));
  assert.equal(puzzleDateUTC(new Date("2026-12-02T09:15:00.000Z")), "2026-12-02");
  assert.equal(puzzleDateUTC(new Date("2026-12-02T23:59:59.999Z")), "2026-12-02");
  assert.equal(puzzleDateUTC(new Date("2026-12-03T00:00:00.000Z")), "2026-12-03");
});

test("future puzzle dates clamp to today so tomorrow's board stays hidden", () => {
  assert.equal(clampPuzzleDate("2026-12-01", "2026-12-02"), "2026-12-01");
  assert.equal(clampPuzzleDate("2026-12-02", "2026-12-02"), "2026-12-02");
  assert.equal(clampPuzzleDate("2026-12-03", "2026-12-02"), "2026-12-02");
  assert.equal(clampPuzzleDate("nope", "2026-12-02"), "2026-12-02");
});

test("formatPuzzleDate is UTC and British-style", () => {
  assert.equal(formatPuzzleDate("2026-12-02"), "Wednesday 2 December 2026");
});

test("the same date always rolls the same 4x4 board", () => {
  const a = rollDailyBoard("2026-12-02");
  const b = rollDailyBoard("2026-12-02");
  assert.deepEqual(a, b);
  assert.equal(a.length, 16);
  assert.ok(hasGoodVowelMix(a));
  // Frozen snapshot: if this fails, the seed or dice changed and today's
  // board would not match what people already played.
  assert.deepEqual(a, ["t", "d", "b", "c", "i", "m", "r", "a", "e", "e", "v", "e", "e", "l", "m", "b"]);
});

test("different dates (usually) get different boards", () => {
  const a = rollDailyBoard("2026-12-02");
  const b = rollDailyBoard("2026-12-03");
  assert.notDeepEqual(a, b);
});

test("a year of daily boards are all playable 4x4s", () => {
  const seen = new Set();
  for (let i = 0; i < 365; i++) {
    const d = new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
    const tiles = rollDailyBoard(d);
    assert.equal(tiles.length, 16, d);
    assert.ok(hasGoodVowelMix(tiles), d);
    seen.add(tiles.join(""));
  }
  assert.ok(seen.size > 300, "almost every day should be a distinct board");
});

test("mulberry32 is deterministic", () => {
  const r1 = mulberry32(hashString("word-hunt:daily:v1:2026-12-02"));
  const r2 = mulberry32(hashString("word-hunt:daily:v1:2026-12-02"));
  assert.deepEqual([r1(), r1(), r1()], [r2(), r2(), r2()]);
  assert.ok(r1() >= 0 && r1() < 1);
});

test("share text matches the spec shape", () => {
  assert.equal(
    dailyShareText({ date: "2026-12-02", score: 12, longest: 6 }),
    "Today's Word Hunt (2026-12-02) — 12 points, longest word 6 letters",
  );
  assert.equal(
    dailyShareText({ date: "2026-12-02", score: 1, longest: 4 }),
    "Today's Word Hunt (2026-12-02) — 1 point, longest word 4 letters",
  );
  assert.equal(
    dailyShareText({ date: "2026-12-02", score: 0, longest: 0 }),
    "Today's Word Hunt (2026-12-02) — 0 points, no scoring words",
  );
});

test("daily links: ?d, ?d=1 and ?d=YYYY-MM-DD", () => {
  assert.deepEqual(readDailyParam(""), { daily: false, date: null, invalid: false });
  assert.deepEqual(readDailyParam("?b=4abcd"), { daily: false, date: null, invalid: false });
  assert.deepEqual(readDailyParam("?d"), { daily: true, date: null, invalid: false });
  assert.deepEqual(readDailyParam("?d=1"), { daily: true, date: null, invalid: false });
  assert.deepEqual(readDailyParam("?d=today"), { daily: true, date: null, invalid: false });
  assert.deepEqual(readDailyParam("?d=2026-12-02"), { daily: true, date: "2026-12-02", invalid: false });
  assert.deepEqual(readDailyParam("?d=2026-13-01"), { daily: true, date: null, invalid: true });
});

test("longest scoring word ignores names and slang", () => {
  const found = new Map([
    ["cat", { kind: "word" }],
    ["quite", { kind: "word" }],
    ["jonathan", { kind: "name" }],
  ]);
  assert.equal(longestWordLength(found), 5);
  assert.equal(longestWordLength(new Map()), 0);
});

test("the first daily result for a date sticks", () => {
  const store = memoryStore();
  const first = saveDailyResult("2026-12-02", { score: 12, longest: 6, words: [] }, store);
  const second = saveDailyResult("2026-12-02", { score: 99, longest: 9, words: [] }, store);
  assert.equal(first.score, 12);
  assert.equal(second.score, 12, "later finishes must not overwrite");
  assert.equal(getDailyResult("2026-12-02", store).score, 12);
  assert.equal(getDailyResult("2026-12-03", store), null);
});

test("resultFromGame snapshots score, longest word and found words", () => {
  const game = {
    dailyDate: "2026-12-02",
    score: 5,
    found: new Map([
      ["tree", { kind: "word", display: "tree", points: 1, usWord: false, path: [0, 1, 2, 3] }],
      ["quiet", { kind: "word", display: "quiet", points: 2, usWord: false, path: [4, 5, 6, 7, 8] }],
      ["paris", { kind: "name", display: "Paris", points: 0, path: [1, 2, 3, 4, 5] }],
    ]),
  };
  const result = resultFromGame(game);
  assert.equal(result.score, 5);
  assert.equal(result.longest, 5);
  assert.equal(result.words.length, 3);
  assert.deepEqual(result.words[0].path, [0, 1, 2, 3]);
});

test("publishDailyResult is a local-only stub until we add a backend", async () => {
  const out = await publishDailyResult({ date: "2026-12-02", score: 12, longest: 6 });
  assert.equal(out.ok, false);
  assert.equal(out.reason, "local-only");
});
