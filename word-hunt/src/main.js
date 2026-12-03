// Word Hunt — UI: board rendering, drag/keyboard input, timer, word lists.
import {
  SIZES,
  DEFAULT_MIN_WORD,
  minWordsOnBoard,
  rollBoard,
  hasGoodVowelMix,
  isAdjacent,
  scoreWord,
  decodeWords,
  makeDictionary,
  isCommon,
  countCommon,
  lookup,
  pathWord,
  findPath,
  solve,
  findAllPaths,
  shareParams,
  readShareParams,
} from "./logic.js";
import {
  DAILY_SIZE,
  DAILY_TIMER_MINUTES,
  DAILY_MIN_WORD,
  DAILY_BRITISH,
  DAILY_PARAM,
  puzzleDateLocal,
  clampPuzzleDate,
  formatPuzzleDate,
  formatPuzzleDateShort,
  rollDailyBoard,
  longestWordLength,
  longestScoringWord,
  dailyShareText,
  dailyFinishTitle,
  readDailyParam,
  getDailyResult,
  saveDailyResult,
  loadDailyRun,
  saveDailyRun,
  clearDailyRun,
  loadDailySkip,
  skipDaily,
  clearDailySkip,
  shouldOpenDailyOnLoad,
  scoringWordCount,
  dailyResumeBlurb,
  SETTINGS_STORE_KEY,
  resultFromGame,
  runFromGame,
} from "./daily.js";
import { define, wiktionaryUrl } from "./define.js";
import { createMusic } from "./music.js";

const $ = (id) => document.getElementById(id);

const els = {
  controls: $("controls"),
  board: $("board"),
  trail: $("trail"),
  trailLine: $("trail-line"),
  hintLine: $("hint-line"),
  current: $("current"),
  clock: $("clock"),
  play: document.querySelector(".play"),
  boardArea: document.querySelector(".board-area"),
  pauseCard: $("pause-card"),
  resume: $("btn-resume"),
  peek: $("btn-peek"),
  clockText: $("clock-text"),
  found: $("found"),
  empty: $("empty"),
  words: $("words"),
  extras: $("extras"),
  extrasGroup: $("extras-group"),
  missed: $("missed"),
  missedGroup: $("missed-group"),
  missedLabel: $("missed-label"),
  obscureMore: $("obscure-more"),
  obscureLabel: $("obscure-label"),
  obscure: $("obscure"),
  score: $("score"),
  scoreUnit: $("score-unit"),
  count: $("count"),
  reveal: $("btn-reveal"),
  reroll: $("btn-reroll"),
  live: $("live"),
  help: $("help"),
  settings: $("settings"),
  optCount: $("opt-count"),
  optThree: $("opt-three"),
  optBritish: $("opt-british"),
  share: $("share"),
  confirmNew: $("confirm-new"),
  shareUrl: $("share-url"),
  toast: $("toast"),
  themes: $("themes"),
  themeColor: document.querySelector('meta[name="theme-color"]'),
  define: $("define"),
  defineWord: $("define-word"),
  defineBody: $("define-body"),
  defineLink: $("define-link"),
  defineClose: $("define-close"),
  app: $("app"),
  dailyCard: $("daily-card"),
  dailyTitle: $("daily-title"),
  dailyBlurb: $("daily-blurb"),
  dailySub: $("daily-sub"),
  dailyStats: $("daily-stats"),
  dailyLongest: $("daily-longest"),
  dailyWord: $("daily-word"),
  dailyGo: $("btn-daily-go"),
  dailySkip: $("btn-daily-skip"),
  dailyShare: $("btn-daily-share"),
  dailyPeekBtn: $("btn-daily-peek"),
  dailyNew: $("btn-daily-new"),
  dailyHelp: $("daily-help"),
  dailyResults: $("btn-daily-results"),
  todayBtn: $("btn-today"),
  todayNum: $("today-num"),
  confirmNewTitle: $("confirm-new-title"),
  confirmNewDesc: $("confirm-new-desc"),
  confirmNewKeep: $("btn-confirm-keep"),
  confirmNewGo: $("btn-confirm-new"),
};

// ---------------------------------------------------------------- settings

const STORE_KEY = SETTINGS_STORE_KEY;
const THEMES = ["classic", "night", "sea", "forest", "berry", "contrast"];
const settings = {
  size: 4,
  timer: 0,
  showCount: false,
  theme: "classic",
  music: false,
  allowThree: false, // count 3-letter words (off: 4+ letters only)
  british: true, // British spellings only (off: American spellings count too)
  mode: "practice", // "practice" | "daily"
};
try {
  Object.assign(settings, JSON.parse(localStorage.getItem(STORE_KEY) || "{}"));
} catch {
  /* ignore bad or blocked storage */
}
if (!SIZES.includes(settings.size)) settings.size = 4;
if (![0, 1, 2, 3].includes(settings.timer)) settings.timer = 0;
if (!THEMES.includes(settings.theme)) settings.theme = "classic";
settings.music = settings.music === true;
settings.allowThree = settings.allowThree === true;
settings.british = settings.british !== false;
settings.mode = settings.mode === "daily" ? "daily" : "practice";

const minWordSetting = () => (settings.allowThree ? 3 : DEFAULT_MIN_WORD);

function saveSettings() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(settings));
  } catch {
    /* ignore */
  }
}

const music = createMusic();

// ------------------------------------------------------------------- state

let dict = null;
let dictFailed = false;
const pending = []; // paths played before the dictionary finished loading

const game = {
  size: 4,
  tiles: [],
  solution: null, // all scoring words on the board, once the dictionary is in
  found: new Map(), // word -> { kind, display, points, el }
  score: 0,
  over: false,
  minWord: DEFAULT_MIN_WORD, // shortest word that counts in this game
  british: true, // British spellings only in this game
  target: null, // points to beat, when playing a friend's shared board
  beaten: false,
  mode: "practice", // "practice" | "daily"
  dailyDate: null, // YYYY-MM-DD when mode is daily
  dailyPhase: null, // "ready" | "resume" | "playing" | "done" | "admire"
  timerMinutes: 0, // timer for this game (daily is always 1)
};

let dailyPeek = false; // results overlay hidden so the finished board is visible
let pendingDailyStart = false; // Start was tapped before today's board had loaded

const input = {
  path: [],
  typed: null, // string while the player is typing a word
  dragging: false,
  pointerId: null,
  lastX: 0,
  lastY: 0,
  rect: null,
  focus: 0, // roving tabindex position on the board
};

let tileEls = [];
let flashTimer = 0;

// ------------------------------------------------------------- dictionary

async function loadDictionary() {
  try {
    const optional = (path) =>
      fetch(path)
        .then((r) => (r.ok ? r.text() : ""))
        .catch(() => "");
    const lines = (path) => optional(path).then((t) => t.split("\n"));
    const [wordsText, obscureText, extra, usOnly, usWords, customCommon, customObscure, customRemoved] =
      await Promise.all([
        fetch("words/words.txt").then((r) => {
          if (!r.ok) throw new Error(`words.txt ${r.status}`);
          return r.text();
        }),
        optional("words/obscure.txt"),
        lines("words/extra.txt"),
        lines("words/us-only.txt"),
        lines("words/us-words.txt"),
        lines("words/custom-common.txt"),
        lines("words/custom-obscure.txt"),
        lines("words/custom-removed.txt"),
      ]);
    dict = makeDictionary(decodeWords(wordsText), extra, {
      obscure: decodeWords(obscureText),
      usOnly,
      usWords,
      customCommon,
      customObscure,
      customRemoved,
    });
  } catch (err) {
    console.error(err);
    dictFailed = true;
    setWaiting(false);
    pendingDailyStart = false;
    if (els.dailyGo) {
      els.dailyGo.textContent = game.dailyPhase === "resume" ? "Resume" : "Start";
      els.dailyGo.disabled = false;
    }
    showMessage("Couldn't load the word list — check your connection and reload.", "bad");
    return;
  }
  if (game.mode === "daily" && !game.tiles.length) {
    const rolled = rollDailyBoard(game.dailyDate, dict);
    game.tiles = rolled.tiles || [];
    game.solution = rolled.solution;
    if (game.tiles.length) buildBoard();
    renderDailyOverlay();
    if (pendingDailyStart) startDailyRound();
  } else if (!game.tiles.length) {
    dealWaitingBoard();
  } else {
    game.solution = solve(game.tiles, game.size, dict, game.minWord, game.british);
  }
  renderTally();
  for (const p of pending.splice(0)) play(p);
}

// ------------------------------------------------------------- new games

