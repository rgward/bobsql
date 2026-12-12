"""Generate MkDocs sources only from the reviewed presentation catalog."""

import base64
import hashlib
import html
import json
from pathlib import Path
import re
import shutil
import sys
from urllib.parse import parse_qs, urlparse
from extract import redact

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "presentations"
GENERATED = DATA / "generated"
RECENT_COUNT = 10
EMBEDDING_MODEL = {"model": "Xenova/all-MiniLM-L6-v2", "dtype": "q8", "dimensions": 384}
EMBEDDING_COMMAND = "npm ci --prefix scripts/presentations && node scripts/presentations/embed.mjs"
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
        # Categories come from titles and slide titles, not body text, so they stay specific.
        slide_titles = " ".join(slide["text"].split("\n", 1)[0] for slide in slides)
        title = deck["title"] if deck else re.sub(r"\.pptx$", "", item["filename"], flags=re.I)
        searchable = " ".join((title, item["filename"], item["folder"], slide_titles))
        year = re.search(r"\b(?:19|20)\d{2}\b", item["folder"] + " " + item["filename"])
        modified = item.get("modified", "")
        if modified and not re.fullmatch(r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z", modified):
            raise ValueError(f"Invalid modified timestamp: {item['filename']}")
        record = {
            "id": item["id"], "title": title,
            "conference": item["folder"].split("/")[0] or "General presentations",
            "year": year.group() if year else "Undated",
            "updated": modified[:10],
            "technologies": [name for name, pattern in TECHNOLOGIES.items() if re.search(pattern, searchable, re.I)],
            "description": "",
            "collectionUrl": source["collectionUrl"], "sourceFolder": item["folder"],
            "revision": item["revision"],
            "filename": item["filename"],
        }
        edits = annotations.get(item["id"], {})
        if set(edits) - {"title", "conference", "year", "technologies", "description"}:
            raise ValueError("Annotation contains unsupported fields")
        record.update(edits)
        if not record["description"]:
            topics = ", ".join(record["technologies"][:3]) or "SQL and data"
            record["description"] = f"{topics} presentation from {record['conference']}."
        records.append((modified, record))
    # Most recently modified first; the portal shows the first RECENT_COUNT decks by default.
    records.sort(key=lambda entry: (entry[1]["title"].casefold(), entry[1]["conference"].casefold()))
    records.sort(key=lambda entry: entry[0], reverse=True)
    return [record for _, record in records]


def embedding_text(record, slides):
    """Text embedded for meaning-based search; slide titles are never published."""
    heads, seen = [], set()
    for slide in slides[1:]:
        line = slide["text"].strip().split("\n", 1)[0].strip()
        key = line.casefold()
        if len(line) < 6 or "aka.ms" in key or "http" in key or key in seen:
            continue
        seen.add(key)
        heads.append(line)
    parts = [record["title"], record["description"], record["conference"],
             "" if record["year"] == "Undated" else record["year"],
             ", ".join(record["technologies"]), "Slide titles: " + "; ".join(heads) if heads else ""]
    return ". ".join(part for part in parts if part)[:2000]


def embedding_documents(records, catalog):
    slides = {deck["id"]: deck["slides"] for deck in catalog["presentations"]}
    return {record["id"]: embedding_text(record, slides.get(record["id"], [])) for record in records}


def verified_vectors(records, catalog, embeddings):
    """Return one base64 int8 vector per deck, rejecting stale or missing embeddings."""
    for key, value in EMBEDDING_MODEL.items():
        if embeddings.get(key) != value:
            raise ValueError(f"Embeddings were built with a different {key}; run: {EMBEDDING_COMMAND}")
    stored = embeddings.get("vectors", {})
    vectors = {}
    for record in records:
        text = embedding_documents([record], catalog)[record["id"]]
        entry = stored.get(record["id"])
        digest = hashlib.sha256(text.encode("utf-8")).hexdigest()
        if not entry or entry.get("sha256") != digest:
            raise ValueError(f"Stale or missing embedding: {record['filename']}; run: {EMBEDDING_COMMAND}")
        if len(base64.b64decode(entry["vector"], validate=True)) != EMBEDDING_MODEL["dimensions"]:
            raise ValueError(f"Invalid embedding length: {record['filename']}")
        vectors[record["id"]] = entry["vector"]
    return vectors


def build():
    source = json.loads((DATA / "source.json").read_text(encoding="utf-8"))
    inventory = json.loads((DATA / "inventory.json").read_text(encoding="utf-8"))
    catalog = json.loads((DATA / "catalog.json").read_text(encoding="utf-8"))
    annotations = json.loads((DATA / "annotations.json").read_text(encoding="utf-8"))
    embeddings = json.loads((DATA / "embeddings.json").read_text(encoding="utf-8"))
    records = catalog_records(inventory, catalog, source, annotations)
    if not records:
        raise ValueError("Refusing to build an empty catalog")
    vectors = verified_vectors(records, catalog, embeddings)
    if GENERATED.exists():
        shutil.rmtree(GENERATED)
    assets = GENERATED / "assets"
    assets.mkdir(parents=True)
    for filename in ("catalog.css", "catalog.js"):
        shutil.copyfile(DATA / "assets" / filename, assets / filename)
    (assets / "catalog.json").write_text(json.dumps(records, ensure_ascii=False), encoding="utf-8")
    (assets / "vectors.json").write_text(json.dumps({**EMBEDDING_MODEL, "scale": 127, "vectors": vectors}),
                                         encoding="utf-8")
    lines = [
        "# Presentations\n",
        "Find Bob Ward's public decks by title, topic, conference, or year, or search by meaning.\n",
        f"**{len(records)} presentations.** Titles link to the public OneDrive collection; "
        "use the folder and filename shown to find the original. OneDrive does not preserve individual deck links.\n",
        f'<div id="deck-search" data-catalog="assets/catalog.json" data-vectors="assets/vectors.json" '
        f'data-recent="{RECENT_COUNT}" data-model="{EMBEDDING_MODEL["model"]}" data-dtype="{EMBEDDING_MODEL["dtype"]}">',
        '<div class="deck-tools">',
        '<label>Search presentations<input id="deck-query" type="search" placeholder="Try blocking, Hyperscale, or why is my query slow"></label>',
        '<label class="deck-semantic"><input id="deck-semantic" type="checkbox"> Search by meaning (vector search)</label>',
        '<p id="deck-semantic-note" class="deck-note">Runs a small language model in your browser, so nothing you type '
        'leaves your device. The first use downloads about 25 MB from jsDelivr and Hugging Face, then caches it.</p>',
        '<p id="deck-semantic-status" class="deck-note" role="status" aria-live="polite"></p>',
        '<label>Technology<select id="deck-technology"><option value="">All technologies</option></select></label>',
        '<label>Conference / collection<select id="deck-conference"><option value="">All events and collections</option></select></label>',
        '<label>Year<select id="deck-year"><option value="">All years</option></select></label>',
        '</div><button id="deck-reset" type="button">Reset filters</button>',
        '<h2 id="deck-heading" class="deck-heading">Presentations</h2>',
        '<p id="deck-count" role="status" aria-live="polite">Loading presentation catalog...</p>',
        '<div id="deck-results" class="deck-grid"></div>',
        '<div class="deck-actions"><button id="deck-more" type="button" hidden>Show more</button>'
        '<button id="deck-browse" type="button" hidden>Browse all presentations</button></div></div>',
        "<noscript>JavaScript is off. Browse the full list below.</noscript>\n",
        '<details class="deck-fallback"><summary>Browse all presentation links</summary><ul>',
    ]
    for record in records:
        title = html.escape(record["title"])
        href = html.escape(record["collectionUrl"], quote=True)
        lines.append(f'<li><a href="{href}">{title}</a> &mdash; {html.escape(record["description"])} '
                     f'<br>Folder: {html.escape(record["sourceFolder"] or "Main collection")} '
                     f'&middot; File: {html.escape(record["filename"])}</li>')
    lines.extend(["</ul></details>", "\n[BobSQL home](https://rgward.github.io/bobsql/) "
                  "&middot; [Original public collection](https://aka.ms/bobwardms)\n"])
    (GENERATED / "index.md").write_text("\n".join(lines), encoding="utf-8")
    print(f"Generated catalog of {len(records)} presentations (no slide pages)")


def documents_for_embedding():
    source = json.loads((DATA / "source.json").read_text(encoding="utf-8"))
    inventory = json.loads((DATA / "inventory.json").read_text(encoding="utf-8"))
    catalog = json.loads((DATA / "catalog.json").read_text(encoding="utf-8"))
    annotations = json.loads((DATA / "annotations.json").read_text(encoding="utf-8"))
    return embedding_documents(catalog_records(inventory, catalog, source, annotations), catalog)


if __name__ == "__main__":
    if "--embedding-documents" in sys.argv[1:]:
        sys.stdout.buffer.write(json.dumps(documents_for_embedding(), ensure_ascii=False).encode("utf-8"))
    else:
        build()
