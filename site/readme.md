# BobSQL website draft

The compact intro contains BobSQL, a one-line description, and two top buttons:
**File a bug** and **Vote on an idea**. The area cards provide navigation without
duplicate intro links or a promotional side panel. Both action buttons remain
visible on mobile.

Fix SQL with Bob has two buttons: **Labs** and **Skills**. Each opens the matching
section of the [repository troubleshooting catalog](../troubleshoot/readme.md),
where all current categories and direct lab/skill links are listed. Short,
always-visible examples sit beside each button, stacking below it on mobile.
The website does not repeat the full catalog or add a scenario accordion.
Skill names, an invocation prompt, platform limits, and detailed safety guidance
live in the repository catalog.
External section links use GitHub's rendered `user-content-labs` and
`user-content-skills` IDs so navigation scrolls directly to the headings.

Live site: <https://rgward.github.io/bobsql/>

Open [index.html](index.html) in a browser for the chosen Cowboys-themed design.
The [previous design](previous-design.html) is retained for comparison.
Both are dependency-free static HTML files.

GitHub Pages publishes this folder as-is from `bw` through
[pages.yml](../.github/workflows/pages.yml). The workflow runs when `site/**`
changes on `bw`, or manually. Change its branch filter when the site moves to `main`.

The site includes five navigation areas, two-path troubleshooting under "Fix SQL with Bob",
searchable examples, and links to Ideas Discussions and bug reports.
The repository catalog links to nine standalone Azure SQL Database reproduction
labs and the `fix-sql-labs` skill, separately from production-diagnosis guidance.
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
