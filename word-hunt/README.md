# Word Hunt

Trace words across a fresh toss of letter dice. Drag through touching tiles
(sides and diagonals, no reusing or skipping a tile), let go to play the word.

- Practice: grids from 3×3 to 6×6, untimed or 1 / 2 / 3 minute timer, reroll whenever you like
- Daily puzzle: the same 4×4 for everyone on that **local** calendar date. The first visit of the day opens a landing (WORD mark, Word Hunt, a short how-to, **Start** / **Practice**, date in small type) if it isn’t done. **New here?** under the date opens **How to Play**, with mini boards showing a word that turns corners and one that zigzags on the diagonal. Practice goes to a free-play board; Start begins the one-minute timer. Closing the tab mid-round comes back to a **Welcome back** landing with words found, time left, **Resume** / **Practice**. Pause hides the board until you resume (no Show board, so you can’t peek). Later visits open a free-play board; a coloured calendar in the header opens **Today’s puzzle** (or **Today’s result** once you’ve played). From the result, **Reroll** starts a free-play board. Boards use the usual “enough words” filter. One recorded score per day on this device. Finish titles: Time's up (0), All done! (1–10), 👏 Bravo! (above 10), with the date, points, longest word on the card and the board still visible behind it. Share copies a Wordle-style card (`🔎 WordHunt, 2 Dec 26:` / `1pt, Longest word: 4 letters`) plus a `?d=YYYY-MM-DD` link. `/word-hunt/daily` (or `?d=today`) always opens today’s puzzle. Past dates can be viewed; the score can’t be redone.
- Mouse, touch or keyboard (type a word and press Enter, or arrow keys + Space)
- Names and slang are recorded in blue but score nothing
- Hover over (or tab to) a found or missed word to see its route on the grid:
  the one you traced, or the first one found, with "and 3 other ways" when
  there are more
- Tap any found (or missed) word to see its definition, fetched from
  Wiktionary on demand. Inflections like "jumped" also show the base word
- Share button copies a link to the current board (size, letters, timer and
  your score so far), so friends can play the same letters and see the
  points to beat. The link uses `?b=` plus a code with
  one shifted letter per tile, so it doesn't give the board away. It only
  appears in the address bar when you open someone's link
- Music button (speaker / muted speaker) plays "After the Practice" by Jono
  Hey on a loop, with fades. Off by default and remembered; the file only
  downloads when music is first turned on, and it rests while the timer is
  paused or the tab is hidden. Tracks are listed in `src/music.js`
- Full screen button (corner brackets), only where the browser can actually
  go full screen (desktop, Android, Safari on iPad). Hidden on iPhone. The
  manifest and icons in `icons/` still let a home-screen version open without
  browser bars
- Reroll, or changing the grid, timer or 3-letter rule, first asks "Start a
  new board?" (Keep playing / New board), except once a game has finished
  or no words have been found yet (so opening today’s puzzle from an
  unused board isn’t a confusing confirm)
- British English by default: American spellings (color, center, realize,
  traveled) score nothing and go in the "No points" list with a 🇺🇸;
  American words with a different British word (faucet, sidewalk, zucchini,
  from the hand-picked `words/us-words.txt`) score as normal with a 🇺🇸.
  Settings can turn British English off. Share links carry this as `en=gb`
  or `en=any`
- Words need 4+ letters by default; Settings can allow 3-letter words.
  Share links carry this rule (`m=3` or `m=4`) along with the board
- Optional (Settings): show how many words are on the board and reveal the
  ones you missed
- Common and obscure words: every dictionary word scores, but obscure ones
  (rare, old or technical: qoph, gomeril) aren't counted in "words on the
  board", and Reveal tucks them under a closed "31 more obscure words". The
  "enough words" check for new and daily boards counts only common words

Scoring: 3 letters (when allowed) and 4 letters 1, 5 letters 2, 6 letters 3, 7 letters 5, 8+ letters 11.
**Qu** is one tile and counts as two letters.

