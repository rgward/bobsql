"""Generate MkDocs sources only from the reviewed presentation catalog."""

from collections import Counter, defaultdict
import html
import json
from pathlib import Path
import re
import shutil
import unicodedata
from urllib.parse import parse_qs, urlparse
from extract import redact

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "presentations"
GENERATED = DATA / "generated"
RECENT_COUNT = 10
# Decks from this event year onward get a direct download in the GitHub release; older ones stay
# in the OneDrive archive. annotations.json "download": true/false overrides the rule per deck.
DOWNLOAD_SINCE = 2019
DOWNLOAD_ASSET = re.compile(r"[a-z0-9]+(?:-[a-z0-9]+)*\.pptx")
YEAR = re.compile(r"(?<![0-9])(?:19|20)\d{2}(?![0-9])")
# Product versions such as "SQL Server 2019" or "SQL2017" are not event years.
PRODUCT_YEAR = re.compile(r"\b(?:sql(?:\s*server)?|windows(?:\s*server)?|office|visual\s*studio)[\s_-]*(?:19|20)\d{2}(?![0-9])",
                          re.I)
SEARCH_INDEX_VERSION = 1
# (field, bit in each posting's mask, BM25F weight, length normalization b)
SEARCH_FIELDS = (("title", 1, 6.0, 0.3), ("event", 2, 3.0, 0.3), ("category", 4, 4.0, 0.0),
                 ("file", 8, 1.5, 0.3), ("description", 16, 1.0, 0.5), ("heading", 32, 2.5, 0.75),
                 ("body", 64, 1.0, 0.75))
BM25_K1 = 1.2
# deck-search.js must use the same stopwords, chunk and part patterns, and folding.
STOPWORDS = frozenset("""a about after all also am an and any are as at be been but by can could did do does
for from had has have how i if in into is it its just me more my no not of on or our out so than that the their
them then there these they this those to too us was we were what when where which while who why will with would
you your http https www com""".split())
TOKEN_CHUNK = re.compile(r"[a-z0-9]+(?:[._'\u2019-][a-z0-9]+)*")
TOKEN_PART = re.compile(r"[a-z]+|[0-9]+")
TECHNOLOGIES = {
    "SQL Server": r"\bsql server\b",
    "Azure SQL": r"\bazure sql\b",
    "Hyperscale": r"\bhyperscale\b",
    "Microsoft Fabric": r"\bfabric\b",
    "SQL + AI": r"\b(ai|artificial intelligence|embeddings?|vectors?|llms?)\b",
    "Containers & Linux": r"\b(containers?|docker|kubernetes|linux)\b",
    "Performance & internals": r"\b(performance|internals|troubleshooting|waits?|latches|spinlocks)\b",
}


def validate_url(url, source):
    parsed = urlparse(url)
    query = parse_qs(parsed.query)
    file = query.get("id", [""])[0]
    if (parsed.scheme != "https" or parsed.netloc != "onedrive.live.com"
            or parsed.path != "/" or not file.startswith(source["root"] + "/")
            or ".." in file.split("/") or query.get("redeem") != [source["share"]]):
        raise ValueError("Deck URL is outside the approved public collection")


def event_year(folder, filename):
    """Year of the event or collection named in the folder or file, ignoring product versions."""
    for text in (folder, filename):
        match = YEAR.search(PRODUCT_YEAR.sub(" ", text))
        if match:
            return match.group()
    return None


def deck_year(item):
    """Event year, else the modified year capped just after any product version the deck is about."""
    year = event_year(item["folder"], item["filename"])
    if year:
        return int(year)
    modified = item.get("modified", "")[:4]
    candidates = [int(modified)] if modified.isdigit() else []
    candidates += [int(YEAR.search(product.group()).group()) + 1
                   for product in PRODUCT_YEAR.finditer(item["folder"] + " " + item["filename"])]
    return min(candidates) if candidates else None


def talk_key(filename):
    """Decks with the same file name (ignoring case and punctuation) are versions of one talk."""
    stem = re.sub(r"(?:\.pptx)+$", "", fold(filename), flags=re.I)
    return re.sub(r"[^a-z0-9]+", "-", stem).strip("-")