function newBoard(size, minLen, british) {
  // No letters until the word list is in: dealWaitingBoard() deals once it
  // loads, so every board gets the "enough words" check.
  if (!dict) return { tiles: [], solution: null };
  // Toss again until the board has enough words.
  for (let attempt = 0; attempt < 40; attempt++) {
    const tiles = rollBoard(size);
    if (!hasGoodVowelMix(tiles)) continue;
    const solution = solve(tiles, size, dict, minLen, british);
    if (countCommon(solution, dict) >= minWordsOnBoard(size, minLen)) return { tiles, solution };
  }
  const tiles = rollBoard(size);
  return { tiles, solution: solve(tiles, size, dict, minLen, british) };
}

/** Deal the practice board that was waiting for the word list. */
function dealWaitingBoard() {
  setWaiting(false);
  Object.assign(game, newBoard(game.size, game.minWord, game.british));
  buildBoard();
  tossTiles();
  startTimer();
}

/** The empty board pulses gently while it waits for the word list. */
function setWaiting(on) {
  els.board.classList.toggle("waiting", on);
  els.board.toggleAttribute("aria-busy", on);
}

/** Restart the toss animation as the tiles land. */
function tossTiles() {
  els.board.classList.remove("rolling");
  void els.board.offsetWidth;
  els.board.classList.add("rolling");
}

function restoreFound(saved) {
  if (!saved?.words?.length) return;
  for (const w of saved.words) {
    const entry = {
      kind: w.kind,
      display: w.display,
      points: w.points,
      el: null,
      path: Array.isArray(w.path) ? w.path.slice() : [],
      usWord: Boolean(w.usWord),
    };
    game.found.set(w.word, entry);
    addChip(w.word, entry);
  }
}

function pickDailyBoard(date, fallbackTiles = null) {
  if (Array.isArray(fallbackTiles) && fallbackTiles.length === DAILY_SIZE * DAILY_SIZE) {
    return {
      tiles: fallbackTiles,
      solution: dict ? solve(fallbackTiles, DAILY_SIZE, dict, DAILY_MIN_WORD, DAILY_BRITISH) : null,
    };
  }
  if (!dict) return { tiles: [], solution: null };
  const rolled = rollDailyBoard(date, dict);
  return { tiles: rolled.tiles || [], solution: rolled.solution };
}

/** Start a game: a fresh toss, a shared board, or today's daily puzzle. */
function newGame(shared = null, opts = {}) {
  cancelInput();
  closeDefinition();
  clearHint();
  pathCache.clear();
  dailyPeek = false;
  pendingDailyStart = false;

  const daily = opts.daily || null;
  // Don't write ?d= into the address on a normal Daily visit: that would
  // reopen Daily on every refresh. Shared links still keep their ?d=.
  if (daily && opts.fromLink) setDailyLink(daily.date);
  else if (!shared) clearShareLink();

  const size = daily ? DAILY_SIZE : shared ? shared.size : settings.size;
  const minWord = daily ? DAILY_MIN_WORD : shared ? shared.minWord : minWordSetting();
  const british = daily ? DAILY_BRITISH : shared ? shared.british : settings.british;
  const timerMinutes = daily ? DAILY_TIMER_MINUTES : settings.timer;
  const today = puzzleDateLocal();
  const saved = daily ? getDailyResult(daily.date) : null;
  const run =
    daily && !saved
      ? (() => {
          const r = loadDailyRun();
          return r && r.date === daily.date ? r : null;
        })()
      : null;
  if (daily && saved) clearDailyRun(daily.date);

  let dailyPhase = null;
  if (daily) {
    if (saved) dailyPhase = "done";
    else if (run && (run.remaining ?? 0) > 0) dailyPhase = "resume";
    else if (run && (run.remaining ?? 0) <= 0) dailyPhase = "done";
    else if (daily.date < today) dailyPhase = "admire";
    else dailyPhase = "ready";
  }

  const snapshot = saved || run;
  const { tiles, solution } = daily
    ? pickDailyBoard(daily.date, snapshot?.tiles)
    : shared
      ? {
          tiles: shared.tiles,
          solution: dict ? solve(shared.tiles, size, dict, minWord, british) : null,
        }
      : newBoard(size, minWord, british);

  // A run that expired without being saved as a result still counts as a finish.
  let finishedFromRun = false;
  if (daily && !saved && run && (run.remaining ?? 0) <= 0) {
    finishedFromRun = true;
  }

  Object.assign(game, {
    size,
    minWord,
    british,
    timerMinutes,
    tiles,
    solution,
    found: new Map(),
    score: snapshot && dailyPhase !== "ready" ? snapshot.score || 0 : 0,
    over: finishedPhase(dailyPhase) || finishedFromRun,
    target: shared?.target ?? null,
    beaten: false,
    mode: daily ? "daily" : "practice",
    dailyDate: daily ? daily.date : null,
    dailyPhase,
  });
  pending.length = 0;

  // Hide the tray before tiles land, so Daily never flashes a board then covers it.
  if (landingPhase(dailyPhase) || dailyPhase === "admire") {
    els.app.dataset.mode = "daily";
    els.app.dataset.dailyPhase = dailyPhase;
    els.app.classList.toggle("daily-landing", landingPhase(dailyPhase));
    els.play.classList.add("daily-wait", "paused");
  }

  if (tiles.length) buildBoard();
  else {
    els.board.style.setProperty("--n", size);
    els.board.querySelectorAll(".tile").forEach((t) => t.remove());
    tileEls = [];
  }
  els.words.replaceChildren();
  els.extras.replaceChildren();
  els.missed.replaceChildren();
  els.extrasGroup.hidden = true;
  els.missedGroup.hidden = true;
  els.empty.hidden = false;
  if (dailyPhase === "done" || dailyPhase === "playing" || dailyPhase === "resume") {
    restoreFound(snapshot);
  }
  showMessage("", "");
  // A practice board waits for the word list before dealing.
  const waitingForWords = !daily && !tiles.length;
  setWaiting(waitingForWords && !dictFailed);
  renderMode();
  renderTally();
  const resumeMs =
    dailyPhase === "playing" || dailyPhase === "resume" ? run.remaining : null;
  if (waitingForWords) {
    stopTicking();
    els.clock.hidden = true;
  } else startTimer(resumeMs);
  if (dailyPhase === "playing" && run.paused) pauseByPlayer();
  renderDailyOverlay();
  document.documentElement.classList.add("app-ready");
  document.documentElement.removeAttribute("data-daily-boot");

  tossTiles();

  if (finishedFromRun) {
    saveDailyResult(game.dailyDate, resultFromGame(game));
    clearDailyRun(game.dailyDate);
    game.dailyPhase = "done";
    renderMode();
    renderDailyOverlay();
  }

  if (dailyPhase === "done") {
    const word = longestScoringWord(game.found);
    const longest = word.length || snapshot?.longest || 0;
    const pts = snapshot?.score ?? game.score;
    showMessage("", "");
    announce(
      `Today's result. ${plural(pts, "point")}${longest ? `, longest word ${word || longest}` : ""}.`,
    );
    els.dailyShare.focus({ preventScroll: true });
  } else if (dailyPhase === "admire") {
    showMessage("Look, but scores aren't recorded", "muted");
    announce(`Viewing the ${formatPuzzleDate(daily.date)} puzzle. Scores aren't recorded.`);
  } else if (dailyPhase === "playing") {
    showMessage(run.paused ? "Paused" : "", run.paused ? "muted" : "");
  } else if (dailyPhase === "resume") {
    showMessage("", "");
    announce(`Welcome back. ${els.dailyBlurb?.textContent || "Resume today's puzzle."}`);
    els.dailyGo.focus({ preventScroll: true });
  } else if (dailyPhase === "ready") {
    showMessage("", "");
    announce(`Word Hunt. Today's 4 by 4, one minute. Start, or Just play.`);
    els.dailyGo.focus({ preventScroll: true });
  }
}

function enterDaily(requested = null, opts = {}) {
  const date = clampPuzzleDate(requested || puzzleDateLocal());
  newGame(null, { daily: { date }, fromLink: Boolean(opts.fromLink) });
}

function leaveDailyForPractice() {
  if (game.mode !== "daily" || game.dailyPhase === "playing") return;
  if (landingPhase()) skipDaily(game.dailyDate || puzzleDateLocal());
  settings.mode = "practice";
  saveSettings();
  newGame();
}

