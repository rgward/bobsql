(() => {
  "use strict";
  const root = document.getElementById("deck-search");
  if (!root) return;
  const Search = window.DeckSearch;
  const PAGE_SIZE = 20;
  const RECENT = Number(root.dataset.recent) || 10;
  const OTHER = "SQL and data";
  const byId = id => document.getElementById(id);
  const query = byId("deck-query");
  const conference = byId("deck-conference");
  const year = byId("deck-year");
  const sort = byId("deck-sort");
  const status = byId("deck-search-status");
  const chips = byId("deck-categories");
  const heading = byId("deck-heading");
  const count = byId("deck-count");
  const results = byId("deck-results");
  const more = byId("deck-more");
  const browse = byId("deck-browse");
  const fallback = document.querySelector(".deck-fallback");
  const fold = Search ? Search.fold : value => String(value).toLowerCase();
  const element = (tag, text, className) => {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  };
  const categoriesOf = deck => deck.technologies.length ? deck.technologies : [OTHER];
  const categorySlug = name => fold(name || "all").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const NEW_DAYS = 45;
  const formatDate = value => new Date(`${value}T00:00:00Z`)
    .toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });
  const formatSize = bytes => bytes >= 1024 ** 3 ? `${(bytes / 1024 ** 3).toFixed(1)} GB`
    : `${Math.max(1, Math.round(bytes / 1024 ** 2))} MB`;
  const plural = (number, word) => `${number} ${word}${number === 1 ? "" : "s"}`;
  const quote = text => `\u201c${text}\u201d`;
  const getJson = path => fetch(new URL(path, document.baseURI)).then(response => {
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json();
  });

  let decks = [];
  let byDeckId = new Map();
  let category = "";
  let browsing = false;
  let limit = PAGE_SIZE;
  let engine = null;
  let indexFailed = !Search;
  let indexRequest = null;
  let timer = 0;

  // The slide-word index is about 0.9 MB compressed, so it loads only when someone searches.
  const loadIndex = () => {
    if (indexRequest || !Search) return;
    indexRequest = getJson(root.dataset.index)
      .then(index => { engine = Search.createEngine(index); })
      .catch(() => { indexFailed = true; })
      .then(() => { if (query.value.trim()) render(); });
  };

  // Used until the index loads, or if it cannot: titles, events, file names, and categories only.
  const metadataMatcher = text => {
    const include = [], exclude = [];
    for (const match of fold(text).matchAll(/(-?)"([^"]*)"?|(\S+)/g)) {
      let word = match[3] === undefined ? match[2] : match[3];
      let negated = match[1] === "-";
      if (match[3] !== undefined && word.length > 1 && word.startsWith("-")) [word, negated] = [word.slice(1), true];
      word = word.trim();
      if (word) (negated ? exclude : include).push(word);
    }
    return deck => include.every(word => deck.metaText.includes(word)) && !exclude.some(word => deck.metaText.includes(word));
  };

  const compute = () => {
    const text = query.value;
    const searching = Boolean(text.trim());
    const inEventAndYear = deck => (!conference.value || deck.conference === conference.value) &&
      (!year.value || deck.year === year.value);
    let entries, notes = null, partial = false;
    if (!searching) {
      entries = decks.filter(inEventAndYear).map(deck => ({ deck }));
    } else if (engine) {
      const result = engine.search(text);
      notes = result.notes;
      const found = result.hits.map(hit => ({ deck: byDeckId.get(hit.id), hit }))
        .filter(entry => entry.deck && inEventAndYear(entry.deck));
      entries = found.filter(entry => entry.hit.matched === result.clauses);
      if (!entries.length && result.clauses > 1) {
        entries = found.filter(entry => entry.hit.matched > 0);
        partial = entries.length > 0;
      }
    } else {
      const matches = metadataMatcher(text);
      entries = decks.filter(deck => inEventAndYear(deck) && matches(deck)).map(deck => ({ deck }));
    }
    const counts = new Map();
    for (const { deck } of entries) {
      for (const name of categoriesOf(deck)) counts.set(name, (counts.get(name) || 0) + 1);
    }
    const total = entries.length;
    entries = entries.filter(({ deck }) => !category || categoriesOf(deck).includes(category));
    if (!searching || sort.value === "newest") entries.sort((a, b) => a.deck.position - b.deck.position);
    return { searching, entries, counts, total, notes, partial, text: text.trim() };
  };

  const row = ({ deck, hit }) => {
    const item = element("li", null, "deck-item");
    const categories = categoriesOf(deck);
    item.dataset.category = categorySlug(categories[0]);
    const showYear = deck.year !== "Undated" && !deck.conference.includes(deck.year);
    const event = [deck.conference, showYear ? deck.year : ""].filter(Boolean).join(" ");
    const top = element("div", null, "deck-card-top");
    top.append(element("span", event, "deck-event"));
    if (deck.updated) {
      const when = element("time", formatDate(deck.updated), "deck-date");
      when.dateTime = deck.updated;
      top.append(when);
    }
    if (deck.updated && Date.now() - Date.parse(`${deck.updated}T00:00:00Z`) < NEW_DAYS * 864e5) {
      top.append(element("span", "New", "deck-new"));
    }
    const link = element("a", null, "deck-title");
    link.href = deck.download ? deck.download.url : deck.collectionUrl;
    if (hit && hit.terms.size) {
      for (const part of Search.segments(deck.title, term => hit.terms.has(term))) {
        link.append(part.mark ? element("mark", part.text) : document.createTextNode(part.text));
      }
    } else {
      link.textContent = deck.title;
    }
    const tags = element("span", null, "deck-chips");
    for (const name of categories) {
      const tag = element("span", name, "deck-chip");
      tag.dataset.category = categorySlug(name);
      tags.append(tag);
    }
    item.append(top, link, tags);
    if (hit && hit.mask) item.append(element("span", `Matched in ${Search.fieldNames(hit.mask).join(", ")}`, "deck-match"));
    const foot = element("div", null, "deck-card-foot");
    const button = (url, label, size, className) => {
      const anchor = element("a", null, className);
      anchor.href = url;
      anchor.append(element("span", label));
      if (size) anchor.append(element("span", formatSize(size), "deck-size"));
      return anchor;
    };
    if (deck.download) {
      foot.append(button(deck.download.url, "Download PPTX", deck.download.size, "deck-download"));
    } else if (deck.newerVersion) {
      foot.append(element("span", "Earlier version", "deck-earlier"),
        button(deck.newerVersion.url, `Get newest (${deck.newerVersion.conference})`, deck.newerVersion.size,
          "deck-download"));
    } else {
      foot.append(button(deck.collectionUrl, "Open OneDrive archive", 0, "deck-archive"));
    }
    const place = element("details", null, "deck-location");
    place.append(element("summary", "Where is this in OneDrive?"),
      element("p", `Folder: ${deck.sourceFolder || "Main collection"}\nFile: ${deck.filename}`));
    foot.append(place);
    item.append(foot);
    return item;
  };

  const chipButtons = new Map();
  const buildChips = () => {
    const totals = new Map();
    for (const deck of decks) for (const name of categoriesOf(deck)) totals.set(name, (totals.get(name) || 0) + 1);
    const names = [...totals.keys()].sort((a, b) => (a === OTHER) - (b === OTHER) || totals.get(b) - totals.get(a) || a.localeCompare(b));
    for (const name of ["", ...names]) {
      const button = element("button", null, "deck-category");
      button.type = "button";
      button.dataset.category = categorySlug(name);
      const label = element("span", name || "All");
      const number = element("span", null, "deck-category-count");
      button.append(label, number);
      button.addEventListener("click", () => {
        category = category === name ? "" : name;
        limit = PAGE_SIZE;
        render();
      });
      chipButtons.set(name, { button, number });
      chips.append(button);
    }
  };

  const describe = view => {
    const messages = [];
    if (view.searching && !engine) {
      messages.push(indexFailed
        ? "The slide-word index could not load, so only titles, events, file names, and categories are searched."
        : "Loading the slide-word index; showing title and event matches until it is ready.");
    }
    if (view.notes) {
      for (const [word, close] of view.notes.fuzzy) messages.push(`No exact match for ${quote(word)}; included close spellings such as ${close.map(quote).join(", ")}.`);
      if (view.notes.missing.length && (view.partial || !view.total)) {
        messages.push(`No presentation contains ${view.notes.missing.map(quote).join(" or ")}${view.partial ? "; showing decks that match the other words" : ""}.`);
      }
      if (view.notes.ignored.length) messages.push(`Ignored common words: ${view.notes.ignored.join(", ")}.`);
    }
    status.textContent = messages.join(" ");
  };

  const saveState = () => {
    const params = new URLSearchParams();
    if (query.value.trim()) params.set("search", query.value);
    if (category) params.set("category", category);
    if (conference.value) params.set("event", conference.value);
    if (year.value) params.set("year", year.value);
    if (sort.value) params.set("sort", sort.value);
    if (browsing) params.set("all", "1");
    const search = params.toString();
    history.replaceState(history.state, "", `${location.pathname}${search ? `?${search}` : ""}${location.hash}`);
  };

  const render = () => {
    const view = compute();
    const filtering = Boolean(category || conference.value || year.value);
    const recent = !view.searching && !filtering && !browsing;
    describe(view);
    saveState();
    sort.disabled = !view.searching;
    for (const [name, { button, number }] of chipButtons) {
      button.setAttribute("aria-pressed", String(name === category));
      number.textContent = String(name ? view.counts.get(name) || 0 : view.total);
    }
    results.replaceChildren();
    results.classList.toggle("deck-recent", Boolean(recent));
    more.hidden = true;
    browse.hidden = !recent;
    if (recent) {
      heading.textContent = "Most recent presentations";
      count.textContent = `The ${Math.min(RECENT, decks.length)} most recently updated talks of ${decks.length} presentations. ` +
        "Search, pick a category, or browse everything to find the rest.";
      for (const deck of decks.filter(deck => !deck.newerVersion).slice(0, RECENT)) results.append(row({ deck }));
      browse.textContent = `Browse all ${decks.length} presentations`;
      return;
    }
    const shown = view.entries.length;
    const scope = [category, conference.value, year.value].filter(Boolean).join(", ");
    if (view.searching) {
      heading.textContent = "Search results";
      const order = sort.value === "newest" ? "newest first" : "best match first";
      count.textContent = view.partial
        ? `No presentation matches every word. ${plural(shown, "presentation")} ${shown === 1 ? "matches" : "match"} some of them, ${order}.`
        : `${plural(shown, "presentation")} ${shown === 1 ? "matches" : "match"} ${view.text.includes('"') ? view.text : quote(view.text)}${scope ? ` in ${scope}` : ""}, ${order}.`;
    } else {
      heading.textContent = category || (filtering ? "Filtered presentations" : "All presentations");
      count.textContent = `${shown} of ${decks.length} presentations${scope ? ` in ${scope}` : ""}, newest first.`;
    }
    if (!shown) {
      results.append(element("li", "No matching presentations. Try fewer words, another category, or Reset.", "deck-empty"));
    }
    for (const entry of view.entries.slice(0, limit)) results.append(row(entry));
    if (shown > limit) {
      more.textContent = `Show ${Math.min(PAGE_SIZE, shown - limit)} more (${shown - limit} remaining)`;
      more.hidden = false;
    }
  };

  const schedule = () => {
    clearTimeout(timer);
    limit = PAGE_SIZE;
    timer = setTimeout(render, 100);
  };

  // MkDocs Material also claims "/" for its site search; this box takes it on this page.
  window.addEventListener("keydown", event => {
    if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
    event.preventDefault();
    event.stopPropagation();
    query.focus();
    query.select();
  }, true);

  getJson(root.dataset.catalog).then(loaded => {
    decks = loaded;
    decks.forEach((deck, position) => {
      deck.position = position;
      deck.metaText = fold([deck.title, deck.filename, deck.conference, deck.year, deck.sourceFolder,
        ...categoriesOf(deck)].join(" "));
    });
    byDeckId = new Map(decks.map(deck => [deck.id, deck]));
    for (const value of [...new Set(decks.map(deck => deck.conference))].sort((a, b) => a.localeCompare(b))) {
      conference.add(new Option(value, value));
    }
    for (const value of [...new Set(decks.map(deck => deck.year))].sort().reverse()) year.add(new Option(value, value));
    buildChips();

    const params = new URLSearchParams(location.search);
    query.value = params.get("search") || "";
    category = chipButtons.has(params.get("category")) ? params.get("category") : "";
    conference.value = params.get("event") || "";
    year.value = params.get("year") || "";
    sort.value = params.get("sort") === "newest" ? "newest" : "";
    browsing = params.get("all") === "1";

    query.addEventListener("focus", loadIndex);
    query.addEventListener("pointerenter", loadIndex);
    query.addEventListener("input", () => { loadIndex(); schedule(); });
    for (const control of [conference, year, sort]) control.addEventListener("change", () => { limit = PAGE_SIZE; render(); });
    more.addEventListener("click", () => { limit += PAGE_SIZE; render(); });
    browse.addEventListener("click", () => { browsing = true; limit = PAGE_SIZE; render(); });
    byId("deck-reset").addEventListener("click", () => {
      query.value = conference.value = year.value = sort.value = "";
      category = "";
      browsing = false;
      limit = PAGE_SIZE;
      render();
      query.focus();
    });
    fallback.hidden = true;
    if (query.value.trim()) loadIndex();
    render();
  }).catch(error => {
    count.textContent = `Presentation search could not load (${error.message}). Use the full list below.`;
    fallback.open = true;
  });
})();
