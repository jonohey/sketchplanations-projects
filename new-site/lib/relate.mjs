// Finds what should hang next to each sketch: first the sketches it links to
// in its own words, then the ones that read most like it.
const STOP_WORDS = new Set(
  "the and are but for not you all any can had her was one our out has him his how its may new now old see two who did get let put say she too use about above after again also always another around because been before being between both cannot could does doing down during each even every from have having here into itself just know like made make many more most much never often only other over people really same should since some something sketch sketchplanations still such than that their them then there these they thing things this those through time under until used using very want ways well were what when where which while will with without work would your you're it's don't".split(
    " ",
  ),
);

const words = (text) =>
  (text.toLowerCase().match(/[a-z][a-z'’]{2,}/g) ?? []).filter(
    (word) => !STOP_WORDS.has(word),
  );

// Everything worth searching for in a text, once each, to keep the index small.
export const distinctWords = (text) => [...new Set(words(text))].join(" ");

function vectors(sketches) {
  const counts = sketches.map((sketch) => {
    const count = new Map();
    const add = (word, weight) =>
      count.set(word, (count.get(word) ?? 0) + weight);
    for (const word of words(sketch.title)) add(word, 3);
    for (const word of words(`${sketch.alt} ${sketch.text}`)) add(word, 1);
    for (const tag of sketch.tags) add(`#${tag}`, 2);
    return count;
  });
  const seenIn = new Map();
  for (const count of counts) {
    for (const word of count.keys())
      seenIn.set(word, (seenIn.get(word) ?? 0) + 1);
  }
  return counts.map((count) => {
    const vector = new Map();
    let length = 0;
    for (const [word, n] of count) {
      const weight =
        (1 + Math.log(n)) * Math.log(sketches.length / seenIn.get(word));
      vector.set(word, weight);
      length += weight * weight;
    }
    length = Math.sqrt(length) || 1;
    for (const [word, weight] of vector) vector.set(word, weight / length);
    return vector;
  });
}

/**
 * Adds `next` to every sketch: `count` neighbours, the last of which comes
 * from a different room so there is always a door out.
 */
export function relate(sketches, count = 5) {
  const vecs = vectors(sketches);
  const postings = new Map();
  vecs.forEach((vector, i) => {
    for (const [word, weight] of vector) {
      if (!postings.has(word)) postings.set(word, []);
      postings.get(word).push([i, weight]);
    }
  });

  sketches.forEach((sketch, i) => {
    const scores = new Float64Array(sketches.length);
    for (const [word, weight] of vecs[i]) {
      for (const [j, other] of postings.get(word)) scores[j] += weight * other;
    }
    sketches.forEach((other, j) => {
      if (sketch.links.has(other.uid)) scores[j] += 1;
    });
    scores[i] = -1;
    const ranked = [...scores.keys()].sort((a, b) => scores[b] - scores[a]);
    const next = ranked.slice(0, count - 1);
    const door = ranked.find(
      (j) => !next.includes(j) && j !== i && sketches[j].room !== sketch.room,
    );
    if (door !== undefined) next.push(door);
    sketch.next = next.map((j) => sketches[j]);
  });
}
