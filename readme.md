# BobSQL

SQL Server and Azure SQL examples, book companion scripts, and hands-on
troubleshooting guides. Browse and search them on the
[BobSQL website](https://rgward.github.io/bobsql/).

[![Tour of the BobSQL website: labs, skills, examples, and the presentation library](site/assets/bobsql-launch.gif)](https://rgward.github.io/bobsql/)

## Start here

| Collection | Starting point |
| --- | --- |
| Examples | [Demo catalog](examples/readme.md) |
| Book companion material | [Chapter scripts](books/) |
| Troubleshooting | [Performance, tempdb, and backup/recovery diagnostics](troubleshoot/readme.md) |

Read the selected collection's README for prerequisites, execution order, and
cleanup. There is no shared build or deployment command. Use disposable labs for
demos, and obtain approval for billable or disruptive operations.

## New Hyperscale examples

Four standalone Caldova examples are available in the [demo catalog](examples/readme.md):

- [Evidence Agent](examples/caldovaevidenceagent/README.md): native embeddings,
  DiskANN vector search, governed SQL MCP tools, and a Microsoft Foundry hosted agent.
- [Research](examples/caldovaresearch/README.md): serverless evidence search,
  a one-million-row vector-search target, and named-replica read scale-out.
- [Hands-Free Indexing](examples/handsfreeindexing/README.md): automatic index
  creation and Automatic Index Compaction with live measurements.
- [Start and Grow Hyperscale](examples/startandgrowhyperscale/README.md):
  serverless scheduling, elastic pools, and native cross-database queries.

Read each example's prerequisites and runbook before deploying billable resources.
See [corpus attribution](examples/THIRD-PARTY-NOTICES.md) for the evidence-search datasets.

## New Azure SQL Database container example

- [Azure SQL Database container](examples/sqldbcontainer/README.md): run the
  public preview Azure SQL Database engine locally with a Customer Service Desk
  app demonstrating JSON, dynamic data masking, and vector search.

Read the example's README for prerequisites, image license terms, and cleanup.

## Copilot skills

Open this repository in VS Code to use the
[workspace skills](.github/skills/) for demos and troubleshooting. Ask for a
scenario or invoke its skill from the chat slash-command menu.

The [performance troubleshooting skills](troubleshoot/performance/readme.md)
cover high CPU, blocking, deadlocks, memory grants, read IO, buffer pool churn,
and healthy cache occupancy. They guide evidence collection and require approval
for changes; they do not run remediation agents.

The [backup and recovery category](troubleshoot/backup-recovery/readme.md)
starts with general log truncation troubleshooting, whether or not backups are
running. Use the [log-truncation skill](.github/skills/log-truncation/SKILL.md)
for read-only SQL Server diagnosis of transactions, backup requirements,
replicas, replication/CDC, checkpoints and VLF reuse. The separate native
backup-overlap lab demonstrates one branch, not a vendor-specific prerequisite.

For hands-on learning, [Fix SQL with Bob](troubleshoot/performance/reproduce.md)
provides nine standalone labs for Azure SQL Database and SQL Server 2025 with reproduction scripts,
diagnosis, suggested solutions, verification, and cleanup. Use the
[fix-sql-labs skill](.github/skills/fix-sql-labs/SKILL.md) for a guided walkthrough.
These deliberately disruptive labs require disposable databases and explicit
approval; no database agent or monitoring preview is required.

## Contributing and security

Suggest examples and troubleshooting topics, or support existing ideas, in
[Ideas Discussions](https://github.com/rgward/bobsql/discussions/categories/ideas).
Use [Issues](https://github.com/rgward/bobsql/issues/new/choose) for bugs and
documentation corrections. Do not include secrets or production captures.

Include a local README with prerequisites and cleanup when adding a demo, and
update its catalog entry and skill.

Follow [Secret scanning](SECRET-SCANNING.md) for contributor checks and safe
credential handling. See [Security policy](SECURITY.md) to report vulnerabilities.

## License

This repository is licensed under the [MIT License](LICENSE).
