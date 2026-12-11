# BobSQL website draft

Fix SQL with Bob starts with two paths: **Learn with a lab** and **Solve an
existing problem with a skill**. Lab buttons open walkthroughs directly.
Problem buttons open the matching Copilot skill instructions, with skill names
and an example invocation prompt on the page. There is no intermediate
scenario accordion or short diagnostic-notes destination.

Live site: <https://rgward.github.io/bobsql/>

Open [index.html](index.html) in a browser for the chosen Cowboys-themed design.
The [previous design](previous-design.html) is retained for comparison.
Both are dependency-free static HTML files.

GitHub Pages publishes this folder as-is from `bw` through
[pages.yml](../.github/workflows/pages.yml). The workflow runs when `site/**`
changes on `bw`, or manually. Change its branch filter when the site moves to `main`.

The site includes five navigation areas, two-path troubleshooting under "Fix SQL with Bob",
searchable examples, and links to Ideas Discussions and bug reports.
Fix SQL with Bob also links to nine standalone Azure SQL Database reproduction
labs and the `fix-sql-labs` skill, separately from production-diagnosis guidance.
Lab scripts require disposable targets and explicit approval; no database-agent
or monitoring-preview dependency is carried into the standalone collection.
The Backup and recovery category adds general log truncation diagnosis,
read-only SQL Server collectors and the `log-truncation` skill, with or without
backups running. Backup overlap is one branch with a separate native streaming
lab that requires measured overlap before drawing conclusions.
The website lists the backup-overlap teaching lab under learning and one general
log-truncation skill under existing problems, with collector platform limits.
The tempdb teaching lab and incident skill are likewise separated. No
restore-specific incident skill is advertised.
Source links currently target `bw`. The vote button currently opens the Ideas
category; a direct new-idea form and a separate browse/vote link were discussed
but have not yet been implemented.

Before pushing site changes, validate the UI in an actual browser at desktop/mobile
widths, check public links, and review legacy example status notes. SQL diagnostic
scripts have offline syntax checks, not live-database validation.
