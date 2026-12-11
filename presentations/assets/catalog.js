(() => {
  "use strict";
  const root = document.getElementById("deck-search");
  if (!root) return;
  const query = document.getElementById("deck-query");
  const technology = document.getElementById("deck-technology");
  const conference = document.getElementById("deck-conference");
  const year = document.getElementById("deck-year");
  const results = document.getElementById("deck-results");
  const matches = document.getElementById("deck-matches");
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
        deck.description, ...deck.technologies, ...deck.slides.map(slide => slide.text)].join(" "));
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
      matches.replaceChildren();
      count.textContent = `${visible.length} of ${decks.length} presentations`;
      if (!visible.length) {
        results.append(element("p", "No matching presentations. Change a filter or reset.", "deck-empty"));
      }
      for (const deck of visible) {
        const href = `decks/${deck.id}/`;
        const button = element("a", null, "deck-button");
        button.append(element("span", deck.title));
        button.href = href;
        button.title = `${deck.title} — ${deck.conference}, ${deck.year}`;
        results.append(button);
        if (!terms.length) continue;
        const hits = deck.slides.filter(slide =>
          terms.some(term => normalize(slide.text).includes(term)));
        if (!hits.length) continue;
        const group = element("section", null, "deck-hit");
        const heading = element("h2");
        const link = element("a", deck.title);
        link.href = href;
        heading.append(link);
        group.append(heading);
        for (const slide of hits.slice(0, 3)) {
          const text = slide.text.replace(/\s+/g, " ");
          const offset = Math.max(0, Math.min(...terms.map(term => normalize(text).indexOf(term))
            .filter(index => index >= 0)) - 80);
          const excerpt = (offset ? "..." : "") + text.slice(offset, offset + 260) +
            (text.length > offset + 260 ? "..." : "");
          const paragraph = element("p");
          const citation = element("a", `Slide ${slide.number}`);
          citation.href = `${href}#slide-${slide.number}`;
          paragraph.append(citation, document.createTextNode(` — ${excerpt}`));
          group.append(paragraph);
        }
        if (hits.length > 3) group.append(element("p", `${hits.length} matching slides; open the deck page for all slide text.`));
        matches.append(group);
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
