import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  DAILY_SIZE,
  DAILY_TIMER_MINUTES,
  DAILY_MIN_WORD,
  DAILY_BRITISH,
  mulberry32,
  hashString,
  isValidPuzzleDate,
  puzzleDateLocal,
  clampPuzzleDate,
  formatPuzzleDate,
  formatPuzzleDateShort,
  dailyFinishTitle,
  shouldOpenDailyOnLoad,
  scoringWordCount,
  dailyResumeBlurb,
  clearDailySkip,
  rollDailyBoard,
  longestWordLength,
  longestScoringWord,
  dailyShareText,
  readDailyParam,
  getDailyResult,
  saveDailyResult,
  loadDailyRun,
  saveDailyRun,
  clearDailyRun,
  loadDailySkip,
  skipDaily,
  hasLocalHistory,
  resultFromGame,
  runFromGame,
  publishDailyResult,
} from "../src/daily.js";
import {
  decodeWords,
  makeDictionary,
  hasGoodVowelMix,
  minWordsOnBoard,
} from "../src/logic.js";

function memoryStore(start = {}) {
  const data = { ...start };
  return {
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => {
      data[k] = String(v);
    },
    removeItem: (k) => {
      delete data[k];
    },
    _data: data,
  };
}

function shippedDict() {
  const read = (f) => readFileSync(new URL(`../words/${f}`, import.meta.url), "utf8");
  return makeDictionary(decodeWords(read("words.txt")), read("extra.txt").split("\n"), {
    usOnly: read("us-only.txt").split("\n"),
    gbExtra: read("gb-extra.txt").split("\n"),
    usWords: read("us-words.txt").split("\n"),
  });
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
  assert.equal(puzzleDateLocal(new Date(2026, 11, 2, 9, 15)), "2026-12-02");
  assert.equal(puzzleDateLocal(new Date(2026, 11, 2, 23, 59)), "2026-12-02");
  assert.equal(puzzleDateLocal(new Date(2026, 11, 3, 0, 0)), "2026-12-03");
});

test("future puzzle dates clamp to today so tomorrow's board stays hidden", () => {
  assert.equal(clampPuzzleDate("2026-12-01", "2026-12-02"), "2026-12-01");
  assert.equal(clampPuzzleDate("2026-12-02", "2026-12-02"), "2026-12-02");
  assert.equal(clampPuzzleDate("2026-12-03", "2026-12-02"), "2026-12-02");
  assert.equal(clampPuzzleDate("nope", "2026-12-02"), "2026-12-02");
});

test("formatPuzzleDate is calendar-date and British-style", () => {
  assert.equal(formatPuzzleDate("2026-12-02"), "Wednesday 2 December 2026");
  assert.equal(formatPuzzleDateShort("2026-12-02"), "2 Dec 26");
});

test("daily finish title depends on score", () => {
  assert.equal(dailyFinishTitle(0), "Time's up");
  assert.equal(dailyFinishTitle(1), "All done!");
  assert.equal(dailyFinishTitle(10), "All done!");
  assert.equal(dailyFinishTitle(11), "👏 Bravo!");
  assert.equal(dailyFinishTitle(15), "👏 Bravo!");
});

test("first load of the day opens Daily unless it's done, skipped, or later", () => {
  const today = "2026-12-02";
  assert.equal(shouldOpenDailyOnLoad({ today, result: null, run: null, skippedDate: null }), true);
  assert.equal(
    shouldOpenDailyOnLoad({ today, result: { score: 12 }, run: null, skippedDate: null }),
    false,
    "already played → practice",
  );
  assert.equal(
    shouldOpenDailyOnLoad({ today, result: null, run: null, skippedDate: today }),
    false,
    "Not now today → practice",
  );
  assert.equal(
    shouldOpenDailyOnLoad({
      today,
      result: null,
      run: { date: today, remaining: 40000 },
      skippedDate: null,
    }),
    true,
    "closing the tab mid-round still opens Daily",
  );
  assert.equal(
    shouldOpenDailyOnLoad({
      today,
      result: null,
      run: { date: today, remaining: 40000 },
      skippedDate: today,
    }),
    false,
    "Not now after starting goes to practice; calendar is the way back",
  );
  assert.equal(
    shouldOpenDailyOnLoad({
      today,
      result: { score: 8 },
      run: { date: today, remaining: 0 },
      skippedDate: null,
    }),
    false,
    "a leftover run does not reopen Daily after a recorded score",
  );
});

test("hasLocalHistory is true once this browser has played or skipped", () => {
  assert.equal(hasLocalHistory(memoryStore()), false);
  assert.equal(hasLocalHistory(memoryStore({ "word-hunt:settings": "{}" })), true);
  assert.equal(hasLocalHistory(memoryStore({ "word-hunt:daily-skip": "2026-12-02" })), true);
  assert.equal(hasLocalHistory(memoryStore({ "word-hunt:daily": '{"2026-12-02":{}}' })), true);
  assert.equal(hasLocalHistory(memoryStore({ "word-hunt:daily-run": '{"date":"2026-12-02"}' })), true);
});