function buildBoard() {
  const { size, tiles } = game;
  els.board.style.setProperty("--n", size);
  els.board.setAttribute(
    "aria-label",
    `Letter grid, ${size} by ${size}. Join letters to make words, or type a word and press Enter.`,
  );
  els.board.classList.remove("over");
  els.trail.setAttribute("viewBox", `0 0 ${size} ${size}`);

  const frag = document.createDocumentFragment();
  tileEls = tiles.map((t, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "tile";
    b.dataset.i = i;
    b.style.setProperty("--i", i);
    b.tabIndex = i === 0 ? 0 : -1;
    b.setAttribute("aria-pressed", "false");
    const label = t === "qu" ? "Qu" : t.toUpperCase();
    b.setAttribute(
      "aria-label",
      `${label}, row ${Math.floor(i / size) + 1}, column ${(i % size) + 1}`,
    );
    const glyph = document.createElement("span");
    glyph.className = "glyph";
    if (t === "qu") {
      glyph.innerHTML = `Q<span class="qu">u</span>`;
    } else {
      glyph.textContent = label;
    }
    b.append(glyph);
    frag.append(b);
    return b;
  });
  input.focus = 0;
  els.board.querySelectorAll(".tile").forEach((t) => t.remove());
  els.board.append(frag);
}

// ---------------------------------------------------------------- render

function setPath(path) {
  input.path = path;
  renderPath();
}

function renderPath() {
  const { path } = input;
  const sel = new Set(path);
  tileEls.forEach((el, i) => {
    const on = sel.has(i);
    if ((el.getAttribute("aria-pressed") === "true") !== on) {
      el.setAttribute("aria-pressed", on ? "true" : "false");
    }
    el.classList.toggle("first", path[0] === i);
  });

  const n = game.size;
  els.trailLine.setAttribute(
    "points",
    path.length > 1
      ? path.map((i) => `${(i % n) + 0.5},${Math.floor(i / n) + 0.5}`).join(" ")
      : "",
  );
  els.board.classList.toggle("tracing", input.dragging && path.length > 0);

  if (input.typed !== null) {
    const shown = input.typed.toUpperCase();
    setCurrent(shown || "", path.length || !shown ? "" : "nopath");
  } else if (path.length) {
    setCurrent(pathWord(game.tiles, path).toUpperCase(), "");
  }
}

function setCurrent(text, cls) {
  els.current.className = "current" + (cls ? " " + cls : "");
  els.current.textContent = text;
}

function showMessage(text, cls) {
  els.current.className = "current msg" + (cls ? " " + cls : "");
  els.current.textContent = text;
}

function plural(n, one, many = one + "s") {
  return `${n} ${n === 1 ? one : many}`;
}

function renderTally() {
  const scoring = [...game.found.values()].filter((f) => f.kind === "word").length;
  els.score.textContent = game.score;
  els.scoreUnit.textContent = game.score === 1 ? "point" : "points";
  const showTotal = settings.showCount && game.solution;
  // The total is the common words, plus any obscure ones you've found.
  const total = showTotal && game.solution.filter((w) => isCommon(dict, w) || game.found.has(w)).length;
  els.count.textContent = showTotal ? `${scoring} of ${plural(total, "word")}` : plural(scoring, "word");
  if (game.target !== null) {
    const t = document.createElement("span");
    t.className = "target" + (game.beaten ? " beaten" : "");
    t.textContent = game.beaten ? `Beat ${game.target}!` : `${game.target} to beat`;
    els.count.append(" · ", t);
  }
  els.reveal.hidden = game.mode === "daily" || !settings.showCount || game.over || !game.tiles.length;
}

/** A word chip: a button that opens the word's definition. */
function makeChip(display) {
  const li = document.createElement("li");
  const b = document.createElement("button");
  b.type = "button";
  b.className = "chip";
  b.dataset.word = display;
  b.setAttribute("aria-haspopup", "dialog");
  const w = document.createElement("span");
  w.textContent = display;
  b.append(w);
  li.append(b);
  return li;
}

/** A small emoji badge after a word; `label` is what screen readers hear. */
function badge(emoji, label) {
  const f = document.createElement("span");
  f.className = "badge-emoji";
  f.setAttribute("role", "img");
  f.setAttribute("aria-label", label);
  f.title = label;
  f.textContent = emoji;
  return f;
}

const usFlag = (label) => badge("🇺🇸", label);

// A few names get a little extra something when found.
const SPECIAL_NAMES = new Map([["jono", ["🏆", "Trophy: the maker of Word Hunt"]]]);

function addChip(word, entry) {
  const li = makeChip(entry.display);
  const b = li.firstChild;
  if (entry.usWord || entry.kind === "us") {
    b.append(usFlag(entry.kind === "us" ? "American spelling" : "American word"));
  }
  const special = entry.kind === "name" && SPECIAL_NAMES.get(word);
  if (special) b.append(badge(...special));
  if (entry.kind === "word") {
    const pts = document.createElement("span");
    pts.className = "pts";
    pts.innerHTML = `${entry.points}<span class="sr-only"> ${entry.points === 1 ? "point" : "points"}</span>`;
    b.append(pts);
    els.words.append(li);
  } else {
    b.title =
      entry.kind === "name"
        ? "Proper noun — no points"
        : entry.kind === "us"
          ? "American spelling — no points in British English"
          : "Slang — no points";
    els.extras.append(li);
    els.extrasGroup.hidden = false;
  }
  els.empty.hidden = true;
  entry.el = li;
  li.scrollIntoView({ block: "nearest" });
}

function ping(el) {
  if (!el) return;
  el.classList.remove("ping");
  void el.offsetWidth;
  el.classList.add("ping");
  el.scrollIntoView({ block: "nearest" });
}

function announce(text) {
  els.live.textContent = "";
  // A fresh text node each time so repeated messages are still read out.
  setTimeout(() => (els.live.textContent = text), 30);
}

// ------------------------------------------------------------ playing words

function play(path) {
  if (game.over || !path.length) return;
  const word = pathWord(game.tiles, path);

  if (word.length < game.minWord) {
    if (path.length > 1) {
      flash(path, "bad", "Too short", `Too short, ${game.minWord} or more letters`);
    } else clearPath();
    return;
  }
  if (!dict) {
    if (dictFailed) {
      flash(path, "bad", "Word list didn't load", "Word list didn't load");
    } else {
      pending.push(path);
      flash(path, "dup", "Checking…", "");
    }
    return;
  }

  const { kind, display } = lookup(dict, word, game.british);
  const shown = word.toUpperCase();

  if (!kind) {
    flash(path, "bad", `${shown} isn't in the word list`, `${word}: not in the word list`);
    return;
  }
  const existing = game.found.get(word);
  if (existing) {
    flash(path, "dup", `Already found ${shown}`, `Already found ${word}`);
    ping(existing.el);
    return;
  }

  const points = kind === "word" ? scoreWord(word.length) : 0;
  // In British English mode, American words (faucet) still score but get a flag.
  const usWord = kind === "word" && game.british && dict.usWords.has(word);
  // Keep the route the player traced, to show it again from the word list.
  const entry = { kind, display, points, el: null, path: path.slice(), usWord };
  game.found.set(word, entry);
  game.score += points;
  addChip(word, entry);
  if (game.target !== null && !game.beaten && game.score > game.target) {
    game.beaten = true;
    toast(`You beat ${plural(game.target, "point")}!`);
  }
  renderTally();
  persistDailyRun();

  if (kind === "word") {
    const note = usWord ? ", an American word" : "";
    flash(path, "good", null, `${word}${note}, ${plural(points, "point")}. Total ${game.score}.`);
    els.current.className = "current good";
    els.current.innerHTML = "";
    els.current.append(shown);
    if (usWord) els.current.append(usFlag("American word"));
    const pts = document.createElement("span");
    pts.className = "pts";
    pts.textContent = `+${points}`;
    els.current.append(pts);
  } else if (kind === "us") {
    flash(path, "extra", null, `${word}: American spelling, no points in British English`);
    els.current.className = "current msg extra";
    els.current.textContent = `${shown} `;
    els.current.append(usFlag("American"), " US spelling, 0 points");
  } else {
    const what = kind === "name" ? "name" : "slang";
    const special = kind === "name" && SPECIAL_NAMES.get(word);
    if (special) {
      flash(path, "extra", null, `${display}, ${special[1]}. A name, no points`);
      els.current.className = "current msg extra";
      els.current.textContent = display;
      els.current.append(badge(...special), ` — ${what}, no points`);
    } else {
      flash(path, "extra", `${display} — ${what}, no points`, `${display}: ${what}, no points`);
    }
  }
}

/** Colour the traced tiles briefly to show the result, then clear them. */
function flash(path, kind, message, spoken) {
  clearTimeout(flashTimer);
  input.typed = null;
  input.path = path;
  renderPath();
  els.board.dataset.flash = kind;
  if (message) showMessage(message, kind);
  if (spoken) announce(spoken);
  flashTimer = setTimeout(clearPath, kind === "bad" ? 520 : 420);
}

