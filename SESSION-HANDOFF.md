# BobSQL continuation handoff

Saved December 10, 2026. Continue on branch `bw` in `rgward/bobsql`.

## Current website and troubleshooting

- The live site is <https://rgward.github.io/bobsql/>. GitHub Actions publishes
  `site/` when its content changes on `bw`; see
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
Published JSON excludes slide records; search matches deck metadata.
See `presentations/readme.md` for current setup, scope, and
limitations. Semantic search/chat are not implemented.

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
the public collection with exact folder/file instructions rather than claiming
one-click downloads. Stable anonymous per-file links remain unresolved.

### User requirements

- Use the existing personal `rgward/bobsql` repository, not a new repository
  or Microsoft's corporate GitHub infrastructure.
- Keep original PPTX files in OneDrive; commit no PPTX files to GitHub.
- Use GitHub Pages with MkDocs Material for the presentation portal.
- Extract slide text and approved metadata automatically.
- Organize by technology, conference, and year.
- Support keyword and semantic search, followed by grounded conversational
  answers with presentation and slide-number citations.
- Link downloads to the original OneDrive files; visitors must not need to
  sign in.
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
5. Phase one: verify source access with a small sample, then ship catalog,
   filters, slide-text keyword search, slide anchors, and verified public
   download links. MkDocs built-in search is keyword, not semantic.
6. Phase two: automate approved-source change detection and reviewed index
   updates. Keep temporary PPTX downloads out of Git, logs, caches, and
   published artifacts. Add a CI guard against PPTX commits.
7. Phase three: add semantic search and chat over the same slide records.
   Use a separate backend, evidence-grounded answers, validated citations,
   insufficient-evidence responses, rate limits, and cost controls.
8. Support removal from the site and future AI index; previously published
   copies cannot be guaranteed retractable.

## Resume on another computer

Fetch and switch to `bw`, then fast-forward from `origin/bw` after preserving
any local work. Read this file and [site/readme.md](site/readme.md).
The original chat transcript remains in the originating Copilot session;
this committed handoff carries the design decisions across computers.
Machine-specific `bobsql.code-workspace` changes are intentionally excluded.
