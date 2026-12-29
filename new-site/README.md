# The Gallery: a trial redesign of sketchplanations.com

A complete alternative version of the site, for trying out next to the real one. Every sketch hangs on a painted wall in one of eight rooms, and its neighbours are always in view.

It reads the same published Prismic content as the live site and never writes to it.

## Run it

```bash
npm run build   # fetches from Prismic, writes ../gallery (about 5 seconds, no dependencies)
npm test
cd .. && python3 -m http.server 8330   # then open http://localhost:8330/gallery/
```

`gallery/` is generated and not in git. Vercel builds it on each deploy, using `vercel.json` in the repo root. Content is a snapshot from that moment, so redeploy to pick up new sketches.

## Where things are

| File                 | What it does                                                             |
| -------------------- | ------------------------------------------------------------------------ |
| `lib/rooms.mjs`      | The eight rooms: names, wall colours and which categories belong to each |
| `lib/favourites.mjs` | Sketches shown first on the front page                                   |
| `lib/relate.mjs`     | Chooses "Next along the wall" from links in the text and similar wording |
| `lib/templates.mjs`  | The HTML for every page                                                  |
| `assets/`            | Styles, client script, search, font and Explainer Kit art                |

## Keeping it out of Google

Every page has a `noindex, nofollow` meta tag, and `vercel.json` sends the same as an `X-Robots-Tag` header. There is deliberately no canonical tag, sitemap or structured data, because pairing `noindex` with a canonical to the live page sends Google mixed signals. Nothing on the live site should link here.

## If this replaces the live site

- Keep every URL. Slugs for sketches and categories already match the live site; only the `/gallery` prefix goes.
- Bring back what was left out on purpose: canonical tags, structured data, Open Graph tags, sitemap, RSS, `llms.txt`, redirects, analytics and cookie consent.
- Remove `noindex` from the pages and from `vercel.json`.
- Still served by the current site and only linked from here: book, Explainer Kit, licence, privacy, `/books` and high-resolution downloads.