function clearPath() {
  clearTimeout(flashTimer);
  delete els.board.dataset.flash;
  input.typed = null;
  setPath([]);
}

function cancelInput() {
  input.dragging = false;
  if (input.pointerId !== null && els.board.hasPointerCapture?.(input.pointerId)) {
    els.board.releasePointerCapture(input.pointerId);
  }
  input.pointerId = null;
  clearPath();
}

// ---------------------------------------------------------- pointer input

/** Which tile is under (x, y)? `loose` accepts the whole cell; otherwise
 *  only a circle around the centre, so diagonal drags don't clip neighbours. */
function cellAt(x, y, loose) {
  const r = input.rect;
  const n = game.size;
  const cell = r.width / n;
  const fx = (x - r.left) / cell;
  const fy = (y - r.top) / cell;
  const col = Math.floor(fx);
  const row = Math.floor(fy);
  if (col < 0 || row < 0 || col >= n || row >= n) return -1;
  if (!loose) {
    const dx = fx - col - 0.5;
    const dy = fy - row - 0.5;
    if (dx * dx + dy * dy > 0.42 * 0.42) return -1;
  }
  return row * n + col;
}

function considerCell(i) {
  const { path } = input;
  if (i < 0 || i === path[path.length - 1]) return;
  if (path.length > 1 && i === path[path.length - 2]) {
    path.pop(); // slid back: undo the last letter
  } else if (!path.includes(i) && isAdjacent(path[path.length - 1], i, game.size)) {
    path.push(i);
  } else {
    return;
  }
  renderPath();
}

els.board.addEventListener("pointerdown", (e) => {
  clearHint();
  if (locked() || !e.isPrimary || (e.pointerType === "mouse" && e.button !== 0)) return;
  input.rect = els.board.getBoundingClientRect();
  const i = cellAt(e.clientX, e.clientY, true);
  if (i < 0) return;
  e.preventDefault();
  clearTimeout(flashTimer);
  delete els.board.dataset.flash;
  els.board.setPointerCapture(e.pointerId);
  input.pointerId = e.pointerId;
  input.dragging = true;
  input.typed = null;
  input.lastX = e.clientX;
  input.lastY = e.clientY;
  setPath([i]);
});

els.board.addEventListener("pointermove", (e) => {
  if (!input.dragging || e.pointerId !== input.pointerId) return;
  const coalesced = e.getCoalescedEvents?.();
  const events = coalesced && coalesced.length ? coalesced : [e];
  for (const ev of events) {
    // Sample along the move so fast swipes don't skip a tile.
    const dx = ev.clientX - input.lastX;
    const dy = ev.clientY - input.lastY;
    const step = input.rect.width / game.size / 5;
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / step));
    for (let k = 1; k <= n; k++) {
      considerCell(cellAt(input.lastX + (dx * k) / n, input.lastY + (dy * k) / n, false));
    }
    input.lastX = ev.clientX;
    input.lastY = ev.clientY;
  }
});

function endDrag(e, submit) {
  if (!input.dragging || e.pointerId !== input.pointerId) return;
  input.dragging = false;
  input.pointerId = null;
  els.board.classList.remove("tracing");
  if (submit) play(input.path.slice());
  else clearPath();
}

els.board.addEventListener("pointerup", (e) => endDrag(e, true));
els.board.addEventListener("pointercancel", (e) => endDrag(e, false));
els.board.addEventListener("lostpointercapture", (e) => endDrag(e, true));
els.board.addEventListener("contextmenu", (e) => e.preventDefault());

// --------------------------------------------------------- keyboard input

// Tiles are buttons: Enter/Space (or a screen reader "click") picks a letter.
// Real pointer clicks have e.detail > 0 and are handled by the drag code.
els.board.addEventListener("click", (e) => {
  const tile = e.target.closest(".tile");
  if (!tile || e.detail !== 0 || locked()) return;
  const i = Number(tile.dataset.i);
  const { path } = input;
  clearTimeout(flashTimer);
  delete els.board.dataset.flash;
  input.typed = null;

  if (path[path.length - 1] === i) {
    play(path.slice());
    return;
  }
  const at = path.indexOf(i);
  if (at >= 0) path.length = at + 1;
  else if (path.length && isAdjacent(path[path.length - 1], i, game.size)) path.push(i);
  else input.path = [i];
  renderPath();
  announce(`${pathWord(game.tiles, input.path).toUpperCase().split("").join(" ")}`);
});

els.board.addEventListener("keydown", (e) => {
  const tile = e.target.closest(".tile");
  if (!tile) return;
  const n = game.size;
  let i = Number(tile.dataset.i);
  const moves = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] };
  if (moves[e.key]) {
    const [dr, dc] = moves[e.key];
    const r = Math.min(n - 1, Math.max(0, Math.floor(i / n) + dr));
    const c = Math.min(n - 1, Math.max(0, (i % n) + dc));
    i = r * n + c;
  } else if (e.key === "Home") i = Math.floor(i / n) * n;
  else if (e.key === "End") i = Math.floor(i / n) * n + n - 1;
  else return;
  e.preventDefault();
  e.stopPropagation();
  tileEls[input.focus].tabIndex = -1;
  input.focus = i;
  tileEls[i].tabIndex = 0;
  tileEls[i].focus();
});

function dialogOpen() {
  return (
    els.help.open ||
    els.settings.open ||
    els.share.open ||
    els.confirmNew.open ||
    Boolean(els.dailyHelp?.open)
  );
}

document.addEventListener("keydown", (e) => {
  if (dialogOpen() || e.metaKey || e.ctrlKey || e.altKey || locked()) return;
  if (definitionOpen()) {
    if (!hasPopover && e.key === "Escape") {
      closeDefinition();
      onDefinitionClosed();
    }
    return;
  }
  const key = e.key;

  if (/^[a-zA-Z]$/.test(key)) {
    if (input.dragging) return;
    e.preventDefault();
    clearTimeout(flashTimer);
    delete els.board.dataset.flash;
    input.typed = (input.typed ?? "") + key.toLowerCase();
    input.path = findPath(game.tiles, game.size, input.typed, input.path) ?? [];
    renderPath();
    return;
  }

  const busy = input.typed !== null || input.path.length > 0;
  if (!busy || input.dragging) return;

  if (key === "Enter") {
    // Only claim Enter for a typed word; on a tile, the click handler plays it.
    if (input.typed === null) return;
    e.preventDefault();
    if (input.path.length) play(input.path.slice());
    else if (input.typed.length) {
      const shown = input.typed.toUpperCase();
      input.typed = null;
      showMessage(`${shown} isn't on the board`, "bad");
      announce(`${shown}: not on the board`);
      setPath([]);
    }
  } else if (key === "Backspace") {
    e.preventDefault();
    if (input.typed !== null) {
      input.typed = input.typed.slice(0, -1);
      input.path = input.typed
        ? findPath(game.tiles, game.size, input.typed, input.path) ?? []
        : [];
      if (!input.typed) input.typed = null;
      renderPath();
      if (!input.path.length && input.typed === null) setCurrent("", "");
    } else {
      input.path.pop();
      renderPath();
      if (!input.path.length) setCurrent("", "");
    }
  } else if (key === "Escape") {
    e.preventDefault();
    clearPath();
    setCurrent("", "");
  }
});

// ------------------------------------------------------------------- timer

const timer = {
  total: 0,
  remaining: 0,
  endsAt: 0,
  running: false,
  tick: 0,
  shown: -1,
  userPaused: false, // paused by tapping the clock (not just a hidden tab)
};

/** Is the board closed to play right now? */
function locked() {
  return (
    game.over ||
    timer.userPaused ||
    (game.mode === "daily" && (landingPhase() || game.dailyPhase === "admire"))
  );
}

function persistDailyRun() {
  if (game.mode !== "daily" || game.dailyPhase !== "playing" || game.over) return;
  const remaining = timer.running ? Math.max(0, timer.endsAt - performance.now()) : timer.remaining;
  saveDailyRun(runFromGame(game, remaining, timer.userPaused));
}

