SET NOCOUNT ON;
SET XACT_ABORT ON;
SET LOCK_TIMEOUT 5000;

IF DB_NAME() <> N'backup_lab_log_reuse'
   OR COALESCE(TRY_CONVERT(int, SESSION_CONTEXT(N'backup_log_growth_lab')), 0) <> 1
    THROW 51000, 'Approve the named disposable backup_lab_log_reuse database in this connection first.', 1;
IF NOT EXISTS
(
    SELECT 1 FROM sys.extended_properties
    WHERE class = 1 AND major_id = OBJECT_ID(N'dbo.BackupLogReuseLab', N'U')
      AND minor_id = 0 AND name = N'BobSQL.BackupLogReuseLab'
      AND CONVERT(nvarchar(128), value) = N'1'
)
    THROW 51000, 'The lab table/ownership marker is missing; stop rather than targeting another table.', 1;
IF @@TRANCOUNT <> 0 OR (@@OPTIONS & 2) = 2
    THROW 51000, 'Use autocommit mode with no open transaction.', 1;
IF CONVERT(nvarchar(60), DATABASEPROPERTYEX(DB_NAME(), 'Recovery')) <> N'FULL'
    THROW 51000, 'This experiment requires the documented FULL recovery lab state.', 1;
IF (SELECT COUNT_BIG(*) FROM dbo.BackupLogReuseLab) <> 8192
    THROW 51000, 'The lab requires exactly 8192 seeded rows.', 1;

DECLARE @iteration int = 0;
DECLARE @first_row int;
DECLARE @started_at_utc datetime2(3) = SYSUTCDATETIME();

WHILE @iteration < 120
BEGIN
    IF (SELECT used_log_space_in_percent FROM sys.dm_db_log_space_usage) >= 70
        THROW 51000, 'Lab safety stop: log occupancy reached 70 percent. Preserve evidence; do not force further growth.', 1;

    SET @first_row = (@iteration * 256) % 8192 + 1;
    UPDATE dbo.BackupLogReuseLab
    SET payload = REPLICATE(CHAR(67 + @iteration % 20), 7000)
    WHERE row_id BETWEEN @first_row AND @first_row + 255;

    IF @@ROWCOUNT <> 256
        THROW 51000, 'The expected 256-row autocommit batch did not complete.', 1;

    SET @iteration += 1;
    WAITFOR DELAY '00:00:01';
END;

SELECT N'WRITE BATCHES COMPLETED; this does not assert backup overlap or truncation.' AS lab_status,
       @@SPID AS session_id, @started_at_utc AS started_at_utc,
       SYSUTCDATETIME() AS finished_at_utc, @iteration AS committed_batches;