test("welcome-back copy names words found and time left", () => {
  assert.equal(scoringWordCount([{ kind: "word" }, { kind: "name" }, { kind: "word" }]), 2);
  assert.equal(scoringWordCount(new Map([["able", { kind: "word" }], ["bob", { kind: "name" }]])), 1);
  assert.equal(scoringWordCount(null), 0);
  assert.equal(
    dailyResumeBlurb({ words: 0, remaining: 42000 }),
    "No words yet. 42 seconds left — keep it up!",
  );
  assert.equal(
    dailyResumeBlurb({ words: 1, remaining: 1000 }),
    "You've found 1 word. 1 second left — keep it up!",
  );
  assert.equal(
    dailyResumeBlurb({ words: 3, remaining: 40500 }),
    "You've found 3 words. 41 seconds left — keep it up!",
  );
});

test("the same date always rolls the same 4x4 board with enough words", () => {
  const dict = shippedDict();
  const a = rollDailyBoard("2026-12-02", dict);
  const b = rollDailyBoard("2026-12-02", dict);
  assert.deepEqual(a.tiles, b.tiles);
  assert.equal(a.tiles.length, 16);
  assert.ok(hasGoodVowelMix(a.tiles));
  assert.ok(a.solution.length >= minWordsOnBoard(4, 4));
  // Frozen snapshot: if this fails, the seed, dice or word-count filter changed.
  assert.deepEqual(a.tiles, [
    "e", "w", "e", "t", "l", "o", "p", "a", "h", "y", "i", "r", "e", "i", "t", "t",
  ]);
});

test("without a dictionary the daily board is not chosen yet", () => {
  assert.deepEqual(rollDailyBoard("2026-12-02", null), { tiles: null, solution: null });
});

test("different dates (usually) get different boards", () => {
  const dict = shippedDict();
  const a = rollDailyBoard("2026-12-02", dict);
  const b = rollDailyBoard("2026-12-03", dict);
  assert.notDeepEqual(a.tiles, b.tiles);
});

test("a year of daily boards are all playable 4x4s", () => {
  const dict = shippedDict();
  const min = minWordsOnBoard(4, 4);
  const seen = new Set();
  for (let i = 0; i < 365; i++) {
    const d = new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
    const { tiles, solution } = rollDailyBoard(d, dict);
    assert.equal(tiles.length, 16, d);
    assert.ok(hasGoodVowelMix(tiles), d);
    assert.ok(solution.length >= min, `${d} has ${solution.length} words`);
    seen.add(tiles.join(""));
  }
  assert.ok(seen.size > 300, "almost every day should be a distinct board");
});

test("mulberry32 is deterministic", () => {
  const r1 = mulberry32(hashString("word-hunt:daily:v2:2026-12-02"));
  const r2 = mulberry32(hashString("word-hunt:daily:v2:2026-12-02"));
  assert.deepEqual([r1(), r1(), r1()], [r2(), r2(), r2()]);
  assert.ok(r1() >= 0 && r1() < 1);
});

test("share text matches the Wordle-style card", () => {
  assert.equal(
    dailyShareText({ date: "2026-12-02", score: 16, longest: 8 }),
    "🔎 WordHunt, 2 Dec 26:\n16pts, Longest word: 8 letters",
  );
  assert.equal(
    dailyShareText({ date: "2026-12-02", score: 1, longest: 4 }),
    "🔎 WordHunt, 2 Dec 26:\n1pt, Longest word: 4 letters",
  );
  assert.equal(
    dailyShareText({ date: "2026-12-02", score: 0, longest: 0 }),
    "🔎 WordHunt, 2 Dec 26:\n0pts",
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
  assert.equal(longestScoringWord(found), "quite");
  assert.equal(longestWordLength(new Map()), 0);
  assert.equal(longestScoringWord(new Map()), "");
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

test("Not now remembers the skip for that date only", () => {
  const store = memoryStore();
  assert.equal(loadDailySkip(store), null);
  skipDaily("2026-12-02", store);
  assert.equal(loadDailySkip(store), "2026-12-02");
  skipDaily("not-a-date", store);
  assert.equal(loadDailySkip(store), "2026-12-02");
  clearDailySkip(store);
  assert.equal(loadDailySkip(store), null);
});

test("an in-progress daily run can be saved and cleared", () => {
  const store = memoryStore();
  const game = {
    dailyDate: "2026-12-02",
    score: 3,
    tiles: ["a", "b"],
    found: new Map([["able", { kind: "word", display: "able", points: 1, path: [0, 1, 2, 3] }]]),
  };
  saveDailyRun(runFromGame(game, 41234, true), store);
  const run = loadDailyRun(store);
  assert.equal(run.date, "2026-12-02");
  assert.equal(run.remaining, 41234);
  assert.equal(run.paused, true);
  assert.equal(run.score, 3);
  assert.equal(run.words.length, 1);
  clearDailyRun("2026-12-02", store);
  assert.equal(loadDailyRun(store), null);
});

test("resultFromGame snapshots score, longest word and found words", () => {
  const game = {
    dailyDate: "2026-12-02",
    score: 5,
    tiles: ["c", "a", "t"],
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
  assert.deepEqual(result.tiles, ["c", "a", "t"]);
});

test("publishDailyResult is a local-only stub until we add a backend", async () => {
  const out = await publishDailyResult({ date: "2026-12-02", score: 12, longest: 6 });
  assert.equal(out.ok, false);
  assert.equal(out.reason, "local-only");
});
