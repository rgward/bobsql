# BobSQL website draft

Open [index.html](index.html) in a browser for the chosen Cowboys-themed design.
The [previous design](previous-design.html) is retained for comparison.
Both are dependency-free static HTML files.

This folder is saved on `bw`; GitHub Pages deployment is not configured.
Do not treat committing this draft as approval to deploy it automatically.

The site includes five navigation areas, symptom-first troubleshooting under "Fix SQL with Bob",
searchable examples, and links to Ideas Discussions and bug reports.
Fix SQL with Bob also links to nine standalone Azure SQL Database reproduction
labs and the `fix-sql-labs` skill, separately from production-diagnosis guidance.
Lab scripts require disposable targets and explicit approval; no database-agent
or monitoring-preview dependency is carried into the standalone collection.
Source links currently target `bw`. The vote button currently opens the Ideas
category; a direct new-idea form and a separate browse/vote link were discussed
but have not yet been implemented.

Before publication, validate the UI in an actual browser at desktop/mobile
widths, check public links, and review legacy example status notes. SQL diagnostic
scripts have offline syntax checks, not live-database validation.