def select_downloads(inventory, annotations, since=DOWNLOAD_SINCE):
    """Return {deck id: asset name} for the newest version of each talk from `since` onward."""
    latest = {}
    for item in inventory["presentations"]:
        override = annotations.get(item["id"], {}).get("download")
        if override not in (None, True, False):
            raise ValueError("Annotation download must be true or false")
        year = deck_year(item)
        if override is False or (override is None and not (year and year >= since)):
            continue
        key = talk_key(item["filename"])
        if not key:
            raise ValueError(f"Cannot name download for {item['filename']}")
        current = latest.get(key)
        if current is None or (item.get("modified", ""), item["id"]) > (current.get("modified", ""), current["id"]):
            latest[key] = item
    names = {}
    for key, item in latest.items():
        name = key[:96].strip("-") + ".pptx"
        if name in names.values() or not DOWNLOAD_ASSET.fullmatch(name):
            raise ValueError(f"Download name collision: {name}")
        names[item["id"]] = name
    return names


def download_links(manifest, inventory):
    """Map deck id to its release download, only for assets the manifest says were published."""
    if not manifest:
        return {}
    repository, tag = manifest["repository"], manifest["tag"]
    if not re.fullmatch(r"[A-Za-z0-9-]+/[A-Za-z0-9._-]+", repository) or not re.fullmatch(r"[A-Za-z0-9._-]+", tag):
        raise ValueError("Invalid download release")
    known = {item["id"] for item in inventory["presentations"]}
    links = {}
    for name, asset in manifest["assets"].items():
        if not DOWNLOAD_ASSET.fullmatch(name) or not isinstance(asset.get("size"), int):
            raise ValueError(f"Invalid download asset: {name}")
        if asset["id"] in known:
            links[asset["id"]] = {"url": f"https://github.com/{repository}/releases/download/{tag}/{name}",
                                  "size": asset["size"]}
    return links


