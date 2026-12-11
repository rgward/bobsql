# Skills

Investigate an existing problem using evidence, not a reproduction workload.
Open this repository in **VS Code with Copilot**, choose a skill below, and ask
Copilot to use its name with your symptoms. Links open skill instructions; they
do not launch Copilot or run SQL.

**Example prompt:**

> Use perf-blocking to help investigate blocked queries. Confirm my platform and
> target, then ask for approval before collecting evidence. Do not change
> anything without my approval.

Skills help collect evidence, narrow the cause, and propose a next step.
Confirm platform and permission requirements first. Obtain approval for
collection and separate approval for changes; keep credentials and incident
evidence private. Never run learning workloads against an affected system.

## Performance skills

For **SQL Server and Azure SQL**; collection methods differ by platform.
For high CPU, choose based on evidence so far, not an assumption that an index
is missing. See the [performance guide](performance/readme.md) for collection
support, permissions, and the common incident procedure.

| Symptom | Skill |
| --- | --- |
| High CPU: excessive scans or a missing index | [perf-cpu-missing-index](../.github/skills/perf-cpu-missing-index/SKILL.md) |
| High CPU: conversions or query antipatterns | [perf-cpu-antipattern](../.github/skills/perf-cpu-antipattern/SKILL.md) |
| High CPU: concurrency or compute capacity | [perf-cpu-capacity](../.github/skills/perf-cpu-capacity/SKILL.md) |
| Queries are blocked | [perf-blocking](../.github/skills/perf-blocking/SKILL.md) |
| Transactions deadlock | [perf-deadlocks](../.github/skills/perf-deadlocks/SKILL.md) |
| Queries wait for memory or spill | [perf-memory-grants](../.github/skills/perf-memory-grants/SKILL.md) |
| Physical reads are slow | [perf-read-io](../.github/skills/perf-read-io/SKILL.md) |
| Buffer pool churn and repeated rereads | [perf-buffer-churn](../.github/skills/perf-buffer-churn/SKILL.md) |
| Memory is full: healthy caching or pressure? | [perf-healthy-cache](../.github/skills/perf-healthy-cache/SKILL.md) |

## tempdb skills

| Symptom | Skill | Supported diagnostic kit |
| --- | --- | --- |
| tempdb data files or transaction log keep growing | [tempdb-growth](../.github/skills/tempdb-growth/SKILL.md) | SQL Server 2019+ / Azure SQL Managed Instance |

The kit does not support Azure SQL Database, Synapse, or Fabric.
See the [tempdb category](tempdb/readme.md) for diagnostic guides.

## Backup and recovery skills

| Symptom | Skill | Supported collectors |
| --- | --- | --- |
| Transaction log is growing, full, or will not truncate | [log-truncation](../.github/skills/log-truncation/SKILL.md) | SQL Server 2019+ user databases on standalone instances / AG primaries |

The log skill covers reuse waits with or without backups running: transactions,
missing log backups, replicas, replication/CDC, checkpoints, and backup-related
retention. Backup overlap is one branch, not a prerequisite. Its collectors do
not support AG secondaries, Managed Instance, Azure SQL Database, Synapse,
Fabric, or system databases. No restore-specific incident skill is advertised.
See the [backup and recovery category](backup-recovery/readme.md) for guides.

Return to [Fix SQL with Bob](readme.md), or learn in a disposable environment
with [Labs](labs.md).
