// Builds the whole gallery as static HTML into ../gallery.
import { cp, mkdir, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { FAVOURITES } from "./lib/favourites.mjs";
import { fetchSketches } from "./lib/prismic.mjs";
import { distinctWords, relate } from "./lib/relate.mjs";
import { ROOMS, hasRoom, roomForTag } from "./lib/rooms.mjs";
import * as pages from "./lib/templates.mjs";
import { imageUrl, tagLabel } from "./lib/text.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, "..", "gallery");

async function write(path, content) {
  const file = join(OUT, path);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, content);
}

const sketches = await fetchSketches();
relate(sketches);

const uids = new Set(sketches.map((sketch) => sketch.uid));
const byTag = new Map();
for (const sketch of sketches) {
  for (const tag of sketch.tags)
    byTag.set(tag, [...(byTag.get(tag) ?? []), sketch]);
}
const tagCounts = [...byTag]
  .map(([tag, tagged]) => [tag, tagged.length])
  .sort((a, b) => b[1] - a[1]);

const homeless = tagCounts.map(([tag]) => tag).filter((tag) => !hasRoom(tag));
if (homeless.length)
  console.warn(`Categories with no room yet: ${homeless.join(", ")}`);

await rm(OUT, { recursive: true, force: true });
await cp(join(HERE, "assets"), join(OUT, "assets"), { recursive: true });

const searchIndex = sketches.map((sketch) => ({
  uid: sketch.uid,
  title: sketch.title,
  tags: sketch.tags.join(" ").replaceAll("-", " "),
  text: distinctWords(`${sketch.alt} ${sketch.text}`),
  image: imageUrl(sketch.image, 400),
  ratio: Number(sketch.ratio.toFixed(3)),
}));

await Promise.all([
  write("index.html", pages.homePage(sketches, FAVOURITES)),
  write("categories/index.html", pages.roomsPage(tagCounts)),
  write("archive/index.html", pages.archivePage(sketches)),
  write("search/index.html", pages.searchPage()),
  write("shop/index.html", pages.shopPage()),
  write("about/index.html", pages.aboutPage()),
  write("search.json", JSON.stringify(searchIndex)),
  write("uids.json", JSON.stringify([...uids])),
  ...sketches.map((sketch, i) =>
    write(
      `${sketch.uid}/index.html`,
      pages.sketchPage(
        sketch,
        { newer: sketches[i - 1], older: sketches[i + 1] },
        uids,
      ),
    ),
  ),
  ...ROOMS.map((room) =>
    write(
      `rooms/${room.id}/index.html`,
      pages.listPage({
        ...room,
        room,
        sketches: sketches.filter((sketch) => sketch.room === room),
        tags: pages.tagsInRoom(room, tagCounts),
      }),
    ),
  ),
  ...tagCounts.map(([tag]) =>
    write(
      `categories/${tag}/index.html`,
      pages.listPage({
        name: tagLabel(tag),
        room: roomForTag(tag),
        sketches: byTag.get(tag),
      }),
    ),
  ),
]);

console.log(
  `Built ${sketches.length} sketches and ${tagCounts.length} categories into gallery/`,
);
