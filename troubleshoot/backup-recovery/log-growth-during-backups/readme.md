# Log growth during backups

This is the backup-related branch of
[general log truncation troubleshooting](../log-truncation/readme.md).
If no data backup is running, begin there rather than assuming backup retention.

## Symptom and question

Transaction log backups succeed while a full or differential backup is running,
but the live database log keeps growing. Is the data backup retaining log, is
another consumer responsible, or is a large physical file being mistaken for
occupied log space?

This applies to native `BACKUP` operations, including disk and URL targets,
as well as backup products using VDI. VSS snapshot processing is a separate
investigation branch, not a prerequisite. Start with the same log/VLF evidence
regardless of which application scheduled the backup.

**A successful log backup and reusable log space are different observations.**
Do not diagnose the cause from a backup success message, file size, or one wait
value alone.

## Scope, approval, and safety

The read-only collectors target **SQL Server 2019+ user databases**, on standalone
instances or AG primaries. They intentionally reject system databases, AG
secondaries, Azure SQL Database, Managed Instance, Synapse, and Fabric. Those
products have different backup control, visibility, or replica semantics.
VSS investigation is Windows-only; native streaming investigation also applies
to SQL Server on Linux.

SQL Server 2016 SP2+ exposes the two log DMFs used here, but these complete
scripts also collect 2019+ metadata. Do not remove the version guard to claim
2016/2017 support. Use the linked Microsoft documentation and a separately
reviewed collector for an older build.

Before execution, confirm the approved instance/database, build, replica role,
incident window/time zone, recovery model, backup application and options,
storage headroom, and whether the operation is streaming or snapshot-based.
Read the scripts and obtain approval for collection. Monitoring adds load.

Connect directly to the affected user database. The kit requires
`VIEW SERVER STATE`, plus `VIEW SERVER PERFORMANCE STATE` on SQL Server 2022+,
and the applicable database DMV permissions. The history collector also needs
access to `msdb` and SELECT on `dbo.backupset` and `dbo.backupmediaset`.
Resolve any permission error rather than interpreting partial output as healthy.

No collector takes backups, writes tables, captures SQL text or device paths,
starts XE sessions, changes trace flags, shrinks files, or terminates sessions.
Keep results and vendor traces private; follow [secret handling](../../../SECRET-SCANNING.md).
Do not publish customer databases, backup files, credentials, or raw captures.

## Collection order

| Order | Collector | Evidence |
| --- | --- | --- |
| 1 | [01-log-state.sql](../log-truncation/01-log-state.sql) | Build, database identity, ADR, recovery model, reported reuse wait, minimum/end/backup LSNs, log occupancy, individual VLFs, file/growth limits |
| 2 | [02-retention-consumers.sql](../log-truncation/02-retention-consumers.sql) | Transactions, separate owner mappings, replication/CDC configuration, and AG state/progress when applicable |
| 3 | [03-backup-evidence.sql](../log-truncation/03-backup-evidence.sql) | Active backup/restore requests, at most 100 successful backup-history rows from the last six hours, global disabling trace flags |

Take a baseline, then bounded samples during and after the overlap. In an
incident prefer existing monitoring or manually spaced 30-60 second samples.
A short, approved lab capture can sample more frequently around log-backup
completion; choose a rate appropriate to the VLF count and server load.
There is no automatic polling loop.

All result sets have a shared UTC sample timestamp, but the queries are **not
an atomic snapshot**. Backup history, request/login/transaction times, and
instance start time are explicitly server-local. Record the server offset and
backup history `time_zone`; do not directly join unlike time zones. DBCC's
separate output has no timestamp; associate it with the containing capture.

Collect before the data backup, before/after each relevant log backup, while
the data backup is demonstrably active, after data-backup completion, and after
the next normal log backup. Record actual failures and canceled requests, too.

## Read the evidence

### Space, LSNs, and VLFs

- Physical file size is not occupied log. Truncation makes whole VLFs reusable;
  it does not shrink the file. `max_size_pages = -1` does not mean unlimited
  disk. Growth is pages unless `is_percent_growth = 1`; growth zero disables
  autogrowth. Obtain actual volume/provider capacity separately.
