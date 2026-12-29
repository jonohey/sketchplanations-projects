// Small ranked search. A match in the title counts for far more than one in
// the explanation.
const clean = (text) =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f’']/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

// "habits" should find "habit", and "procrastinating" "procrastination".
const stem = (word) =>
  word.length > 4
    ? word.replace(/(ations?|ating|ate|ings?|ies|es|s|ed|e)$/, "")
    : word;

const prepared = new WeakMap();

function prepare(sketch) {
  if (!prepared.has(sketch)) {
    prepared.set(sketch, {
      title: ` ${clean(sketch.title)}`,
      tags: ` ${clean(sketch.tags)}`,
      text: ` ${clean(sketch.text)}`,
    });
  }
  return prepared.get(sketch);
}

const FILLER = new Set(
  "a an and are for how in is of on or the to what why with".split(" "),
);

/** Sketches matching every word or, if there are none, any of the words. */
export function search(index, query) {
  const phrase = clean(query);
  const all = phrase.split(" ").filter(Boolean);
  const useful = all.filter((word) => !FILLER.has(word));
  const words = (useful.length ? useful : all).map(stem);
  if (!words.length) return [];
  const strict = rank(index, phrase, words, "every");
  return strict.length ? strict : rank(index, phrase, words, "some");
}

function rank(index, phrase, words, needed) {
  const scored = [];
  for (const sketch of index) {
    const { title, tags, text } = prepare(sketch);
    let score = title.includes(` ${phrase}`) ? 10 : 0;
    const scores = words.map(
      (word) =>
        (title.includes(` ${word}`) ? 6 : 0) +
        (tags.includes(` ${word}`) ? 3 : 0) +
        (text.includes(` ${word}`) ? 1 : 0),
    );
    if (scores[needed](Boolean)) {
      for (const wordScore of scores) score += wordScore;
      scored.push([score, sketch]);
    }
  }
  return scored.sort((a, b) => b[0] - a[0]).map(([, sketch]) => sketch);
}
