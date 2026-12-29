// The eight rooms of the gallery. Every category belongs to one room, and a
// sketch hangs in whichever room most of its categories belong to.
export const ROOMS = [
  {
    id: "mind",
    name: "The Mind",
    blurb: "Why we think, feel and behave the way we do.",
    wall: "#c9b3e6",
    figure: { name: "thinking-hard-person", width: 115, height: 194 },
    tags: "psychology bias effect emotions anxiety happiness wellbeing mindfulness habits sleep motivation wisdom resilience memory senses illusion mind reframe philosophy kindness advice goals starting inspiration purpose flow trust religion behavioral-economics social-engineering sociology thinking",
  },
  {
    id: "work",
    name: "Work and Teams",
    blurb: "Leading, planning and getting good things done together.",
    wall: "#f4bf4f",
    figure: { name: "team-table", width: 437, height: 260 },
    tags: "business management leadership product-management productivity entrepreneurship strategy marketing planning facilitation feedback software-development tech technology innovation ideas accountability communication sharing listening conflict skills time ai security privacy testing",
  },
  {
    id: "thinking",
    name: "Thinking Tools",
    blurb: "Frameworks, laws and numbers for untangling a problem.",
    wall: "#b9c3cc",
    figure: { name: "puzzling", width: 165, height: 289 },
    tags: "framework thinking-tool problem-solving data charts statistics metrics analytics mathematics law paradox eponym economics research questions risk measurement scale thought-experiment theory knowledge learning education teaching triz infographics venn-diagram whats-the-difference-between parable mnemonic",
  },
  {
    id: "science",
    name: "How the World Works",
    blurb: "Physics, planets, bodies and other marvels.",
    wall: "#9dbcf0",
    figure: {
      name: "person-kneeling-magnifying-glass",
      width: 238,
      height: 173,
    },
    tags: "science physics biology astronomy space moon sun planet earth chemistry geology volcanoes temperature energy sound waves ice health anatomy engineering invention climate sustainability air-quality seasons",
  },
  {
    id: "outdoors",
    name: "The Great Outdoors",
    blurb: "Weather, wildlife, mountains and maps.",
    wall: "#a9c96a",
    figure: { name: "backpacker-walking", width: 153, height: 235 },
    tags: "nature animals weather mountains hiking walking trees forest geography travel oceans water sea beach coastline maps navigation backpacking camping country japan london uk history politics government war culture fishing road transport cycling",
  },
  {
    id: "making",
    name: "The Studio",
    blurb: "Design, drawing and how to make things well.",
    wall: "#f09a86",
    figure: { name: "artist-painting-at-easel", width: 386, height: 302 },
    tags: "design drawing ux ui creativity art photography sketching visual-recording typography architecture colour products usability perspective animation film cameras beauty observation inclusion equity click-here improvisation",
  },
  {
    id: "words",
    name: "Words",
    blurb: "Language, stories and things worth quoting.",
    wall: "#86c9b8",
    figure: { name: "writing", width: 165, height: 204 },
    tags: "words language grammar writing storytelling quote metaphor books poem",
  },
  {
    id: "everyday",
    name: "Everyday Life",
    blurb: "Food, family, money and small improvements.",
    wall: "#f3abc6",
    figure: { name: "shopper-with-bags", width: 262, height: 248 },
    tags: "food-and-drink lifehack coffee parenting money relationships love sport games music christmas gift-giving kitchen tidying washing exercise running swimming endurance safety tip knots play social-media sneeze refresher podcast",
  },
].map((room) => ({ ...room, tags: room.tags.split(" ") }));

const FALLBACK = ROOMS.at(-1);
const roomByTag = new Map(
  ROOMS.flatMap((room) => room.tags.map((tag) => [tag, room])),
);

// These say what form a sketch takes, not what it is about.
const WEAK_TAGS = new Set(
  "podcast eponym quote effect law framework charts lifehack advice metaphor".split(
    " ",
  ),
);

export const hasRoom = (tag) => roomByTag.has(tag);
export const roomForTag = (tag) => roomByTag.get(tag) ?? FALLBACK;

export function roomForSketch(tags) {
  const scores = new Map();
  for (const tag of tags) {
    if (!hasRoom(tag)) continue;
    const room = roomForTag(tag);
    scores.set(room, (scores.get(room) ?? 0) + (WEAK_TAGS.has(tag) ? 0.4 : 1));
  }
  let best = FALLBACK;
  let bestScore = 0;
  for (const room of ROOMS) {
    if ((scores.get(room) ?? 0) > bestScore) {
      best = room;
      bestScore = scores.get(room);
    }
  }
  return best;
}
