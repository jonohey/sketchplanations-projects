// Daily Puzzle: one 4×4 board per calendar day, the same for everyone.
//
// The board is derived from the date with a seeded RNG — no server is needed
// for "same board for everyone". Scores are stored in localStorage on this
// device. A later pass can post { date, score, longest } to Supabase if we
// want a global leaderboard; see publishDailyResult().

import { rollBoard, hasGoodVowelMix } from "./logic.js";

export const DAILY_SIZE = 4;
export const DAILY_TIMER_MINUTES = 1;
export const DAILY_MIN_WORD = 4;
export const DAILY_BRITISH = true;
export const DAILY_STORE_KEY = "word-hunt:daily";
export const DAILY_PARAM = "d";
// Bump the seed version if the dice set changes, so old dates don't silently
// get a different board from the one people already played.
const SEED_PREFIX = "word-hunt:daily:v1:";

/** mulberry32: a tiny seeded PRNG that returns [0, 1), like Math.random. */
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

export function isValidPuzzleDate(s) {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/** Today's puzzle date as YYYY-MM-DD in UTC. */
export function puzzleDateUTC(now = new Date()) {
  return now.toISOString().slice(0, 10);
}

/**
 * Use a requested date if it's valid and not in the future; otherwise today.
 * Future dates are refused so the link can't leak tomorrow's board.
 */
export function clampPuzzleDate(requested, today = puzzleDateUTC()) {
  if (!isValidPuzzleDate(requested) || requested > today) return today;
  return requested;
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/** "Wednesday 2 December 2026" for a YYYY-MM-DD (read as UTC). */
export function formatPuzzleDate(dateStr) {
  if (!isValidPuzzleDate(dateStr)) return dateStr;
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return `${WEEKDAYS[dt.getUTCDay()]} ${d} ${MONTHS[m - 1]} ${y}`;
}

/**
 * Toss today's 4×4. Retries with the same seed until the vowel mix is
 * playable. Word-count is *not* used as a filter: that would make the board
 * change if the dictionary is updated.
 */
export function rollDailyBoard(dateStr, rand = mulberry32(hashString(SEED_PREFIX + dateStr))) {
  for (let attempt = 0; attempt < 40; attempt++) {
    const tiles = rollBoard(DAILY_SIZE, rand);
    if (hasGoodVowelMix(tiles)) return tiles;
  }
  return rollBoard(DAILY_SIZE, rand);
}

/** Longest scoring word (letter count; Qu is two letters). */
export function longestWordLength(found) {
  let best = 0;
  const entries = found instanceof Map ? found.entries() : found;
  for (const [word, entry] of entries) {
    if (entry?.kind === "word") best = Math.max(best, word.length);
  }
  return best;
}

export function dailyShareText({ date, score, longest }) {
  const pts = `${score} ${score === 1 ? "point" : "points"}`;
  const long =
    longest > 0 ? `longest word ${longest} ${longest === 1 ? "letter" : "letters"}` : "no scoring words";
  return `Today's Word Hunt (${date}) — ${pts}, ${long}`;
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

export function loadDailyResults(store) {
  const s = storageOf(store);
  if (!s) return {};
  try {
    const data = JSON.parse(s.getItem(DAILY_STORE_KEY) || "{}");
    return data && typeof data === "object" ? data : {};
  } catch {
    return {};
  }
}

export function getDailyResult(dateStr, store) {
  return loadDailyResults(store)[dateStr] || null;
}

/**
 * Record the first finish for this date. Later calls keep the original,
 * so a replay on another device profile / cleared storage is a separate
 * matter, but this tab can't overwrite today's score.
 */
export function saveDailyResult(dateStr, result, store) {
  const s = storageOf(store);
  const all = loadDailyResults(store);
  if (all[dateStr]) return all[dateStr];
  const saved = { ...result, date: dateStr };
  all[dateStr] = saved;
  if (s) {
    try {
      s.setItem(DAILY_STORE_KEY, JSON.stringify(all));
    } catch {
      /* quota / private mode */
    }
  }
  return saved;
}

export function resultFromGame(game) {
  const words = [...game.found.entries()].map(([word, e]) => ({
    word,
    kind: e.kind,
    display: e.display,
    points: e.points,
    usWord: Boolean(e.usWord),
    path: Array.isArray(e.path) ? e.path.slice() : [],
  }));
  return {
    date: game.dailyDate,
    score: game.score,
    longest: longestWordLength(game.found),
    words,
  };
}

/**
 * Stub: no backend yet. Daily boards don't need one; scores are local.
 * Swap this for a Supabase insert if we add a leaderboard.
 */
export async function publishDailyResult(_result) {
  return { ok: false, reason: "local-only" };
}
