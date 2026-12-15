# Transaction log will not truncate or keeps growing

## Start with the symptom, not a backup technology

Use this guide for rising log occupancy, failed writes/error 9002, an apparently
stalled truncation point, or a log file that remains large. **No concurrent
data backup, VDI product, or VSS snapshot is required.** Backup-related retention
is one possible cause alongside transactions, replicas, replication/CDC,
checkpoint/recovery work, and capacity limits.

Separate three questions:

1. Is log **occupied**, or is an already-large physical file mostly reusable?
2. What currently prevents the retained log start from advancing?
3. Can the available storage and configured limits absorb the workload while
   that requirement exists?

A successful log backup, a committed transaction, and a reusable whole VLF are
different observations. Truncation does not shrink the physical file.

## Scope, permission, and safety

Collectors support **SQL Server 2019+ user databases on standalone instances
or AG primaries**. They reject system databases, secondaries, Managed Instance,
Azure SQL Database, Synapse, and Fabric; do not remove guards to force execution.
Use the existing [tempdb guide](../../tempdb/readme.md) for tempdb-specific
pressure. For older engines or other platforms, choose separately reviewed,
product-supported diagnostics. If the database cannot be opened, use approved
server/error-log evidence with its owner rather than assuming these collectors
can run inside it.

Confirm the approved server/database identity, build, role, recovery model,
incident window/time zone, errors, workload changes and actual volume headroom.
Obtain approval for read-only collection and read scripts first. The kit needs
`VIEW SERVER STATE`, plus `VIEW SERVER PERFORMANCE STATE` on SQL Server 2022+,
and applicable database DMV permissions. Only the optional backup-history
collector requires `msdb` access/SELECT on `dbo.backupset` and
`dbo.backupmediaset`; transaction/replica diagnosis does not depend on it.
Resolve errors rather than calling partial/restricted output healthy.

No collector takes backups, writes tables, captures SQL text/device paths,
changes configuration, starts XE, shrinks, or terminates sessions.
Keep results privately under [secret-handling rules](../../../SECRET-SCANNING.md).

## Collect only the evidence needed

| Order | Collector | Output |
| --- | --- | --- |
| 1 | [01-log-state.sql](01-log-state.sql) | Build/start time, database GUID, recovery model/ADR, reported holdup, replication/CDC/AG flags, checkpoint target, log occupancy/LSNs, individual VLFs, file limits and cumulative log IO |
| 2, for consumer investigation | [02-retention-consumers.sql](02-retention-consumers.sql) | Transactions, separate owner/request mappings, AG replica state/queues/reported progress when applicable |
| 3, for missing/log/data backup questions | [03-backup-evidence.sql](03-backup-evidence.sql) | Active backup/restore requests, at most 100 successful history rows from six hours, copy-only/snapshot flags, global delayed-log-pinning disabling flags |

Prefer existing monitoring or manually spaced 30-60 second samples. Take a
baseline and compare before/after an approved cause-specific action. There is
no automatic polling, backup, workload, or repair. The UTC capture timestamp
does not make the result sets atomic; reconcile explicitly server-local event
times with it. Record current offset and any incident-time DST change.

## Follow the reported reuse wait

The reported reason is a starting point, not every simultaneous requirement or
a historical record. Repeat samples and validate against the relevant owner.

| Reported reason / observation | Evidence and investigation | Verification after an approved action |
| --- | --- | --- |
| `LOG_BACKUP` | Check FULL/BULK_LOGGED recovery, chain establishment and actual successful normal log backups with collector 3. Full/differential and copy-only log backups are not substitutes. In SIMPLE, investigate checkpoint/other retention instead of prescribing log backups. | A normal log backup completes and relevant VLFs become reusable, unless another requirement remains. |
| `ACTIVE_TRANSACTION` | Use collector 2 for begin LSN/age, used/reserved bytes and owners, including sleeping sessions. Follow blocking/work progress with the application owner. Largest writer is not necessarily the oldest blocker; ADR changes retention behavior. | The relevant transaction requirement ends and retained start/VLF reuse advances, with subsequent normal log backup/checkpoint conditions met. |
| `AVAILABILITY_REPLICA` | Use collector 2 for suspension, synchronization state, send/redo queues and reported progress. Confirm network/secondary hardening/redo health with the AG owner and existing monitoring. | Data movement/progress recovers and primary retention/reuse advances; queue reduction alone is insufficient proof. |
| `REPLICATION` | Check replication/CDC flags, then retained Log Reader/capture job status and errors with the replication owner. Review Replication Monitor or approved CDC diagnostics as appropriate. Flags alone do not measure capture health. | The relevant log reader/capture advances and reuse follows. Do not mark transactions distributed or disable CDC/replication to clear the symptom. |
| `CHECKPOINT` / `OLDEST_PAGE` | Compare checkpoint/recovery progress and interval log IO; review indirect-checkpoint target, storage and error logs. A brief wait can be routine or reflect VLF boundaries. | Progress and whole-VLF reuse recover; a forced checkpoint or setting change is not an automatic diagnostic step. |
| `ACTIVE_BACKUP_OR_RESTORE` | Follow the separate [backup-overlap guide](../log-growth-during-backups/readme.md). Native disk/URL, VDI integrations and VSS snapshots are branches, not assumptions. | Correlate actual backup work/completion with LSN/VLF transitions and the next eligible truncation opportunity. |
| `DATABASE_MIRRORING` | Review mirroring state/transport/partner progress with its owner and existing monitoring. The AG result set is not a mirroring diagnostic. | Partner progress and local log reuse recover; no automatic removal/failover. |
| `DATABASE_SNAPSHOT_CREATION`, `LOG_SCAN`, `OTHER_TRANSIENT` | Take bounded follow-up samples and correlate the responsible operation. Persistent or undocumented states need build-specific investigation. | The transient requirement ends and reuse can advance. Do not equate this reason with a VSS upload. |
| `XTP_CHECKPOINT` or other build-specific reason | Use memory-optimized checkpoint/recovery documentation and support appropriate to the exact build. This kit does not diagnose XTP internals. | Cause-specific progress and measured reuse, not a generic backup fix. |
| `NOTHING`, low active/used space, but a large file | Check reusable VLFs and normal peak demand. A large file can be healthy; write bursts can also outpace reuse despite no persistent blocker. | Workload has adequate reusable space/headroom. Physical shrink is not required. |
| File/disk limit or autogrowth failure | Correlate 9002/growth errors, configured size/growth limits and independently measured volume capacity. Reuse pressure and capacity problems can coexist. | An approved capacity/workload change restores safe headroom and successful writes; do not report truncation solely because capacity increased. |

