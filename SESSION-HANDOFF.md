# BobSQL continuation handoff

Saved December 12, 2026. Continue on branch `bw` in `rgward/bobsql`.

## Latest saved state

- Website/catalog implementation is committed and published:
  `38ac3d7` added the presentation catalog; `ad9707a` simplified it to titles
  and short descriptions. This handoff is the subsequent documentation commit.
- Live homepage: <https://rgward.github.io/bobsql/>.
  Live presentations: <https://rgward.github.io/bobsql/presentations/>.
- The latest user direction is: **"I don't need the presentation search to
  show slides. We just need to list the deck titles and maybe short sentence."**
  Preserve that simplification. Do not restore slide excerpts, citations,
  slide pages, or grounded chat without a new request. (Update: the public
  scope is now categories, the 10 most recent decks, and keyword search; see
  "Active effort" below.)
- All 326 public decks have repository-side extracted records. The published
  catalog contains titles, short descriptions, and metadata only, not slides.
  Keyword search matches deck metadata and the words of visible slide text,
  but lists decks only. Category/event/year filters combine; Reset clears all.
- Current decks (2019 onward, newest version of each talk; `DOWNLOAD_SINCE`
  in `build.py`, per-deck `download` overrides in `annotations.json`) are
  copied to the GitHub release `decks` by `scripts/presentations/publish.cjs`
  and their titles download directly. Older decks link to the OneDrive
  archive, which stays the untouched master (user: do not remove anything from
  OneDrive). Each result shows categories, event, and a disclosure with the
  exact OneDrive folder and filename. Default descriptions are metadata-derived,
  not prose summaries of the slides; reviewed overrides belong in
  `presentations/annotations.json`.
- Light mode remains the homepage default. Desktop quadrants are Fix SQL
  with Bob / Explore examples above Books / Presentations; mobile stacks.
- The latest changes passed 10 focused Python tests, strict MkDocs builds,
  JavaScript syntax checks, and fresh-browser local/live checks for 326
  results, search/reset, mobile layout, and absence of slide pages/excerpts.
  GitHub Pages deployment `48903798863` succeeded for `ad9707a`.
- No implementation task is currently underway. Continue with the user's
  next requested refinement, preserving the approved simple catalog.

## Current website and troubleshooting

- The live site is <https://rgward.github.io/bobsql/>. GitHub Actions publishes
  `site/` when its content changes on `main` (merge reviewed PRs from `bw`;
  pushes to `bw` do not change the live site); see
  [.github/workflows/pages.yml](.github/workflows/pages.yml).
- Keep the Cowboys-themed homepage, existing examples, original demo paths,
  search/filter behavior, and bevelled clickable controls.
- The homepage is a compact launcher: one top bar (BobSQL, GitHub,
  **File a bug**, **Vote on an idea**, theme), then Fix SQL with Bob, Explore
  examples, Books, and Presentations in a two-by-two desktop grid.
  No duplicate navigation or full catalog on the homepage.
- Four example-area cards open `site/examples.html?area=...`, prefiltered.
  The separate catalog preserves all records and search/topic/platform filters.
  Cloud & Fabric uses that same catalog, not a second detailed listing.
  Shared `site.css` and `theme.js` preserve the Cowboys styling and theme across
  pages. Those pages require no build; the presentation portal uses MkDocs.
- Fix SQL with Bob now has two compact buttons: **Labs** and **Skills**.
  They open separate `troubleshoot/labs.md` and `troubleshoot/skills.md`
  catalogs, without fragments because GitHub section jumps were unreliable.
  Each starts with its main heading and lists all categories
  and direct lab/skill links are listed. Supported examples appear beside
  each button (below on mobile), not as full catalogs on the website.
  Do not reintroduce the confusing intermediate scenario/short-guide layer.
- The user still wants further troubleshooting refinement. The two-path
  organization is implemented, not a declaration that all UX work is finished.
- Backup/recovery includes general log-truncation diagnostics and the
  `log-truncation` skill. Backup overlap is one branch with a separate teaching
  lab, not a prerequisite for diagnosing all log growth.
- Log collectors support SQL Server 2019+ user databases on standalone
  instances / AG primaries. Preserve documented product guards and approvals.
- No live SQL validation has been claimed. Do not run destructive teaching
  workloads against an incident system.
- The previous two-path site passed 79 headless Chrome assertions at desktop/mobile
  widths, local destination checks, JavaScript syntax, CSS parsing, and
  whitespace checks during this chat.

## Active effort: searchable presentation library

The user approved starting this effort after approving the homepage. The
standalone versioning spotlight has been removed from below Fix SQL
with Bob; SQL Versioning remains in the searchable example catalog.

The MkDocs Material portal, public collection inventory, visible-slide keyword
index, four-quadrant homepage, and reviewed-refresh/build workflows are
implemented. The user subsequently simplified the public portal: show deck
titles and short descriptions only, no slide excerpts or slide-text pages.
Published JSON excludes slide records. See `presentations/readme.md` for
current setup, scope, and limitations. The user then settled the public scope:
**category buttons, the 10 most recently updated decks, and keyword search**,
sorted by best match or newest first, never by clicks or views. The keyword
search is a static BM25F index (`assets/search-index.json`, built by
`scripts/presentations/build.py`) of deck metadata plus the words and adjacent
word pairs of visible slide text, queried in the browser by
`presentations/assets/deck-search.js`. Results show deck titles, categories,
and events, not slide text. Vector search, most-viewed lists, click counting,
and any server-side API were removed from this public repository at the user's
request; do not add them back here without new direction. Grounded chat is not
implemented.

