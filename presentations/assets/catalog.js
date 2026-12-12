(() => {
  "use strict";
  const root = document.getElementById("deck-search");
  if (!root) return;
  const LIBRARY = "https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js";
  const PAGE_SIZE = 12;
  const SEMANTIC_LIMIT = 24;
  const KEYWORD_BOOST = 0.1;
  const RECENT = Number(root.dataset.recent) || 10;
  const byId = id => document.getElementById(id);
  const query = byId("deck-query");
  const semantic = byId("deck-semantic");
  const semanticStatus = byId("deck-semantic-status");
  const technology = byId("deck-technology");
  const conference = byId("deck-conference");
  const year = byId("deck-year");
  const heading = byId("deck-heading");
  const results = byId("deck-results");
  const count = byId("deck-count");
  const more = byId("deck-more");
  const browse = byId("deck-browse");
  const fallback = document.querySelector(".deck-fallback");
  const normalize = value => value.toLocaleLowerCase().normalize("NFKC");
  const element = (tag, text, className) => {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  };
  const categories = deck => deck.technologies.length ? deck.technologies : ["SQL and data"];
  const formatDate = value => new Date(`${value}T00:00:00Z`)
    .toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });

  // Meaning-based search: deck vectors are precomputed; the query is embedded in this browser.
  let engine = null;
  const queryCache = new Map();
  const loadEngine = () => engine ??= (async () => {
    semanticStatus.textContent = "Loading the search model (about 25 MB, first use only)...";
    const [library, stored] = await Promise.all([
      import(LIBRARY),
      fetch(new URL(root.dataset.vectors, document.baseURI)).then(response => {
        if (!response.ok) throw new Error(`Vectors HTTP ${response.status}`);
        return response.json();
      })]);
    if (stored.model !== root.dataset.model || stored.dtype !== root.dataset.dtype) {
      throw new Error("Vector index was built with a different model");
    }
    const sizes = new Map();
    const extractor = await library.pipeline("feature-extraction", stored.model, {
      dtype: stored.dtype,
      progress_callback: event => {
        if (event.status !== "progress" || !event.total) return;
        sizes.set(event.file, event);
        const largest = [...sizes.values()].sort((a, b) => b.total - a.total)[0];
        semanticStatus.textContent = `Loading the search model... ${Math.round(100 * largest.loaded / largest.total)}%`;
      }
    });
    const vectors = new Map(Object.entries(stored.vectors).map(([id, encoded]) =>
      [id, Int8Array.from(atob(encoded), character => character.charCodeAt(0))]));
    return { extractor, vectors, scale: stored.scale, dimensions: stored.dimensions };
  })().catch(error => { engine = null; throw error; });
  const rank = async text => {
    const loaded = await loadEngine();
    if (!queryCache.has(text)) {
      const output = await loaded.extractor(text, { pooling: "mean", normalize: true });
      queryCache.set(text, output.data);
    }
    const embedding = queryCache.get(text);
    const scores = new Map();
    for (const [id, vector] of loaded.vectors) {
      let dot = 0;
      for (let i = 0; i < loaded.dimensions; i++) dot += embedding[i] * vector[i];
      scores.set(id, dot / loaded.scale);
    }
    return scores;
  };

  fetch(new URL(root.dataset.catalog, document.baseURI)).then(response => {
    if (!response.ok) throw new Error(`Catalog HTTP ${response.status}`);
    return response.json();
  }).then(decks => {
    const populate = (control, values, reverse = false) => {
      const sorted = [...new Set(values)].sort((a, b) => a.localeCompare(b));
      if (reverse) sorted.reverse();
      for (const value of sorted) control.add(new Option(value, value));
    };
    populate(technology, decks.flatMap(deck => deck.technologies));
    populate(conference, decks.map(deck => deck.conference));
    populate(year, decks.map(deck => deck.year), true);
    for (const deck of decks) {
      deck.searchText = normalize([deck.title, deck.filename, deck.conference, deck.year,
        deck.description, deck.sourceFolder, ...deck.technologies].join(" "));
    }
    const params = new URLSearchParams(location.search);
    query.value = params.get("q") || "";
    semantic.checked = params.get("mode") === "meaning";
    let scores = null;
    let limit = PAGE_SIZE;
    let browsing = false;
    let ticket = 0;
    let timer = 0;

    const filtering = () => Boolean(query.value.trim() || technology.value || conference.value || year.value);
    const matches = () => {
      const terms = normalize(query.value).trim().split(/\s+/).filter(Boolean);
      const keyword = deck => terms.every(term => deck.searchText.includes(term));
      const filtered = decks.filter(deck =>
        (!technology.value || deck.technologies.includes(technology.value)) &&
        (!conference.value || deck.conference === conference.value) &&
        (!year.value || deck.year === year.value));
      if (scores) {
        return filtered.map(deck => ({ deck, score: (scores.get(deck.id) ?? -1) + (keyword(deck) ? KEYWORD_BOOST : 0) }))
          .sort((a, b) => b.score - a.score).slice(0, SEMANTIC_LIMIT).map(entry => entry.deck);
      }
      return filtered.filter(keyword);
    };

    const recentList = items => {
      const list = element("ol", null, "deck-recent-list");
      for (const deck of items) {
        const row = element("li", null, "deck-recent-item");
        const link = element("a", deck.title, "deck-recent-title");
        link.href = deck.collectionUrl;
        const chips = element("span", null, "deck-chips");
        chips.title = categories(deck).join(", ");
        for (const name of categories(deck).slice(0, 3)) chips.append(element("span", name, "deck-chip"));
        const showYear = deck.year !== "Undated" && !deck.conference.includes(deck.year);
        const event = [deck.conference, showYear ? deck.year : ""].filter(Boolean).join(" ");
        const updated = deck.updated ? `updated ${formatDate(deck.updated)}` : "";
        row.append(link, chips, element("span", [event, updated].filter(Boolean).join(" \u00b7 "), "deck-event"));
        list.append(row);
      }
      return list;
    };
    const card = deck => {
      const node = element("article", null, "deck-card");
      const button = element("a", null, "deck-button");
      button.append(element("span", deck.title));
      button.href = deck.collectionUrl;
      button.title = `${deck.title} \u2014 ${deck.conference}, ${deck.year}`;
      node.append(button, element("p", deck.description, "deck-description"));
      const place = element("details", null, "deck-location");
      place.append(element("summary", "Find original"),
        element("p", `Folder: ${deck.sourceFolder || "Main collection"}\nFile: ${deck.filename}`));
      node.append(place);
      return node;
    };

    const render = () => {
      results.replaceChildren();
      more.hidden = browse.hidden = true;
      if (!filtering() && !browsing) {
        heading.textContent = "Most recent presentations";
        count.textContent = `The ${Math.min(RECENT, decks.length)} most recently updated of ${decks.length} presentations. ` +
          "Search, filter, or browse everything to find the rest.";
        results.className = "deck-recent";
        results.append(recentList(decks.slice(0, RECENT)));
        browse.textContent = `Browse all ${decks.length} presentations`;
        browse.hidden = false;
        return;
      }
      const visible = matches();
      heading.textContent = scores ? "Best matches by meaning" : query.value.trim() ? "Search results"
        : filtering() ? "Filtered presentations" : "All presentations";
      count.textContent = scores
        ? `Top ${visible.length} matches by meaning, of ${decks.length} presentations`
        : `${visible.length} of ${decks.length} presentations, most recent first`;
      results.className = "deck-grid";
      if (!visible.length) {
        results.append(element("p", "No matching presentations. Change a filter or reset.", "deck-empty"));
      }
      for (const deck of visible.slice(0, limit)) results.append(card(deck));
      if (visible.length > limit) {
        more.textContent = `Show ${Math.min(PAGE_SIZE, visible.length - limit)} more (${visible.length - limit} remaining)`;
        more.hidden = false;
      }
    };

    const update = async () => {
      const text = query.value.trim();
      const mine = ++ticket;
      limit = PAGE_SIZE;
      if (semantic.checked && text) {
        try {
          const ranked = await rank(text);
          if (mine !== ticket) return;
          scores = ranked;
          semanticStatus.textContent = "Meaning-based search is on.";
        } catch (error) {
          if (mine !== ticket) return;
          semantic.checked = false;
          scores = null;
          semanticStatus.textContent = `Meaning-based search could not load (${error.message}). Using keyword search.`;
        }
      } else {
        scores = null;
        if (!semantic.checked) semanticStatus.textContent = "";
      }
      render();
    };
    const schedule = () => { clearTimeout(timer); timer = setTimeout(update, semantic.checked ? 300 : 0); };

    query.addEventListener("input", schedule);
    semantic.addEventListener("change", update);
    for (const control of [technology, conference, year]) control.addEventListener("change", update);
    more.addEventListener("click", () => { limit += PAGE_SIZE; render(); });
    browse.addEventListener("click", () => { browsing = true; limit = PAGE_SIZE; render(); });
    byId("deck-reset").addEventListener("click", () => {
      query.value = technology.value = conference.value = year.value = "";
      browsing = false;
      update();
      query.focus();
    });
    fallback.hidden = true;
    update();
  }).catch(error => {
    count.textContent = `Presentation search could not load (${error.message}). Use the full list below.`;
    fallback.open = true;
  });
})();
