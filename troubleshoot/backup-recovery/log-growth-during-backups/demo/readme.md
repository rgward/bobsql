# Observe log reuse during a native differential backup

## What this experiment can establish

Observe whether successful log backups coincide with advancing log/VLF reuse
while a **native streaming differential** is genuinely active. This is a
controlled experiment, not a promise that a small backup will run long enough
to overlap or that every build will retain the same log range.

The [incident collectors](../readme.md) remain read-only. This separate lab
creates synthetic data, changes a disposable database's recovery model, writes
backup files, and generates log. It does **not** fill a disk deliberately,
change trace flags, create VSS snapshots, reproduce a vendor's VDI implementation,
or perform a restore test. No live execution results are claimed for this kit.

## Prerequisites and explicit approval

- An approved **standalone, non-production SQL Server 2019+** instance and a
  newly created database named **`backup_lab_log_reuse`**. Do not reuse a
  production database or an existing database merely because its name matches.
- An administrator/owner approved to create the database, alter its recovery
  model, back it up, create/drop the lab table, and use the diagnostic DMVs.
- At least **2 GiB free capacity for database/log files**, plus **1 GiB for
  backups**, and monitoring of remaining storage. These are conservative
  starting budgets for the fixed 8192-row seed and 120-batch workload, not
  guarantees against other concurrent disk consumers.
- A new, empty, **private server-side backup directory for this run**, writable
  by the SQL Server service account. It is not necessarily on the client PC.
  Keep it outside this repository. Do not use a discard device, `FORMAT`,
  `INIT`, or another run's backup filenames.
- Four SSMS/query connections: observer, data backup, workload, and log backup.
  Keep SQL text capture off and results private. Use an approved existing
  connection/authentication method; no credentials belong in these files.

Approve the exact target, operations, storage/concurrency, and cleanup before
execution. Keep the experiment attended. Mutation approval does not follow
from loading the diagnostic skill.

### Create the disposable target

After approval, connect to `master` and execute this block **once**. An existing
database is an error, not permission to reset or drop it:

```sql
IF DB_ID(N'backup_lab_log_reuse') IS NOT NULL
    THROW 51000, 'This lab requires a newly created disposable database.', 1;
IF CONVERT(int, SERVERPROPERTY('EngineEdition')) NOT IN (2, 3, 4)
   OR CONVERT(int, SERVERPROPERTY('ProductMajorVersion')) < 15
    THROW 51000, 'Use standalone non-production SQL Server 2019 or later.', 1;

CREATE DATABASE [backup_lab_log_reuse];
ALTER DATABASE [backup_lab_log_reuse] SET RECOVERY SIMPLE;
ALTER DATABASE [backup_lab_log_reuse] MODIFY FILE
    (NAME = N'backup_lab_log_reuse', SIZE = 128MB, MAXSIZE = 512MB, FILEGROWTH = 64MB);
ALTER DATABASE [backup_lab_log_reuse] MODIFY FILE
    (NAME = N'backup_lab_log_reuse_log', SIZE = 256MB, MAXSIZE = 512MB, FILEGROWTH = 64MB);
```

Default database paths and logical file names can depend on local provisioning;
inspect the newly created database's files before proceeding if these statements
fail. Stop on any error; never continue with an assumed file-size configuration.
No script automatically deletes or repairs a partially created lab.

In **each** of the four connections, explicitly select the lab database and
record approval for that session:

```sql
USE [backup_lab_log_reuse];
EXEC sys.sp_set_session_context @key = N'backup_log_growth_lab', @value = 1;
```

The marker is a mistake-prevention guard, not a security boundary or approval
for a different target. Connect the other sessions after setup if desired.
Keep autocommit mode enabled, with no open transactions.

## 1. Seed and establish a real backup chain

Run [01-setup.sql](01-setup.sql) once. It refuses existing user tables, seeds
8192 rows with a 7000-byte payload (about 64 MiB of data pages), and changes the
new lab from SIMPLE to FULL. Seeding uses small committed batches/checkpoints;
it never resets an existing table.

In the setup/log-backup connection, edit both paths to unique files in the
approved run directory and execute:

```sql
IF DB_NAME() <> N'backup_lab_log_reuse'
   OR COALESCE(TRY_CONVERT(int, SESSION_CONTEXT(N'backup_log_growth_lab')), 0) <> 1
    THROW 51000, 'Approve the disposable lab connection first.', 1;

DECLARE @full_path nvarchar(4000) = N'REPLACE_WITH_APPROVED_SERVER_PATH\base.bak';
DECLARE @log_path nvarchar(4000) = N'REPLACE_WITH_APPROVED_SERVER_PATH\baseline.trn';
IF @full_path LIKE N'REPLACE%' OR @log_path LIKE N'REPLACE%'
    THROW 51000, 'Set approved, unused server-side backup paths first.', 1;

BEGIN TRY
    BACKUP DATABASE [backup_lab_log_reuse] TO DISK = @full_path
        WITH CHECKSUM, NO_COMPRESSION, NAME = N'BobSQL log reuse lab base';
    BACKUP LOG [backup_lab_log_reuse] TO DISK = @log_path
        WITH CHECKSUM, NO_COMPRESSION, NAME = N'BobSQL log reuse lab baseline log';
END TRY
BEGIN CATCH
    THROW;
END CATCH;
```

Stop on backup errors; do not continue on a client that executes subsequent
statements after an error. For scripted execution use the client's fail-on-error
option (for example `sqlcmd -b`). These are real backups, not copy-only or
discard-device backups.

## 2. Create committed changes before the differential

In the approved lab connection, execute:

```sql
IF DB_NAME() <> N'backup_lab_log_reuse'
   OR COALESCE(TRY_CONVERT(int, SESSION_CONTEXT(N'backup_log_growth_lab')), 0) <> 1
    THROW 51000, 'Approve the disposable lab connection first.', 1;
IF @@TRANCOUNT <> 0 OR (@@OPTIONS & 2) = 2
    THROW 51000, 'Use autocommit mode with no open transaction.', 1;

UPDATE dbo.BackupLogReuseLab SET payload = REPLICATE('B', 7000);
IF @@ROWCOUNT <> 8192
    THROW 51000, 'Unexpected lab row count; stop before taking the differential.', 1;
CHECKPOINT;
SELECT SYSUTCDATETIME() AS committed_changes_complete_utc;
```

This makes the changed extents eligible for the differential and provides
committed pre-backup activity (the first scenario). It does not identify a
single transaction's exact VLFs. Capture the observer baseline now, including
the current VLF generation. Do not infer reuse failure merely because the
current write VLF remains active.

## 3. Start the differential and bounded writes

In the **data-backup connection**, edit the path and run:

```sql
IF DB_NAME() <> N'backup_lab_log_reuse'
   OR COALESCE(TRY_CONVERT(int, SESSION_CONTEXT(N'backup_log_growth_lab')), 0) <> 1
    THROW 51000, 'Approve the disposable lab connection first.', 1;

DECLARE @diff_path nvarchar(4000) = N'REPLACE_WITH_APPROVED_SERVER_PATH\differential.bak';
IF @diff_path LIKE N'REPLACE%'
    THROW 51000, 'Set an approved, unused server-side differential path first.', 1;

BACKUP DATABASE [backup_lab_log_reuse] TO DISK = @diff_path
    WITH DIFFERENTIAL, CHECKSUM, NO_COMPRESSION,
         NAME = N'BobSQL log reuse lab differential', STATS = 10;
```

While it is **actually running**, start [02-workload.sql](02-workload.sql) in
the workload connection. It performs at most 120 autocommit batches of 256
updates, with one-second observation waits. It does not hold one long user
transaction. It throws at 70 percent log occupancy rather than deliberately
exhausting space; lock waits have a five-second timeout. IO/blocking can extend
elapsed time beyond the waits, so use an attended client timeout/cancellation
plan. A safety-stop error is not successful completion of the planned workload.

In the **log-backup connection**, edit the path and execute during the
differential. Repeat with a **new filename each time**, not an overwrite:

```sql
IF DB_NAME() <> N'backup_lab_log_reuse'
   OR COALESCE(TRY_CONVERT(int, SESSION_CONTEXT(N'backup_log_growth_lab')), 0) <> 1
    THROW 51000, 'Approve the disposable lab connection first.', 1;

DECLARE @log_path nvarchar(4000) = N'REPLACE_WITH_APPROVED_SERVER_PATH\during_01.trn';
IF @log_path LIKE N'REPLACE%'
    THROW 51000, 'Set an approved, unused server-side log backup path first.', 1;

BACKUP LOG [backup_lab_log_reuse] TO DISK = @log_path
    WITH CHECKSUM, NO_COMPRESSION, NAME = N'BobSQL log reuse lab concurrent log';
```

