import { roomForSketch } from "./rooms.mjs";
import { linkedUid, plainText } from "./text.mjs";

const API = "https://sketchplanations.cdn.prismic.io/api/v2";

async function getJson(url) {
  const response = await fetch(url);
  if (!response.ok)
    throw new Error(`Prismic returned ${response.status} for ${url}`);
  return response.json();
}

async function getAllByType(ref, type) {
  const pageUrl = (page) => {
    const query = new URLSearchParams({
      ref,
      q: `[[at(document.type,"${type}")]]`,
      pageSize: "100",
      page: String(page),
    });
    return `${API}/documents/search?${query}`;
  };
  const first = await getJson(pageUrl(1));
  const rest = await Promise.all(
    Array.from({ length: first.total_pages - 1 }, (_, i) =>
      getJson(pageUrl(i + 2)),
    ),
  );
  return [first, ...rest].flatMap((page) => page.results);
}

/** Every published sketch, newest first, in the shape the templates use. */
export async function fetchSketches() {
  const { refs } = await getJson(API);
  const { ref } = refs.find((candidate) => candidate.isMasterRef);
  const [docs, tagDocs] = await Promise.all([
    getAllByType(ref, "sketchplanation"),
    getAllByType(ref, "tag"),
  ]);
  const tagById = new Map(
    tagDocs.map((doc) => [doc.id, doc.uid ?? doc.slugs[0]]),
  );
  const uids = new Set(docs.map((doc) => doc.uid));

  return docs
    .map(({ uid, data }) => {
      const tags = [
        ...new Set(
          data.tags.map(({ tag }) => tagById.get(tag?.id)).filter(Boolean),
        ),
      ];
      const spans = data.body.flatMap((block) => block.spans ?? []);
      return {
        uid,
        title: data.title,
        body: data.body,
        text: plainText(data.body),
        image: data.image,
        alt: data.image.alt || data.title,
        ratio: data.image.dimensions.width / data.image.dimensions.height,
        published: data.published_at,
        prints: data.redbubble_link_url,
        podcast: data.podcast_link_url,
        tags,
        room: roomForSketch(tags),
        links: new Set(
          spans
            .filter((span) => span.type === "hyperlink")
            .map((span) => linkedUid(span.data, uids))
            .filter(Boolean),
        ),
      };
    })
    .sort((a, b) => b.published.localeCompare(a.published));
}
