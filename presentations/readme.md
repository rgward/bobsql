# Presentation catalog

The public portal is published at
<https://rgward.github.io/bobsql/presentations/> alongside the existing BobSQL
homepage and examples. It uses MkDocs Material. The page opens on the **10 most recently updated decks**
(title, up to three category chips, event, and the OneDrive modified date) and offers
keyword search, filters, and an opt-in **Search by meaning (vector search)** mode.
Public results show only deck titles and short descriptions. There are no slide
excerpts, slide citations, or generated slide-text pages; slide records are not
included in the published catalog JSON.

The only approved source is <https://aka.ms/bobwardms>. `source.json` fixes
the public collection and its folder boundary. The collector starts a new,
signed-out Chrome profile, observes that collection's public listing, and
traverses only its descendants. It does not use a personal browser profile,
Microsoft account, Graph app registration, or access to the rest of OneDrive.

## What is published

- `inventory.json`: PPTX names, approved folder paths, stable item GUIDs, public
  app locations, sizes, and source revisions.
- `catalog.json` (repository only): extracted visible slide-shape text in actual presentation
  order. Hidden slides retain their position in numbering but are excluded.
  Speaker notes, comments, embedded objects/files, masters/layouts, and document
  properties are not indexed. Hidden shapes/groups are excluded; text baked
  into images is not OCR'd. Credential-looking password assignments (including
  demonstration values) are replaced with `<redacted>` before storage/indexing.
  This is a conservative filter, not a guarantee of detecting every possible
  secret; publication still requires review and the repository's secret scan.
- Technology labels inferred from deck text, event/collection labels inferred
  from source folders, and years inferred from folder/file names. A year is
  `Undated` when unavailable. These labels are aids, not authoritative metadata.
  `annotations.json`, keyed by stable item GUID, can override `title`,
  `conference`, `year`, `technologies`, and `description`.

All deck buttons have the same size and open the public OneDrive collection.
Each has a short topic/event sentence and a Find original disclosure with its
exact folder and filename. Descriptions can be edited in `annotations.json`;
the default sentence uses inferred technology labels and the collection name,
not copied slide content. The main catalog combines keyword, technology,
conference/collection, and year filters; Reset clears them all.
Without JavaScript, the full presentation-link list still works.

**Original-file limitation:** the collection is accessible without sign-in,
and anonymous original downloads were verified through its public browser
session. Fresh-browser deep links with the collection's `redeem` parameter
reset to the collection; standalone document URLs request sign-in.
Consequently, the portal links to the **public collection**, shows the exact
folder and filename, and tells the visitor to select the file and Download.
It does not advertise an unverified one-click file download. Inventory
`sourceUrl` values identify OneDrive app locations, not verified direct-download
URLs. Resolving stable anonymous per-file links remains a follow-up.

## Build and preview

From the repository root (Python 3.11+):

```powershell
python -m pip install -r presentations\requirements.txt
python -m unittest discover -s scripts\presentations -p "test_*.py" -v
python scripts\presentations\build.py
python -m mkdocs build --strict -f presentations\mkdocs.yml
python -m http.server 8000 --bind 127.0.0.1 --directory site
```

Open `http://127.0.0.1:8000/` for the four-quadrant homepage and
`http://127.0.0.1:8000/presentations/` for the catalog. Generated Markdown,
HTML, and search indexes are ignored by Git. The Pages workflow builds only
reviewed, committed JSON and composes both sites in **one** upload artifact.
Pages deployment never downloads or refreshes source decks.

## Refresh and review

Collection requires Node.js 22+ (global WebSocket), Python 3.11+, and Chrome.
On Windows the default Chrome executable is used; set `CHROME_PATH` or
`PYTHON` to select other executables.

```powershell
node scripts\presentations\collect.cjs --inventory-only
node scripts\presentations\collect.cjs --limit=3
node scripts\presentations\collect.cjs
```

`--limit` limits newly extracted decks, not inventory size. A full refresh
reuses unchanged source revisions, removes deleted records, and retrieves only
ZIP directory/slide-XML byte ranges rather than tens of gigabytes of embedded
media. Originals are never saved to the repository or to disk. Temporary
download URLs and the public session's bearer token stay in memory, are never
logged or serialized, and the disposable browser profile is removed at exit.
Interrupted extraction saves completed records atomically. Failures are
reported with a nonzero exit; rerun to resume. Never publish an unreviewed
partial refresh. If a changed source is not extracted yet, the build rejects
the stale text instead of silently publishing it.

Review the inventory/catalog diff, inferred titles and labels, and slide text
before committing. Text inside a deck is data, never build instructions.
Public-source approval does not authorize exposing notes or broadening sharing
permissions. No sharing permissions are changed by collection.

`presentation-refresh.yml` supplies a manual/weekly refresh job on a disposable
Windows runner. It pushes changes to a new branch and opens a pull request;
it never merges or publishes. Enable repository permission for GitHub Actions
to create pull requests before using it. GitHub only discovers scheduled and
manual workflows from the default branch. The current default is `main`, while
this website work is on `bw`; the new refresh workflow must reach `main` before
its schedule/manual entry is available. Until then, run the commands above
locally and review/commit changes to `bw`. Do not change the default branch or
merge unrelated work just to enable the schedule.
The refresh job also runs the repository's Gitleaks configuration before
creating a public branch; a detected credential blocks the proposal.

The presentation check rejects tracked PPTX originals and checks extraction,
scope boundaries, and a strict portal build. `.gitignore` also excludes PPTX.
Do not upload browser profiles, download URLs, PPTX files, or extraction scratch
data as workflow artifacts or caches.

Removing a source deck removes it from the next reviewed site/search build.
Git history, browser caches, and already-downloaded copies cannot be retracted.
## Search by meaning (vector search)

mbeddings.json holds one 384-dimension int8 vector per deck, computed with
Xenova/all-MiniLM-L6-v2 (q8) from the title, metadata, and slide titles (slide
text is never published). The build rejects missing, stale, or wrong-model
vectors and publishes them as ectors.json. When a visitor ticks the box, the
browser loads transformers.js (jsDelivr) and the model (Hugging Face, about
25 MB, cached afterward), embeds the query locally, and ranks decks by cosine
similarity plus a small boost for keyword matches. The query never leaves the
browser; there is no backend, credential, or cost. If loading fails, search falls
back to keywords.

Refresh vectors after the catalog changes (the refresh workflow does this):

```powershell
npm ci --prefix scripts/presentations
node scripts\presentations\embed.mjs
python scripts\presentations\build.py
```

"Most recent" uses the OneDrive listing's modified time (modified in
inventory.json). Categories are inferred from the title, file name, folder,
and slide titles.

Grounded chat remains a later phase requiring a separate backend, validated
slide citations, insufficient-evidence behavior, rate/cost limits, and
credentials kept off GitHub Pages. A "most viewed" list would need a view
counter service and is not implemented.