def catalog_records(inventory, catalog, source, annotations, downloads=None):
    extracted = {record["id"]: record for record in catalog["presentations"]}
    if len(extracted) != len(catalog["presentations"]):
        raise ValueError("Duplicate extracted presentation IDs")
    if len({record["id"] for record in inventory["presentations"]}) != len(inventory["presentations"]):
        raise ValueError("Duplicate inventory IDs")
    records = []
    for item in inventory["presentations"]:
        validate_url(item["sourceUrl"], source)
        if not re.fullmatch(r"[a-f0-9-]{36}", item["id"]):
            raise ValueError("Invalid stable presentation ID")
        deck = extracted.get(item["id"])
        if deck and deck["revision"] != item["revision"]:
            raise ValueError(f"Stale slide text: {item['filename']}")
        slides = deck["slides"] if deck else []
        if any(redact(slide["text"])[1] for slide in slides):
            raise ValueError(f"Unredacted credential assignment: {item['filename']}")
        numbers = [slide["number"] for slide in slides]
        if numbers != sorted(set(numbers)) or any(not isinstance(n, int) or n < 1 for n in numbers):
            raise ValueError("Slide numbers must be unique and in presentation order")
        # Categories come from titles and slide titles, not body text, so they stay specific.
        slide_titles = " ".join(slide["text"].split("\n", 1)[0] for slide in slides)
        title = deck["title"] if deck else re.sub(r"\.pptx$", "", item["filename"], flags=re.I)
        searchable = " ".join((title, item["filename"], item["folder"], slide_titles))
        year = event_year(item["folder"], item["filename"])
        modified = item.get("modified", "")
        if modified and not re.fullmatch(r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z", modified):
            raise ValueError(f"Invalid modified timestamp: {item['filename']}")
        record = {
            "id": item["id"], "title": title,
            "conference": item["folder"].split("/")[0] or "General presentations",
            "year": year or "Undated",
            "updated": modified[:10],
            "technologies": [name for name, pattern in TECHNOLOGIES.items() if re.search(pattern, searchable, re.I)],
            "description": "",
            "collectionUrl": source["collectionUrl"], "sourceFolder": item["folder"],
            "revision": item["revision"],
            "filename": item["filename"],
        }
        edits = dict(annotations.get(item["id"], {}))
        if set(edits) - {"title", "conference", "year", "technologies", "description", "download"}:
            raise ValueError("Annotation contains unsupported fields")
        edits.pop("download", None)
        record.update(edits)
        if item["id"] in (downloads or {}):
            record["download"] = downloads[item["id"]]
        if not record["description"]:
            topics = ", ".join(record["technologies"][:3]) or "SQL and data"
            record["description"] = f"{topics} presentation from {record['conference']}."
        records.append((modified, record))
    # Most recently modified first; the portal shows the first RECENT_COUNT decks by default.
    records.sort(key=lambda entry: (entry[1]["title"].casefold(), entry[1]["conference"].casefold()))
    records.sort(key=lambda entry: entry[0], reverse=True)
    records = [record for _, record in records]
    # Point archive copies of a talk at its downloadable newest version (same talk_key).
    newest = {talk_key(record["filename"]): record for record in records if "download" in record}
    for record in records:
        current = newest.get(talk_key(record["filename"]))
        if current and current is not record and "download" not in record:
            record["newerVersion"] = {"id": current["id"], "conference": current["conference"],
                                      "url": current["download"]["url"], "size": current["download"]["size"]}
    return records


def fold(text):
    """Lowercase and strip accents exactly like DeckSearch.fold in deck-search.js."""
    text = unicodedata.normalize("NFKD", unicodedata.normalize("NFKC", text).lower())
    return re.sub(r"[\u0300-\u036f]", "", text)


def keep_part(part):
    return part not in STOPWORDS and not (len(part) == 1 and part.isalpha()) and not (
        part.isdigit() and len(part) > 6)


def analyze(text):
    """Return (terms, parts) for one line: indexed words, and the word sequence used for word pairs.

    Joined identifiers also index their compound form, so T-SQL, sys.dm_exec_requests and SQL2022
    match tsql, sysdmexecrequests and sql2022 as well as their separate parts.
    """
    terms, parts = [], []
    for chunk in TOKEN_CHUNK.findall(fold(text)):
        pieces = TOKEN_PART.findall(chunk)
        kept = [piece for piece in pieces if keep_part(piece)]
        terms.extend(kept)
        parts.extend(kept)
        joined = "".join(pieces)
        if len(pieces) > 1 and re.search(r"[a-z]", joined) and len(joined) <= 40:
            terms.append(joined)
    return terms, parts


def search_fields(record, slides):
    lines = [slide["text"].split("\n") for slide in slides]
    year = record["year"]
    event = [record["conference"], *record["sourceFolder"].split("/")[1:]]
    if year != "Undated" and year not in record["conference"]:
        event.append(year)
    return {
        "title": [record["title"]],
        "event": [" ".join(event)],
        "category": record["technologies"],
        "file": [re.sub(r"\.pptx$", "", record["filename"], flags=re.I)],
        "description": [record["description"]],
        "heading": [slide[0] for slide in lines],
        "body": [line for slide in lines for line in slide[1:]],
    }


def search_index(records, catalog):
    """Build a field-weighted keyword index; it holds words and word pairs, never slide sentences.

    Each term posting is (deck delta, BM25F score x 100, field mask). Each word-pair posting is
    (deck delta, field mask); pairs make quoted phrases and adjacent-word ranking possible.
    """
    slides = {deck["id"]: deck["slides"] for deck in catalog["presentations"]}
    documents, lengths = [], defaultdict(list)
    pairs = defaultdict(dict)
    for doc, record in enumerate(records):
        fields = {}
        for name, bit, _, _ in SEARCH_FIELDS:
            counts, length = Counter(), 0
            for line in search_fields(record, slides.get(record["id"], []))[name]:
                terms, parts = analyze(line)
                counts.update(terms)
                length += len(terms)
                for pair in zip(parts, parts[1:]):
                    key = " ".join(pair)
                    pairs[key][doc] = pairs[key].get(doc, 0) | bit
            fields[name] = (counts, length)
            if length:
                lengths[name].append(length)
        documents.append(fields)
    average = {name: sum(values) / len(values) for name, values in lengths.items()}
    postings = defaultdict(list)
    for doc, fields in enumerate(documents):
        scores, masks = defaultdict(float), defaultdict(int)
        for name, bit, weight, b in SEARCH_FIELDS:
            counts, length = fields[name]
            norm = BM25_K1 * (1 - b + b * length / average[name]) if length else 0
            for term, count in counts.items():
                scores[term] += weight * count / (norm + count)
                masks[term] |= bit
        for term, score in scores.items():
            postings[term].append((doc, max(1, round(score * 100)), masks[term]))

    def encode(entries):
        flat, previous = [], 0
        for doc, *values in entries:
            flat.extend((doc - previous, *values))
            previous = doc
        return flat

    return {
        "version": SEARCH_INDEX_VERSION,
        "ids": [record["id"] for record in records],
        "terms": {term: encode(postings[term]) for term in sorted(postings)},
        "pairs": {pair: encode(sorted(pairs[pair].items())) for pair in sorted(pairs)},
    }


def build():
    source = json.loads((DATA / "source.json").read_text(encoding="utf-8"))
    inventory = json.loads((DATA / "inventory.json").read_text(encoding="utf-8"))
    catalog = json.loads((DATA / "catalog.json").read_text(encoding="utf-8"))
    annotations = json.loads((DATA / "annotations.json").read_text(encoding="utf-8"))
    manifest_file = DATA / "downloads.json"
    manifest = json.loads(manifest_file.read_text(encoding="utf-8")) if manifest_file.exists() else None
    records = catalog_records(inventory, catalog, source, annotations, download_links(manifest, inventory))
    if not records:
        raise ValueError("Refusing to build an empty catalog")
    if GENERATED.exists():
        shutil.rmtree(GENERATED)
    assets = GENERATED / "assets"
    assets.mkdir(parents=True)
    for filename in ("catalog.css", "deck-search.js", "catalog.js"):
        shutil.copyfile(DATA / "assets" / filename, assets / filename)
    (assets / "catalog.json").write_text(json.dumps(records, ensure_ascii=False), encoding="utf-8")
    (assets / "search-index.json").write_text(json.dumps(search_index(records, catalog), separators=(",", ":")),
                                              encoding="utf-8")
    downloads = sum("download" in record for record in records)
    events = len({record["conference"] for record in records})
    years = sorted(record["year"] for record in records if record["year"].isdigit())
    lines = [
        "---\ntitle: Presentations\nhide:\n  - navigation\n  - toc\n---\n",
        '<section class="deck-hero" aria-labelledby="deck-hero-title">'
        '<p class="deck-eyebrow"><a href="https://rgward.github.io/bobsql/">BobSQL</a>'
        '<span aria-hidden="true"> / </span>Presentations</p>'
        '<h1 id="deck-hero-title">Bob Ward\'s presentation library</h1>'
        '<p class="deck-lede">Conference decks on SQL Server, Azure SQL, Hyperscale, Fabric, and AI. '
        'Search every slide, browse by topic, and download the latest version of a talk.</p>'
        '<ul class="deck-stats">'
        f'<li><strong>{len(records)}</strong><span>presentations</span></li>'
        f'<li><strong>{downloads}</strong><span>direct downloads</span></li>'
        f'<li><strong>{events}</strong><span>events and collections</span></li>'
        + (f'<li><strong>{years[0]}&ndash;{years[-1]}</strong><span>years of talks</span></li>' if years else "")
        + '</ul></section>',
        f'<div id="deck-search" data-catalog="assets/catalog.json" data-index="assets/search-index.json" '
        f'data-recent="{RECENT_COUNT}">',
        '<div class="deck-panel">',
        '<div class="deck-tools" role="search">',
        '<label class="deck-query"><span class="deck-sr">Search presentations</span>'
        '<input id="deck-query" type="search" autocomplete="off" '
        'spellcheck="false" placeholder="Search titles and slides: deadlocks, &quot;query store&quot;, tempdb -azure" '
        'aria-describedby="deck-search-status"><kbd class="deck-kbd" aria-hidden="true">/</kbd></label>',
        '<label>Conference / collection<select id="deck-conference"><option value="">All events and collections'
        '</option></select></label>',
        '<label>Year<select id="deck-year"><option value="">All years</option></select></label>',
        '<label>Sort<select id="deck-sort"><option value="">Best match</option>'
        '<option value="newest">Newest first</option></select></label>',
        '</div>',
        '<p id="deck-search-status" class="deck-note" role="status" aria-live="polite"></p>',
        '<div class="deck-category-row"><span id="deck-category-label">Categories</span>'
        '<div id="deck-categories" class="deck-categories" role="group" aria-labelledby="deck-category-label"></div>'
        '</div>',
        '<div class="deck-panel-foot">',
        '<details class="deck-tips"><summary>Search tips</summary><ul>'
        '<li>All words must match: <code>deadlock hyperscale</code>.</li>'
        '<li>Quotes match an exact phrase: <code>"query store"</code>.</li>'
        '<li>A minus sign excludes a word: <code>tempdb -azure</code>.</li>'
        '<li>Plurals, close spellings, and common acronyms such as RCSI, ADR, AG, and DMV are matched.</li>'
        '<li>Search covers titles, categories, events, file names, and the visible words on each slide. '
        'Results list decks only; slide text is not shown.</li>'
        '<li>Press <kbd>/</kbd> to jump to the search box.</li></ul></details>',
        f'<p class="deck-archive-note">Decks from {DOWNLOAD_SINCE} onward download directly. Older decks and '
        'earlier versions of a talk are in the <a href="https://aka.ms/bobwardms">OneDrive archive</a>.</p>',
        '<button id="deck-reset" type="button">Reset</button>',
        '</div></div>',
        '<div class="deck-results-head"><h2 id="deck-heading" class="deck-heading">Presentations</h2>'
        '<p id="deck-count" role="status" aria-live="polite">Loading presentation catalog...</p></div>',
        '<ol id="deck-results" class="deck-list"></ol>',
        '<div class="deck-actions"><button id="deck-more" type="button" hidden>Show more</button>'
        '<button id="deck-browse" type="button" hidden>Browse all presentations</button></div></div>',
        "<noscript>JavaScript is off. Browse the full list below.</noscript>\n",
        '<details class="deck-fallback"><summary>Browse all presentation links</summary><ul>',
    ]
    for record in records:
        title = html.escape(record["title"])
        download = record.get("download")
        href = html.escape(download["url"] if download else record["collectionUrl"], quote=True)
        kind = f"download ({download['size'] / 1048576:.0f} MB)" if download else "OneDrive archive"
        if record.get("newerVersion"):
            newer = html.escape(record["newerVersion"]["url"], quote=True)
            kind = f'earlier version; <a href="{newer}">download the newest</a>'
        lines.append(f'<li><a href="{href}">{title}</a> &mdash; {kind} '
                     f'<br>Folder: {html.escape(record["sourceFolder"] or "Main collection")} '
                     f'&middot; File: {html.escape(record["filename"])}</li>')
    lines.extend(["</ul></details>", "\n[BobSQL home](https://rgward.github.io/bobsql/) "
                  "&middot; [OneDrive archive](https://aka.ms/bobwardms)\n"])
    (GENERATED / "index.md").write_text("\n".join(lines), encoding="utf-8")
    print(f"Generated catalog of {len(records)} presentations "
          f"({sum('download' in record for record in records)} with direct downloads)")


def plan_downloads():
    """Print the decks that belong in the download release, for publish.cjs."""
    inventory = json.loads((DATA / "inventory.json").read_text(encoding="utf-8"))
    annotations = json.loads((DATA / "annotations.json").read_text(encoding="utf-8"))
    items = {item["id"]: item for item in inventory["presentations"]}
    plan = []
    for deck_id, name in select_downloads(inventory, annotations).items():
        item = items[deck_id]
        title = annotations.get(deck_id, {}).get("title") or re.sub(r"(?:\.pptx)+$", "", item["filename"], flags=re.I)
        plan.append({"id": deck_id, "name": name, "folder": item["folder"], "filename": item["filename"],
                     "revision": item["revision"], "size": item["size"],
                     "label": f"{title} ({item['folder'].split('/')[0] or 'OneDrive'})"})
    print(json.dumps(sorted(plan, key=lambda entry: entry["name"]), ensure_ascii=False))


if __name__ == "__main__":
    import sys
    if sys.argv[1:] == ["--plan-downloads"]:
        sys.stdout.reconfigure(encoding="utf-8")
        plan_downloads()
    else:
        build()