Plain HTML, CSS and JS modules — no build step. Serve the folder with any
static server, e.g. `python3 -m http.server` from the repo root.

## Files

| Path | What |
|------|------|
| `index.html`, `style.css` | Page and styles (mobile first; landscape phones get a side-by-side layout) |
| `src/logic.js` | Pure logic: dice, adjacency, scoring, word lookup, solver |
| `src/daily.js` | Daily puzzle: seeded board for a calendar date, share text, local score store |
| `src/main.js` | UI: drag + keyboard input, timer, word lists, dialogs, definition popover, daily overlay |
| `src/music.js` | Background music: track list, fades, pause handling |
| `music/` | Music files (AAC, ~96 kbps). Convert with `afconvert -f m4af -d aac -b 96000 in.wav out.m4a` |
| `src/define.js` | Fetches and caches definitions from Wiktionary's REST API |
| `words/words.txt`, `words/obscure.txt` | Common and obscure scoring words, front-coded (built by `tools/build-words.mjs`) |
| `words/extra.txt` | Zero-point names (capitalised) and slang (lowercase) |
| `words/custom-*.txt` | Hand edits, read when the game loads (see below) |
| `tools/` | Word list build scripts plus hand-written place and slang lists |
| `tests/` | `npm test` (Node 20+) |

## Word lists

- Scoring words: [ENABLE](https://github.com/dolph/dictionary/blob/master/enable1.txt)
  (public domain), 3+ letters, plus `tools/gb-extra.txt`. A word is common
  if it's in [SCOWL / ESDB](https://github.com/en-wl/wordlist) at size 50 or
  below (its medium dictionary); the rest go in `words/obscure.txt`.
- Names: Webster's Second International and `propernames` from `/usr/share/dict`
  (public domain), plus `tools/places.txt`, plus the 3,000 most common baby
  names in England and Wales 1996–2025 (`tools/first-names.txt`, made with
  `python3 tools/build-names.py babynames1996to2025.xlsx` from the
  [ONS dataset](https://www.ons.gov.uk/peoplepopulationandcommunity/birthsdeathsandmarriages/livebirths/datasets/babynamesinenglandandwalesfrom1996)).
  Contains public sector information licensed under the Open Government
  Licence v3.0. Names score nothing, like other proper nouns.
- Slang: `tools/slang.txt`.
- British/American spellings: built from [SCOWL / ESDB](https://github.com/en-wl/wordlist)
  by Kevin Atkinson (see `words/SCOWL-COPYRIGHT.txt`) with
  `python3 tools/build-spelling.py <scowl.db> <enable1.txt>`.
  `words/us-only.txt` lists American spellings blocked in British mode (only
  where a common British alternative exists; `tools/british-allow.txt` lists
  exceptions). `tools/gb-extra.txt` adds British spellings missing from
  ENABLE (favourite, pyjama), which count in both modes.
- Definitions: [Wiktionary](https://en.wiktionary.org/) (CC BY-SA), fetched
  live when a word is tapped; nothing is bundled.

### Editing words

Edit these directly; the game reads them when it loads, so there's nothing
to rebuild. One lowercase word per line; list plurals separately.

- `words/custom-common.txt`: add a missing word (ramen) or promote an
  obscure one. These score and count as common.
- `words/custom-obscure.txt`: demote a word that feels too rare, or add a
  rare word. These still score but aren't counted.
- `words/custom-removed.txt`: words that never count, not even as names.

### Rebuilding

Only needed to change the source lists (`tools/*.txt`) or where "common"
stops (`COMMON_SIZE` in `tools/build-words.mjs`). It needs Node 22.13+, ENABLE and a
SCOWL database:

```sh
curl -sSLO https://raw.githubusercontent.com/dolph/dictionary/master/enable1.txt
git clone --depth 1 https://github.com/en-wl/wordlist.git && make -C wordlist
node tools/build-words.mjs enable1.txt wordlist/scowl.db
```

The dice are an original set of 36, dealt from an English letter-frequency pool.
