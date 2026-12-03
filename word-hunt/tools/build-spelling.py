#!/usr/bin/env python3
"""Build Word Hunt's British/American spelling lists from SCOWL (ESDB).

    python3 tools/build-spelling.py <scowl.db> <enable1.txt>

scowl.db comes from https://github.com/en-wl/wordlist (run `make` there).

Writes:
  words/us-only.txt  American spellings blocked in British English mode: words in
                the main list with no British (-ise) spelling tag, whose SCOWL
                group has a common British alternative (size <= 70), e.g.
                color, center, realize, traveled. tools/british-allow.txt
                lists exceptions that are never blocked.
  tools/gb-extra.txt Standard British spellings missing from the main list
                whose group has an American spelling the main list accepts,
                e.g. favourite (favorite). These count in both modes:
                tools/build-words.mjs merges them into the scoring words.
"""
import re
import sqlite3
import sys
from pathlib import Path

root = Path(__file__).resolve().parent.parent
db_path, enable_path = sys.argv[1], sys.argv[2]
db = sqlite3.connect(db_path)
alpha = re.compile(r"^[a-z]+$")


def lines(path):
    return [l.strip() for l in Path(path).read_text().splitlines()
            if l.strip() and not l.startswith("#")]


enable = {w for w in lines(enable_path) if len(w) >= 3}
allow = set(lines(root / "tools" / "british-allow.txt"))
common_b = {w for (w,) in db.execute(
    "select distinct word from scowl_v0 where size <= 70 and spelling = 'B'")}
standard_b = {w for (w,) in db.execute(
    "select distinct word from scowl_v0 where size <= 80 and spelling = 'B'"
    " and variant_level <= 1 and region in ('', 'GB')")}

spell, groups, group_common_b, group_us_known = {}, {}, set(), set()
for g, w, s in db.execute("select group_id, word, spelling from words_w_variant_info"):
    s = s.decode() if isinstance(s, bytes) else s
    if not w or not alpha.match(w):
        continue
    spell.setdefault(w, set()).add(s)
    groups.setdefault(w, set()).add(g)
    if s == "B" and w in common_b:
        group_common_b.add(g)
    if s == "A" and w in enable:
        group_us_known.add(g)

us_only = sorted(
    w for w in enable
    if w not in allow and w in spell and "A" in spell[w] and "B" not in spell[w]
    and groups[w] & group_common_b)
gb_extra = sorted(
    w for w in standard_b
    if alpha.match(w) and len(w) >= 3 and w not in enable
    and "A" not in spell.get(w, ()) and groups.get(w, set()) & group_us_known)

(root / "words" / "us-only.txt").write_text("\n".join(us_only) + "\n")
(root / "tools" / "gb-extra.txt").write_text("\n".join(gb_extra) + "\n")
print(f"us-only.txt: {len(us_only)} words")
print(f"gb-extra.txt: {len(gb_extra)} words")
