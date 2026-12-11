"""Generate MkDocs sources only from the reviewed presentation catalog."""

import html
import json
from pathlib import Path
import re
import shutil
from urllib.parse import parse_qs, urlparse
from extract import redact

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "presentations"
GENERATED = DATA / "generated"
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


def catalog_records(inventory, catalog, source, annotations):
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
        text = "\n".join(slide["text"] for slide in slides)
        title = deck["title"] if deck else re.sub(r"\.pptx$", "", item["filename"], flags=re.I)
        searchable = " ".join((title, item["filename"], item["folder"], text))
        year = re.search(r"\b(?:19|20)\d{2}\b", item["folder"] + " " + item["filename"])
        record = {
            "id": item["id"], "title": title,
            "conference": item["folder"].split("/")[0] or "General presentations",
            "year": year.group() if year else "Undated",
            "technologies": [name for name, pattern in TECHNOLOGIES.items() if re.search(pattern, searchable, re.I)],
            "description": next((slide["text"][:240] for slide in slides if slide["text"]), ""),
            "collectionUrl": source["collectionUrl"], "sourceFolder": item["folder"],
            "revision": item["revision"],
            "filename": item["filename"], "slides": slides, "indexed": deck is not None,
            "hiddenSlidesExcluded": deck.get("hiddenSlidesExcluded", 0) if deck else 0,
        }
        edits = annotations.get(item["id"], {})
        if set(edits) - {"title", "conference", "year", "technologies", "description"}:
            raise ValueError("Annotation contains unsupported fields")
        record.update(edits)
        records.append(record)
    return sorted(records, key=lambda record: (record["title"].casefold(), record["conference"].casefold()))


def build():
    source = json.loads((DATA / "source.json").read_text(encoding="utf-8"))
    inventory = json.loads((DATA / "inventory.json").read_text(encoding="utf-8"))
    catalog = json.loads((DATA / "catalog.json").read_text(encoding="utf-8"))
    annotations = json.loads((DATA / "annotations.json").read_text(encoding="utf-8"))
    records = catalog_records(inventory, catalog, source, annotations)
    if not records:
        raise ValueError("Refusing to build an empty catalog")
    if GENERATED.exists():
        shutil.rmtree(GENERATED)
    assets = GENERATED / "assets"
    assets.mkdir(parents=True)
    for filename in ("catalog.css", "catalog.js"):
        shutil.copyfile(DATA / "assets" / filename, assets / filename)
    (assets / "catalog.json").write_text(json.dumps(records, ensure_ascii=False), encoding="utf-8")
    indexed = sum(record["indexed"] for record in records)
    lines = [
        "# Presentations\n",
        "Search Bob Ward's public decks by title, event, technology, or visible slide text.\n",
        f"**{len(records)} decks; {indexed} with indexed slide text.** "
        "Keyword search, not semantic search. Image-only text, speaker notes, comments, "
        "hidden slides, and embedded files are not indexed. Original downloads stay in OneDrive.\n",
        '<div id="deck-search" data-catalog="assets/catalog.json">',
        '<div class="deck-tools">',
        '<label>Search decks and slides<input id="deck-query" type="search" placeholder="Try blocking, Hyperscale, or vector search"></label>',
        '<label>Technology<select id="deck-technology"><option value="">All technologies</option></select></label>',
        '<label>Conference / collection<select id="deck-conference"><option value="">All events and collections</option></select></label>',
        '<label>Year<select id="deck-year"><option value="">All years</option></select></label>',
        '</div><button id="deck-reset" type="button">Reset filters</button>',
        '<p id="deck-count" role="status" aria-live="polite">Loading presentation catalog...</p>',
        '<div id="deck-results" class="deck-grid"></div><div id="deck-matches"></div></div>',
        "<noscript>JavaScript is off. Browse the full list below; each deck also has a slide-text page.</noscript>\n",
        '<details class="deck-fallback"><summary>Browse all presentation links</summary><ul>',
    ]
    for record in records:
        title = html.escape(record["title"])
        href = f"decks/{record['id']}/"
        lines.append(f'<li><a href="{href}">{title}</a> &mdash; {html.escape(record["conference"])} ({record["year"]})</li>')
        directory = GENERATED / "decks" / record["id"]
        directory.mkdir(parents=True)
        page = [
            "---\ntitle: " + json.dumps(title, ensure_ascii=False) + "\n---\n",
            f"<h1>{title}</h1>\n",
            f'<p>{html.escape(record["conference"])} &middot; {record["year"]}</p>',
            f'<p><a class="deck-original" href="{html.escape(record["collectionUrl"], quote=True)}">Open public OneDrive collection</a></p>',
            f'<p>In the collection, open <strong>{html.escape(record["sourceFolder"] or "the main folder")}</strong>, '
            'then choose the file below and use Download. OneDrive currently resets individual deep links to the collection.</p>',
            f'<p>File: {html.escape(record["filename"])}</p>',
            "<p>Extracted visible slide text only. Image-only slides may have no searchable text. "
            "Slide numbers match the original deck; hidden slides are omitted.</p>\n",
        ]
        if not record["indexed"]:
            page.append("Slide text has not been indexed for this deck yet.\n")
        for slide in record["slides"]:
            page.append(f"## Slide {slide['number']} {{#slide-{slide['number']}}}\n")
            text = html.escape(slide["text"]).replace("\n", "<br>\n")
            page.append(f"<p>{text}</p>\n" if text else "<p>No extractable visible text on this slide.</p>\n")
        (directory / "index.md").write_text("\n".join(page), encoding="utf-8")
    lines.extend(["</ul></details>", "\n[BobSQL home](https://rgward.github.io/bobsql/) "
                  "&middot; [Original public collection](https://aka.ms/bobwardms)\n"])
    (GENERATED / "index.md").write_text("\n".join(lines), encoding="utf-8")
    print(f"Generated {len(records)} presentation pages ({indexed} text-indexed)")


if __name__ == "__main__":
    build()
