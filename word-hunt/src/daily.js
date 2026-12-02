// Daily Puzzle: one 4×4 board per local calendar day.
//
// People in different timezones may see different "todays", but everyone
// whose local date is 2 December gets the same letters. The board is a
// seeded toss of the existing dice — no server required. Scores stay in
// localStorage on this device. publishDailyResult() is a no-op hook for a
// future leaderboard.

import {
  rollBoard,
  hasGoodVowelMix,
  solve,
  minWordsOnBoard,
} from "./logic.js";

export const DAILY_SIZE = 4;
export const DAILY_TIMER_MINUTES = 1;
export const DAILY_MIN_WORD = 4;
export const DAILY_BRITISH = true;
export const DAILY_STORE_KEY = "word-hunt:daily";
export const DAILY_RUN_KEY = "word-hunt:daily-run";
export const DAILY_SKIP_KEY = "word-hunt:daily-skip";
export const SETTINGS_STORE_KEY = "word-hunt:settings";
export const DAILY_PARAM = "d";
// v2: boards must also pass the usual "enough words" filter, so the seed
// string changed and old v1 dates would not match.
const SEED_PREFIX = "word-hunt:daily:v2:";

/** mulberry32: a tiny seeded PRNG that returns [0, 1), like Math.random.
 *  Same seed → same sequence, so the same date always tosses the same dice. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function rand() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** FNV-1a hash of a string, as an unsigned 32-bit int. */
