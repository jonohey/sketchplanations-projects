import { ROOMS, roomForTag } from "./rooms.mjs";
import { esc, imageUrl, richText, tagLabel, truncate } from "./text.mjs";

export const BASE = "/gallery";
const LIVE = "https://sketchplanations.com";
const SUBSCRIBE = "https://sketchplanations.substack.com/subscribe";
const PODCAST = "https://podcast.sketchplanations.com/";
const PRINTS =
  "https://www.redbubble.com/people/sketchplanator/explore?asc=u&page=1&sortOrder=top%20selling";

const niceDate = (iso) =>
  new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

const number = (n) => n.toLocaleString("en-GB");

function picture(sketch, { sizes, priority = false, className = "" }) {
  const { width, height } = sketch.image.dimensions;
  const widths = [240, 400, 640, 900, 1300, 1800].filter((w) => w < width);
  if (width <= 1800) widths.push(width);
  const srcset = widths
    .map((w) => `${esc(imageUrl(sketch.image, w))} ${w}w`)
    .join(", ");
  return `<img${className && ` class="${className}"`} src="${esc(imageUrl(sketch.image, Math.min(900, width)))}" srcset="${srcset}" sizes="${sizes}" width="${width}" height="${height}" alt="${esc(sketch.alt)}"${priority ? ' fetchpriority="high"' : ' loading="lazy" decoding="async"'}>`;
}

const kit = ({ name, width, height }, className = "figure") =>
  `<img class="${className}" src="${BASE}/assets/kit/${name}@0.5x.png" width="${width}" height="${height}" alt="" loading="lazy" decoding="async">`;

const signupForm = (
  id,
  label,
) => `<form class="signup" action="${SUBSCRIBE}" target="_blank">
  <label for="${id}">${label}</label>
  <div class="field">
    <input id="${id}" type="email" name="email" placeholder="you@example.com" autocomplete="email" required>
    <button>Subscribe</button>
  </div>
</form>`;

const searchForm = (
  id,
  label,
) => `<form class="search" action="${BASE}/search" role="search">
  <label for="${id}">${label}</label>
  <div class="field">
    <input id="${id}" type="search" name="q" autocomplete="off" placeholder="Try “risk” or “teamwork”">
    <button>Search</button>
  </div>
</form>`;

// A sketch hung on a wall with its title underneath. The thumbnail repeats
// the title for screen readers, so it is left out of the reading order.
function hung(sketch, [phone, desktop]) {
  const sizes = `(min-width: 760px) ${Math.round(sketch.ratio * desktop)}px, ${Math.round(sketch.ratio * phone)}px`;
  return `<li class="hung" style="--ratio:${sketch.ratio.toFixed(3)}"><a href="${BASE}/${sketch.uid}">${picture({ ...sketch, alt: "" }, { sizes })}<span class="caption">${esc(sketch.title)}</span></a></li>`;
}

// `label` names the list, so a sketch opened from it can step through it.
// `heights` are roughly how tall sketches hang on phones and desktops.
const wallOf = (sketches, label, heights = [180, 280]) =>
  `<ul class="wall-of" data-list="${esc(label)}">${sketches.map((sketch) => hung(sketch, heights)).join("")}</ul>`;

function layout({ title, description, wall, main, path }) {
  const nav = [
    ["/categories", "Rooms"],
    ["/search", "Search"],
    ["/shop", "Shop"],
    ["/about", "About"],
  ]
    .map(
      ([href, text]) =>
        `<a href="${BASE}${href}"${href === path ? ' aria-current="page"' : ""}>${text}</a>`,
    )
    .join("");
  return `<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="robots" content="noindex, nofollow">
<link rel="icon" href="${BASE}/assets/favicon-32x32.png">
<link rel="preconnect" href="https://images.prismic.io">
<link rel="preload" href="${BASE}/assets/familjen-grotesk-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${BASE}/assets/style.css">
<script type="module" src="${BASE}/assets/app.js"></script>
</head>
<body style="--wall:${wall}">
<a class="skip" href="#main">Skip to content</a>
<header class="site-header">
  <a class="logo" href="${BASE}/"><img src="${BASE}/assets/logo.svg" width="960" height="149" alt="Sketchplanations home"></a>
  <nav aria-label="Main">${nav}<a href="${BASE}/archive" data-random>Surprise me</a></nav>
  <a class="button" href="${SUBSCRIBE}">Subscribe</a>
</header>
<main id="main">${main}</main>
<footer class="site-footer">
  <div class="footer-signup">${signupForm("footer-email", "A new sketch in your inbox every Sunday. Free.")}</div>
  <nav aria-label="Footer">
    <a href="${BASE}/categories">Rooms</a>
    <a href="${BASE}/archive">Every sketch</a>
    <a href="${LIVE}/big-ideas-little-pictures">Book</a>
    <a href="${LIVE}/explainer-kit">Explainer Kit</a>
    <a href="${PODCAST}">Podcast</a>
    <a href="${PRINTS}">Prints</a>
    <a href="${LIVE}/licence">Licence</a>
    <a href="${LIVE}/privacy">Privacy</a>
  </nav>
  <p>Drawn by Jono Hey since 2013. This is a trial of a new design; the current site is at <a href="${LIVE}">sketchplanations.com</a>.</p>
</footer>
</body>
</html>
`;
}

