import assert from "node:assert/strict";
import { test } from "node:test";

import { search } from "../assets/search.js";
import { relate } from "../lib/relate.mjs";
import { ROOMS, roomForSketch } from "../lib/rooms.mjs";
import { sketchPage } from "../lib/templates.mjs";
import { imageUrl, richText, tagLabel, truncate } from "../lib/text.mjs";

const ctx = { uids: new Set(["murphys-law"]), base: "/gallery" };
const link = (start, end, url) => ({
  type: "hyperlink",
  start,
  end,
  data: { url },
});
const image = {
  url: "https://images.prismic.io/s/a.png?auto=format%2Ccompress",
  dimensions: { width: 1000, height: 800 },
};

const makeSketch = (uid, text, tags) => ({
  uid,
  title: uid,
  text,
  tags,
  image,
  alt: `Drawing of ${uid}`,
  ratio: 1.25,
  published: "2026-12-27T12:00:00+0000",
  body: [{ type: "paragraph", text, spans: [] }],
  links: new Set(),
  room: roomForSketch(tags),
});

test("links to our own sketches stay in the gallery, others go out", () => {
  const text = "See Murphy and an old one";
  const html = richText(
    [
      {
        type: "paragraph",
        text,
        spans: [
          link(4, 10, "https://www.sketchplanations.com/murphys-law/"),
          link(18, 25, "https://sketchplanations.com/renamed-since"),
        ],
      },
    ],
    ctx,
  );
  assert.equal(
    html,
    '<p>See <a href="/gallery/murphys-law">Murphy</a> and an <a href="https://sketchplanations.com/renamed-since">old one</a></p>',
  );
});

test("rich text escapes content and drops script links", () => {
  const html = richText(
    [
      {
        type: "paragraph",
        text: "<b> & go",
        spans: [link(6, 8, "javascript:alert(1)")],
      },
    ],
    ctx,
  );
  assert.equal(html, "<p>&lt;b&gt; &amp; go</p>");
});

test("nested and overlapping spans produce valid HTML", () => {
  const spans = [
    { type: "strong", start: 0, end: 4 },
    { type: "em", start: 2, end: 6 },
  ];
  assert.equal(
    richText([{ type: "paragraph", text: "abcdef", spans }], ctx),
    "<p><strong>ab<em>cd</em></strong><em>ef</em></p>",
  );
});

test("list items are grouped and headings never repeat the h1", () => {
  const block = (type, text) => ({ type, text, spans: [] });
  assert.equal(
    richText(
      [
        block("heading1", "H"),
        block("list-item", "a"),
        block("list-item", "b"),
        block("o-list-item", "c"),
      ],
      ctx,
    ),
    "<h2>H</h2><ul><li>a</li><li>b</li></ul><ol><li>c</li></ol>",
  );
});

test("text helpers", () => {
  assert.equal(truncate("one two three", 9), "one two…");
  assert.equal(tagLabel("food-and-drink"), "Food and drink");
  assert.equal(tagLabel("ux"), "UX");
  assert.match(
    imageUrl({ url: "https://x.io/a.jpg?auto=compress" }, 400),
    /fm=webp/,
  );
});

test("a sketch hangs in the room most of its topics belong to", () => {
  assert.equal(roomForSketch(["psychology", "bias", "design"]).id, "mind");
  assert.equal(roomForSketch(["framework", "design"]).id, "making");
  assert.equal(roomForSketch([]).id, "everyday");
});

test("no category is claimed by two rooms", () => {
  const tags = ROOMS.flatMap((room) => room.tags);
  assert.deepEqual(
    tags.filter((tag, i) => tags.indexOf(tag) !== i),
    [],
  );
});

test("ink on every wall meets WCAG AA", () => {
  const luminance = (hex) => {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  for (const { id, wall } of ROOMS) {
    const ratio = (luminance(wall) + 0.05) / (luminance("#1f1d1a") + 0.05);
    assert.ok(ratio >= 4.5, `${id} is only ${ratio.toFixed(1)}:1`);
  }
});

test("neighbours put linked sketches first and end with another room", () => {
  const sketches = [
    makeSketch("tides", "moon gravity pulls ocean water", ["physics"]),
    makeSketch("gravity", "gravity pulls planets", ["physics"]),
    makeSketch("orbits", "planets circle stars", ["physics"]),
    makeSketch("murphys-law", "anything wrong goes wrong", ["psychology"]),
  ];
  sketches[0].links.add("orbits");
  relate(sketches, 3);
  assert.deepEqual(
    sketches[0].next.map((sketch) => sketch.uid),
    ["orbits", "gravity", "murphys-law"],
  );
});

test("sketch pages stay out of search but keep the text and alt", () => {
  const sketch = {
    ...makeSketch("tides", "Why the sea moves", ["physics"]),
    next: [],
  };
  const html = sketchPage(sketch, {}, new Set());
  assert.match(html, /<meta name="robots" content="noindex, nofollow">/);
  assert.doesNotMatch(html, /rel="canonical"|ld\+json/);
  assert.match(html, /<h1>tides<\/h1>/);
  assert.match(html, /Why the sea moves/);
  assert.match(html, /alt="Drawing of tides"/);
});

test("search ranks titles first and forgives word endings", () => {
  const index = [
    {
      title: "Eat the frog",
      tags: "productivity",
      text: "Beat procrastination early",
    },
    { title: "Structured procrastination", tags: "", text: "" },
    { title: "Tides", tags: "physics", text: "" },
  ];
  assert.deepEqual(
    search(index, "procrastinating").map(({ title }) => title),
    ["Structured procrastination", "Eat the frog"],
  );
  assert.deepEqual(
    search(index, "how to explain tides").map(({ title }) => title),
    ["Tides"],
    "falls back to any word when nothing has them all",
  );
  assert.deepEqual(search(index, "?!"), []);
});