function startTimer(remainingMs = null) {
  stopTicking();
  timer.total = (game.timerMinutes ?? settings.timer) * 60000;
  timer.remaining = remainingMs == null ? timer.total : Math.max(0, remainingMs);
  timer.shown = -1;
  setUserPaused(false);
  const waiting = game.mode === "daily" && landingPhase();
  const admire = game.mode === "daily" && game.dailyPhase === "admire";
  const dailyOver = game.mode === "daily" && (game.over || game.dailyPhase === "done");
  els.clock.disabled = game.over || waiting || admire;
  els.clock.hidden = !timer.total || admire || waiting || dailyOver;
  els.clock.classList.remove("low", "paused");
  if (!timer.total) return;
  updateClock();
  if (game.over || admire) {
    if (game.over) {
      timer.remaining = 0;
      updateClock();
    }
    els.clock.classList.add("paused");
    return;
  }
  if (waiting) {
    els.clock.classList.add("paused");
    return;
  }
  if (!document.hidden && !dialogOpen()) resumeTimer();
  else els.clock.classList.add("paused");
}

function resumeTimer() {
  if (!timer.total || timer.running || locked() || timer.remaining <= 0) return;
  timer.endsAt = performance.now() + timer.remaining;
  timer.running = true;
  els.clock.classList.remove("paused");
  timer.tick = setInterval(updateClock, 200);
}

function pauseTimer() {
  if (!timer.running) return;
  timer.remaining = Math.max(0, timer.endsAt - performance.now());
  stopTicking();
  els.clock.classList.add("paused");
}

function stopTicking() {
  timer.running = false;
  clearInterval(timer.tick);
}

