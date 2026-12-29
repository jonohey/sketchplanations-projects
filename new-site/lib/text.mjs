// Turning Prismic fields into HTML and URLs.

const ENTITIES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };

export const esc = (value) =>
  String(value ?? "").replace(/[&<>"]/g, (char) => ENTITIES[char]);

export const plainText = (blocks) =>
  blocks.map((block) => block.text).join(" ");

export function truncate(text, limit) {
  if (text.length <= limit) return text;
  return `${text.slice(0, text.lastIndexOf(" ", limit - 1))}…`;
}

// "food-and-drink" -> "Food and drink"
export function tagLabel(slug) {
  const short = { ux: "UX", ui: "UI", ai: "AI", uk: "UK", triz: "TRIZ" }[slug];
  if (short) return short;
  const words = slug.replaceAll("-", " ");
  return words[0].toUpperCase() + words.slice(1);
}

const LIVE_LINK =
  /^https?:\/\/(?:www\.)?sketchplanations\.com\/([a-z0-9-]+)\/?(?:[?#].*)?$/i;

// The uid of the sketch a link points at, or null if it isn't one of ours.
export function linkedUid(data, uids) {
  const uid =
    data.link_type === "Document" ? data.uid : data.url?.match(LIVE_LINK)?.[1];
  return uids.has(uid) ? uid : null;
}

function openTag(span, ctx) {
  if (span.type === "strong" || span.type === "em")
    return [`<${span.type}>`, `</${span.type}>`];
  if (span.type !== "hyperlink") return ["", ""];
  const uid = linkedUid(span.data, ctx.uids);
  if (uid) return [`<a href="${ctx.base}/${uid}">`, "</a>"];
  // Only ordinary web links get through; an older sketch URL still works
  // because the live site redirects it.
  if (!/^(https?|mailto):/i.test(span.data.url ?? "")) return ["", ""];
  return [`<a href="${esc(span.data.url)}">`, "</a>"];
}

const escText = (text) => esc(text).replaceAll("\n", "<br>");

// Spans can nest or overlap, so an inner span is clipped to its parent and
// whatever sticks out carries on after it.
function inline(text, spans, ctx, start = 0, end = text.length) {
  const queue = spans
    .filter((span) => span.end > span.start)
    .sort((a, b) => a.start - b.start || b.end - a.end);
  let html = "";
  let at = start;
  while (queue.length) {
    const span = queue.shift();
    const inner = [];
    const later = [];
    for (const other of queue) {
      if (other.start >= span.end) {
        later.push(other);
      } else {
        inner.push({ ...other, end: Math.min(other.end, span.end) });
        if (other.end > span.end) later.push({ ...other, start: span.end });
      }
    }
    const [open, close] = openTag(span, ctx);
    html += escText(text.slice(at, span.start));
    html += open + inline(text, inner, ctx, span.start, span.end) + close;
    at = span.end;
    queue.splice(
      0,
      queue.length,
      ...later.sort((a, b) => a.start - b.start || b.end - a.end),
    );
  }
  return html + escText(text.slice(at, end));
}

const BLOCK_TAGS = {
  heading1: "h2", // the page already has its h1
  heading2: "h2",
  heading3: "h3",
  preformatted: "pre",
};
const LIST_TAGS = { "list-item": "ul", "o-list-item": "ol" };

export function richText(blocks, ctx) {
  let html = "";
  let openList = null;
  for (const block of blocks) {
    const list = LIST_TAGS[block.type] ?? null;
    if (list !== openList) {
      if (openList) html += `</${openList}>`;
      if (list) html += `<${list}>`;
      openList = list;
    }
    if (!block.text?.trim()) continue;
    const tag = list ? "li" : (BLOCK_TAGS[block.type] ?? "p");
    html += `<${tag}>${inline(block.text, block.spans, ctx)}</${tag}>`;
  }
  return openList ? `${html}</${openList}>` : html;
}

// JPEG uploads are re-encoded as high-quality WebP because imgix's defaults
// smear flat colour and handwriting; the live site does the same.
export function imageUrl(image, width, extra = {}) {
  const url = new URL(image.url);
  url.searchParams.set("w", width);
  if (/\.jpe?g$/i.test(url.pathname)) {
    url.searchParams.set("auto", "format");
    url.searchParams.set("fm", "webp");
    url.searchParams.set("q", "90");
  }
  for (const [key, value] of Object.entries(extra))
    url.searchParams.set(key, value);
  return url.href;
}
