# BobSQL website draft

The homepage is a compact launcher, not the full example catalog:

- One top bar contains BobSQL, GitHub, **File a bug**, **Vote on an idea**, and
  the theme toggle. Controls wrap on mobile rather than disappearing.
- **Fix SQL with Bob** offers Labs and Skills, with brief supported examples.
  It sits alongside **Explore examples** at the top on desktop so both sets of
  buttons are visible together; the sections stack on tablet and mobile.
- **Explore examples** has four areas: SQL + AI, Inside SQL, Build locally, and
  Cloud & Fabric. Each opens [examples.html](examples.html) with its `area`
  query parameter preselected. Browse all examples opens the unfiltered catalog.
- **Books** links directly to the SQL Hyperscale book site and repository
  companion material.
- **Presentations** sits across from Books, completing four quadrants on
  desktop. It opens the presentation catalog (10 most recent decks, categories, and
  keyword search) or submits a keyword search directly (`presentations/?search=`).
  Results show deck titles, categories, and events, not slide text.
  All four sections stack on mobile.

The separate catalog preserves all example records, search, topic/area/platform
filters, status notes, and direct source links. Each example is a compact,
name-only, equal-sized grid button opening its source immediately, without
expanding a description. Selecting a platform clears search, area, and topic
filters so an earlier category selection cannot hide that platform's examples.
Compatibility notes appear below the buttons; descriptions and tags still
contribute to search.
It has no duplicate Cloud &
Fabric listing. [site.css](site.css) and [theme.js](theme.js) are shared by both
pages; light mode is the default and internal navigation carries the chosen
theme. Dark mode remains available through the toggle or `scoutTheme=dark`.
The homepage and example catalog require no build. The presentation portal is
built separately with MkDocs Material; see
[presentation setup and source boundaries](../presentations/readme.md).

Fix SQL with Bob has two buttons: **Labs** and **Skills**. Each opens a separate
repository catalog, [Labs](../troubleshoot/labs.md) or
[Skills](../troubleshoot/skills.md), starting with its main heading.
All current categories and direct lab/skill links are listed there. Short,
always-visible examples sit beside each button, stacking below it on mobile.
The website does not repeat the full catalog or add a scenario accordion.
Skill names, an invocation prompt, platform limits, and detailed safety guidance
live in the repository catalog.
These links deliberately have no fragment: GitHub's asynchronous rendering made
section jumps within a combined README unreliable.

Live site: <https://rgward.github.io/bobsql/>

Open [index.html](index.html) in a browser for the Cowboys-themed homepage,
or [examples.html](examples.html) for the searchable catalog.
The [previous design](previous-design.html) is retained for comparison.
The published output remains static HTML, CSS, and JavaScript.

GitHub Pages publishes this folder from `main` through
[pages.yml](../.github/workflows/pages.yml). The workflow runs when `site/**`
or the presentation sources/build scripts change on `main` (normally by merging
a reviewed pull request from `bw`), or manually; manual runs also check out
`main`. It builds the reviewed presentation catalog into `site/presentations/`,
then uploads the complete site as one Pages artifact. Pushes to `bw` do not
change the live site.

The site separates troubleshooting, example browsing, and book material.
The repository catalog links to nine standalone reproduction labs for Azure SQL
Database and SQL Server 2025 and the `fix-sql-labs` skill, separately from production-diagnosis guidance.
Lab scripts require disposable targets and explicit approval; no database-agent
or monitoring-preview dependency is carried into the standalone collection.
The Backup and recovery category adds general log truncation diagnosis,
read-only SQL Server collectors and the `log-truncation` skill, with or without
backups running. Backup overlap is one branch with a separate native streaming
lab that requires measured overlap before drawing conclusions.
The repository catalog lists the backup-overlap teaching lab under learning and one general
log-truncation skill under existing problems, with collector platform limits.
The tempdb teaching lab and incident skill are likewise separated. No
restore-specific incident skill is advertised.
Source links currently target `bw`. The vote button currently opens the Ideas
category; a direct new-idea form and a separate browse/vote link were discussed
but have not yet been implemented.

Before pushing site changes, validate the UI in an actual browser at desktop/mobile
widths, check public links, and review legacy example status notes. SQL diagnostic
scripts have offline syntax checks, not live-database validation.