function updateClock() {
  const ms = timer.running ? timer.endsAt - performance.now() : timer.remaining;
  const secs = Math.max(0, Math.ceil(ms / 1000));
  if (secs !== timer.shown) {
    timer.shown = secs;
    els.clockText.textContent = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`;
    els.clock.classList.toggle("low", secs <= 10);
    if (timer.running && (secs === 30 || secs === 10)) announce(`${secs} seconds left`);
    persistDailyRun();
  }
  if (timer.running && ms <= 0) {
    timer.remaining = 0;
    endGame("time");
  }
}

// Tap the clock to pause; the board blurs until you resume or peek.
function setUserPaused(on, peek = false) {
  if (game.mode === "daily") peek = false;
  timer.userPaused = on;
  els.clock.setAttribute("aria-pressed", on ? "true" : "false");
  els.play.classList.toggle("paused", on);
  els.play.classList.toggle("peek", on && peek);
  els.pauseCard.hidden = !on || peek;
  // Music rests while the player has paused the game.
  if (on) music.hold("paused");
  else music.release("paused");
  // While blurred, keep the letters and words away from screen readers too.
  els.boardArea.querySelector(".board").inert = on && !peek;
  els.found.inert = on && !peek;
}

function pauseByPlayer() {
  if (!timer.total || locked()) return;
  cancelInput();
  closeDefinition();
  pauseTimer();
  els.clock.classList.remove("paused");
  setUserPaused(true);
  showMessage("Paused", "muted");
  announce("Timer paused. No peeking!");
  persistDailyRun();
  els.resume.focus({ preventScroll: true });
}

function resumeByPlayer() {
  if (!timer.userPaused) return;
  const hadFocus = els.pauseCard.contains(document.activeElement);
  setUserPaused(false);
  showMessage("", "");
  if (!document.hidden && !dialogOpen()) resumeTimer();
  announce("Timer running");
  persistDailyRun();
  if (hadFocus) els.clock.focus({ preventScroll: true });
}

els.clock.addEventListener("click", () => {
  if (timer.userPaused) resumeByPlayer();
  else pauseByPlayer();
});
els.resume.addEventListener("click", resumeByPlayer);
els.peek.addEventListener("click", () => {
  if (game.mode === "daily") return;
  setUserPaused(true, true);
  showMessage("Paused. Tap timer to resume", "muted");
  announce("Showing the board. The timer is still paused.");
  els.clock.focus({ preventScroll: true });
});

document.addEventListener("visibilitychange", () => {
  if (document.hidden) music.hold("hidden");
  else music.release("hidden");
  if (document.hidden) {
    pauseTimer();
    persistDailyRun();
  } else if (!dialogOpen()) resumeTimer();
});
window.addEventListener("pagehide", persistDailyRun);

// ---------------------------------------------------------------- endings

function endGame(reason) {
  if (game.over) return;
  setUserPaused(false);
  els.clock.disabled = true;
  stopTicking();
  cancelInput();
  game.over = true;
  els.board.classList.add("over");
  const scoring = [...game.found.values()].filter((f) => f.kind === "word").length;
  const summary = `${plural(game.score, "point")} from ${plural(scoring, "word")}`;
  const lead = reason === "time" ? "Time's up!" : "Revealed.";
  announce(`${lead} ${summary}.`);
  if (game.mode === "daily") {
    showMessage("", "");
    els.clock.hidden = true;
    game.dailyPhase = "done";
    saveDailyResult(game.dailyDate, resultFromGame(game));
    clearDailyRun(game.dailyDate);
    dailyPeek = false;
    renderMode();
    renderDailyOverlay();
    els.dailyShare.focus({ preventScroll: true });
  } else {
    showMessage(`${lead} ${summary}`, "muted");
  }
  renderTally();
  if (settings.showCount) renderMissed();
}

function renderMissed() {
  if (!game.solution) return;
  const missed = game.solution.filter((w) => !game.found.has(w) && isCommon(dict, w));
  const obscure = game.solution.filter((w) => !game.found.has(w) && !isCommon(dict, w));
  els.missedLabel.textContent = missed.length ? `Missed (${missed.length})` : "You found them all!";
  els.missed.replaceChildren(...missed.map(makeChip));
  els.obscureLabel.textContent = plural(obscure.length, "more obscure word");
  els.obscure.replaceChildren(...obscure.map(makeChip));
  els.obscureMore.open = false;
  els.obscureMore.hidden = !obscure.length;
  els.missedGroup.hidden = false;
  els.empty.hidden = true;
  els.missedGroup.scrollIntoView({ block: "start", behavior: "smooth" });
}

// ------------------------------------------------------------- controls

function applyTheme() {
  document.documentElement.dataset.theme = settings.theme;
  // Match the browser toolbar on phones to the page background.
  const paper = getComputedStyle(document.documentElement).getPropertyValue("--paper").trim();
  if (paper) els.themeColor.setAttribute("content", paper);
}

function currentMode() {
  return game.mode === "daily" ? "daily" : "practice";
}

function landingPhase(phase = game.dailyPhase) {
  return phase === "ready" || phase === "resume";
}

function finishedPhase(phase = game.dailyPhase) {
  return phase === "done" || phase === "admire";
}

function renderMode() {
  const daily = currentMode() === "daily";
  els.app.dataset.mode = daily ? "daily" : "practice";
  if (daily && game.dailyPhase) els.app.dataset.dailyPhase = game.dailyPhase;
  else delete els.app.dataset.dailyPhase;
  els.app.classList.toggle("daily-landing", daily && landingPhase());
  els.app.classList.toggle("daily-peek", daily && dailyPeek);
  // Daily pause has no Show board — peeking would let you hunt with the clock stopped.
  els.peek.hidden = daily;
  renderTodayButton();
}

function renderTodayButton() {
  const today = puzzleDateLocal();
  if (els.todayNum) els.todayNum.textContent = String(Number(today.slice(-2)));
  const done = Boolean(getDailyResult(today));
  const label = done ? "Today’s result" : "Today’s puzzle";
  els.todayBtn.setAttribute("aria-label", done ? "View today’s puzzle result" : "Play today’s puzzle");
  els.todayBtn.title = label;
}

function renderDailyOverlay() {
  const daily = currentMode() === "daily";
  const phase = game.dailyPhase;
  if (!daily || phase === "playing") {
    els.dailyCard.hidden = true;
    els.dailyResults.hidden = true;
    if (els.dailyNew) els.dailyNew.hidden = true;
    els.play.classList.remove("daily-wait", "daily-done");
    els.app.classList.remove("daily-peek");
    if (!timer.userPaused) {
      els.play.classList.remove("paused", "peek");
      els.board.inert = false;
      els.found.inert = false;
    }
    return;
  }

  const showCard = !dailyPeek;
  const finish = phase === "done";
  els.dailyCard.hidden = !showCard;
  els.dailyResults.hidden = !(finishedPhase(phase) && dailyPeek);
  els.dailyResults.textContent = phase === "admire" ? "Hide board" : "Results";
  els.play.classList.toggle("paused", showCard && !finish);
  els.play.classList.toggle("peek", dailyPeek);
  els.play.classList.toggle("daily-done", finish && showCard);
  els.play.classList.toggle(
    "daily-wait",
    (landingPhase(phase) || (phase === "admire" && showCard)) && !dailyPeek,
  );
  els.board.inert = showCard && !finish;
  els.found.inert = showCard && !finish;
  els.app.classList.toggle("daily-peek", dailyPeek);

  const boardReady = game.tiles.length === DAILY_SIZE * DAILY_SIZE;
  if (els.dailyBlurb) els.dailyBlurb.hidden = !landingPhase(phase);
  if (landingPhase(phase)) {
    const resuming = phase === "resume";
    els.dailyTitle.textContent = resuming ? "Welcome back" : "Word Hunt";
    if (els.dailyBlurb) {
      els.dailyBlurb.textContent = resuming
        ? dailyResumeBlurb({
            words: scoringWordCount(game.found),
            remaining: timer.remaining,
          })
        : "Find words on today’s 4×4 board. You have one minute.";
    }
    els.dailySub.hidden = false;
    els.dailySub.textContent = formatPuzzleDate(game.dailyDate);
    els.dailyStats.hidden = true;
    els.dailyLongest.hidden = true;
    els.dailyWord.hidden = true;
    els.dailySkip.hidden = false;
    els.dailyGo.hidden = false;
    // Keep Start/Resume until the player actually taps. The board usually
    // arrives in a beat; swapping the label to Loading… made the button flash.
    els.dailyGo.disabled = pendingDailyStart && !boardReady;
    els.dailyGo.textContent =
      pendingDailyStart && !boardReady ? "Loading…" : resuming ? "Resume" : "Start";
    els.dailyShare.hidden = true;
    els.dailyPeekBtn.hidden = true;
    if (els.dailyNew) els.dailyNew.hidden = false;
  } else if (phase === "admire") {
    els.dailyTitle.textContent = "This day’s puzzle";
    els.dailySub.hidden = false;
    els.dailySub.textContent = `${formatPuzzleDate(game.dailyDate)} · look, but scores aren’t recorded`;
    els.dailyStats.hidden = true;
    els.dailyLongest.hidden = true;
    els.dailyWord.hidden = true;
    els.dailySkip.hidden = true;
    els.dailyGo.hidden = true;
    els.dailyShare.hidden = true;
    els.dailyPeekBtn.hidden = false;
    if (els.dailyNew) els.dailyNew.hidden = true;
  } else {
    const word = longestScoringWord(game.found);
    const longest = word.length;
    const shown = game.found.get(word)?.display || word;
    els.dailyTitle.textContent = dailyFinishTitle(game.score);
    els.dailySub.hidden = false;
    els.dailySub.textContent = formatPuzzleDate(game.dailyDate);
    els.dailyStats.hidden = false;
    els.dailyStats.textContent = plural(game.score, "point");
    if (longest) {
      els.dailyLongest.hidden = false;
      els.dailyLongest.textContent = `Longest word: ${longest} ${longest === 1 ? "letter" : "letters"}`;
      els.dailyWord.hidden = false;
      els.dailyWord.textContent = shown.toUpperCase();
    } else {
      els.dailyLongest.hidden = true;
      els.dailyWord.hidden = true;
    }
    els.dailySkip.hidden = true;
    els.dailyGo.hidden = true;
    els.dailyShare.hidden = false;
    els.dailyPeekBtn.hidden = false;
    if (els.dailyNew) els.dailyNew.hidden = true;
  }
}

function startDailyRound() {
  if (game.mode !== "daily" || !landingPhase()) return;
  if (game.tiles.length !== DAILY_SIZE * DAILY_SIZE) {
    pendingDailyStart = true;
    els.dailyGo.textContent = "Loading…";
    els.dailyGo.disabled = true;
    return;
  }
  const resuming = game.dailyPhase === "resume";
  pendingDailyStart = false;
  clearDailySkip();
  game.dailyPhase = "playing";
  dailyPeek = false;
  els.clock.disabled = false;
  els.clock.hidden = false;
  renderMode();
  renderDailyOverlay();
  showMessage("", "");
  announce(resuming ? "Timer resumed." : "Timer started. One minute.");
  persistDailyRun();
  if (!document.hidden && !dialogOpen()) resumeTimer();
  else els.clock.classList.add("paused");
}

function syncControls() {
  els.themes.elements.theme.value = settings.theme;
  els.controls.elements.size.value = String(settings.size);
  els.controls.elements.timer.value = String(settings.timer);
  els.optCount.checked = settings.showCount;
  els.optThree.checked = settings.allowThree;
  els.optBritish.checked = settings.british;
  renderTodayButton();
}

/**
 * Check before anything replaces the board. Resolves true for "New board",
 * false for "Keep playing" (or Esc, or a tap outside). A finished game, an
 * unused board, or the Daily start card has nothing to lose, so it doesn't ask.
 */
function confirmNewBoard({ toDaily = false } = {}) {
  if (game.over) return Promise.resolve(true);
  if (game.mode === "daily" && landingPhase()) return Promise.resolve(true);
  if (game.found.size === 0) return Promise.resolve(true);
  if (toDaily) {
    els.confirmNewTitle.textContent = "Start today’s puzzle?";
    els.confirmNewDesc.textContent = "This practice game will end.";
    els.confirmNewKeep.textContent = "Keep playing";
    els.confirmNewGo.textContent = "Start";
  } else {
    els.confirmNewTitle.textContent = "Start a new board?";
    els.confirmNewDesc.textContent = "This game will end and you'll get fresh letters.";
    els.confirmNewKeep.textContent = "Keep playing";
    els.confirmNewGo.textContent = "New board";
  }
  const d = els.confirmNew;
  return new Promise((resolve) => {
    d.returnValue = "";
    d.addEventListener("close", () => resolve(d.returnValue === "new"), { once: true });
    openDialog(d);
  });
}

els.controls.addEventListener("change", async (e) => {
  const { name, value } = e.target;
  if (name !== "size" && name !== "timer") return;
  if (game.mode === "daily") {
    syncControls();
    return;
  }
  if (!(await confirmNewBoard())) {
    syncControls(); // put the option back to what's being played
    return;
  }
  if (name === "size") settings.size = Number(value);
  else settings.timer = Number(value);
  saveSettings();
  newGame();
});
els.controls.addEventListener("submit", (e) => e.preventDefault());

els.todayBtn.addEventListener("click", async () => {
  persistDailyRun();
  if (!(await confirmNewBoard({ toDaily: true }))) return;
  settings.mode = "daily";
  saveSettings();
  enterDaily();
});

els.reroll.addEventListener("click", async () => {
  if (game.mode === "daily" && !finishedPhase()) return;
  if (!(await confirmNewBoard())) return;
  settings.mode = "practice";
  saveSettings();
  newGame();
});
els.reveal.addEventListener("click", () => endGame("reveal"));

els.themes.addEventListener("change", (e) => {
  if (e.target.name !== "theme") return;
  settings.theme = e.target.value;
  saveSettings();
  applyTheme();
});
els.themes.addEventListener("submit", (e) => e.preventDefault());

els.optBritish.addEventListener("change", async () => {
  if (game.mode === "daily") {
    settings.british = els.optBritish.checked;
    saveSettings();
    toast(
      settings.british
        ? "Saved for practice games: British spellings only"
        : "Saved for practice games: American spellings count too",
    );
    return;
  }
  if (!(await confirmNewBoard())) {
    els.optBritish.checked = settings.british;
    return;
  }
  settings.british = els.optBritish.checked;
  saveSettings();
  newGame(); // the rules changed, so start a fresh board under them
  toast(settings.british ? "New board: British spellings only" : "New board: American spellings count too");
});

els.optThree.addEventListener("change", async () => {
  if (game.mode === "daily") {
    settings.allowThree = els.optThree.checked;
    saveSettings();
    toast(
      settings.allowThree
        ? "Saved for practice games: 3-letter words count"
        : "Saved for practice games: 4+ letter words only",
    );
    return;
  }
  if (!(await confirmNewBoard())) {
    els.optThree.checked = settings.allowThree;
    return;
  }
  settings.allowThree = els.optThree.checked;
  saveSettings();
  newGame(); // the rules changed, so start a fresh board under them
  toast(settings.allowThree ? "New board: 3-letter words count" : "New board: 4+ letter words only");
});

els.optCount.addEventListener("change", () => {
  settings.showCount = els.optCount.checked;
  saveSettings();
  renderTally();
  if (game.over && settings.showCount) renderMissed();
  if (!settings.showCount) els.missedGroup.hidden = true;
});

function openDialog(d) {
  cancelInput();
  closeDefinition();
  pauseTimer();
  d.showModal();
}

for (const d of [els.help, els.settings, els.share, els.confirmNew, els.dailyHelp].filter(Boolean)) {
  d.addEventListener("close", () => {
    if (!dialogOpen() && !document.hidden) resumeTimer();
  });
  // A click on the backdrop (outside the dialog box) closes it.
  d.addEventListener("click", (e) => {
    if (e.target !== d) return;
    const r = d.getBoundingClientRect();
    const inside =
      e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    if (!inside) d.close();
  });
}

$("btn-help").addEventListener("click", () => openDialog(els.help));
$("btn-settings").addEventListener("click", () => openDialog(els.settings));
els.dailyNew?.addEventListener("click", () => openDialog(els.dailyHelp));

// ------------------------------------------------------- word path hints
// Hover over a word in the lists (or tab to it) to see where it is on the
// grid: the route you traced, or the first route found for a missed word.

let hintChip = null;
let hintSaved = null; // the status line before the hint replaced it
const pathCache = new Map(); // word -> all routes on this board

function routesFor(word) {
  if (!pathCache.has(word)) pathCache.set(word, findAllPaths(game.tiles, game.size, word, 50));
  return pathCache.get(word);
}

function samePath(a, b) {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

function showHint(chip) {
  if (input.dragging || input.path.length || timer.userPaused) return;
  const word = chip.dataset.word.toLowerCase();
  const routes = routesFor(word);
  const traced = game.found.get(word)?.path;
  const path = traced && routes.some((r) => samePath(r, traced)) ? traced : routes[0];
  if (!path) return;
  if (hintChip !== chip) clearHint();
  hintChip = chip;

  const on = new Set(path);
  const ends = new Set([path[0], path[path.length - 1]]);
  tileEls.forEach((el, i) => {
    el.classList.toggle("hint", on.has(i));
    el.classList.toggle("hint-end", ends.has(i));
  });
  const n = game.size;
  els.hintLine.setAttribute(
    "points",
    path.map((i) => `${(i % n) + 0.5},${Math.floor(i / n) + 0.5}`).join(" "),
  );
  els.board.classList.add("hinting");
  els.board.classList.toggle("hint-extra", Boolean(chip.closest("#extras")));

  const others = routes.length - 1;
  const more =
    others <= 0
      ? ""
      : routes.length >= 50
        ? "and 49+ other ways"
        : `and ${others} other ${others === 1 ? "way" : "ways"}`;
  if (!hintSaved) hintSaved = { cls: els.current.className, html: els.current.innerHTML };
  els.current.className = "current hint-msg";
  els.current.textContent = word.toUpperCase();
  if (more) {
    const span = document.createElement("span");
    span.className = "hint-more";
    span.textContent = more;
    els.current.append(" ", span);
  }
  return more;
}

function clearHint(chip = null) {
  if (!hintChip || (chip && chip !== hintChip)) return;
  hintChip = null;
  tileEls.forEach((el) => el.classList.remove("hint", "hint-end"));
  els.hintLine.setAttribute("points", "");
  els.board.classList.remove("hinting", "hint-extra");
  if (hintSaved) {
    els.current.className = hintSaved.cls;
    els.current.innerHTML = hintSaved.html;
    hintSaved = null;
  }
}

els.found.addEventListener("pointerover", (e) => {
  if (e.pointerType !== "mouse") return; // touch has no hover; a tap opens the definition
  const chip = e.target.closest(".chip");
  if (chip) showHint(chip);
});
els.found.addEventListener("pointerout", (e) => {
  const chip = e.target.closest(".chip");
  if (chip && !chip.contains(e.relatedTarget)) clearHint(chip);
});
// Keyboard users get the same hint when they tab onto a word.
els.found.addEventListener("focusin", (e) => {
  const chip = e.target.closest(".chip");
  if (!chip || !chip.matches(":focus-visible")) return;
  const more = showHint(chip);
  if (more !== undefined) announce(`${chip.dataset.word} highlighted on the grid${more ? ", " + more : ""}`);
});
els.found.addEventListener("focusout", (e) => {
  const chip = e.target.closest(".chip");
  if (chip) clearHint(chip);
});

// ------------------------------------------------------------ definitions

const hasPopover = typeof HTMLElement.prototype.showPopover === "function";
let defineFor = null; // the chip button whose definition is showing
let pressedOpenChip = null; // chip whose definition was open when pressed

function definitionOpen() {
  return hasPopover ? els.define.matches(":popover-open") : els.define.classList.contains("open");
}

function placeDefinition(chip) {
  const pop = els.define;
  const r = chip.getBoundingClientRect();
  const vw = document.documentElement.clientWidth;
  const vh = window.innerHeight;
  const w = pop.offsetWidth;
  const h = pop.offsetHeight;
  const left = Math.min(Math.max(8, r.left + r.width / 2 - w / 2), vw - w - 8);
  // Prefer above the word (the list sits low on the screen), else below.
  let top = r.top - h - 8;
  if (top < 8) top = Math.min(r.bottom + 8, vh - h - 8);
  pop.style.left = `${Math.round(left)}px`;
  pop.style.top = `${Math.round(Math.max(8, top))}px`;
}

function renderSenses(container, senses) {
  const ol = document.createElement("ol");
  for (const s of senses) {
    const li = document.createElement("li");
    const pos = document.createElement("i");
    pos.className = "pos";
    pos.textContent = s.pos;
    li.append(pos, " ", s.text);
    ol.append(li);
  }
  container.append(ol);
}

function setDefinitionBody(nodes) {
  els.defineBody.replaceChildren(...nodes);
  if (defineFor) placeDefinition(defineFor);
}

function para(text, cls) {
  const p = document.createElement("p");
  if (cls) p.className = cls;
  p.textContent = text;
  return p;
}

async function openDefinition(chip) {
  const word = chip.dataset.word;
  if (defineFor === chip) {
    // Open: close it. Already closed by light-dismiss (its toggle event
    // hasn't run yet): leave it closed.
    closeDefinition();
    return;
  }
  // Tapping the open word: light-dismiss has already closed it.
  if (pressedOpenChip === chip) {
    pressedOpenChip = null;
    return;
  }
  defineFor = chip;
  els.defineWord.textContent = word;
  els.defineLink.href = wiktionaryUrl(word);
  els.defineBody.replaceChildren(para("Looking it up…", "define-note"));
  chip.setAttribute("aria-expanded", "true");
  if (hasPopover) {
    if (!definitionOpen()) els.define.showPopover();
  } else {
    els.define.classList.add("open");
  }
  placeDefinition(chip);
  els.defineClose.focus({ preventScroll: true });

  try {
    const { senses, base } = await define(word);
    if (defineFor !== chip) return; // another word was opened meanwhile
    if (!senses.length) {
      setDefinitionBody([para("No definition found. Try the full entry below.", "define-note")]);
      return;
    }
    const frag = document.createElement("div");
    renderSenses(frag, senses);
    if (base) {
      const h = document.createElement("h3");
      h.textContent = base.word;
      frag.append(h);
      renderSenses(frag, base.senses);
    }
    setDefinitionBody([frag]);
  } catch (err) {
    console.warn(err);
    if (defineFor !== chip) return;
    setDefinitionBody([para("Couldn't reach Wiktionary. Check your connection.", "define-note")]);
  }
}

function closeDefinition() {
  if (!defineFor) return;
  if (hasPopover && definitionOpen()) els.define.hidePopover();
  else els.define.classList.remove("open");
}

// The popover may also close itself (tap outside, Esc): tidy up either way.
function onDefinitionClosed() {
  const chip = defineFor;
  defineFor = null;
  if (!chip) return;

  chip.setAttribute("aria-expanded", "false");
  if (els.define.contains(document.activeElement) && chip.isConnected) {
    chip.focus({ preventScroll: true });
  }
}

if (hasPopover) {
  els.define.addEventListener("toggle", (e) => {
    if (e.newState === "closed") onDefinitionClosed();
  });
} else {
  els.define.removeAttribute("popover");
  document.addEventListener("pointerdown", (e) => {
    if (definitionOpen() && !els.define.contains(e.target) && !e.target.closest?.(".chip")) {
      closeDefinition();
      onDefinitionClosed();
    }
  });
}

els.defineClose.addEventListener("click", () => {
  closeDefinition();
  if (!hasPopover) onDefinitionClosed();
});

// Note before light-dismiss runs whether the pressed word was already open.
els.found.addEventListener("pointerdown", (e) => {
  const chip = e.target.closest(".chip");
  pressedOpenChip = chip && chip === defineFor && definitionOpen() ? chip : null;
});

els.found.addEventListener("click", (e) => {
  const chip = e.target.closest(".chip");
  if (chip) openDefinition(chip);
});

window.addEventListener("resize", () => {
  if (defineFor && definitionOpen()) placeDefinition(defineFor);
});
els.found.addEventListener("scroll", () => closeDefinition(), { passive: true });

// ---------------------------------------------------------------- sharing

const SHARE_PARAMS = ["b", "t", "s", "m", "en", DAILY_PARAM];

function setDailyLink(date) {
  const url = new URL(location.href);
  SHARE_PARAMS.forEach((p) => url.searchParams.delete(p));
  url.searchParams.set(DAILY_PARAM, date);
  const next = url.pathname + url.search + url.hash;
  if (`${location.pathname}${location.search}${location.hash}` !== next) {
    history.replaceState(null, "", next);
  }
}

function dailySharePayload() {
  const url = new URL(location.pathname, location.origin);
  url.search = `${DAILY_PARAM}=${game.dailyDate || puzzleDateLocal()}`;
  const longest = longestWordLength(game.found);
  const text =
    game.dailyPhase === "done"
      ? `${dailyShareText({ date: game.dailyDate, score: game.score, longest })}\n${url.href}`
      : `🔎 WordHunt, ${formatPuzzleDateShort(game.dailyDate || puzzleDateLocal())}\n${url.href}`;
  return { url: url.href, text };
}

async function copyDailyShare() {
  const { text, url } = dailySharePayload();
  let copied = false;
  try {
    await navigator.clipboard.writeText(text);
    copied = true;
  } catch {
    copied = legacyCopy(text);
  }
  if (copied) {
    markCopied();
    toast(game.dailyPhase === "done" ? "Result copied. Share with friends!" : "Link copied. Send it to a friend!");
  } else {
    els.shareUrl.value = url;
    openDialog(els.share);
    els.shareUrl.focus();
    els.shareUrl.select();
  }
}

/** Link to this board with the current timer and, once you've scored,
 *  your points as the score to beat. */
function shareLink() {
  const url = new URL(location.pathname, location.origin);
  url.search = shareParams(
    game.tiles,
    game.size,
    settings.timer,
    game.score,
    game.minWord,
    game.british,
  );
  return url.href;
}

/** A fresh toss is no longer the shared board, so drop it from the address. */
function clearShareLink() {
  const url = new URL(location.href);
  if (!SHARE_PARAMS.some((p) => url.searchParams.has(p))) return;
  SHARE_PARAMS.forEach((p) => url.searchParams.delete(p));
  history.replaceState(null, "", url.pathname + url.search + url.hash);
}

/** The board in this page's address, if it was opened from a share link. */
function readShareLink() {
  const link = readShareParams(location.search);
  if (link.board) {
    link.board.target = link.target;
    link.board.minWord = link.minWord;
    link.board.british = link.british;
  }
  return link;
}

let toastTimer = 0;
function toast(text) {
  // One timer only: a quick second toast must not be blanked by the first
  // one's tidy-up.
  clearTimeout(toastTimer);
  els.toast.textContent = text;
  els.toast.classList.add("show");
  toastTimer = setTimeout(() => els.toast.classList.remove("show"), 2600);
}

let copiedTimer = 0;
function markCopied() {
  const btn = $("btn-share");
  clearTimeout(copiedTimer);
  btn.classList.add("copied");
  copiedTimer = setTimeout(() => btn.classList.remove("copied"), 1800);
}

/** Older copy route, for browsers that block the async clipboard API. */
function legacyCopy(text) {
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.setAttribute("readonly", "");
  ta.style.cssText = "position:fixed;opacity:0;pointer-events:none";
  document.body.append(ta);
  ta.select();
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  ta.remove();
  return ok;
}

$("btn-share").addEventListener("click", async () => {
  if (game.mode === "daily") {
    await copyDailyShare();
    return;
  }
  if (!game.tiles.length) return; // still waiting for the word list
  const link = shareLink();
  let copied = false;
  try {
    await navigator.clipboard.writeText(link);
    copied = true;
  } catch {
    copied = legacyCopy(link);
  }
  if (copied) {
    markCopied();
    toast(
      game.score > 0
        ? `Link copied, with ${plural(game.score, "point")} to beat!`
        : "Link copied. Send it to a friend!",
    );
  } else {
    // No clipboard access (old browser, or blocked): show the link to copy.
    els.shareUrl.value = link;
    openDialog(els.share);
    els.shareUrl.focus();
    els.shareUrl.select();
  }
});

// ------------------------------------------------------------------ music

const musicBtn = $("btn-music");

function renderMusic() {
  musicBtn.setAttribute("aria-pressed", settings.music ? "true" : "false");
}

if (music.available) {
  musicBtn.hidden = false;
  $("music-credit").hidden = false;
  renderMusic();
  // Left on last time: it starts at the first tap or key press.
  if (settings.music) music.setOn(true);
  musicBtn.addEventListener("click", () => {
    settings.music = !settings.music;
    saveSettings();
    renderMusic();
    music.setOn(settings.music);
    announce(settings.music ? "Music on" : "Music off");
  });
}

// ------------------------------------------------------------- full screen

const fsBtn = $("btn-fullscreen");
const root = document.documentElement;
const canFullscreen = Boolean(
  (document.fullscreenEnabled || document.webkitFullscreenEnabled) &&
    (root.requestFullscreen || root.webkitRequestFullscreen),
);
const fullscreenElement = () => document.fullscreenElement || document.webkitFullscreenElement;
// Already opened from the home screen, without browser bars.
const standalone =
  matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches ||
  navigator.standalone === true;

function renderFullscreen() {
  const on = Boolean(fullscreenElement());
  fsBtn.setAttribute("aria-pressed", on ? "true" : "false");
  fsBtn.title = on ? "Exit full screen" : "Full screen";
}

// iPhone (and anything else that can't actually go full screen): no icon.
fsBtn.hidden = !canFullscreen || standalone;
fsBtn.addEventListener("click", async () => {
  if (!canFullscreen) return;
  try {
    if (fullscreenElement()) {
      await (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    } else {
      await (root.requestFullscreen || root.webkitRequestFullscreen).call(root, {
        navigationUI: "hide",
      });
    }
  } catch {
    toast("Full screen isn't available here");
  }
});
document.addEventListener("fullscreenchange", renderFullscreen);
document.addEventListener("webkitfullscreenchange", renderFullscreen);
renderFullscreen();

els.dailyGo.addEventListener("click", startDailyRound);
els.dailySkip.addEventListener("click", leaveDailyForPractice);
els.dailyShare.addEventListener("click", () => copyDailyShare());
els.dailyPeekBtn.addEventListener("click", () => {
  dailyPeek = true;
  renderMode();
  renderDailyOverlay();
  announce("Showing the board.");
  els.dailyResults.focus({ preventScroll: true });
});
els.dailyResults.addEventListener("click", () => {
  dailyPeek = false;
  renderMode();
  renderDailyOverlay();
  els.dailyShare.focus({ preventScroll: true });
});

// ------------------------------------------------------------------ start

applyTheme();
const fromDaily = readDailyParam(location.search);
const fromLink = readShareLink();
if (fromDaily.daily) {
  settings.mode = "daily";
  saveSettings();
  syncControls();
  enterDaily(fromDaily.date, { fromLink: true });
  if (fromDaily.invalid) toast("That daily link didn't work. Here's today's puzzle.");
} else if (fromLink.board) {
  // Play the shared board at its size and timer, without saving them as
  // this player's own preferences.
  settings.mode = "practice";
  settings.size = fromLink.board.size;
  settings.timer = fromLink.timer;
  settings.allowThree = fromLink.minWord === 3;
  settings.british = fromLink.british;
  syncControls();
  newGame(fromLink.board);
  const target = fromLink.board.target;
  showMessage(target ? `${plural(target, "point")} to beat!` : "Shared board. Good luck!", "muted");
  announce(target ? `Shared board. ${plural(target, "point")} to beat.` : "Shared board. Good luck!");
} else if (fromLink.invalid) {
  syncControls();
  newGame();
  clearShareLink();
  showMessage("That link didn't work. New board!", "bad");
} else {
  const today = puzzleDateLocal();
  const offerDaily = shouldOpenDailyOnLoad({
    today,
    result: getDailyResult(today),
    skippedDate: loadDailySkip(),
  });
  settings.mode = offerDaily ? "daily" : "practice";
  saveSettings();
  syncControls();
  if (offerDaily) {
    els.play.classList.add("daily-wait", "paused");
    els.app.dataset.mode = "daily";
    const run = loadDailyRun();
    els.app.dataset.dailyPhase =
      run && run.date === today && (run.remaining ?? 0) > 0 ? "resume" : "ready";
    els.app.classList.toggle("daily-landing", true);
    enterDaily();
  } else newGame();
}
loadDictionary();