The existing deck library is <https://aka.ms/bobwardms>.
The user explicitly confirmed:

> all decks on aka.ms/bobwardms are public and approved for anyone to download

Treat that shared collection as the approved source, not the broader OneDrive.
The short link redirects to OneDrive. An unauthenticated automated HTTP probe
returned 403 at the final destination, but a fresh signed-out Chrome profile
successfully enumerated 326 PPTX files. Anonymous original download and
slide-XML byte-range retrieval were verified. Do not mistake direct HTTP
failures for a claim that the collection is private. Direct file links reset
to the shared collection or request sign-in, so the portal honestly links to
the public collection with exact folder/file instructions. Current decks
(2019 onward) are therefore copied to the GitHub release `decks` for direct
downloads; older decks stay archive-only in OneDrive.

### User requirements

- Use the existing personal `rgward/bobsql` repository, not a new repository
  or Microsoft's corporate GitHub infrastructure.
- Keep original PPTX files in OneDrive; commit no PPTX files to Git. Current
  decks may be copied to the `decks` release (user approved, Dec 2026); never
  move, delete, or re-share anything in OneDrive.
- Use GitHub Pages with MkDocs Material for the presentation portal.
- Extract slide text and approved metadata automatically.
- Organize by technology, conference, and year.
- Current scope is categories, recent-10, and keyword search (metadata plus
  slide words, results list decks only). Earlier semantic/vector search,
  most-viewed, chat, and slide-citation proposals are superseded for the
  public UI and are not active requirements.
- Current decks download directly from the `decks` release; older decks link
  to the OneDrive archive. Visitors must not need to sign in.
- Use GitHub Actions for indexing and publishing.
- Minimize maintenance and hosting costs.
- Never expose private OneDrive content.
- Evaluate independently hosted Microsoft Foundry / Azure AI Search later;
  credentials and model calls must stay off GitHub Pages.
- Preserve existing repository functionality.

### Approved architecture and later phases

1. Keep the current homepage and add a Presentations entry.
2. Build an additive MkDocs Material portal at `/bobsql/presentations/`.
   Compose its generated output with the existing site in one Pages artifact;
   do not let separate deployments overwrite each other.
3. Use a collection-scoped source inventory and stable presentation IDs.
   Record title, technologies, conference, year, description, public source
   URL, source revision, and slide records with actual slide numbers.
4. Start with visible slide text. Exclude speaker notes, comments, hidden
   slides, embedded files, and incidental metadata by default.
   Review extracted content changes before publication.
5. The published catalog now lists titles and short descriptions with metadata
   filters. Do not generate slide pages or publish slide records. Current
   decks download from the `decks` release; older decks link to OneDrive.
6. Phase two: automate approved-source change detection and reviewed index
   updates. Keep temporary PPTX downloads out of Git, logs, caches, and
   published artifacts. Add a CI guard against PPTX commits.
7. Grounded chat remains a deferred idea, not an authorized next step. Keyword
   search is the public search; vector search and a most-viewed list were
   dropped from the public site.
8. Support removal from the site and future AI index; previously published
   copies cannot be guaranteed retractable.

## Resume on another computer

Fetch and switch to `bw`, then fast-forward from `origin/bw` after preserving
any local work:

```powershell
git fetch origin
git switch bw
git pull --ff-only origin bw
```

If `bw` does not exist locally, use `git switch --track origin/bw` instead.
Do not overwrite local changes or force a divergent branch.
Start a new Copilot chat in the repository with:

> Read SESSION-HANDOFF.md and presentations/readme.md. Continue our BobSQL
> website work from the saved state on bw. Keep presentation results to deck
> titles and short descriptions, without slides.

Read this file, [site/readme.md](site/readme.md), and
[presentations/readme.md](presentations/readme.md).
The original chat transcript remains in the originating Copilot session;
this committed handoff carries the design decisions across computers.
Machine-specific `bobsql.code-workspace` changes are intentionally excluded.

## Remaining limitations, not current tasks

- OneDrive itself cannot give anonymous per-deck links (deep links reset to
  the collection; document links request sign-in), so archive decks keep the
  collection link plus folder/file instructions. Until the refresh workflow
  reaches `main`, run `collect.cjs`, then `publish.cjs`, then commit
  `presentations/downloads.json` to publish new current decks.
- Reviewed refresh automation in
  `.github/workflows/presentation-refresh.yml` is on `main` (weekly and
  manual). It opens a review PR against `bw`; merge `bw` into `main` to
  publish. Enable "Allow GitHub Actions to create and approve pull requests"
  before its first run.
- Source access uses a disposable unsigned-in Chrome profile, Node 22+ and
  Python 3.11+. Collector reads bounded ZIP/slide XML byte ranges and reuses
  unchanged revisions; never save or commit PPTX originals, browser tokens,
  profiles, or temporary download links. Credential-looking assignments are
  redacted and secret scans must pass before publication.
- Presentation builds compose `site/presentations/` with the existing site in
  one Pages artifact. Build from committed, reviewed records only.
- A separate "SQL Server versions" example area was discussed but not
  implemented; it is not an active request.
