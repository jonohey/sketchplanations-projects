// Everything here is an extra: pages, links, downloads and sign-up all work
// without it (search is the one exception).
const BASE = "/gallery";
const $ = (selector, root = document) => root.querySelector(selector);

const loadJson = async (name) => (await fetch(`${BASE}/${name}.json`)).json();

async function surprise() {
  const uids = await loadJson("uids");
  location.href = `${BASE}/${uids[Math.floor(Math.random() * uids.length)]}`;
}

$("[data-random]").addEventListener("click", (event) => {
  if (event.metaKey || event.ctrlKey || event.shiftKey) return;
  event.preventDefault();
  surprise().catch(() => {
    location.href = event.target.href;
  });
});

/* ---------- lists: remember which one a sketch was opened from ---------- */

document.addEventListener("click", (event) => {
  const link = event.target.closest("a");
  const list = link?.closest("[data-list]");
  if (!list) {
    // Any other way of moving on, except stepping, leaves the list behind.
    if (link && !link.dataset.step && link.origin === location.origin) {
      sessionStorage.removeItem("trail");
    }
    return;
  }
  const uids = [...list.querySelectorAll("a")].map((a) =>
    a.pathname.split("/").at(-1),
  );
  const label = list.dataset.list;
  const back = location.pathname + location.search;
  sessionStorage.setItem("trail", JSON.stringify({ label, back, uids }));
});

function followTrail(uid) {
  const trail = JSON.parse(sessionStorage.getItem("trail") ?? "null");
  const at = trail?.uids.indexOf(uid) ?? -1;
  if (at < 0) return;
  const step = (target, rel, text) => {
    if (!target) return "";
    const link = document.createElement("a");
    link.href = `${BASE}/${target}`;
    link.dataset.step = rel;
    link.textContent = text;
    return link;
  };
  const back = document.createElement("a");
  back.href = trail.back;
  back.textContent = `${trail.label}, ${at + 1} of ${trail.uids.length}`;
  $(".steps").replaceChildren(
    step(trail.uids[at - 1], "prev", "← Previous"),
    back,
    step(trail.uids[at + 1], "next", "Next →"),
  );
}

/* ---------- one sketch ---------- */

function setUpActions(article) {
  const status = $(".status", article);
  const say = (message) => {
    status.textContent = message;
  };
  const thank = () => {
    $(".thanks", article).hidden = false;
  };

  $("[data-download]", article).addEventListener("click", thank);

  const copyButton = $("[data-copy-image]", article);
  if (window.ClipboardItem && navigator.clipboard?.write) {
    copyButton.hidden = false;
    copyButton.addEventListener("click", async () => {
      say("Copying…");
      try {
        // Safari only allows this if the item is given the promise, not the blob.
        const image = fetch(copyButton.dataset.copyImage).then((response) =>
          response.blob(),
        );
        await navigator.clipboard.write([
          new ClipboardItem({ "image/png": image }),
        ]);
        say("Copied. Paste it into your slides.");
        thank();
      } catch {
        say("Your browser blocked the copy. Download works instead.");
      }
    });
  }

  const shareButton = $("[data-share]", article);
  const canShare =
    Boolean(navigator.share) && matchMedia("(pointer: coarse)").matches;
  if (canShare || navigator.clipboard) {
    shareButton.hidden = false;
    if (!canShare) shareButton.textContent = "Copy link";
    shareButton.addEventListener("click", async () => {
      try {
        if (canShare) {
          await navigator.share({ title: document.title, url: location.href });
        } else {
          await navigator.clipboard.writeText(location.href);
          say("Link copied.");
        }
      } catch (error) {
        if (error.name !== "AbortError")
          say("That didn’t work. Copy the address bar instead.");
      }
    });
  }
}

function setUpZoom(article) {
  const link = $("[data-zoom]", article);
  link.addEventListener("click", (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    const dialog = document.createElement("dialog");
    dialog.className = "zoom";
    dialog.setAttribute("aria-label", "Larger sketch");
    const image = new Image();
    image.src = link.href;
    image.alt = $("img", link).alt;
    const close = document.createElement("button");
    close.className = "button";
    close.textContent = "Close";
    dialog.append(image, close);
    dialog.addEventListener("click", () => dialog.close());
    dialog.addEventListener("close", () => dialog.remove());
    document.body.append(dialog);
    dialog.showModal();
  });
}

const article = $("article[data-uid]");
if (article) {
  followTrail(article.dataset.uid);
  setUpActions(article);
  setUpZoom(article);
}

// Same shortcuts as the current site: arrows to step, R for a random sketch.
document.addEventListener("keydown", (event) => {
  if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
  if (event.target.closest("input, dialog, .next-along ul")) return;
  if (event.key === "ArrowLeft") $('[data-step="prev"]')?.click();
  if (event.key === "ArrowRight") $('[data-step="next"]')?.click();
  if (event.key === "r") surprise();
});

/* ---------- search ---------- */

const results = $("[data-results]");
if (results) {
  const { search } = await import("./search.js");
  const form = $("main .search");
  const input = $("input", form);
  const status = $("main .status");
  const index = await loadJson("search").catch(() => null);

  const card = (sketch) => {
    const item = document.createElement("li");
    item.className = "hung";
    item.style.setProperty("--ratio", sketch.ratio);
    const link = document.createElement("a");
    link.href = `${BASE}/${sketch.uid}`;
    const image = new Image(400, Math.round(400 / sketch.ratio));
    image.loading = "lazy";
    image.src = sketch.image;
    image.alt = "";
    const caption = document.createElement("span");
    caption.className = "caption";
    caption.textContent = sketch.title;
    link.append(image, caption);
    item.append(link);
    return item;
  };

  const show = () => {
    const query = input.value.trim();
    if (!index) {
      status.textContent = "Search couldn’t load. Refresh to try again.";
      return;
    }
    const found = query ? search(index, query) : [];
    results.replaceChildren(...found.slice(0, 60).map(card));
    results.dataset.list = `Search for “${query}”`;
    if (!query) status.textContent = "";
    else if (found.length === 0) {
      status.textContent = `Nothing for “${query}”. Try a broader word, or look through the rooms.`;
    } else if (found.length > 60) {
      status.textContent = `The 60 closest sketches for “${query}”.`;
    } else {
      status.textContent = `${found.length} ${found.length === 1 ? "sketch" : "sketches"} for “${query}”.`;
    }
    history.replaceState(
      null,
      "",
      query ? `?q=${encodeURIComponent(query)}` : location.pathname,
    );
  };

  input.value = new URLSearchParams(location.search).get("q") ?? "";
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    show();
  });
  let timer;
  input.addEventListener("input", () => {
    clearTimeout(timer);
    timer = setTimeout(show, 150);
  });
  show();
  if (!input.value) input.focus({ preventScroll: true });
}
