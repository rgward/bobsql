# Labs

Reproduce a problem, understand it, evaluate a fix, verify the result, and clean
up. **Use disposable targets only, never an incident or production system.**
Labs deliberately create problems and can reset objects or change settings.
Read prerequisites, confirm the target, and approve operations first. Azure
compute and storage are billable.

## Performance labs

These nine labs run on **Azure SQL Database** and **SQL Server 2025** (on-premises,
VM, or container). Read the
[shared setup, permissions, sizing, and cleanup requirements](performance/reproduce.md);
the larger memory and IO labs use roughly 9-20 GB. On SQL Server, the CPU,
memory-grant, and memory/IO labs need a small or memory-capped test instance;
see [Platforms](performance/reproduce.md#platforms). Earlier SQL Server
versions, Azure SQL Managed Instance, and SQL database in Microsoft Fabric may
work but have not been tested. For Copilot-guided learning,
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

## tempdb labs

| Lab | Platform and scope |
| --- | --- |
| [Space consumption and reuse](tempdb/growth-and-slow-workloads/demo/readme.md) | SQL Server 2025 with SQLSimTools; observe space use and cleanup, not forced file growth or slow queries |

## Backup and recovery labs

| Lab | Platform and scope |
| --- | --- |
| [Log reuse during backup overlap](backup-recovery/log-growth-during-backups/demo/readme.md) | SQL Server 2019+ standalone; one possible log-retention cause, not every truncation problem |

## Engine internals and debugging labs

| Collection | What to explore |
| --- | --- |
| [Inside Waits, Latches, and Spinlocks workshop](../examples/insidewaitslatchesspinlocks_workshop/readme.md) | Numbered labs for waits, blocking, scheduler yield, threadpool exhaustion, latches, and spinlocks |
| [Waits, Latches, and Spinlocks examples](../examples/insidewaitslatchesspinlocks/readme.md) | Waits, contention, and log governance; check each demo's platform |
| [Debugging SQL Server](../examples/debugging_sql/readme.md) | WinDbg labs for hangs, access violations, and unexplained CPU |

Return to [Fix SQL with Bob](readme.md), or investigate an existing problem with
[Skills](skills.md).