/* ---------- home ---------- */

const PROMPTS = [
  "trade-offs",
  "procrastination",
  "feedback",
  "risk",
  "habits",
  "teams",
];

const QUOTES = [
  "Every week it makes me smile and/or think. And so often, when I’m trying to explain a concept to someone, I think “wait, there was a Sketchplanation about that!” Then I just send the person a link.",
  "Even at the age of 91, I am learning a lot from your posts.",
  "I have used these to decisively win arguments at work.",
];

const shelf = () => `<ul class="shelf">
  <li><a href="${LIVE}/big-ideas-little-pictures"><img src="${BASE}/assets/book.webp" width="640" height="500" alt="" loading="lazy"><strong>Big Ideas Little Pictures</strong><span>135 sketches in one book. “This is such a cool book,” says Bill Gates.</span></a></li>
  <li><a href="${LIVE}/explainer-kit">${kit({ name: "person-designing-at-whiteboard", width: 334, height: 285 }, "")}<strong>The Explainer Kit</strong><span>250+ hand-drawn people, icons and metaphors for your own slides.</span></a></li>
  <li><a href="${PODCAST}"><img src="${BASE}/assets/podcast.webp" width="480" height="480" alt="" loading="lazy"><strong>The podcast</strong><span>Jono, Rob and Tom talk an idea through.</span></a></li>
  <li><a href="${PRINTS}">${kit({ name: "artist-painting-at-easel", width: 386, height: 302 }, "")}<strong>Prints</strong><span>Hang a favourite sketch on your own wall.</span></a></li>
</ul>`;

export function homePage(sketches, favourites) {
  const [latest] = sketches;
  const rooms = ROOMS.map((room) => {
    const inRoom = sketches.filter(
      (sketch) => sketch.room === room && sketch !== latest,
    );
    const picks = [
      ...inRoom.filter((sketch) => favourites.has(sketch.uid)),
      ...inRoom.filter((sketch) => !favourites.has(sketch.uid)),
    ].slice(0, 6);
    return `<section class="wall room" style="--wall:${room.wall}" aria-labelledby="room-${room.id}">
  <div class="room-sign">
    <h2 id="room-${room.id}"><a href="${BASE}/rooms/${room.id}">${room.name}</a></h2>
    <p>${room.blurb}</p>
    <a class="button" href="${BASE}/rooms/${room.id}">See all ${number(inRoom.length + (latest.room === room ? 1 : 0))}</a>
    ${kit(room.figure)}
  </div>
  ${wallOf(picks, room.name, [208, 256])}
</section>`;
  }).join("");

  return layout({
    title: "Sketchplanations: explaining the world one sketch at a time",
    description: "A gallery of hand-drawn sketches that make big ideas simple.",
    wall: latest.room.wall,
    path: "/",
    main: `<section class="wall entrance">
  <div class="entrance-text">
    <h1>Explaining the world one sketch at a time</h1>
    <p>${number(sketches.length)} hand-drawn ideas from psychology, science, work and everyday life.</p>
    ${signupForm("hero-email", "Get the next one on Sunday. Free.")}
    ${kit({ name: "giving-collecting-feedback", width: 297, height: 313 })}
  </div>
  <a class="latest" href="${BASE}/${latest.uid}" style="--ratio:${latest.ratio.toFixed(3)}">
    ${picture(latest, { sizes: "(min-width: 900px) 600px, 92vw", priority: true })}
    <span class="caption"><strong>${esc(latest.title)}</strong> The latest sketch</span>
  </a>
</section>
<section class="ask">
  ${searchForm("home-search", "What are you trying to explain?")}
  <ul>${PROMPTS.map((prompt) => `<li><a href="${BASE}/search?q=${encodeURIComponent(prompt)}">${prompt}</a></li>`).join("")}</ul>
</section>
${rooms}
<section class="plain" aria-labelledby="shop-title">
  <h2 id="shop-title">Exit through the gift shop</h2>
  ${shelf()}
</section>
<section class="plain" aria-labelledby="visitors-title">
  <h2 id="visitors-title">From the visitors’ book</h2>
  <div class="quotes">${QUOTES.map((quote) => `<blockquote>${quote}</blockquote>`).join("")}</div>
</section>`,
  });
}