## Interpret results without false conclusions

- Compare the same VLF by database identity, file/offset and sequence generation.
  Active-to-inactive transitions prove reuse eligibility. Reuse between samples
  can hide the inactive interval. Constant VLF counts or physical file size
  do not prove failure. Physical offsets are not logical order after wraparound.
- Discard comparisons across restarts, restores, database/file recreation, or
  identity changes unless continuity is independently established. The current
  write VLF or one sharing required log can remain active after a commit/backup.
- DMF LSN strings, backup-history numeric LSNs and AG progress identifiers are
  not interchangeable text. Several AG `*_lsn` fields, including
  `truncation_lsn`, are padded log-block identifiers, not actual record LSNs.
  Primary observations about remote replicas can be stale. Queue sizes or a
  NULL/absent value do not prove a healthy replica or establish the local limit.
- Calculate interval write latency from deltas in `io_stall_write_ms` and
  `num_of_writes`, only with positive writes and continuous counters. These
  cumulative counters are not current latency or checkpoint attribution.
- Transaction bytes are not total occupancy. Owner mappings can repeat a
  transaction across sessions/requests; do not sum them. Empty current results
  cannot reconstruct an ended incident.
- `max_size_pages = -1` means no configured SQL file maximum, not unlimited
  storage; zero prevents growth. Growth values are pages unless percentage
  growth is flagged; growth zero disables autogrowth. Obtain volume headroom
  separately; this collector does not measure free disk capacity.
- Backup history is optional, bounded and successful-only. Missing/purged
  history, another replica or a reused database name can mislead. Match GUIDs.
  The optional request list is instance-wide because context database IDs can
  differ from the database actually being backed up.

## Resolve only the evidenced cause

Preserve evidence before intervention. Separately approve normal log backups,
checkpoints, transaction termination, capacity/settings changes, backup
cancellation or replica/replication operations. Never automatically switch
production to SIMPLE, break a chain, back up to a discard device, shrink,
restart, disable CDC, reset replication or change global trace flags.

Verify one cause-specific action under comparable workload with retained-start
progress, individual VLF reuse, occupied space and safe capacity. A change in
reported wait may reveal the next requirement rather than complete resolution.
Retain unknowns and distinguish an observed improvement from proven causality.

Invoke **`log-truncation`** for guided investigation. Without an approved
connection, provide the collection order and request redacted evidence rather
than claiming a diagnosis. Report scope/build, recovery model, time-aligned
observations, likely cause/owner, confidence, missing evidence, one proposed
action, and verification.

The [separate native backup-overlap lab](../log-growth-during-backups/demo/readme.md)
teaches **one branch only** and requires explicit disposable-target approval.
Selecting the general diagnostic skill never starts a reproduction.

## Microsoft references

- [Full transaction log / error 9002](https://learn.microsoft.com/sql/relational-databases/logs/troubleshoot-a-full-transaction-log-sql-server-error-9002)
- [Truncation and reported reasons](https://learn.microsoft.com/sql/relational-databases/logs/the-transaction-log-sql-server)
- [Log statistics](https://learn.microsoft.com/sql/relational-databases/system-dynamic-management-views/sys-dm-db-log-stats-transact-sql)
- [VLF information](https://learn.microsoft.com/sql/relational-databases/system-dynamic-management-views/sys-dm-db-log-info-transact-sql)
- [Database transactions](https://learn.microsoft.com/sql/relational-databases/system-dynamic-management-views/sys-dm-tran-database-transactions-transact-sql)
- [AG state, progress identifiers and visibility](https://learn.microsoft.com/sql/relational-databases/system-dynamic-management-views/sys-dm-hadr-database-replica-states-transact-sql)
- [AG-related log retention investigation](https://learn.microsoft.com/troubleshoot/sql/database-engine/availability-groups/error-9002-transaction-log-large)

Return to [Backup and recovery](../readme.md).