In the **observer**, run [log state](../../log-truncation/01-log-state.sql),
[retention consumers](../../log-truncation/02-retention-consumers.sql), and
[backup evidence](../../log-truncation/03-backup-evidence.sql) around log
backup completion. Keep original results, not just screenshots of success.
After the differential/workload finish, take another normal log backup with
a new path and collect again.

**A 64 MiB differential may finish almost immediately.** If the commands did
not overlap, the concurrency experiment is **inconclusive**. Do not label it
a successful reproduction, simulate a backup with WAITFOR, or infer a vendor's
behavior. Use an already-approved representative larger lab/backup path for a
separately planned run; do not silently increase this kit's scale or throttle
shared storage. Do not enable global trace flags just to force an outcome.

## 4. Verify actual overlap, then interpret log reuse

After the differential finishes, this read-only check selects the latest
named lab differential from the last 30 minutes for the current database
incarnation. It requires a successful normal log backup **wholly inside** its
execution interval; otherwise it raises an explicit inconclusive error.

```sql
IF DB_NAME() <> N'backup_lab_log_reuse'
    THROW 51000, 'Run the overlap check only in the disposable lab database.', 1;

DECLARE @database_guid uniqueidentifier =
    (SELECT database_guid FROM sys.database_recovery_status WHERE database_id = DB_ID());
DECLARE @data_start datetime, @data_finish datetime;

SELECT TOP (1) @data_start = backup_start_date, @data_finish = backup_finish_date
FROM msdb.dbo.backupset
WHERE database_guid = @database_guid AND type = 'I'
  AND name = N'BobSQL log reuse lab differential'
  AND backup_start_date >= DATEADD(MINUTE, -30, GETDATE())
ORDER BY backup_set_id DESC;

IF @data_finish IS NULL OR NOT EXISTS
(
    SELECT 1 FROM msdb.dbo.backupset
    WHERE database_guid = @database_guid AND type = 'L' AND is_copy_only = 0
      AND name = N'BobSQL log reuse lab concurrent log'
      AND backup_start_date > @data_start AND backup_finish_date < @data_finish
)
    THROW 51000, 'INCONCLUSIVE: no completed normal log backup strictly inside the differential interval.', 1;

SELECT N'OVERLAP OBSERVED; inspect the saved LSN/VLF evidence separately.' AS overlap_status,
       @data_start AS differential_start_server_local,
       @data_finish AS differential_finish_server_local;
```

This checks overlap, **not** truncation, delayed-log-pinning activation, or
recoverability. From the saved samples:

- Follow the same VLFs by database/file/offset/generation. Report actual
  active-to-inactive transitions or observed reuse, not a file-size assertion.
- If the retained start stalls and ACTIVE_BACKUP_OR_RESTORE persists during
  overlap, correlate release after completion/next log backup and investigate
  other changing requirements. A wait value alone is not proof of exclusivity.
- If reuse advances during the differential, report exactly which evidence
  shows it. No global flag in the observer proves the current backup's path.
- Missing samples, timestamp ambiguity, or no VLF movement can be inconclusive.
  Do not convert an unobserved short phase into a negative claim.

For comparison with another build or approved configuration, repeat in a
separate clean lab/run directory with the same scale and capture method.
Record exact settings. Global flag changes require separate instance-wide
approval and a restoration plan; no script in this kit changes them.

## 5. Finish and clean up

Stop on errors and preserve evidence. Cancel only approved lab requests if
needed; cancellation/rollback can take time. Close the other three connections
after their requests finish, then obtain separate cleanup approval and run
[cleanup.sql](cleanup.sql) in the remaining approved lab connection.

Cleanup verifies the ownership marker, refuses other connections in the lab
database, and drops **only the synthetic table**. It verifies removal but does
not shrink, delete history, remove backup files, reset recovery, or drop the
database. The database remains in FULL recovery: continue normal log management
until its owner separately approves dropping the exact disposable database.
Remove only the specifically reviewed run-directory files after approval;
never use broad/wildcard recursive cleanup.

Use the base full plus its matching differential for a separately approved
restore test; add the required log sequence to go further. Do not treat
VERIFYONLY, the overlap check, or successful backups as an actual restore test.

Negative checks: setup with no approval, a wrong database, or an existing
table must fail; the overlap check with no completed overlap must fail rather
than print success. These checks are documented, not claimed as live results.