/* ---------- one sketch ---------- */

export function sketchPage(sketch, { newer, older }, uids) {
  const { room, uid } = sketch;
  const fileName = `${uid}-sketchplanations`;
  const wide = imageUrl(sketch.image, 1600);
  const neighbours = sketch.next.map((next, i) => {
    const isDoor = i === sketch.next.length - 1 && next.room !== room;
    const note = isDoor
      ? `<span class="door" style="--wall:${next.room.wall}">Next door: ${next.room.name}</span>`
      : "";
    return `<li style="--ratio:${next.ratio.toFixed(3)}"><a href="${BASE}/${next.uid}">${picture({ ...next, alt: "" }, { sizes: "(min-width: 1024px) 180px, 40vw" })}<span class="caption">${esc(next.title)}</span>${note}</a></li>`;
  });
  const step = (target, rel, text) =>
    target
      ? `<a href="${BASE}/${target.uid}" rel="${rel}" data-step="${rel}">${text}</a>`
      : "";

  return layout({
    title: `${sketch.title} - Sketchplanations`,
    description: truncate(sketch.text, 160),
    wall: room.wall,
    main: `<article class="wall sketch" data-uid="${esc(uid)}">
  <header class="label-head">
    <p><a href="${BASE}/rooms/${room.id}">${room.name}</a></p>
    <h1>${esc(sketch.title)}</h1>
  </header>
  <div class="hang" style="--ratio:${sketch.ratio.toFixed(3)}">
    <a class="frame" href="${esc(wide)}" data-zoom>${picture(sketch, { sizes: "(min-width: 1024px) 50vw, 100vw", priority: true, className: "main-sketch" })}</a>
    <ul class="actions">
      <li><a class="button" href="${esc(imageUrl(sketch.image, 1600, { dl: `${fileName}.png`, fm: "png" }))}" data-download>Download</a></li>
      <li><button class="button quiet" data-copy-image="${esc(imageUrl(sketch.image, 1600, { fm: "png" }))}" hidden>Copy image</button></li>
      <li><button class="button quiet" data-share hidden>Share</button></li>
      ${sketch.podcast ? `<li><a class="button quiet" href="${esc(sketch.podcast)}">Listen</a></li>` : ""}
      ${sketch.prints ? `<li><a class="button quiet" href="${esc(sketch.prints)}">Print</a></li>` : ""}
    </ul>
    <p class="status" role="status"></p>
    <div class="thanks" hidden>
      <p><strong>It’s yours to use</strong> in slides, lessons and posts that aren’t commercial, with a credit. <a href="${LIVE}/licence">Licence</a> · <a href="${LIVE}/api/dl?uid=${esc(uid)}">High resolution</a></p>
      <p>Making slides? <a href="${LIVE}/explainer-kit">The Explainer Kit</a> has 250+ drawings like these.</p>
    </div>
    ${signupForm("sketch-email", "One new sketch every Sunday. Free.")}
  </div>
  <aside class="next-along" aria-labelledby="next-title">
    <h2 id="next-title">Next along the wall</h2>
    <ul>${neighbours.join("")}</ul>
  </aside>
  <div class="label-text">
    <nav class="steps" aria-label="Neighbouring sketches">${step(newer, "prev", "← Newer")}<span></span>${step(older, "next", "Older →")}</nav>
    <div class="prose">${richText(sketch.body, { uids, base: BASE })}</div>
    <ul class="tags">${sketch.tags.map((tag) => `<li><a href="${BASE}/categories/${tag}">${tagLabel(tag)}</a></li>`).join("")}</ul>
    <p class="published">Drawn by Jono Hey, <time datetime="${sketch.published.slice(0, 10)}">${niceDate(sketch.published)}</time></p>
  </div>
</article>`,
  });
}

/* ---------- lists ---------- */

