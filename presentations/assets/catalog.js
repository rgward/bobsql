(() => {
  "use strict";
  const root = document.getElementById("deck-search");
  if (!root) return;
  const query = document.getElementById("deck-query");
  const technology = document.getElementById("deck-technology");
  const conference = document.getElementById("deck-conference");
  const year = document.getElementById("deck-year");
  const results = document.getElementById("deck-results");
  const count = document.getElementById("deck-count");
  const fallback = document.querySelector(".deck-fallback");
  const normalize = value => value.toLocaleLowerCase().normalize("NFKC");
  const element = (tag, text, className) => {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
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
    query.value = new URLSearchParams(location.search).get("q") || "";
    const render = () => {
      const terms = normalize(query.value).trim().split(/\s+/).filter(Boolean);
      const visible = decks.filter(deck =>
        (!technology.value || deck.technologies.includes(technology.value)) &&
        (!conference.value || deck.conference === conference.value) &&
        (!year.value || deck.year === year.value) &&
        terms.every(term => deck.searchText.includes(term)));
      results.replaceChildren();
      count.textContent = `${visible.length} of ${decks.length} presentations`;
      if (!visible.length) {
        results.append(element("p", "No matching presentations. Change a filter or reset.", "deck-empty"));
      }
      for (const deck of visible) {
        const card = element("article", null, "deck-card");
        const button = element("a", null, "deck-button");
        button.append(element("span", deck.title));
        button.href = deck.collectionUrl;
        button.title = `${deck.title} — ${deck.conference}, ${deck.year}`;
        card.append(button, element("p", deck.description, "deck-description"));
        const location = element("details", null, "deck-location");
        location.append(element("summary", "Find original"),
          element("p", `Folder: ${deck.sourceFolder || "Main collection"}\nFile: ${deck.filename}`));
        card.append(location);
        results.append(card);
      }
    };
    for (const control of [query, technology, conference, year]) {
      control.addEventListener(control === query ? "input" : "change", render);
    }
    document.getElementById("deck-reset").addEventListener("click", () => {
      query.value = technology.value = conference.value = year.value = "";
      render();
      query.focus();
    });
    fallback.hidden = true;
    render();
  }).catch(error => {
    count.textContent = `Presentation search could not load (${error.message}). Use the full list below.`;
    fallback.open = true;
  });
})();
