# Fix SQL with Bob

Choose **[Labs](#labs)** for hands-on learning or **[Skills](#skills)** to
investigate an existing problem with Copilot. All current categories are listed
below; each lab or skill link opens its instructions directly.

## Labs

Reproduce a problem, understand it, evaluate a fix, verify the result, and clean
up. **Use disposable targets only, never an incident or production system.**
Labs deliberately create problems and can reset objects or change settings.
Read prerequisites, confirm the target, and approve operations first. Azure
compute and storage are billable.

### Performance labs

These nine labs target **Azure SQL Database**. Read the
[shared setup, permissions, sizing, and cleanup requirements](performance/reproduce.md);
the larger memory and IO labs use roughly 9-20 GB. For Copilot-guided learning,
use the [fix-sql-labs skill](../.github/skills/fix-sql-labs/SKILL.md).

| Lab | What to explore |
| --- | --- |
| [Missing index](performance/highcpu-missing-index/readme.md) | High CPU and excessive scans |
| [Query antipattern](performance/highcpu-antipattern/readme.md) | Parameter type mismatch and column-side conversion |
| [Compute capacity](performance/highcpu-lackofresources/readme.md) | CPU demand exceeds capacity |
| [Blocking](performance/waiting-blocking/readme.md) | Find the lead blocker |
| [Deadlocks](performance/waiting-deadlocks/readme.md) | Correct transaction access order |
| [Memory grants](performance/waiting-memorygrant/readme.md) | Sorts, grants, and concurrency |
| [Physical reads](performance/highio-reads/readme.md) | Read IO and capacity |
| [Buffer pool churn](performance/memory-pressure/readme.md) | Working-set pressure and rereads |
| [Healthy full cache](performance/high-bpool/readme.md) | Recognize when no fix is needed |

### tempdb labs

| Lab | Platform and scope |
| --- | --- |
| [Space consumption and reuse](tempdb/growth-and-slow-workloads/demo/readme.md) | SQL Server 2025 with SQLSimTools; observe space use and cleanup, not forced file growth or slow queries |

### Backup and recovery labs

| Lab | Platform and scope |
| --- | --- |
| [Log reuse during backup overlap](backup-recovery/log-growth-during-backups/demo/readme.md) | SQL Server 2019+ standalone; one possible log-retention cause, not every truncation problem |

### Engine internals and debugging labs

| Collection | What to explore |
| --- | --- |
| [Inside Waits, Latches, and Spinlocks workshop](../examples/insidewaitslatchesspinlocks_workshop/readme.md) | Numbered labs for waits, blocking, scheduler yield, threadpool exhaustion, latches, and spinlocks |
| [Waits, Latches, and Spinlocks examples](../examples/insidewaitslatchesspinlocks/readme.md) | Waits, contention, and log governance; check each demo's platform |
| [Debugging SQL Server](../examples/debugging_sql/readme.md) | WinDbg labs for hangs, access violations, and unexplained CPU |

## Skills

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

### Performance skills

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

### tempdb skills

| Symptom | Skill | Supported diagnostic kit |
| --- | --- | --- |
| tempdb data files or transaction log keep growing | [tempdb-growth](../.github/skills/tempdb-growth/SKILL.md) | SQL Server 2019+ / Azure SQL Managed Instance |

The kit does not support Azure SQL Database, Synapse, or Fabric.
See the [tempdb category](tempdb/readme.md) for diagnostic guides.

### Backup and recovery skills

| Symptom | Skill | Supported collectors |
| --- | --- | --- |
| Transaction log is growing, full, or will not truncate | [log-truncation](../.github/skills/log-truncation/SKILL.md) | SQL Server 2019+ user databases on standalone instances / AG primaries |

The log skill covers reuse waits with or without backups running: transactions,
missing log backups, replicas, replication/CDC, checkpoints, and backup-related
retention. Backup overlap is one branch, not a prerequisite. Its collectors do
not support AG secondaries, Managed Instance, Azure SQL Database, Synapse,
Fabric, or system databases. No restore-specific incident skill is advertised.
See the [backup and recovery category](backup-recovery/readme.md) for guides.