- Follow `log_min_lsn` and the **same VLFs** over time. An active-to-inactive
  transition proves that VLF became reusable. Compare by database identity,
  `file_id`, and `vlf_begin_offset`, with `vlf_sequence_number` identifying its
  use generation. Reuse between samples can hide the brief inactive interval.
  Discard comparisons spanning restore, database replacement, file recreation,
  or instance restart unless continuity is independently established.
- VLF offsets describe physical order, not logical order after wraparound.
  A committed transaction is not an inactive VLF. The current write VLF or a
  VLF sharing required records may remain active.
- Log-backup LSN advancement without minimum-LSN advancement is evidence of
  backup progress without corresponding advancement of the retained log start.
  A changing minimum LSN supports advancement; it alone does not establish how
  many whole VLFs were released. LSN strings from the DMFs and numeric LSNs from
  backup history have different representations; do not compare them as text
  or assume `log_recovery_lsn` is the backup's private retention boundary.

### Backups and alternative explanations

- `ACTIVE_BACKUP_OR_RESTORE` reports a backup/restore-related holdup; it does
  **not** mean every VLF is held or expose all simultaneous blockers.
  Correlate persistent observations with the active backup and the same VLFs.
- `LOG_BACKUP`, `ACTIVE_TRANSACTION`, `AVAILABILITY_REPLICA`, `REPLICATION`,
  and `CHECKPOINT` lead to different investigations. ADR changes transaction
  recovery/retention behavior; a long transaction's age alone is not proof.
- History contains successful backups, not every attempt or an in-progress
  backup. No rows can mean missing/purged history or a different replica.
  The six-hour/100-row window may omit a long backup; deliberately widen it or
  use retained monitoring. Match `database_guid`, not only a reused database name.
- `D` is a database backup, `I` a differential, and `L` a log backup.
  `is_copy_only = 1` for a **log backup** means it does not perform normal log
  truncation. A full backup does not replace log backups under FULL recovery.
  `log_backup_time` is a start time, not proof of completion; use history/vendor
  results. Request database IDs can reflect execution context; the collector
  lists all instance backup/restore requests rather than silently dropping
  requests submitted from `master`. Correlate target identity with the operator.
- Transaction bytes are per-transaction, not total log use. Owner joins may
  repeat a transaction, and sleeping sessions may still own one. Do not add
  repeated owner rows. Empty output is not historical evidence.

## How backup retention fits

A streaming full/differential contains data and enough log to recover it to a
consistent state. Its requirement can keep the starting VLF and the subsequent
logical log range active despite successful concurrent log backups. Older
whole VLFs outside that range can still become reusable. Committing before a
backup starts does not by itself establish whole-VLF eligibility.

Microsoft dates **delayed log pinning** to SQL Server 2019. It moves the required
retention point later by tracking and recopying changed pages. On applicable
backups this can allow truncation during the initial data-copy phase, but not
through the later protected range. The documented global disabling flags are
3471 for full and 3475 for differential backups on standalone instances/AG
primaries; 3472 concerns the secondary backup path. The collector reports flags
without changing them. Their absence does **not** prove a particular backup
used the optimization, and observer-session flags do not describe another
session. Do not prescribe trace-flag changes as a log-growth fix.

VSS and VDI are not mutually exclusive: SQL Writer uses VDI. The useful
comparison is **snapshot versus streaming**. Once a database snapshot is
successfully finalized by the engine, copying the preserved snapshot should
not itself require retaining new live log. But a provider's "snapshot created"
message or `OnThaw` alone does not prove all engine-side backup work finished.
The later VSS `BackupComplete` notification also has differential-base
bookkeeping responsibilities. Public lifecycle documentation is not proof
of an exact internal release callback for every vendor/build.