export function listPage({
  name,
  blurb = "",
  room,
  sketches,
  figure,
  tags = [],
}) {
  return layout({
    title: `${name} - Sketchplanations`,
    description: `${number(sketches.length)} hand-drawn sketches: ${name}.`,
    wall: room.wall,
    main: `<section class="wall collection">
  <header>
    <div>
      <h1>${name}</h1>
      <p>${blurb || `Part of <a href="${BASE}/rooms/${room.id}">${room.name}</a>.`} ${number(sketches.length)} ${sketches.length === 1 ? "sketch" : "sketches"}.</p>
      ${tags.length ? `<ul class="tags">${tags.map(tagLink).join("")}</ul>` : ""}
    </div>
    ${figure ? kit(figure) : ""}
  </header>
  ${wallOf(sketches, name)}
</section>`,
  });
}

const tagLink = ([tag, count]) =>
  `<li><a href="${BASE}/categories/${tag}">${tagLabel(tag)} <small>${count}</small></a></li>`;

export const tagsInRoom = (room, tagCounts) =>
  tagCounts.filter(([tag]) => roomForTag(tag) === room);

export function roomsPage(tagCounts) {
  return layout({
    title: "Rooms - Sketchplanations",
    description: "Find sketches by topic, from psychology to weather.",
    wall: ROOMS[0].wall,
    path: "/categories",
    main: `<header class="plain"><h1>Eight rooms, ${tagCounts.length} topics</h1></header>${ROOMS.map(
      (room) => `<section class="wall directory" style="--wall:${room.wall}">
  ${kit(room.figure)}
  <div>
    <h2><a href="${BASE}/rooms/${room.id}">${room.name}</a></h2>
    <p>${room.blurb}</p>
    <ul class="tags">${tagsInRoom(room, tagCounts).map(tagLink).join("")}</ul>
  </div>
</section>`,
    ).join("")}`,
  });
}

export function archivePage(sketches) {
  const years = Map.groupBy(sketches, (sketch) => sketch.published.slice(0, 4));
  return layout({
    title: "Every sketch - Sketchplanations",
    description: `All ${number(sketches.length)} sketches, newest first.`,
    wall: ROOMS[0].wall,
    main: `<div class="plain archive"><h1>Every sketch</h1>
<p>All ${number(sketches.length)}, newest first.</p>
${[...years]
  .map(
    ([year, drawn]) =>
      `<section><h2>${year}</h2><ul data-list="${year}">${drawn.map((sketch) => `<li><a href="${BASE}/${sketch.uid}">${esc(sketch.title)}</a></li>`).join("")}</ul></section>`,
  )
  .join("")}</div>`,
  });
}

/* ---------- other pages ---------- */

export const searchPage = () =>
  layout({
    title: "Search - Sketchplanations",
    description: "Search every sketch.",
    wall: "#f4bf4f",
    path: "/search",
    main: `<section class="wall collection">
  <header><div><h1>Search the gallery</h1>${searchForm("q", "What are you trying to explain?")}</div>
  ${kit({ name: "person-looking-at-a-map", width: 214, height: 268 })}</header>
  <p class="status" role="status"></p>
  <ul class="wall-of" data-list="Search" data-results></ul>
  <noscript><p>Search needs JavaScript. You can <a href="${BASE}/archive">browse every sketch</a> instead.</p></noscript>
</section>`,
  });

export const shopPage = () =>
  layout({
    title: "Shop - Sketchplanations",
    description:
      "The Sketchplanations book, Explainer Kit, podcast and prints.",
    wall: "#f3abc6",
    path: "/shop",
    main: `<section class="plain"><h1>Gift shop</h1>
<p>Everything here helps keep the sketches free. You can also <a href="https://buymeacoffee.com/sketchplanator">buy Jono a coffee</a>.</p>
${shelf()}</section>`,
  });

export const aboutPage = () =>
  layout({
    title: "About - Sketchplanations",
    description: "Jono Hey explains the world through simple sketches.",
    wall: "#86c9b8",
    path: "/about",
    main: `<section class="wall about"><img src="${BASE}/assets/jono.webp" width="640" height="426" alt="Jono Hey gazing hopefully into the distance">
<div class="label-text prose"><h1>Hi, I’m Jono</h1>
<p>Sketchplanations is my project to explain the world through simple sketches.</p>
<p>In 2012 my sister bought me a book with a page every day for a year for a sketch. I used it to practise my drawing. When I finished it I needed a new challenge. So I set myself the challenge of explaining something with a sketch, as explaining is a handy skill.</p>
<p>Over 2013–14 I posted one sketchplanation a day. Since then I switched to one per week, and the quality improved.</p>
<h2>Using a sketch</h2>
<p>Please do! See the <a href="${LIVE}/licence">licence page</a> for details, including using sketches in your book.</p>
<p><a href="${LIVE}/about">Read the full story on the current site</a></p></div></section>`,
  });