export function hashString(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function dailyRng(dateStr) {
  return mulberry32(hashString(SEED_PREFIX + dateStr));
}

export function isValidPuzzleDate(s) {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/** Today's puzzle date as YYYY-MM-DD in the player's local timezone. */
export function puzzleDateLocal(now = new Date()) {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Use a requested date if it's valid and not in the future (local today);
 * otherwise today. Future dates are refused so the link can't leak tomorrow.
 */
export function clampPuzzleDate(requested, today = puzzleDateLocal()) {
  if (!isValidPuzzleDate(requested) || requested > today) return today;
  return requested;
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "Wednesday 2 December 2026" for a YYYY-MM-DD (calendar date, not a timezone). */
export function formatPuzzleDate(dateStr) {
  if (!isValidPuzzleDate(dateStr)) return dateStr;
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return `${WEEKDAYS[dt.getUTCDay()]} ${d} ${MONTHS[m - 1]} ${y}`;
}

/** "2 Dec 26" — short date for the share card. */
export function formatPuzzleDateShort(dateStr) {
  if (!isValidPuzzleDate(dateStr)) return dateStr;
  const [y, m, d] = dateStr.split("-").map(Number);
  return `${d} ${MONTHS_SHORT[m - 1]} ${String(y).slice(2)}`;
}

/**
 * Finish-card title from the recorded score.
 * 0 points → "Time's up"; 1–10 → "All done!"; above 10 → "👏 Bravo!".
 */
export function dailyFinishTitle(score) {
  const n = Number(score) || 0;
  if (n <= 0) return "Time's up";
  if (n <= 10) return "All done!";
  return "👏 Bravo!";
}

/**
 * First visit of the day, or closing the tab mid-round, opens Daily.
 * Not now (even after starting) goes to practice until they tap the calendar.
 */
export function shouldOpenDailyOnLoad({ today, result, skippedDate }) {
  if (result) return false;
  if (skippedDate === today) return false;
  return true;
}

/** Scoring words saved on a daily run (names/slang don't count). */
export function scoringWordCount(words) {
  const list = words instanceof Map ? [...words.values()] : Array.isArray(words) ? words : [];
  return list.filter((w) => w && w.kind === "word").length;
}

/** Welcome-back line: words found and time still on the clock. */
export function dailyResumeBlurb({ words = 0, remaining = 0 } = {}) {
  const secs = Math.max(0, Math.ceil(Number(remaining) / 1000));
  const time = secs === 1 ? "1 second" : `${secs} seconds`;
  if (words <= 0) return `No words yet. ${time} left — keep it up!`;
  if (words === 1) return `You've found 1 word. ${time} left — keep it up!`;
  return `You've found ${words} words. ${time} left — keep it up!`;
}

/**
 * Toss today's 4×4. Retries with the same seed until the vowel mix is
 * playable *and* the board has at least as many words as a practice toss
 * would require. Needs the dictionary; without it returns { tiles: null }.
 */
export function rollDailyBoard(dateStr, dict, rand = dailyRng(dateStr)) {
  if (!dict) return { tiles: null, solution: null };
  const minWords = minWordsOnBoard(DAILY_SIZE, DAILY_MIN_WORD);
  for (let attempt = 0; attempt < 40; attempt++) {
    const tiles = rollBoard(DAILY_SIZE, rand);
    if (!hasGoodVowelMix(tiles)) continue;
    const solution = solve(tiles, DAILY_SIZE, dict, DAILY_MIN_WORD, DAILY_BRITISH);
    if (solution.length >= minWords) return { tiles, solution };
  }
  const tiles = rollBoard(DAILY_SIZE, rand);
  return {
    tiles,
    solution: solve(tiles, DAILY_SIZE, dict, DAILY_MIN_WORD, DAILY_BRITISH),
  };
}

/** The longest scoring word, or "" if none. Ties keep the first one found. */
export function longestScoringWord(found) {
  let best = "";
  const entries = found instanceof Map ? found.entries() : found;
  for (const [word, entry] of entries) {
    if (entry?.kind === "word" && word.length > best.length) best = word;
  }
  return best;
}

/** Longest scoring word (letter count; Qu is two letters). */
export function longestWordLength(found) {
  return longestScoringWord(found).length;
}

/**
 * Wordle-style share card:
 *   🔎 WordHunt, 2 Dec 26:
 *   16pts, Longest word: 8 letters
 */
export function dailyShareText({ date, score, longest }) {
  const when = formatPuzzleDateShort(date);
  const pts = `${score}pt${score === 1 ? "" : "s"}`;
  const letters = longest === 1 ? "letter" : "letters";
  const line2 = longest > 0 ? `${pts}, Longest word: ${longest} ${letters}` : pts;
  return `🔎 WordHunt, ${when}:\n${line2}`;
}

/** Read `?d=` / `?d=YYYY-MM-DD` from a query string. */
export function readDailyParam(search) {
  const p = new URLSearchParams(typeof search === "string" ? search.replace(/^\?/, "") : search);
  if (!p.has(DAILY_PARAM)) return { daily: false, date: null, invalid: false };
  const raw = p.get(DAILY_PARAM);
  if (raw === "" || raw === "1" || raw === "today") {
    return { daily: true, date: null, invalid: false };
  }
  if (!isValidPuzzleDate(raw)) return { daily: true, date: null, invalid: true };
  return { daily: true, date: raw, invalid: false };
}

function storageOf(store) {
  if (store) return store;
  try {
    return globalThis.localStorage;
  } catch {
    return null;
  }
}

/** True if this browser already has Word Hunt data (settings, a score, a skip, or a run). */
export function hasLocalHistory(store) {
  const s = storageOf(store);
  if (!s) return false;
  try {
    return [DAILY_STORE_KEY, DAILY_RUN_KEY, DAILY_SKIP_KEY, SETTINGS_STORE_KEY].some(
      (key) => s.getItem(key),
    );
  } catch {
    return false;
  }
}

function readJson(store, key) {
  const s = storageOf(store);
  if (!s) return null;
  try {
    return JSON.parse(s.getItem(key) || "null");
  } catch {
    return null;
  }
}

function writeJson(store, key, value) {
  const s = storageOf(store);
  if (!s) return;
  try {
    if (value === null) s.removeItem(key);
    else s.setItem(key, JSON.stringify(value));
  } catch {
    /* quota / private mode */
  }
}

export function loadDailyResults(store) {
  const data = readJson(store, DAILY_STORE_KEY);
  return data && typeof data === "object" && !Array.isArray(data) ? data : {};
}

export function getDailyResult(dateStr, store) {
  return loadDailyResults(store)[dateStr] || null;
}

/**
 * Record the first finish for this date. Later calls keep the original,
 * so this device can't overwrite today's score.
 */
export function saveDailyResult(dateStr, result, store) {
  const all = loadDailyResults(store);
  if (all[dateStr]) return all[dateStr];
  const saved = { ...result, date: dateStr };
  all[dateStr] = saved;
  writeJson(store, DAILY_STORE_KEY, all);
  return saved;
}

export function loadDailyRun(store) {
  const run = readJson(store, DAILY_RUN_KEY);
  if (!run || typeof run !== "object" || !isValidPuzzleDate(run.date)) return null;
  return run;
}

export function saveDailyRun(run, store) {
  if (!run?.date) return;
  writeJson(store, DAILY_RUN_KEY, run);
}

export function clearDailyRun(dateStr, store) {
  const run = loadDailyRun(store);
  if (dateStr && run && run.date !== dateStr) return;
  writeJson(store, DAILY_RUN_KEY, null);
}

/** The date the player last tapped "Not now" on the Daily start card. */
export function loadDailySkip(store) {
  const s = storageOf(store);
  if (!s) return null;
  try {
    const raw = s.getItem(DAILY_SKIP_KEY);
    return isValidPuzzleDate(raw) ? raw : null;
  } catch {
    return null;
  }
}

export function skipDaily(dateStr, store) {
  const s = storageOf(store);
  if (!s || !isValidPuzzleDate(dateStr)) return;
  try {
    s.setItem(DAILY_SKIP_KEY, dateStr);
  } catch {
    /* quota / private mode */
  }
}

export function clearDailySkip(store) {
  const s = storageOf(store);
  if (!s) return;
  try {
    s.removeItem(DAILY_SKIP_KEY);
  } catch {
    /* quota / private mode */
  }
}

export function snapshotFound(found) {
  return [...found.entries()].map(([word, e]) => ({
    word,
    kind: e.kind,
    display: e.display,
    points: e.points,
    usWord: Boolean(e.usWord),
    path: Array.isArray(e.path) ? e.path.slice() : [],
  }));
}

export function resultFromGame(game) {
  return {
    date: game.dailyDate,
    score: game.score,
    longest: longestWordLength(game.found),
    words: snapshotFound(game.found),
    tiles: Array.isArray(game.tiles) ? game.tiles.slice() : [],
  };
}

export function runFromGame(game, remaining, paused) {
  return {
    ...resultFromGame(game),
    remaining: Math.max(0, Math.round(remaining)),
    paused: Boolean(paused),
  };
}

/**
 * Hook for a future daily leaderboard. Currently does nothing: scores stay
 * on this device, and sharing is copy-to-clipboard. When we add Supabase
 * (or similar), this is the insert point.
 */
export async function publishDailyResult(_result) {
  return { ok: false, reason: "local-only" };
}