For VSS, correlate SQL Writer `OnPrepareSnapshot`, `OnFreeze`, `OnThaw`,
`OnPostSnapshot`, and `OnBackupComplete` with engine and vendor timelines.
Treat "the upload is holding SQL log" as a hypothesis until evidence shows
the actual engine-side retention interval.

## Backup phases and deeper tracing

`sys.dm_exec_requests.percent_complete` describes progress, not the retained
log boundary. Microsoft documents `sqlserver.backup_restore_progress_trace`
for phase investigation, but warns of overhead and substantial output.
Use an existing capture or obtain separate approval for a short filtered XE
session, private target, storage budget, and stop/removal plan. The collectors
do not create one. Phase messages vary by build and do not provide a universal
documented "pin acquired/released" event.

SQL Writer logging is documented for 2019 and backported to 2016 SP3/2017 CU27.
It is a shared Windows component; record its build as well as the engine build.
If exact internal acquisition/release timing is required, retain the correlated
capture and escalate to Microsoft support rather than inventing a callback.

## Controlled experiment and verification

The [separate disposable lab](demo/readme.md) compares successful log backups
with observed reuse during a native differential. It does not certify VDI/VSS
behavior, force disk exhaustion, or assert that every build takes the same path.
Use the actual approved backup application to investigate its path separately.

| Observation | Supported interpretation / next check |
| --- | --- |
| Log backups succeed; older VLFs remain active; backup/restore holdup persists during data backup | Backup-related retention is a leading explanation; correlate release and alternative blockers |
| Whole VLFs become reusable while the data backup is active | Some truncation occurred before completion; not proof that all transactions or VLFs were released |
| Retained VLFs release after data backup and the next eligible log backup | Strengthens the backup-retention hypothesis; compare all other changing requirements |
| Only file size remains high while used/active space falls | Space is reusable; physical shrink is not the success criterion |
| No measured backup overlap or no before/after VLF capture | Inconclusive, not proof of no retention or of an optimization |

Preserve evidence before intervention. Obtain separate approval for backup
cancellation, scheduling/configuration changes, additional capacity, transaction
termination, restores, or trace flags. Do not switch production to SIMPLE, break
the log chain, back up to a discard device, shrink as a first step, or restart
to erase symptoms. Verify one change using comparable workload and capture
windows; pre-existing reusable space can delay growth even while reuse is held.

For restore correctness, a differential is applied to its matching base full;
it includes its own required recovery log. Continuing beyond it requires the
log sequence covering the continuation LSN, which can overlap the differential
in wall-clock time. Successful backups or `RESTORE VERIFYONLY` do not substitute
for an actual restore test.

Invoke **`log-truncation`** for guided diagnosis. If no approved connection
exists, provide collection instructions and request redacted evidence.
Report observation, hypothesis, confidence, missing evidence, proposed action,
and how reuse/recovery will be verified separately.

## Microsoft references

- [Transaction log truncation and holdup reasons](https://learn.microsoft.com/sql/relational-databases/logs/the-transaction-log-sql-server)
- [Log statistics and permissions](https://learn.microsoft.com/sql/relational-databases/system-dynamic-management-views/sys-dm-db-log-stats-transact-sql)
- [VLF states](https://learn.microsoft.com/sql/relational-databases/system-dynamic-management-views/sys-dm-db-log-info-transact-sql)
- [Backup history and LSNs](https://learn.microsoft.com/sql/relational-databases/system-tables/backupset-transact-sql)
- [Delayed log pinning and VDI restore compatibility](https://learn.microsoft.com/troubleshoot/sql/database-engine/backup-restore/backup-multistriped-vdi-issue)
- [SQL Writer backup lifecycle](https://learn.microsoft.com/sql/relational-databases/backup-restore/sql-server-vss-writer-backup-guide)
- [SQL Writer logging](https://learn.microsoft.com/sql/relational-databases/backup-restore/sql-server-vss-writer-logging)
- [Backup phase tracing and overhead](https://learn.microsoft.com/sql/relational-databases/backup-restore/back-up-and-restore-of-sql-server-databases#monitor-progress-with-xevent)

Return to [Backup and recovery](../readme.md).
